import { NextRequest } from "next/server";
import {
  authorizeCrmTenant,
  crmServiceConfig,
  TENANT_UUID,
} from "@/lib/crm/tenant-access";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { requireTenantFeature } from "@/lib/crm/plans";
import { getBroadcastDailyLimitForPlan } from "@/lib/crm/commercial-catalog";
import { normalizePhone } from "@/lib/crm/recovery-store";
import { normalizeFunnelStage, SALES_FUNNEL_STAGES, type StoredFunnelDeal } from "@/lib/crm/sales-funnel";
import {
  addOptOutPhone,
  createAndStartCampaign,
  getTodaySentCount,
  isBrazilBusinessHours,
  isPhoneOptedOut,
  listConnectedTenantInstances,
  loadBroadcastState,
  parseManualPhoneList,
  removeOptOutPhone,
  renderBroadcastMessage,
  sendSingleBroadcastMessage,
  updateCampaignControl,
} from "@/lib/crm/whatsapp-broadcast";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface TenantBroadcastContact {
  id: string;
  name: string;
  phone: string;
  funnelStage: string;
  optedOut: boolean;
}

async function serviceFetch<T>(path: string): Promise<T> {
  const { url, key } = crmServiceConfig();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`broadcast_query_failed_${res.status}`);
  return (await res.json()) as T;
}

