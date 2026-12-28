import "server-only";
import type { Incoming } from "@/lib/agent/parse";
import { ensureRedisReady } from "./plans";
import { buildBrPhoneVariants } from "./chat-sync";
import { resolveDepartmentForRouting, type RoutableOperator } from "./department-routing";

function buildPhoneFilter(phone: string): string {
  const variants = buildBrPhoneVariants(phone);
  return variants.length > 1
    ? `phone=in.(${variants.map(v => encodeURIComponent(v)).join(",")})`
    : `phone=eq.${encodeURIComponent(phone)}`;
}

async function getChannelResetIso(tenantId: string, instanceName: string): Promise<string | null> {
  try {
    const rows = await db<Array<{ business_description?: unknown }>>(
      "crm_tenant_settings",
      `?tenant_id=eq.${encodeURIComponent(tenantId)}&select=business_description&limit=1`,
      "GET"
    );
    const raw = rows?.[0]?.business_description;
    const parsed = typeof raw === "string" && raw.trim().startsWith("{")
      ? JSON.parse(raw)
      : (raw && typeof raw === "object" ? raw : null);
    const map = parsed?.channelResetAt;
    if (map && typeof map === "object") {
      const val = (map as Record<string, unknown>)[instanceName];
      if (typeof val === "string" && !Number.isNaN(Date.parse(val))) return val;
    }
  } catch {}
  return null;
}

export type Channel = { id: string; tenant_id: string; status: string; instance_name?: string };
type TenantRow = { id: string; name: string; status: string };
type RecordId = { id: string };
type RequestMethod = "GET" | "POST" | "PATCH";

export function tenantInstanceSlug(tenantName: string): string {
  const slug = tenantName.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 24);
  return slug.startsWith("novaesweb") ? "novaesweb-ia-teste" : `loja_${slug}`;
}

function isIngestEnabled(instance?: string): boolean {
  if (instance === "crmtest") return false;
  if (process.env.CRM_SUPABASE_INGEST_ENABLED === "false") return false;
  const url = process.env.CRM_SUPABASE_URL?.trim() ?? "";
  const key = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  return /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) && key.length >= 30;
}

function settings() {
  const url = process.env.CRM_SUPABASE_URL?.trim() ?? "";
  const key = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || key.length < 30)
    throw new Error("crm_supabase_ingest_not_configured");
  return { url: url.replace(/\/$/, ""), key };
}

async function db<T>(table: string, query: string, method: RequestMethod, payload?: unknown): Promise<T> {
  const { url, key } = settings();
  const response = await fetch(url + "/rest/v1/" + table + query, {
    method, cache: "no-store", signal: AbortSignal.timeout(8000),
    headers: {
      apikey: key, Authorization: "Bearer " + key,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(method === "POST"
        ? { Prefer: query.includes("on_conflict=") ? "return=representation,resolution=merge-duplicates" : "return=representation" }
        : method === "PATCH" ? { Prefer: "return=minimal" } : {})
    },
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {})
  });
  if (!response.ok) {
    const errorText = await response.text();
    console.error(`[supabase-db-error] ${table} ${method} failed:`, response.status, errorText);
    throw new Error("crm_supabase_ingest_failed");
  }
  if (method === "PATCH") return undefined as T;
  return await response.json() as T;
}

