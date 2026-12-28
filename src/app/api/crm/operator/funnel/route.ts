import { NextRequest } from "next/server";
import crypto from "node:crypto";
import {
  authorizeCrmTenant,
  crmFeatureAllowed,
  crmServiceConfig,
  patchCrmConfig,
  TENANT_UUID,
} from "@/lib/crm/tenant-access";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { getEffectiveTenantPlan } from "@/lib/crm/plans";
import {
  computeFunnelSummary,
  detectFunnelStageHint,
  isValidFunnelStage,
  normalizeFunnelStage,
  parseBrlToCentsSafe,
  SALES_FUNNEL_STAGES,
  type FunnelBoardDeal,
  type StoredFunnelDeal,
  type StoredSalesFunnelConfig,
} from "@/lib/crm/sales-funnel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SettingsRow = { business_description?: string | null };
type ConvRow = {
  id: string;
  contact_id: string;
  status: string;
  mode: string;
  last_message_at: string | null;
  assigned_to: string | null;
};

function parseTenantConfigJson(raw: string | null | undefined): Record<string, unknown> {
  if (!raw || typeof raw !== "string") return {};
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return {};
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
type ContactRow = {
  id: string;
  phone: string;
  display_name: string | null;
};
type MsgRow = {
  conversation_id: string;
  direction: string;
  body: string;
  created_at: string;
};

async function serviceFetch<T>(path: string): Promise<T> {
  const { url, key } = crmServiceConfig();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`funnel_query_failed_${res.status}`);
  return (await res.json()) as T;
}

function readStoredFunnel(config: Record<string, unknown> | undefined): StoredSalesFunnelConfig {
  const raw = config?.salesFunnel;
  if (!raw || typeof raw !== "object") return { deals: {} };
  const obj = raw as Record<string, unknown>;
  const rawDeals = obj.deals && typeof obj.deals === "object" ? (obj.deals as Record<string, StoredFunnelDeal>) : {};
  return {
    deals: { ...rawDeals },
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : undefined,
  };
}

/**
 * GET /api/crm/operator/funnel?tenant=<uuid>
 * Returns the full Sales Funnel board merging saved deal overrides/manual deals
 * with live WhatsApp conversations for the authenticated tenant.
 */
