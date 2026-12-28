import { NextRequest } from "next/server";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { verifyMasterRequest } from "@/lib/crm/master-auth";
import { getEffectiveTenantPlan, getSupabaseConfig } from "@/lib/crm/plans";
import { normalizePhone } from "@/lib/crm/recovery-store";
import {
  createAndStartCampaign,
  getTodaySentCount,
  isBrazilBusinessHours,
  isPhoneOptedOut,
  listConnectedMasterInstances,
  loadBroadcastState,
  parseManualPhoneList,
  removeOptOutPhone,
  renderBroadcastMessage,
  sendSingleBroadcastMessage,
  updateCampaignControl,
} from "@/lib/crm/whatsapp-broadcast";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface MasterAudienceClient {
  tenantId: string;
  storeName: string;
  ownerName: string;
  phone: string;
  planId: string;
  planName: string;
  segment: "trial" | "active" | "suspended";
  optedOut: boolean;
}

async function fetchMasterAudienceClients(optOutState: Awaited<ReturnType<typeof loadBroadcastState>>): Promise<MasterAudienceClient[]> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return [];

  try {
    const [tenantsRes, settingsRes] = await Promise.all([
      fetch(`${url}/rest/v1/crm_tenants?select=id,name,slug,status&order=created_at.desc&limit=200`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      }),
      fetch(`${url}/rest/v1/crm_tenant_settings?select=tenant_id,business_description,config&limit=200`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      }),
    ]);

    if (!tenantsRes.ok || !settingsRes.ok) return [];
    const tenants = (await tenantsRes.json()) as Array<{
      id: string;
      name: string;
      slug?: string;
      status?: string;
    }>;
    const settingsRows = (await settingsRes.json()) as Array<{
      tenant_id: string;
      business_description?: string | null;
      config?: Record<string, unknown> | null;
    }>;
    const settingsByTenant = new Map(settingsRows.map((s) => [s.tenant_id, s]));

    const clients: MasterAudienceClient[] = [];

    for (const t of tenants) {
      if (t.status === "deleted") continue;
      const configuredMasterId = process.env.CRM_MASTER_OWN_TENANT_ID?.trim();
      if (
        (configuredMasterId && t.id === configuredMasterId) ||
        t.name.trim().toLowerCase() === "novaesweb" ||
        (t.slug || "").trim().toLowerCase() === "novaesweb"
      ) {
        continue;
      }

      const sRow = settingsByTenant.get(t.id);
      const rawDesc = sRow?.business_description || "";
      let parsedDesc: Record<string, unknown> = {};
      if (rawDesc && rawDesc.trim().startsWith("{")) {
        try {
          parsedDesc = JSON.parse(rawDesc) as Record<string, unknown>;
        } catch {}
      }

      const businessDetails = (parsedDesc.businessDetails as Record<string, unknown> | undefined) || {};
      const config = (sRow?.config as Record<string, unknown> | undefined) || {};
      const rawPhone =
        String(
          businessDetails.businessWhatsapp ||
            businessDetails.whatsapp ||
            (config.businessWhatsapp as string | undefined) ||
            (config.recoveryPhone as string | undefined) ||
            ""
        ).trim();
      const phone = normalizePhone(rawPhone);
      if (!phone || phone.length < 12) continue;

      const ownerName =
        String(
          businessDetails.ownerName ||
            businessDetails.contactName ||
            businessDetails.responsibleName ||
            t.name ||
            "Cliente"
        ).trim();

      let planId = "crm-trial";
      let planName = "Grátis 7 dias";
      let segment: "trial" | "active" | "suspended" = "active";

      try {
        const eff = await getEffectiveTenantPlan(t.id, rawDesc || undefined);
        planId = eff.planId;
        planName = eff.planName;
        if (eff.isSuspended) {
          segment = "suspended";
        } else if (eff.isTrial) {
          segment = "trial";
        } else {
          segment = "active";
        }
      } catch {
        const rawPlan = (parsedDesc.plan as Record<string, unknown> | undefined) || {};
        if (rawPlan.isTrial || rawPlan.planId === "crm-trial") segment = "trial";
        if (typeof rawPlan.name === "string" && rawPlan.name) planName = rawPlan.name;
      }

      clients.push({
        tenantId: t.id,
        storeName: t.name,
        ownerName,
        phone,
        planId,
        planName,
        segment,
        optedOut: isPhoneOptedOut(optOutState, phone),
      });
    }

    return clients;
  } catch {
    return [];
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await verifyMasterRequest(request);
    if (!auth.authorized) {
      return privateJson({ error: "unauthorized", message: "Acesso restrito ao Painel Master." }, 401);
    }

    const [state, instances] = await Promise.all([
      loadBroadcastState("master", "master"),
      listConnectedMasterInstances(),
    ]);
    const clients = await fetchMasterAudienceClients(state);

    return privateJson({
      ok: true,
      instances,
      clients,
      counts: {
        all: clients.length,
        trial: clients.filter((c) => c.segment === "trial").length,
        active: clients.filter((c) => c.segment === "active").length,
        suspended: clients.filter((c) => c.segment === "suspended").length,
      },
      todaySent: getTodaySentCount(state),
      businessHours: isBrazilBusinessHours(),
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
    const auth = await verifyMasterRequest(request);
    if (!auth.authorized) {
      return privateJson({ error: "unauthorized", message: "Acesso restrito ao Painel Master." }, 401);
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "").trim();

    if (action === "send_test") {
      const testPhone = normalizePhone(String(body.testPhone || ""));
      const messageTemplate = String(body.messageTemplate || "").trim();
      const requestedInstance = String(body.instanceName || "").trim();

      if (!testPhone || testPhone.length < 12) {
        return privateJson({ error: "invalid_phone", message: "Informe um número de WhatsApp válido com DDD para o teste." }, 400);
      }
      if (!messageTemplate || messageTemplate.length < 3) {
        return privateJson({ error: "missing_message", message: "Digite a mensagem antes de enviar o teste." }, 400);
      }

      const openInstances = await listConnectedMasterInstances();
      const chosen =
        (requestedInstance && openInstances.find((i) => i.instanceName === requestedInstance)?.instanceName) ||
        openInstances[0]?.instanceName ||
        "";

      if (!chosen) {
        return privateJson(
          {
            error: "whatsapp_instance_disconnected",
            message: "Nenhum WhatsApp do Painel Master está conectado agora. Conecte primeiro em WhatsApp do Master.",
          },
          400
        );
      }

      const rendered = renderBroadcastMessage(messageTemplate, {
        name: "Teste Master",
        company: "NovaesWeb CRM IA",
        plan: "Profissional",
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
      const title = String(body.title || "").trim();
      const messageTemplate = String(body.messageTemplate || "").trim();
      const audienceType = String(body.audienceType || "all").trim();
      const requestedInstance = String(body.instanceName || "").trim();
      const selectedTenantIds = Array.isArray(body.selectedTenantIds)
        ? body.selectedTenantIds.map((v) => String(v))
        : [];
      const manualPhones = String(body.manualPhones || "");
      const minDelaySec = Number(body.minDelaySec);
      const maxDelaySec = Number(body.maxDelaySec);

      if (!messageTemplate || messageTemplate.length < 3) {
        return privateJson({ error: "missing_message", message: "Escreva a mensagem do disparo." }, 400);
      }

      const openInstances = await listConnectedMasterInstances();
      const chosenInstance =
        (requestedInstance && openInstances.find((i) => i.instanceName === requestedInstance)?.instanceName) ||
        openInstances[0]?.instanceName ||
        "";

      if (!chosenInstance) {
        return privateJson(
          {
            error: "whatsapp_instance_disconnected",
            message: "Nenhum WhatsApp conectado no Painel Master para iniciar o disparo.",
          },
          400
        );
      }

      const state = await loadBroadcastState("master", "master");
      let recipients: Array<{ phone: string; name?: string; company?: string; plan?: string }> = [];
      let audienceLabel = "Todos os clientes";

      if (audienceType === "manual") {
        recipients = parseManualPhoneList(manualPhones);
        audienceLabel = `Lista manual (${recipients.length})`;
      } else {
        const allClients = await fetchMasterAudienceClients(state);
        const filtered =
          audienceType === "trial"
            ? allClients.filter((c) => c.segment === "trial")
            : audienceType === "active"
            ? allClients.filter((c) => c.segment === "active")
            : audienceType === "suspended"
            ? allClients.filter((c) => c.segment === "suspended")
            : audienceType === "selected"
            ? allClients.filter((c) => selectedTenantIds.includes(c.tenantId))
            : allClients;

        audienceLabel =
          audienceType === "trial"
            ? "Clientes em Teste 7 dias"
            : audienceType === "active"
            ? "Clientes Pagantes / Ativos"
            : audienceType === "suspended"
            ? "Clientes Vencidos / Pausados"
            : audienceType === "selected"
            ? `Seleção manual (${filtered.length})`
            : "Todos os clientes cadastrados";

        recipients = filtered.map((c) => ({
          phone: c.phone,
          name: c.ownerName,
          company: c.storeName,
          plan: c.planName,
        }));
      }

      try {
        const { campaign, skippedOptOut } = await createAndStartCampaign({
          scope: "master",
          ownerId: "master",
          title: title || `Disparo Master — ${audienceLabel}`,
          messageTemplate,
          audienceLabel,
          instanceName: chosenInstance,
          recipients,
          minDelaySec,
          maxDelaySec,
          dailyLimit: null, // Master sem teto rígido, apenas intervalos seguros
          riskAcceptedAt: new Date().toISOString(),
          riskAcceptedBy: "master",
        });

        return privateJson({
          ok: true,
          campaign,
          skippedOptOut,
          message: `Disparo iniciado para ${campaign.totalCount - skippedOptOut} contato(s) com intervalos de segurança!`,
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
          scope: "master",
          ownerId: "master",
          campaignId,
          control: action,
          dailyLimit: null,
        });
        return privateJson({ ok: true, campaign });
      } catch (err) {
        return privateJson(
          { error: "campaign_control_failed", message: err instanceof Error ? err.message : "Falha ao atualizar campanha." },
          400
        );
      }
    }

    if (action === "remove_optout") {
      const phone = String(body.phone || "");
      await removeOptOutPhone("master", "master", phone);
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