export async function resolveChannelForInstance(instanceName: string): Promise<Channel | null> {
  const normalizedInstance = instanceName.trim().toLowerCase();
  const baseInstance = normalizedInstance.replace(/_[2345]$/, "");

  let channels = await db<Channel[]>(
    "crm_channels",
    "?select=id,tenant_id,status,instance_name&instance_name=eq." + encodeURIComponent(normalizedInstance) + "&limit=1",
    "GET"
  );

  if (channels.length > 0) {
    return channels[0];
  }

  // Try matching tenant by expected instance slug (supporting slots _2.._5)
  const allTenants = await db<TenantRow[]>(
    "crm_tenants",
    "?select=id,name,status&order=created_at.desc",
    "GET"
  );
  if (!allTenants.length) return null;

  let matchedTenant = allTenants.find(
    t => tenantInstanceSlug(t.name) === normalizedInstance || tenantInstanceSlug(t.name) === baseInstance
  );
  if (!matchedTenant && baseInstance.startsWith("loja_") && baseInstance.length >= 18) {
    const prefix = baseInstance.slice(0, 18);
    const prefixMatches = allTenants.filter(t => tenantInstanceSlug(t.name).startsWith(prefix));
    if (prefixMatches.length === 1) matchedTenant = prefixMatches[0];
  }
  if (!matchedTenant && (baseInstance === "novaesweb-ia-teste" || allTenants.length === 1)) {
    matchedTenant = baseInstance === "novaesweb-ia-teste"
      ? allTenants.find(t => t.name.toLowerCase().includes("novaesweb"))
      : allTenants[0];
  }

  if (!matchedTenant) return null;

  await db<Channel[]>("crm_channels", "", "POST", {
    tenant_id: matchedTenant.id,
    provider: "evolution",
    instance_name: normalizedInstance,
    status: "connected"
  });

  channels = await db<Channel[]>(
    "crm_channels",
    "?select=id,tenant_id,status,instance_name&instance_name=eq." + encodeURIComponent(normalizedInstance) + "&limit=1",
    "GET"
  );
  return channels[0] ?? null;
}

export async function persistIncomingInSupabase(incoming: Incoming): Promise<"off" | "created" | "duplicate"> {
  if (!isIngestEnabled(incoming.instance)) return "off";

  try {
    // 1. Find or auto-link channel for this establishment's instance
    const channel = await resolveChannelForInstance(incoming.instance);
    if (!channel) return "off";
    const t = channel.tenant_id;

    // Ensure channel is marked connected when receiving real messages, UNLESS paused by downgrade
    if (channel.status !== "connected" && channel.status !== "paused") {
      await db("crm_channels", "?id=eq." + channel.id, "PATCH", { status: "connected" }).catch(() => {});
    }

    // 2. Find or create contact (supporting BR 9th-digit variants so contacts never duplicate)
    const contactQuery = "?select=id,display_name&tenant_id=eq." + t + "&" + buildPhoneFilter(incoming.number) + "&limit=1";
    let contacts = await db<Array<{ id: string; display_name: string | null }>>("crm_contacts", contactQuery, "GET");
    if (!contacts.length) {
      await db<RecordId[]>("crm_contacts", "?on_conflict=tenant_id,phone", "POST", {
        tenant_id: t, phone: incoming.number, display_name: incoming.pushName || incoming.number
      });
      contacts = await db<Array<{ id: string; display_name: string | null }>>("crm_contacts", contactQuery, "GET");
    } else if (incoming.pushName && (!contacts[0].display_name || contacts[0].display_name === incoming.number)) {
      await db("crm_contacts", "?id=eq." + contacts[0].id, "PATCH", {
        display_name: incoming.pushName,
        updated_at: new Date().toISOString()
      }).catch(() => {});
    }
    if (!contacts.length) return "off";
    const contact = contacts[0];

    // Check if this contact's WhatsApp number is explicitly locked in human-only mode
    let isContactHumanLocked = false;
    try {
      const r = await ensureRedisReady();
      if (r) {
        isContactHumanLocked = (await r.exists(`crm:human_lock:${t}:${contact.id}`)) === 1;
      }
    } catch {}

    // 3. Find or create conversation (scoped to tenant_id + contact_id + channel_id so each WhatsApp channel is separated)
    const conversationQuery = "?select=id,mode,status,assigned_to&tenant_id=eq." + t +
      "&contact_id=eq." + contact.id + "&channel_id=eq." + channel.id + "&limit=1";
    let threads = await db<Array<{ id: string; mode: string; status: string; assigned_to: string | null }>>("crm_conversations", conversationQuery, "GET");
    if (!threads.length) {
      await db<RecordId[]>("crm_conversations", "?on_conflict=tenant_id,contact_id,channel_id", "POST", {
        tenant_id: t, contact_id: contact.id, channel_id: channel.id,
        mode: isContactHumanLocked ? "human" : "ai",
        status: "open",
        last_message_at: new Date().toISOString()
      });
      threads = await db<Array<{ id: string; mode: string; status: string; assigned_to: string | null }>>("crm_conversations", conversationQuery, "GET");
    }
    if (!threads.length) return "off";
    const conversation = threads[0];

    // 4. Save incoming message (idempotent by external_id)
    const existing = await db<RecordId[]>("crm_messages",
      "?select=id&conversation_id=eq." + conversation.id + "&external_id=eq." + encodeURIComponent(incoming.id) + "&limit=1", "GET");
    if (existing.length > 0) {
      return "duplicate";
    }

    await db<RecordId[]>("crm_messages", "", "POST", {
      tenant_id: t,
      conversation_id: conversation.id,
      external_id: incoming.id,
      direction: "inbound",
      sender_type: "customer",
      body: incoming.text,
      delivery_status: "received"
    });

    const patchPayload: Record<string, unknown> = {
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    const wasClosed = conversation.status === "resolved" || conversation.status === "closed";
    if (isContactHumanLocked || conversation.mode === "human") {
      // Never re-enable AI when contact is locked to human mode
      patchPayload.mode = "human";
      if (wasClosed || (conversation.assigned_to && conversation.status === "pending")) {
        patchPayload.status = "open";
      }
    } else if (wasClosed) {
      patchPayload.status = "open";
      patchPayload.mode = "ai";
      patchPayload.assigned_to = null;
      try {
        const redisUrl = process.env.CRM_REDIS_URL;
        if (redisUrl) {
          const { default: Redis } = await import("ioredis");
          const r = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 800 });
          try {
            await r.connect();
            await r.set(`crm:reopened_after_closed:${t}:${incoming.number}`, "1", "EX", 180);
          } finally {
            r.disconnect();
          }
        }
      } catch {}
    }
    await db("crm_conversations", "?id=eq." + conversation.id, "PATCH", patchPayload);

    return "created";
  } catch (e) {
    console.error("[supabase-ingest] Error:", e);
    return "off";
  }
}

