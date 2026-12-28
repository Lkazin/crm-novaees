import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { verifyMasterRequest } from "@/lib/crm/master-auth";
import { getEffectiveTenantPlan, getRedis, getSupabaseConfig } from "@/lib/crm/plans";
import { resolveMasterOwnTenant } from "@/lib/crm/master-own-tenant";
import { loadTenantConfigByService } from "@/lib/crm/asaas-activation";
import { patchCrmConfig } from "@/lib/crm/tenant-access";
import { normalizePhone } from "@/lib/crm/recovery-store";
import { resolveResendConfig, sendResendEmail } from "@/lib/crm/resend-email";
import {
  buildMarketingUnsubscribeUrl,
  buildMarketingUpdateEmail,
  buildMarketingUpdateWhatsappTemplate,
  createMarketingUnsubscribeToken,
  resolvePublicSiteBaseUrl,
  sanitizeOptionalCtaUrl,
  type MarketingUpdateHistoryEntry,
} from "@/lib/crm/marketing-updates";
import {
  createAndStartCampaign,
  isPhoneOptedOut,
  listConnectedMasterInstances,
  loadBroadcastState,
} from "@/lib/crm/whatsapp-broadcast";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HISTORY_REDIS_KEY = "crm:master:marketing_updates:history";

interface OptedInClientRow {
  tenantId: string;
  storeName: string;
  ownerName: string;
  email: string;
  phone: string;
  planName: string;
  segment: "active" | "trial" | "suspended";
  marketingConsentAt: string | null;
  whatsappOptedOut: boolean;
}

async function fetchMarketingAudience(): Promise<{
  totalClients: number;
  notOptedInCount: number;
  unsubscribedCount: number;
  optedInClients: OptedInClientRow[];
}> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) {
    return { totalClients: 0, notOptedInCount: 0, unsubscribedCount: 0, optedInClients: [] };
  }

  const [tenantsRes, settingsRes, broadcastState] = await Promise.all([
    fetch(`${url}/rest/v1/crm_tenants?select=id,name,status&order=name.asc&limit=300`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    }),
    fetch(`${url}/rest/v1/crm_tenant_settings?select=tenant_id,business_description&limit=300`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    }),
    loadBroadcastState("master", "master").catch(() => null),
  ]);

  if (!tenantsRes.ok || !settingsRes.ok) {
    return { totalClients: 0, notOptedInCount: 0, unsubscribedCount: 0, optedInClients: [] };
  }

  const tenants = (await tenantsRes.json()) as Array<{ id: string; name: string; status?: string }>;
  const settingsRows = (await settingsRes.json()) as Array<{
    tenant_id: string;
    business_description?: string | null;
  }>;
  const settingsByTenant = new Map(settingsRows.map((r) => [r.tenant_id, r]));
  const configuredMasterId = process.env.CRM_MASTER_OWN_TENANT_ID?.trim();

  let totalClients = 0;
  let notOptedInCount = 0;
  let unsubscribedCount = 0;
  const optedInClients: OptedInClientRow[] = [];

  for (const t of tenants) {
    if (t.status === "deleted") continue;
    if (
      (configuredMasterId && t.id === configuredMasterId) ||
      t.name.trim().toLowerCase() === "novaesweb"
    ) {
      continue;
    }

    totalClients += 1;
    const rawDesc = settingsByTenant.get(t.id)?.business_description || "";
    let parsed: Record<string, unknown> = {};
    if (rawDesc.trim().startsWith("{")) {
      try {
        parsed = JSON.parse(rawDesc) as Record<string, unknown>;
      } catch {}
    }

    const terms = (parsed.termsAcceptance as Record<string, unknown> | undefined) || {};
    if (terms.marketingConsent !== true) {
      notOptedInCount += 1;
      if (terms.marketingUnsubscribedAt) {
        unsubscribedCount += 1;
      }
      continue;
    }

    const businessDetails = (parsed.businessDetails as Record<string, unknown> | undefined) || {};
    const email = String(
      businessDetails.ownerEmail ||
        businessDetails.email ||
        (parsed.ownerEmail as string | undefined) ||
        ""
    )
      .trim()
      .toLowerCase();
    const rawPhone = String(
      businessDetails.businessWhatsapp ||
        businessDetails.whatsapp ||
        (parsed.businessWhatsapp as string | undefined) ||
        (parsed.recoveryPhone as string | undefined) ||
        ""
    ).trim();
    const phone = normalizePhone(rawPhone);
    const ownerName =
      String(
        businessDetails.ownerName ||
          businessDetails.contactName ||
          businessDetails.responsibleName ||
          t.name ||
          "Cliente"
      ).trim() || "Cliente";

    let planName = "Grátis 7 dias";
    let segment: "active" | "trial" | "suspended" = "active";
    try {
      const eff = await getEffectiveTenantPlan(t.id, rawDesc || undefined);
      planName = eff.planName;
      if (eff.isSuspended) segment = "suspended";
      else if (eff.isTrial) segment = "trial";
      else segment = "active";
    } catch {}

    const whatsappOptedOut =
      Boolean(phone && phone.length >= 12 && broadcastState && isPhoneOptedOut(broadcastState, phone));

    optedInClients.push({
      tenantId: t.id,
      storeName: t.name,
      ownerName,
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
      phone: phone && phone.length >= 12 ? phone : "",
      planName,
      segment,
      marketingConsentAt: typeof terms.marketingConsentAt === "string" ? terms.marketingConsentAt : null,
      whatsappOptedOut,
    });
  }

  return { totalClients, notOptedInCount, unsubscribedCount, optedInClients };
}