async function fetchTenantContactsForBroadcast(
  tenantId: string,
  state: Awaited<ReturnType<typeof loadBroadcastState>>
): Promise<{ storeName: string; contacts: TenantBroadcastContact[] }> {
  try {
    const [tenantRows, settingsRows, contactsRows, convRows] = await Promise.all([
      serviceFetch<Array<{ name?: string }>>(`crm_tenants?select=name&id=eq.${tenantId}&limit=1`).catch(() => []),
      serviceFetch<Array<{ business_description?: string | null }>>(
        `crm_tenant_settings?select=business_description&tenant_id=eq.${tenantId}&limit=1`
      ).catch(() => []),
      serviceFetch<Array<{ id: string; phone: string; display_name: string | null }>>(
        `crm_contacts?select=id,phone,display_name,created_at&tenant_id=eq.${tenantId}&order=created_at.desc&limit=400`
      ).catch(() => []),
      serviceFetch<Array<{ id: string; contact_id: string }>>(
        `crm_conversations?select=id,contact_id&tenant_id=eq.${tenantId}&order=last_message_at.desc.nullslast&limit=400`
      ).catch(() => []),
    ]);

    const storeName = tenantRows[0]?.name || "Sua Loja";
    let config: Record<string, unknown> = {};
    const rawDesc = settingsRows[0]?.business_description || "";
    if (rawDesc.trim().startsWith("{")) {
      try {
        config = JSON.parse(rawDesc) as Record<string, unknown>;
      } catch {}
    }
    const salesFunnelRaw = (config.salesFunnel as { deals?: Record<string, StoredFunnelDeal> } | undefined)?.deals || {};

    const convByContact = new Map<string, string>();
    for (const c of convRows) {
      if (c.contact_id && !convByContact.has(c.contact_id)) {
        convByContact.set(c.contact_id, c.id);
      }
    }

    const seenPhones = new Set<string>();
    const contacts: TenantBroadcastContact[] = [];

    for (const ct of contactsRows) {
      const phone = normalizePhone(ct.phone || "");
      if (!phone || phone.length < 12 || seenPhones.has(phone)) continue;
      seenPhones.add(phone);

      const convId = convByContact.get(ct.id);
      const savedDeal = (convId && salesFunnelRaw[convId]) || salesFunnelRaw[ct.id];
      const funnelStage = savedDeal?.stage ? normalizeFunnelStage(savedDeal.stage) : "novo_lead";

      contacts.push({
        id: ct.id,
        name: ct.display_name?.trim() || "Cliente",
        phone,
        funnelStage,
        optedOut: isPhoneOptedOut(state, phone),
      });
    }

    return { storeName, contacts };
  } catch {
    return { storeName: "Sua Loja", contacts: [] };
  }
}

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

    const isMasterAdmin = Boolean(auth.isMaster);
    const gate = await requireTenantFeature(tenantId, "whatsapp_broadcast");
    const effectivePlan = gate.effectivePlan;
    const dailyLimit: number | null = isMasterAdmin
      ? null
      : getBroadcastDailyLimitForPlan(effectivePlan.planId, effectivePlan.isTrial);

    if (!isMasterAdmin && (!gate.allowed || (dailyLimit !== null && dailyLimit <= 0))) {
      return privateJson({
        ok: true,
        locked: true,
        featureState: {
          id: "whatsapp_broadcast",
          name: "Disparos no WhatsApp",
          minPlanId: "crm-professional",
          minPlanName: "Profissional",
          state: effectivePlan.isSuspended ? "suspended" : "locked_by_plan",
          reason: effectivePlan.isTrial
            ? "Por segurança contra spam, os Disparos no WhatsApp ficam bloqueados no Teste Grátis de 7 dias e são liberados a partir do plano Profissional (R$ 139,90/mês)."
            : gate.message || "Disponível a partir do plano Profissional (R$ 139,90/mês).",
        },
        planId: effectivePlan.planId,
        planName: effectivePlan.planName,
        isTrial: effectivePlan.isTrial,
        dailyLimit: 0,
        todaySent: 0,
        remainingToday: 0,
        businessHours: isBrazilBusinessHours(),
        instances: [],
        contacts: [],
        funnelStages: SALES_FUNNEL_STAGES,
        optOutPhones: [],
        campaigns: [],
      });
    }

    const [state, instances] = await Promise.all([
      loadBroadcastState("tenant", tenantId),
      listConnectedTenantInstances(tenantId),
    ]);
    const { storeName, contacts } = await fetchTenantContactsForBroadcast(tenantId, state);
    const todaySent = getTodaySentCount(state);

    return privateJson({
      ok: true,
      locked: false,
      storeName,
      planId: effectivePlan.planId,
      planName: effectivePlan.planName,
      isTrial: effectivePlan.isTrial,
      dailyLimit,
      todaySent,
      remainingToday: dailyLimit === null ? null : Math.max(0, dailyLimit - todaySent),
      businessHours: isBrazilBusinessHours(),
      instances,
      contacts,
      funnelStages: SALES_FUNNEL_STAGES,
      optOutPhones: state.optOutPhones,
      campaigns: state.campaigns,
    });
  } catch (err) {
    return privateJson(
      { error: "internal_error", message: err instanceof Error ? err.message : "Erro ao carregar disparos." },
      500
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }

  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const tenantId = String(body.tenantId || "").trim();
    if (!TENANT_UUID.test(tenantId)) {
      return privateJson({ error: "invalid_tenant" }, 400);
    }

    const auth = await authorizeCrmTenant(request, tenantId, ["owner", "admin", "agent"]);
    if (!auth) {
      return privateJson({ error: "unauthorized" }, 401);
    }

    const isMasterAdmin = Boolean(auth.isMaster);
    const gate = await requireTenantFeature(tenantId, "whatsapp_broadcast");
    const effectivePlan = gate.effectivePlan;
    const dailyLimit: number | null = isMasterAdmin
      ? null
      : getBroadcastDailyLimitForPlan(effectivePlan.planId, effectivePlan.isTrial);

    if (!isMasterAdmin && (!gate.allowed || (dailyLimit !== null && dailyLimit <= 0))) {
      return privateJson(
        {
          error: "PLAN_FEATURE_LOCKED",
          message: effectivePlan.isTrial
            ? "Disparos no WhatsApp não estão disponíveis no Teste Grátis de 7 dias. Ative o plano Profissional (R$ 139,90/mês) ou Empresarial para liberar."
            : "Recurso exclusivo a partir do plano Profissional (R$ 139,90/mês). Faça upgrade para liberar Disparos no WhatsApp.",
        },
        403
      );
    }

    const action = String(body.action || "").trim();

    if (action === "send_test") {
      const testPhone = normalizePhone(String(body.testPhone || ""));
      const messageTemplate = String(body.messageTemplate || "").trim();
      const requestedInstance = String(body.instanceName || "").trim();

      if (!testPhone || testPhone.length < 12) {
        return privateJson({ error: "invalid_phone", message: "Informe um número de WhatsApp válido com DDD para testar." }, 400);
      }
      if (!messageTemplate || messageTemplate.length < 3) {
        return privateJson({ error: "missing_message", message: "Digite a mensagem antes de enviar o teste." }, 400);
      }

      const tenantInstances = await listConnectedTenantInstances(tenantId);
      const openInstances = tenantInstances.filter((i) => i.connected);
      const chosen =
        (requestedInstance && openInstances.find((i) => i.instanceName === requestedInstance)?.instanceName) ||
        openInstances[0]?.instanceName ||
        "";

      if (!chosen) {
        return privateJson(
          {
            error: "whatsapp_instance_disconnected",
            message: "Conecte pelo menos um WhatsApp da sua loja antes de enviar um teste.",
          },
          400
        );
      }

      const rendered = renderBroadcastMessage(messageTemplate, {
        name: "Teste",
        company: "Sua Loja",
        plan: effectivePlan.planName,
      });

      const res = await sendSingleBroadcastMessage({
        instanceName: chosen,
        phone: testPhone,
        text: rendered,
      });

      if (!res.ok) {
        return privateJson({ error: "test_send_failed", message: res.error || "Não foi possível enviar o teste." }, 502);
      }

      return privateJson({
        ok: true,
        sentTo: testPhone,
        instanceUsed: res.instanceUsed || chosen,
        message: `Mensagem de teste enviada com sucesso para +${testPhone}!`,
      });
    }

    if (action === "start_campaign") {
      const riskAccepted = isMasterAdmin || body.riskAccepted === true;
      if (!riskAccepted) {
        return privateJson(
          {
            error: "risk_acceptance_required",
            message:
              "Antes de iniciar o disparo, marque a caixa de ciência sobre o risco de bloqueio do WhatsApp e responsabilidade pela lista.",
          },
          400
        );
      }

      const title = String(body.title || "").trim();
      const messageTemplate = String(body.messageTemplate || "").trim();
      const audienceType = String(body.audienceType || "all").trim();
      const funnelStage = String(body.funnelStage || "").trim();
      const requestedInstance = String(body.instanceName || "").trim();
      const selectedContactIds = Array.isArray(body.selectedContactIds)
        ? body.selectedContactIds.map((v) => String(v))
        : [];
      const manualPhones = String(body.manualPhones || "");
      const minDelaySec = Number(body.minDelaySec);
      const maxDelaySec = Number(body.maxDelaySec);

      if (!messageTemplate || messageTemplate.length < 3) {
        return privateJson({ error: "missing_message", message: "Escreva a mensagem da campanha." }, 400);
      }

      const tenantInstances = await listConnectedTenantInstances(tenantId);
      const openInstances = tenantInstances.filter((i) => i.connected);
      const chosenInstance =
        (requestedInstance && openInstances.find((i) => i.instanceName === requestedInstance)?.instanceName) ||
        openInstances[0]?.instanceName ||
        "";

      if (!chosenInstance) {
        return privateJson(
          {
            error: "whatsapp_instance_disconnected",
            message: "Conecte o WhatsApp da sua loja em 'Conectar WhatsApp' antes de iniciar disparos.",
          },
          400
        );
      }

      const state = await loadBroadcastState("tenant", tenantId);
      const { storeName, contacts } = await fetchTenantContactsForBroadcast(tenantId, state);

      let recipients: Array<{ phone: string; name?: string; company?: string; plan?: string }> = [];
      let audienceLabel = "Todos os contatos da loja";

      if (audienceType === "manual") {
        recipients = parseManualPhoneList(manualPhones).map((r) => ({
          ...r,
          company: storeName,
          plan: effectivePlan.planName,
        }));
        audienceLabel = `Lista manual (${recipients.length})`;
      } else {
        const filtered =
          audienceType === "funnel_stage" && funnelStage
            ? contacts.filter((c) => c.funnelStage === funnelStage)
            : audienceType === "selected"
            ? contacts.filter((c) => selectedContactIds.includes(c.id))
            : contacts;

        const stageObj = SALES_FUNNEL_STAGES.find((s) => s.id === funnelStage);
        audienceLabel =
          audienceType === "funnel_stage" && stageObj
            ? `Funil: ${stageObj.label}`
            : audienceType === "selected"
            ? `Seleção manual (${filtered.length})`
            : "Todos os contatos da loja";

        recipients = filtered.map((c) => ({
          phone: c.phone,
          name: c.name,
          company: storeName,
          plan: effectivePlan.planName,
        }));
      }

      try {
        const { campaign, skippedOptOut } = await createAndStartCampaign({
          scope: "tenant",
          ownerId: tenantId,
          title: title || `Disparo — ${audienceLabel}`,
          messageTemplate,
          audienceLabel,
          instanceName: chosenInstance,
          recipients,
          minDelaySec,
          maxDelaySec,
          dailyLimit,
          riskAcceptedAt: new Date().toISOString(),
          riskAcceptedBy: auth.operatorEmail || auth.operatorId || undefined,
        });

        return privateJson({
          ok: true,
          campaign,
          skippedOptOut,
          message: `Disparo iniciado para ${campaign.totalCount - skippedOptOut} contato(s) com intervalos de proteção!`,
        });
      } catch (err) {
        return privateJson(
          { error: "campaign_start_failed", message: err instanceof Error ? err.message : "Não foi possível iniciar o disparo." },
          400
        );
      }
    }

    if (action === "pause" || action === "resume" || action === "cancel") {
      const campaignId = String(body.campaignId || "").trim();
      if (!campaignId) {
        return privateJson({ error: "missing_campaign_id", message: "Informe a campanha." }, 400);
      }
      try {
        const campaign = await updateCampaignControl({
          scope: "tenant",
          ownerId: tenantId,
          campaignId,
          control: action,
          dailyLimit,
        });
        return privateJson({ ok: true, campaign });
      } catch (err) {
        return privateJson(
          { error: "campaign_control_failed", message: err instanceof Error ? err.message : "Falha ao atualizar campanha." },
          400
        );
      }
    }

    if (action === "add_optout") {
      await addOptOutPhone("tenant", tenantId, String(body.phone || ""));
      return privateJson({ ok: true });
    }

    if (action === "remove_optout") {
      await removeOptOutPhone("tenant", tenantId, String(body.phone || ""));
      return privateJson({ ok: true });
    }

    return privateJson({ error: "invalid_action", message: "Ação inválida." }, 400);
  } catch (err) {
    return privateJson(
      { error: "internal_error", message: err instanceof Error ? err.message : "Erro interno nos disparos." },
      500
    );
  }
}