export async function persistOutboundInSupabase(instance: string, phone: string, text: string, externalId?: string): Promise<void> {
  if (externalId) {
    try {
      const { markOutboundEcho } = await import("./chat-sync");
      await markOutboundEcho(externalId);
    } catch {}
  }
  if (!isIngestEnabled(instance)) return;
  try {
    const channel = await resolveChannelForInstance(instance);
    if (!channel) return;
    const t = channel.tenant_id;

    const contacts = await db<RecordId[]>("crm_contacts",
      "?select=id&tenant_id=eq." + t + "&" + buildPhoneFilter(phone) + "&limit=1", "GET");
    if (!contacts.length) return;
    const contact = contacts[0];

    const threads = await db<RecordId[]>("crm_conversations",
      "?select=id&tenant_id=eq." + t + "&contact_id=eq." + contact.id + "&channel_id=eq." + channel.id + "&limit=1", "GET");
    if (!threads.length) return;
    const conversation = threads[0];

    await db<RecordId[]>("crm_messages", "", "POST", {
      tenant_id: t,
      conversation_id: conversation.id,
      direction: "outbound",
      sender_type: "agent",
      body: text,
      delivery_status: "sent",
      external_id: externalId || null
    });

    await db("crm_conversations", "?id=eq." + conversation.id, "PATCH", {
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });
  } catch (e) {
    console.error("[supabase-ingest-outbound] Error:", e);
  }
}

export type ConversationContext = {
  conversationId?: string;
  channelStatus?: string;
  mode: "ai" | "human";
  status?: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  isFirstInteraction: boolean;
  isReturningAfterClosed?: boolean;
};