async function resolveMasterTenantId(): Promise<string | null> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return null;
  try {
    const masterTenant = await resolveMasterOwnTenant<{ id: string }>(async (query) => {
      const res = await fetch(`${url}/rest/v1/${query}`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return [];
      return (await res.json()) as Array<{ id: string }>;
    });
    return masterTenant?.id || null;
  } catch {
    return null;
  }
}

async function loadMarketingHistory(): Promise<MarketingUpdateHistoryEntry[]> {
  try {
    const redis = getRedis();
    if (redis) {
      const cached = await redis.get(HISTORY_REDIS_KEY).catch(() => null);
      if (cached) {
        const parsed = JSON.parse(cached) as MarketingUpdateHistoryEntry[];
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {}

  try {
    const masterTenantId = await resolveMasterTenantId();
    if (masterTenantId) {
      const cfg = await loadTenantConfigByService(masterTenantId);
      const list = (cfg as Record<string, unknown>).marketingUpdatesHistory;
      if (Array.isArray(list)) return list as MarketingUpdateHistoryEntry[];
    }
  } catch {}

  return [];
}

async function saveMarketingHistory(entries: MarketingUpdateHistoryEntry[]): Promise<void> {
  const trimmed = entries.slice(0, 30);
  try {
    const redis = getRedis();
    if (redis) {
      await redis.set(HISTORY_REDIS_KEY, JSON.stringify(trimmed), "EX", 60 * 60 * 24 * 90).catch(() => {});
    }
  } catch {}

  try {
    const masterTenantId = await resolveMasterTenantId();
    if (masterTenantId) {
      await patchCrmConfig(masterTenantId, { marketingUpdatesHistory: trimmed });
    }
  } catch (err) {
    console.warn("[marketing-updates] History persist warning:", err);
  }
}

export async function GET(request: NextRequest) {
  const master = await verifyMasterRequest(request);
  if (!master.authorized) {
    return privateJson({ error: "unauthorized_admin" }, 401);
  }

  try {
    const [audience, history, instances] = await Promise.all([
      fetchMarketingAudience(),
      loadMarketingHistory(),
      listConnectedMasterInstances().catch(() => []),
    ]);

    const resendCfg = resolveResendConfig();
    const optedInWithEmail = audience.optedInClients.filter((c) => Boolean(c.email)).length;
    const optedInWithWhatsapp = audience.optedInClients.filter(
      (c) => Boolean(c.phone) && !c.whatsappOptedOut
    ).length;

    return privateJson({
      ok: true,
      resendConfigured: Boolean(resendCfg.apiKey),
      masterEmail: resendCfg.masterEmail,
      fromEmail: resendCfg.fromEmail,
      connectedWhatsappInstances: instances,
      stats: {
        totalClients: audience.totalClients,
        optedInCount: audience.optedInClients.length,
        optedInWithEmail,
        optedInWithWhatsapp,
        notOptedInCount: audience.notOptedInCount,
        unsubscribedCount: audience.unsubscribedCount,
      },
      optedInClients: audience.optedInClients,
      history,
    });
  } catch (err) {
    console.error("[marketing-updates] GET failed:", err);
    return privateJson({ error: "load_failed", message: "Erro ao carregar lista de clientes autorizados." }, 500);
  }
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }
  const master = await verifyMasterRequest(request);
  if (!master.authorized) {
    return privateJson({ error: "unauthorized_admin" }, 401);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return privateJson({ error: "json_required" }, 415);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = body.action === "preview_self" ? "preview_self" : "send";
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const headline = typeof body.headline === "string" ? body.headline.trim() : subject;
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const ctaLabel = typeof body.ctaLabel === "string" ? body.ctaLabel.trim() : "";
    const ctaUrl = sanitizeOptionalCtaUrl(typeof body.ctaUrl === "string" ? body.ctaUrl : null);

    if (!subject || subject.length < 3) {
      return privateJson({ error: "invalid_subject", message: "Informe um assunto para a novidade." }, 400);
    }
    if (!message || message.length < 10) {
      return privateJson({ error: "invalid_message", message: "Escreva o conteúdo da novidade (mínimo 10 caracteres)." }, 400);
    }

    const resendCfg = resolveResendConfig();
    const publicBaseUrl = resolvePublicSiteBaseUrl();

    if (action === "preview_self") {
      if (!resendCfg.apiKey) {
        return privateJson({ error: "resend_not_configured", message: "Resend não está configurado no servidor." }, 503);
      }
      const sampleUnsubUrl = `${publicBaseUrl}/descadastrar?token=preview`;
      const emailDoc = buildMarketingUpdateEmail({
        ownerName: "Camila (Prévia Master)",
        storeName: "NovaesWeb Demonstração",
        subject: `[PRÉVIA] ${subject}`,
        headline: headline || subject,
        message,
        ctaLabel: ctaLabel || undefined,
        ctaUrl,
        unsubscribeUrl: sampleUnsubUrl,
      });

      const sendRes = await sendResendEmail({
        to: resendCfg.masterEmail,
        subject: emailDoc.subject,
        html: emailDoc.html,
        text: emailDoc.text,
      });
      if (!sendRes.ok) {
        return privateJson(
          { error: "preview_send_failed", message: `Falha ao enviar prévia no Resend: ${sendRes.error || "erro"}` },
          502
        );
      }
      return privateJson({
        ok: true,
        message: `Prévia enviada com sucesso para ${resendCfg.masterEmail}! Abra sua caixa de entrada para conferir antes de disparar aos clientes.`,
      });
    }

    const channelsRaw = (body.channels && typeof body.channels === "object"
      ? (body.channels as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    const sendEmailChannel = channelsRaw.email !== false;
    const sendWhatsappChannel = channelsRaw.whatsapp === true;
    const segment: "all" | "active" | "trial" =
      body.segment === "active" || body.segment === "trial" ? body.segment : "all";
    const instanceName = typeof body.instanceName === "string" ? body.instanceName.trim() : undefined;

    if (!sendEmailChannel && !sendWhatsappChannel) {
      return privateJson(
        { error: "no_channel_selected", message: "Selecione pelo menos um canal (E-mail ou WhatsApp)." },
        400
      );
    }

    const audience = await fetchMarketingAudience();
    const filteredClients = audience.optedInClients.filter((c) => {
      if (segment === "active") return c.segment === "active";
      if (segment === "trial") return c.segment === "trial";
      return true;
    });

    if (filteredClients.length === 0) {
      return privateJson(
        {
          error: "no_opted_in_clients",
          message: "Nenhum cliente deste segmento autorizou receber novidades ainda.",
        },
        400
      );
    }

    let emailSent = 0;
    let emailFailed = 0;
    const emailErrors: string[] = [];

    if (sendEmailChannel) {
      if (!resendCfg.apiKey) {
        return privateJson({ error: "resend_not_configured", message: "Resend não está configurado no servidor." }, 503);
      }

      const emailTargets = filteredClients.filter((c) => Boolean(c.email));
      for (const client of emailTargets) {
        try {
          const token = createMarketingUnsubscribeToken(client.tenantId, client.email);
          const unsubUrl = buildMarketingUnsubscribeUrl(token, publicBaseUrl);
          const apiOneClickUrl = `${publicBaseUrl}/api/crm/public/marketing-unsubscribe?token=${encodeURIComponent(token)}`;
          const emailDoc = buildMarketingUpdateEmail({
            ownerName: client.ownerName,
            storeName: client.storeName,
            subject,
            headline: headline || subject,
            message,
            ctaLabel: ctaLabel || undefined,
            ctaUrl,
            unsubscribeUrl: unsubUrl,
          });

          const res = await sendResendEmail({
            to: client.email,
            subject: emailDoc.subject,
            html: emailDoc.html,
            text: emailDoc.text,
            headers: {
              "List-Unsubscribe": `<${apiOneClickUrl}>, <${unsubUrl}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          });

          if (res.ok) {
            emailSent += 1;
          } else {
            emailFailed += 1;
            if (emailErrors.length < 5) {
              emailErrors.push(`${client.storeName}: ${res.error || "falha"}`);
            }
          }
          // Gentle pacing for Resend rate limit (2 req/sec safety margin)
          await new Promise((r) => setTimeout(r, 320));
        } catch (err) {
          emailFailed += 1;
          if (emailErrors.length < 5) {
            emailErrors.push(`${client.storeName}: ${err instanceof Error ? err.message : "erro"}`);
          }
        }
      }
    }

    let whatsappQueued = 0;
    let whatsappCampaignId: string | null = null;
    let whatsappWarning: string | null = null;

    if (sendWhatsappChannel) {
      const waTargets = filteredClients
        .filter((c) => Boolean(c.phone) && !c.whatsappOptedOut)
        .map((c) => ({
          phone: c.phone,
          name: c.ownerName,
          company: c.storeName,
          plan: c.planName,
        }));

      if (waTargets.length > 0) {
        try {
          const waTemplate = buildMarketingUpdateWhatsappTemplate({
            headline: headline || subject,
            message,
            ctaUrl,
          });
          const started = await createAndStartCampaign({
            scope: "master",
            ownerId: "master",
            title: `Novidade: ${subject.slice(0, 60)}`,
            messageTemplate: waTemplate,
            audienceLabel:
              segment === "active"
                ? "Pagantes autorizados (LGPD)"
                : segment === "trial"
                  ? "Teste grátis autorizados (LGPD)"
                  : "Todos clientes autorizados (LGPD)",
            instanceName,
            recipients: waTargets,
            dailyLimit: null,
            riskAcceptedAt: new Date().toISOString(),
            riskAcceptedBy: master.actor || "master",
          });
          whatsappQueued = started.campaign.recipients.filter((r) => r.status === "pending").length;
          whatsappCampaignId = started.campaign.id;
        } catch (waErr) {
          whatsappWarning = waErr instanceof Error ? waErr.message : "Não foi possível iniciar o lote de WhatsApp.";
        }
      } else {
        whatsappWarning = "Nenhum cliente autorizado tinha WhatsApp ativo disponível para disparo.";
      }
    }

    const entry: MarketingUpdateHistoryEntry = {
      id: `mkt_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      sentAt: new Date().toISOString(),
      subject,
      headline: headline || subject,
      messagePreview: message.slice(0, 180),
      segment,
      channels: { email: sendEmailChannel, whatsapp: sendWhatsappChannel },
      totalTargeted: filteredClients.length,
      emailSent,
      emailFailed,
      whatsappQueued,
      whatsappCampaignId,
    };

    const prevHistory = await loadMarketingHistory();
    await saveMarketingHistory([entry, ...prevHistory]);

    return privateJson({
      ok: true,
      entry,
      emailErrors,
      whatsappWarning,
      message: [
        sendEmailChannel ? `E-mails enviados: ${emailSent}${emailFailed > 0 ? ` (${emailFailed} falha(s))` : ""}` : null,
        sendWhatsappChannel
          ? whatsappQueued > 0
            ? `WhatsApp em fila segura: ${whatsappQueued} envio(s)`
            : whatsappWarning
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
    });
  } catch (err) {
    console.error("[marketing-updates] POST failed:", err);
    return privateJson(
      { error: "send_failed", message: "Erro inesperado ao enviar novidade. Nenhum dado de cliente foi alterado." },
      500
    );
  }
}