export async function GET(request: NextRequest) {
  const tenantId = request.nextUrl.searchParams.get("tenant") ?? "";
  if (!TENANT_UUID.test(tenantId)) {
    return privateJson({ error: "invalid_tenant" }, 400);
  }

  try {
    const auth = await authorizeCrmTenant(request, tenantId, ["owner", "admin", "agent"]);
    if (!auth) {
      return privateJson({ error: "unauthorized" }, 401);
    }

    const effectivePlan = await getEffectiveTenantPlan(tenantId);
    if (effectivePlan.isSuspended) {
      return privateJson({
        locked: true,
        featureState: {
          id: "human_handoff",
          name: "Funil de Vendas",
          minPlanId: "crm-essential",
          minPlanName: "Essencial",
          state: "suspended",
          reason: effectivePlan.publicSuspensionReason || "Conta suspensa temporariamente. Regularize seu plano para retomar.",
        },
        stages: SALES_FUNNEL_STAGES,
        deals: [],
        summary: computeFunnelSummary([]),
      });
    }

    const [settingsRows, conversations, contacts, messages] = await Promise.all([
      serviceFetch<SettingsRow[]>(`crm_tenant_settings?select=business_description&tenant_id=eq.${tenantId}&limit=1`),
      serviceFetch<ConvRow[]>(
        `crm_conversations?select=id,contact_id,status,mode,last_message_at,assigned_to&tenant_id=eq.${tenantId}&order=last_message_at.desc.nullslast&limit=120`
      ),
      serviceFetch<ContactRow[]>(
        `crm_contacts?select=id,phone,display_name&tenant_id=eq.${tenantId}&limit=300`
      ),
      serviceFetch<MsgRow[]>(
        `crm_messages?select=conversation_id,direction,body,created_at&tenant_id=eq.${tenantId}&order=created_at.desc&limit=300`
      ).catch(() => [] as MsgRow[]),
    ]);

    const config = parseTenantConfigJson(settingsRows[0]?.business_description);
    const stored = readStoredFunnel(config);

    // Operator lookup for nice owner/sector badges on deal cards
    const teamMeta = new Map<string, { name: string; departmentLabel?: string }>();
    const rawTeam = Array.isArray(config.teamOperators) ? (config.teamOperators as Array<Record<string, unknown>>) : [];
    for (const op of rawTeam) {
      const id = typeof op.id === "string" ? op.id : "";
      if (!id) continue;
      teamMeta.set(id, {
        name: typeof op.name === "string" && op.name.trim() ? op.name.trim() : typeof op.email === "string" ? op.email : "Operador",
        departmentLabel: typeof op.departmentLabel === "string" ? op.departmentLabel : undefined,
      });
    }

    const contactById = new Map<string, ContactRow>();
    for (const c of contacts) contactById.set(c.id, c);

    const msgsByConv = new Map<string, MsgRow[]>();
    for (const m of messages) {
      const arr = msgsByConv.get(m.conversation_id) ?? [];
      if (arr.length < 4) arr.push(m);
      msgsByConv.set(m.conversation_id, arr);
    }

    const boardDeals: FunnelBoardDeal[] = [];
    const seenIds = new Set<string>();

    // 1. Live WhatsApp conversations (merged with saved deal overrides)
    for (const conv of conversations) {
      const saved = stored.deals[conv.id];
      if (saved?.hidden) {
        seenIds.add(conv.id);
        continue;
      }

      const contact = contactById.get(conv.contact_id);
      const convMsgs = msgsByConv.get(conv.id) ?? [];
      const latestMsg = convMsgs[0];
      const joinedText = convMsgs.map((m) => m.body || "").join(" ");
      const hint = detectFunnelStageHint(joinedText, conv.mode);
      const assignedMeta = conv.assigned_to ? teamMeta.get(conv.assigned_to) : undefined;

      const stage = saved?.stage
        ? normalizeFunnelStage(saved.stage)
        : conv.status === "closed"
          ? "ganho"
          : hint.stage;

      const contactName =
        saved?.contactName ||
        contact?.display_name ||
        (contact?.phone ? `+${contact.phone}` : "Lead WhatsApp");

      boardDeals.push({
        id: conv.id,
        conversationId: conv.id,
        contactName,
        contactPhone: saved?.contactPhone || contact?.phone || "",
        title: saved?.title || "",
        stage,
        valueCents: typeof saved?.valueCents === "number" ? Math.max(0, Math.round(saved.valueCents)) : 0,
        notes: saved?.notes || "",
        assignedOperatorName: saved?.assignedOperatorName || assignedMeta?.name || null,
        assignedDepartment: saved?.assignedDepartment || assignedMeta?.departmentLabel || null,
        source: "whatsapp",
        movedBy: saved?.movedBy || (hint.detectedByAi ? "ai" : undefined),
        createdAt: saved?.createdAt || conv.last_message_at || latestMsg?.created_at || new Date().toISOString(),
        updatedAt: saved?.updatedAt || conv.last_message_at || latestMsg?.created_at || new Date().toISOString(),
        lastMessagePreview: latestMsg?.body ? latestMsg.body.slice(0, 140) : "",
        lastMessageAt: conv.last_message_at || latestMsg?.created_at || null,
        conversationMode: conv.mode,
      });
      seenIds.add(conv.id);
    }

    // 2. Manual deals (and any saved deals whose conversation wasn't in the latest 120)
    for (const deal of Object.values(stored.deals)) {
      if (!deal || deal.hidden || seenIds.has(deal.id)) continue;
      boardDeals.push({
        ...deal,
        stage: normalizeFunnelStage(deal.stage),
        valueCents: Math.max(0, Math.round(Number(deal.valueCents || 0))),
        lastMessageAt: deal.updatedAt,
      });
    }

    boardDeals.sort((a, b) => Date.parse(b.updatedAt || "0") - Date.parse(a.updatedAt || "0"));

    return privateJson({
      locked: false,
      stages: SALES_FUNNEL_STAGES,
      deals: boardDeals,
      summary: computeFunnelSummary(boardDeals),
      operators: Array.from(teamMeta.entries()).map(([id, info]) => ({ id, ...info })),
    });
  } catch (err) {
    return privateJson(
      { error: "funnel_load_failed", message: err instanceof Error ? err.message : "Erro ao carregar funil de vendas." },
      503
    );
  }
}

/**
 * POST /api/crm/operator/funnel
 * Creates a manual opportunity OR updates/moves an existing deal (stage, value, title, notes, owner).
 */