// O limite e quantas mensagens o banco traz. Antes eram 10 e o ai.ts cortava
// para 6 — mas o corte acontecia DEPOIS de baixar e montar tudo, e o "resumo"
// das antigas tambem entrava. Trazer so o que sera usado deixa o prompt menor
// e evita uma ida inutil a mais de dados.
export async function fetchConversationContext(instance: string, phone: string, limit = 6): Promise<ConversationContext> {
  const fallback: ConversationContext = { mode: "ai", history: [], isFirstInteraction: true, isReturningAfterClosed: false };
  if (!isIngestEnabled(instance)) return fallback;

  try {
    const channel = await resolveChannelForInstance(instance);
    if (!channel) return fallback;
    const t = channel.tenant_id;

    const contacts = await db<RecordId[]>("crm_contacts",
      "?select=id&tenant_id=eq." + t + "&" + buildPhoneFilter(phone) + "&limit=1", "GET");
    if (!contacts.length) return { ...fallback, channelStatus: channel.status };
    const contact = contacts[0];

    const threads = await db<Array<{ id: string; mode: string; status?: string }>>("crm_conversations",
      "?select=id,mode,status&tenant_id=eq." + t + "&contact_id=eq." + contact.id + "&channel_id=eq." + channel.id + "&limit=1", "GET");
    if (!threads.length) return { ...fallback, channelStatus: channel.status };
    const conversation = threads[0];
    // Atendimento encerrado (resolved/closed) NAO e atendimento humano: quando o
    // cliente volta a escrever, a IA responde de novo, como um novo ciclo.
    // Antes, 'resolved' era tratado como 'human' e a IA ficava muda para sempre
    // depois do auto-close — o cliente escrevia e ninguem respondia.
    const status = conversation.status || "open";
    const isClosed = status === "resolved" || status === "closed";
    const isAiPaused = conversation.mode !== "ai" || status === "pending";
    const mode: "ai" | "human" = isClosed ? "ai" : (isAiPaused ? "human" : "ai");

    const resetIso = await getChannelResetIso(t, channel.instance_name || instance);
    const resetFilter = resetIso ? `&created_at=gt.${encodeURIComponent(resetIso)}` : "";
    type DbMsg = { direction: string; sender_type: string; body: string; created_at: string };
    const rawMsgs = await db<DbMsg[]>("crm_messages",
      "?conversation_id=eq." + conversation.id + resetFilter + "&select=direction,sender_type,body,created_at&order=created_at.desc&limit=" + limit, "GET");

    let isReturningAfterClosed = false;

    // Check Redis reopened flag
    try {
      const redisUrl = process.env.CRM_REDIS_URL;
      if (redisUrl) {
        const { default: Redis } = await import("ioredis");
        const r = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 800 });
        try {
          await r.connect();
          const flagged = await r.get(`crm:reopened_after_closed:${t}:${phone}`);
          if (flagged) {
            isReturningAfterClosed = true;
            await r.del(`crm:reopened_after_closed:${t}:${phone}`);
          }
        } finally {
          r.disconnect();
        }
      }
    } catch {}

    if (isClosed) {
      isReturningAfterClosed = true;
    }

    if (!isReturningAfterClosed && rawMsgs && rawMsgs.length >= 2) {
      // Verifica apenas a ultima resposta da loja/IA: mensagens antigas de
      // encerramento nao devem manter o modo "retorno" preso para o resto do chat.
      const lastOutbound = rawMsgs.slice(1).find(m => m.direction === "outbound" || m.sender_type === "agent" || m.sender_type === "human");
      if (lastOutbound && lastOutbound.body) {
        const bodyLower = lastOutbound.body.toLowerCase();
        if (
          bodyLower.includes("finalizando este atendimento") ||
          bodyLower.includes("como não tivemos mais retorno") ||
          bodyLower.includes("atendimento finalizado") ||
          bodyLower.includes("atendimento encerrado")
        ) {
          isReturningAfterClosed = true;
        }
      }
    }

    if (!rawMsgs || rawMsgs.length === 0) {
      return { conversationId: conversation.id, channelStatus: channel.status, mode, status, history: [], isFirstInteraction: true, isReturningAfterClosed };
    }

    const history = rawMsgs.reverse().map(m => ({
      role: (m.direction === "outbound" || m.sender_type === "agent" || m.sender_type === "human" ? "assistant" : "user") as "user" | "assistant",
      content: m.body || ""
    }));

    return {
      conversationId: conversation.id,
      channelStatus: channel.status,
      mode,
      status,
      history,
      isFirstInteraction: history.length <= 1,
      isReturningAfterClosed
    };
  } catch (err) {
    console.error("[supabase-fetch-context] Error:", err);
    return fallback;
  }
}