export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return privateJson({ error: "json_required" }, 415);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
    if (!TENANT_UUID.test(tenantId)) {
      return privateJson({ error: "invalid_tenant", message: "Empresa inválida." }, 400);
    }

    const auth = await authorizeCrmTenant(request, tenantId, ["owner", "admin", "agent"]);
    if (!auth) {
      return privateJson({ error: "unauthorized", message: "Sessão expirada ou sem permissão." }, 401);
    }

    const effectivePlan = await getEffectiveTenantPlan(tenantId);
    if (effectivePlan.isSuspended) {
      return privateJson(
        { error: "account_suspended", message: "Conta suspensa temporariamente. Regularize seu plano para editar o funil." },
        403
      );
    }

    const settingsRows = await serviceFetch<SettingsRow[]>(
      `crm_tenant_settings?select=business_description&tenant_id=eq.${tenantId}&limit=1`
    );
    const stored = readStoredFunnel(parseTenantConfigJson(settingsRows[0]?.business_description));

    const rawId = typeof body.id === "string" ? body.id.trim() : "";
    const isNewManual = !rawId;
    const dealId = rawId || `deal_${crypto.randomBytes(8).toString("hex")}`;
    const existing = stored.deals[dealId];

    const stage = body.stage !== undefined
      ? (isValidFunnelStage(body.stage) ? body.stage : normalizeFunnelStage(existing?.stage))
      : normalizeFunnelStage(existing?.stage);

    const contactName =
      typeof body.contactName === "string" && body.contactName.trim()
        ? body.contactName.trim().slice(0, 120)
        : existing?.contactName || "Novo Lead";

    const contactPhone =
      typeof body.contactPhone === "string"
        ? body.contactPhone.replace(/[^\d+()\s-]/g, "").trim().slice(0, 32)
        : existing?.contactPhone || "";

    const title =
      typeof body.title === "string"
        ? body.title.trim().slice(0, 160)
        : existing?.title || "";

    const notes =
      typeof body.notes === "string"
        ? body.notes.trim().slice(0, 600)
        : existing?.notes || "";

    const valueCents =
      body.valueCents !== undefined
        ? Math.max(0, Math.min(100_000_000_00, Math.round(Number(body.valueCents) || 0)))
        : body.valueBrl !== undefined
          ? parseBrlToCentsSafe(body.valueBrl as string | number)
          : existing?.valueCents ?? 0;

    const assignedOperatorName =
      body.assignedOperatorName !== undefined
        ? (typeof body.assignedOperatorName === "string" && body.assignedOperatorName.trim()
            ? body.assignedOperatorName.trim().slice(0, 80)
            : null)
        : existing?.assignedOperatorName ?? null;

    const assignedDepartment =
      body.assignedDepartment !== undefined
        ? (typeof body.assignedDepartment === "string" && body.assignedDepartment.trim()
            ? body.assignedDepartment.trim().slice(0, 60)
            : null)
        : existing?.assignedDepartment ?? null;

    const nowIso = new Date().toISOString();
    const updatedDeal: StoredFunnelDeal = {
      id: dealId,
      conversationId:
        typeof body.conversationId === "string" && TENANT_UUID.test(body.conversationId)
          ? body.conversationId
          : existing?.conversationId ?? (TENANT_UUID.test(dealId) ? dealId : null),
      contactName,
      contactPhone,
      title,
      stage,
      valueCents,
      notes,
      assignedOperatorName,
      assignedDepartment,
      source: isNewManual ? "manual" : existing?.source ?? (TENANT_UUID.test(dealId) ? "whatsapp" : "manual"),
      movedBy: "operator",
      hidden: body.hidden === true ? true : false,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const nextDeals = { ...stored.deals, [dealId]: updatedDeal };
    await patchCrmConfig(tenantId, {
      salesFunnel: {
        deals: nextDeals,
        updatedAt: nowIso,
      },
    });

    return privateJson({ ok: true, deal: updatedDeal }, isNewManual ? 201 : 200);
  } catch (err) {
    return privateJson(
      { error: "funnel_save_failed", message: err instanceof Error ? err.message : "Erro ao salvar oportunidade." },
      503
    );
  }
}

/**
 * DELETE /api/crm/operator/funnel
 * Removes a manual opportunity or hides a WhatsApp conversation card from the funnel
 * (never deletes the underlying WhatsApp conversation or contact).
 */
export async function DELETE(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }

  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
    const dealId = typeof body.id === "string" ? body.id.trim() : "";
    if (!TENANT_UUID.test(tenantId) || !dealId) {
      return privateJson({ error: "invalid_request", message: "Dados inválidos." }, 400);
    }

    const auth = await authorizeCrmTenant(request, tenantId, ["owner", "admin", "agent"]);
    if (!auth) {
      return privateJson({ error: "unauthorized", message: "Sessão expirada." }, 401);
    }

    const settingsRows = await serviceFetch<SettingsRow[]>(
      `crm_tenant_settings?select=business_description&tenant_id=eq.${tenantId}&limit=1`
    );
    const stored = readStoredFunnel(parseTenantConfigJson(settingsRows[0]?.business_description));
    const nextDeals = { ...stored.deals };
    const nowIso = new Date().toISOString();

    if (TENANT_UUID.test(dealId)) {
      // Auto-imported WhatsApp conversation: hide from funnel without touching chat/contact
      nextDeals[dealId] = {
        ...(nextDeals[dealId] || {
          id: dealId,
          conversationId: dealId,
          contactName: "Lead",
          contactPhone: "",
          title: "",
          stage: "perdido",
          valueCents: 0,
          notes: "",
          source: "whatsapp",
          createdAt: nowIso,
        }),
        hidden: true,
        updatedAt: nowIso,
      };
    } else {
      delete nextDeals[dealId];
    }

    await patchCrmConfig(tenantId, {
      salesFunnel: {
        deals: nextDeals,
        updatedAt: nowIso,
      },
    });

    return privateJson({ ok: true, removedId: dealId });
  } catch (err) {
    return privateJson(
      { error: "funnel_delete_failed", message: err instanceof Error ? err.message : "Erro ao remover do funil." },
      503
    );
  }
}