const UUID_OP_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchTenantRoutableOperators(instance: string): Promise<RoutableOperator[]> {
  if (!isIngestEnabled(instance)) return [];
  try {
    const channel = await resolveChannelForInstance(instance);
    if (!channel) return [];
    const t = channel.tenant_id;

    const [settingsRows, memberships] = await Promise.all([
      db<Array<{ business_description?: string | null }>>(
        "crm_tenant_settings",
        `?select=business_description&tenant_id=eq.${t}&limit=1`,
        "GET"
      ).catch(() => []),
      db<Array<{ user_id: string; role: string }>>(
        "crm_tenant_memberships",
        `?select=user_id,role&tenant_id=eq.${t}&is_active=eq.true`,
        "GET"
      ).catch(() => []),
    ]);

    const rawDesc = settingsRows[0]?.business_description;
    let storedOps: Array<Record<string, unknown>> = [];
    if (rawDesc && rawDesc.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(rawDesc) as { teamOperators?: unknown };
        if (Array.isArray(parsed.teamOperators)) {
          storedOps = parsed.teamOperators as Array<Record<string, unknown>>;
        }
      } catch {}
    }

    const activeIds = new Set(memberships.map((m) => m.user_id));
    const roleMap = new Map(memberships.map((m) => [m.user_id, m.role]));

    return storedOps
      .filter((op) => typeof op.id === "string" && activeIds.has(op.id) && op.status !== "revoked")
      .map((op) => ({
        id: String(op.id),
        name: typeof op.name === "string" && op.name.trim() ? op.name.trim() : "Operador",
        role: roleMap.get(String(op.id)) || (typeof op.role === "string" ? op.role : "agent"),
        status: "active",
        department: typeof op.department === "string" ? op.department : "geral",
        departmentLabel: typeof op.departmentLabel === "string" ? op.departmentLabel : undefined,
      }));
  } catch {
    return [];
  }
}

export async function handoffToHuman(
  instance: string,
  phone: string,
  _isUrgent = false,
  reason = "Solicitação de atendimento humano",
  assignedToOverride?: string | null
): Promise<string | null> {
  // Retain the positional flag for callers; escalation currently uses the reason only.
  void _isUrgent;
  if (!isIngestEnabled(instance)) return null;
  try {
    const channel = await resolveChannelForInstance(instance);
    if (!channel) return null;
    const t = channel.tenant_id;

    const contacts = await db<RecordId[]>("crm_contacts",
      "?select=id&tenant_id=eq." + t + "&" + buildPhoneFilter(phone) + "&limit=1", "GET");
    if (!contacts.length) return null;
    const contact = contacts[0];

    const threads = await db<RecordId[]>("crm_conversations",
      "?select=id&tenant_id=eq." + t + "&contact_id=eq." + contact.id + "&channel_id=eq." + channel.id + "&limit=1", "GET");
    if (!threads.length) return null;
    const conv = threads[0];

    let resolvedAssignedTo: string | null =
      assignedToOverride && UUID_OP_RE.test(assignedToOverride) ? assignedToOverride : null;
    let finalReason = reason;

    if (!resolvedAssignedTo) {
      try {
        const ops = await fetchTenantRoutableOperators(instance);
        if (ops.length > 0) {
          const routed = resolveDepartmentForRouting({
            text: reason,
            operators: ops,
            forceHandoff: true,
          });
          if (routed.matched && routed.operatorId && UUID_OP_RE.test(routed.operatorId)) {
            resolvedAssignedTo = routed.operatorId;
            if (routed.handoffReason && !finalReason.includes(routed.operatorName || "")) {
              finalReason = `${routed.handoffReason} · ${reason}`;
            }
          }
        }
      } catch {}
    }

    await db("crm_conversations", "?id=eq." + conv.id, "PATCH", {
      mode: "human",
      status: "pending",
      assigned_to: resolvedAssignedTo,
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });

    await db("crm_handoffs", "", "POST", {
      tenant_id: t,
      conversation_id: conv.id,
      requested_by: "customer",
      status: "pending",
      reason: finalReason.slice(0, 500)
    });

    return conv.id;
  } catch (err) {
    console.error("[supabase-handoff] Error:", err);
    return null;
  }
}
