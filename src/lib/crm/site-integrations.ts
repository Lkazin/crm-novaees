import "server-only";
import crypto from "node:crypto";
import { ensureRedisReady, getSupabaseConfig } from "./plans";
import { sendText, EvolutionSendError } from "@/lib/agent/evolution";
import { normalizeLocalServiceUrl } from "@/lib/runtime-url";
import { canonicalPhoneKey } from "./whatsapp-lid";
import {
  DEFAULT_SITE_ORDER_TEMPLATES,
  SITE_INTEGRATION_PLAN_ID,
  SITE_INTEGRATION_PLAN_NAME,
  mergeSiteOrderTemplates,
  renderSiteOrderMessage,
  type SiteDeliveryMode,
  type SiteIntegrationStatus,
  type SiteOrderEventType,
  type SiteOrderTemplates,
} from "./site-integrations-prompts";

export type SiteInviteRecord = {
  id: string;
  code_prefix: string;
  token_hash: string;
  label: string;
  created_by: string;
  expires_at: string;
  used_at: string | null;
  used_by_integration_id: string | null;
  created_at: string;
};

export type SiteIntegrationRecord = {
  id: string;
  site_code: string;
  status: SiteIntegrationStatus;
  tenant_id: string | null;
  store_name: string;
  store_whatsapp: string;
  store_address: string;
  store_url: string;
  store_segment: string;
  owner_name: string;
  owner_email: string;
  channel_instance_name: string | null;
  api_key_hash: string;
  api_key_prefix: string;
  qr_link_token_hash: string | null;
  qr_link_expires_at: string | null;
  templates: Partial<SiteOrderTemplates> | null;
  mismatch_alert_whatsapp: string | null;
  mismatch_alert_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
  last_event_at: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export type SiteOrderEventRecord = {
  id: string;
  integration_id: string;
  tenant_id: string | null;
  order_id: string;
  event_type: SiteOrderEventType;
  delivery_mode: SiteDeliveryMode;
  source: string;
  customer_phone_masked: string;
  store_whatsapp_reported: string | null;
  whatsapp_mismatch: boolean;
  delivery_status:
    | "sent"
    | "skipped_duplicate"
    | "blocked_not_approved"
    | "failed_disconnected"
    | "failed_invalid_phone"
    | "failed_provider";
  error_detail: string | null;
  created_at: string;
};

export function hashIntegrationSecret(raw: string): string {
  return crypto.createHash("sha256").update(raw.trim()).digest("hex");
}

export function normalizeBrWhatsappDigits(raw: unknown): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return "";
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function maskWhatsappForLog(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 6) return "****";
  const local = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  const head = local.slice(0, 3);
  const tail = local.slice(-4);
  return `${head}****${tail}`;
}

export function buildSiteInstanceName(storeName: string, siteCode: string): string {
  const codeSuffix = siteCode
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(-5) || crypto.randomBytes(2).toString("hex");
  const slug = storeName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 18) || "loja";
  return `site_${slug}_${codeSuffix}`.slice(0, 32);
}

export function isSameWhatsappNumber(a: string, b: string): boolean {
  const na = normalizeBrWhatsappDigits(a) || a;
  const nb = normalizeBrWhatsappDigits(b) || b;
  const ka = canonicalPhoneKey(na);
  const kb = canonicalPhoneKey(nb);
  if (!ka || !kb) return false;
  return ka === kb;
}

async function sbFetch<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown; prefer?: string } = {}
): Promise<{ ok: boolean; status: number; data: T | null; errorText?: string }> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) {
    return { ok: false, status: 503, data: null, errorText: "supabase_not_configured" };
  }
  const headers: Record<string, string> = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    Accept: "application/json",
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: options.method || "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    return { ok: false, status: res.status, data: null, errorText };
  }
  if (res.status === 204 || options.prefer === "return=minimal") {
    return { ok: true, status: res.status, data: null };
  }
  const data = (await res.json().catch(() => null)) as T | null;
  return { ok: true, status: res.status, data };
}

export async function createSiteInvite(params: {
  label?: string;
  createdBy?: string;
  ttlHours?: number;
}): Promise<{
  ok: true;
  inviteToken: string;
  codePrefix: string;
  expiresAt: string;
  id: string;
} | { ok: false; error: string }> {
  const rawSuffix = crypto.randomBytes(18).toString("hex");
  const inviteToken = `nwinv_${rawSuffix}`;
  const codePrefix = `INV-${rawSuffix.slice(0, 6).toUpperCase()}`;
  const tokenHash = hashIntegrationSecret(inviteToken);
  const ttlHours = Math.max(1, Math.min(168, params.ttlHours ?? 48));
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();

  const res = await sbFetch<SiteInviteRecord[]>("crm_site_invites", {
    method: "POST",
    prefer: "return=representation",
    body: {
      code_prefix: codePrefix,
      token_hash: tokenHash,
      label: (params.label || "").trim().slice(0, 120),
      created_by: (params.createdBy || "master").trim().slice(0, 80),
      expires_at: expiresAt,
    },
  });
  if (!res.ok || !Array.isArray(res.data) || !res.data[0]) {
    return { ok: false, error: res.errorText || "invite_create_failed" };
  }
  return {
    ok: true,
    inviteToken,
    codePrefix,
    expiresAt,
    id: res.data[0].id,
  };
}

export async function registerSiteIntegration(input: {
  inviteToken: string;
  storeName: string;
  storeWhatsapp: string;
  storeAddress?: string;
  storeUrl?: string;
  storeSegment?: string;
  ownerName?: string;
  ownerEmail?: string;
}): Promise<
  | {
      ok: true;
      siteId: string;
      siteCode: string;
      apiKey: string;
      apiKeyPrefix: string;
      status: SiteIntegrationStatus;
    }
  | { ok: false; statusHttp: number; error: string; message: string }
> {
  const inviteRaw = String(input.inviteToken || "").trim();
  const storeName = String(input.storeName || "").trim().slice(0, 140);
  const storeWhatsapp = normalizeBrWhatsappDigits(input.storeWhatsapp);
  const storeAddress = String(input.storeAddress || "").trim().slice(0, 260);
  const storeUrl = String(input.storeUrl || "").trim().slice(0, 240);
  const storeSegment = String(input.storeSegment || "").trim().slice(0, 80);
  const ownerName = String(input.ownerName || "").trim().slice(0, 120);
  const ownerEmail = String(input.ownerEmail || "").trim().toLowerCase().slice(0, 160);

  if (!inviteRaw || inviteRaw.length < 12) {
    return { ok: false, statusHttp: 400, error: "invite_required", message: "Informe um código de convite válido gerado no Painel Master." };
  }
  if (storeName.length < 2) {
    return { ok: false, statusHttp: 400, error: "invalid_store_name", message: "Informe o nome oficial da loja." };
  }
  if (!storeWhatsapp) {
    return { ok: false, statusHttp: 400, error: "invalid_store_whatsapp", message: "Informe o WhatsApp oficial da loja com DDD (10 a 15 dígitos)." };
  }

  const inviteHash = hashIntegrationSecret(inviteRaw);
  const invRes = await sbFetch<SiteInviteRecord[]>(
    `crm_site_invites?token_hash=eq.${encodeURIComponent(inviteHash)}&limit=1`
  );
  if (!invRes.ok) {
    return { ok: false, statusHttp: 503, error: "invite_lookup_failed", message: "Serviço temporariamente indisponível." };
  }
  const invite = invRes.data?.[0];
  if (!invite) {
    return { ok: false, statusHttp: 403, error: "invite_invalid", message: "Código de convite inválido. Gere um novo convite no Painel Master." };
  }
  if (invite.used_at) {
    return { ok: false, statusHttp: 409, error: "invite_already_used", message: "Este convite já foi utilizado por outra loja. Gere um novo convite no Painel Master." };
  }
  if (Date.parse(invite.expires_at) < Date.now()) {
    return { ok: false, statusHttp: 410, error: "invite_expired", message: "Este convite expirou. Gere um novo convite no Painel Master." };
  }

  const apiKey = `nwcrm_site_${crypto.randomBytes(24).toString("hex")}`;
  const apiKeyHash = hashIntegrationSecret(apiKey);
  const apiKeyPrefix = `${apiKey.slice(0, 18)}...`;

  const createdRes = await sbFetch<SiteIntegrationRecord[]>("crm_site_integrations", {
    method: "POST",
    prefer: "return=representation",
    body: {
      status: "pending_approval",
      store_name: storeName,
      store_whatsapp: storeWhatsapp,
      store_address: storeAddress,
      store_url: storeUrl,
      store_segment: storeSegment,
      owner_name: ownerName,
      owner_email: ownerEmail,
      api_key_hash: apiKeyHash,
      api_key_prefix: apiKeyPrefix,
      templates: DEFAULT_SITE_ORDER_TEMPLATES,
      metadata: { inviteId: invite.id, invitePrefix: invite.code_prefix },
    },
  });

  if (!createdRes.ok || !createdRes.data?.[0]) {
    return { ok: false, statusHttp: 500, error: "integration_create_failed", message: "Não foi possível registrar a loja no CRM." };
  }
  const record = createdRes.data[0];

  await sbFetch(`crm_site_invites?id=eq.${encodeURIComponent(invite.id)}`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: {
      used_at: new Date().toISOString(),
      used_by_integration_id: record.id,
    },
  });

  return {
    ok: true,
    siteId: record.id,
    siteCode: record.site_code,
    apiKey,
    apiKeyPrefix,
    status: record.status,
  };
}

export async function approveSiteIntegration(params: {
  integrationId: string;
  approvedBy?: string;
}): Promise<
  | {
      ok: true;
      integration: SiteIntegrationRecord;
      tenantId: string;
      instanceName: string;
      qrLinkToken: string;
      qrLinkPath: string;
    }
  | { ok: false; statusHttp: number; error: string; message: string }
> {
  const lookup = await sbFetch<SiteIntegrationRecord[]>(
    `crm_site_integrations?id=eq.${encodeURIComponent(params.integrationId)}&limit=1`
  );
  if (!lookup.ok || !lookup.data?.[0]) {
    return { ok: false, statusHttp: 404, error: "integration_not_found", message: "Integração de loja não encontrada." };
  }
  const integration = lookup.data[0];

  let tenantId = integration.tenant_id;
  let instanceName = integration.channel_instance_name || buildSiteInstanceName(integration.store_name, integration.site_code);
  const nowIso = new Date().toISOString();

  if (!tenantId) {
    // 1. Create automatic "Empresa de Site" tenant (no plan, no billing, active immediately)
    const tenantRes = await sbFetch<Array<{ id: string }>>("crm_tenants", {
      method: "POST",
      prefer: "return=representation",
      body: {
        name: integration.store_name,
        status: "active",
      },
    });
    if (!tenantRes.ok || !tenantRes.data?.[0]?.id) {
      return { ok: false, statusHttp: 500, error: "tenant_create_failed", message: "Falha ao criar a Empresa de Site automaticamente." };
    }
    tenantId = tenantRes.data[0].id;

    // 2. Create crm_tenant_settings with accountType: "site_only" and AI disabled
    const settingsPayload = {
      accountType: "site_only" as const,
      siteIntegrationId: integration.id,
      siteCode: integration.site_code,
      storeInfo: [
        `Empresa de Site conectada automaticamente (${integration.site_code}).`,
        integration.store_address ? `Endereço: ${integration.store_address}` : "",
        integration.store_url ? `Site: ${integration.store_url}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      businessDetails: {
        ownerName: integration.owner_name || integration.store_name,
        ownerEmail: integration.owner_email || "",
        businessWhatsapp: integration.store_whatsapp,
        niche: integration.store_segment || "Delivery / Site",
        signupSource: "site_integration",
        storeAddress: integration.store_address || "",
        storeUrl: integration.store_url || "",
      },
      ai_settings: {
        enabled: false,
        agentName: integration.store_name,
        mode: "site_only",
      },
      plan: {
        planId: SITE_INTEGRATION_PLAN_ID,
        name: SITE_INTEGRATION_PLAN_NAME,
        price: "0,00",
        quotaLimit: 0,
        maxOperators: 0,
        maxWhatsappConnections: 1,
        status: "paid",
        isTrial: false,
        billingExempt: true,
        isSiteOnly: true,
        autoBlock: false,
        isOverdue: false,
        dueDate: "2099-12-31",
        contractedAt: nowIso,
      },
    };

    const settingsRes = await sbFetch("crm_tenant_settings", {
      method: "POST",
      prefer: "return=minimal",
      body: {
        tenant_id: tenantId,
        business_description: JSON.stringify(settingsPayload),
        ai_sending_enabled: false,
        human_handoff_enabled: false,
        campaigns_enabled: false,
        automation_execution_enabled: false,
      },
    });
    if (!settingsRes.ok) {
      // Fallback PATCH if row was created by DB trigger
      await sbFetch(`crm_tenant_settings?tenant_id=eq.${encodeURIComponent(tenantId)}`, {
        method: "PATCH",
        prefer: "return=minimal",
        body: {
          business_description: JSON.stringify(settingsPayload),
          ai_sending_enabled: false,
          human_handoff_enabled: false,
          campaigns_enabled: false,
          automation_execution_enabled: false,
        },
      });
    }

    // 3. Provision isolated WhatsApp channel row for this store (slot 1)
    const chInsertRes = await sbFetch("crm_channels", {
      method: "POST",
      prefer: "return=minimal",
      body: {
        tenant_id: tenantId,
        provider: "evolution",
        instance_name: instanceName,
        status: "disconnected",
        slot_index: 1,
      },
    });
    if (!chInsertRes.ok) {
      return {
        ok: false,
        statusHttp: 500,
        error: "channel_create_failed",
        message: "Empresa criada, mas falhou ao reservar a instância isolada de WhatsApp.",
      };
    }
  } else {
    // Re-activating existing Empresa de Site
    await sbFetch(`crm_tenants?id=eq.${encodeURIComponent(tenantId)}`, {
      method: "PATCH",
      prefer: "return=minimal",
      body: { status: "active" },
    });
  }

  // Generate fresh shareable QR pairing link token (valid 7 days)
  const qrLinkToken = `nwqr_${crypto.randomBytes(20).toString("hex")}`;
  const qrLinkHash = hashIntegrationSecret(qrLinkToken);
  const qrExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const updatedRes = await sbFetch<SiteIntegrationRecord[]>(
    `crm_site_integrations?id=eq.${encodeURIComponent(integration.id)}`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: {
        status: "approved",
        tenant_id: tenantId,
        channel_instance_name: instanceName,
        qr_link_token_hash: qrLinkHash,
        qr_link_expires_at: qrExpiresAt,
        approved_at: integration.approved_at || nowIso,
        approved_by: (params.approvedBy || "master").slice(0, 80),
        updated_at: nowIso,
      },
    }
  );

  // Cache site_only flag in Redis for instant webhook guard
  const redis = await ensureRedisReady();
  if (redis && tenantId) {
    await redis.set(`crm:tenant:account_type:${tenantId}`, "site_only", "EX", 3600).catch(() => {});
  }

  return {
    ok: true,
    integration: updatedRes.data?.[0] || { ...integration, status: "approved", tenant_id: tenantId, channel_instance_name: instanceName },
    tenantId,
    instanceName,
    qrLinkToken,
    qrLinkPath: `/conectar-loja/${qrLinkToken}`,
  };
}

export async function rotateSiteQrLink(integrationId: string): Promise<
  | { ok: true; qrLinkToken: string; qrLinkPath: string; expiresAt: string }
  | { ok: false; error: string }
> {
  const qrLinkToken = `nwqr_${crypto.randomBytes(20).toString("hex")}`;
  const qrLinkHash = hashIntegrationSecret(qrLinkToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const res = await sbFetch(`crm_site_integrations?id=eq.${encodeURIComponent(integrationId)}`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: {
      qr_link_token_hash: qrLinkHash,
      qr_link_expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    },
  });
  if (!res.ok) return { ok: false, error: res.errorText || "qr_link_rotate_failed" };
  return { ok: true, qrLinkToken, qrLinkPath: `/conectar-loja/${qrLinkToken}`, expiresAt };
}

export async function rotateSiteApiKey(integrationId: string): Promise<
  | { ok: true; apiKey: string; apiKeyPrefix: string }
  | { ok: false; error: string }
> {
  const apiKey = `nwcrm_site_${crypto.randomBytes(24).toString("hex")}`;
  const apiKeyHash = hashIntegrationSecret(apiKey);
  const apiKeyPrefix = `${apiKey.slice(0, 18)}...`;

  const res = await sbFetch(`crm_site_integrations?id=eq.${encodeURIComponent(integrationId)}`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: {
      api_key_hash: apiKeyHash,
      api_key_prefix: apiKeyPrefix,
      updated_at: new Date().toISOString(),
    },
  });
  if (!res.ok) return { ok: false, error: res.errorText || "api_key_rotate_failed" };
  return { ok: true, apiKey, apiKeyPrefix };
}

export async function resolveSiteIntegrationByApiKey(rawKey: string): Promise<SiteIntegrationRecord | null> {
  const cleaned = String(rawKey || "").trim();
  if (!cleaned || cleaned.length < 16) return null;
  const keyHash = hashIntegrationSecret(cleaned);
  const res = await sbFetch<SiteIntegrationRecord[]>(
    `crm_site_integrations?api_key_hash=eq.${encodeURIComponent(keyHash)}&limit=1`
  );
  if (!res.ok || !res.data?.[0]) return null;
  return res.data[0];
}

export async function resolveSiteIntegrationByQrToken(rawToken: string): Promise<SiteIntegrationRecord | null> {
  const cleaned = String(rawToken || "").trim();
  if (!cleaned || cleaned.length < 16) return null;
  const tokenHash = hashIntegrationSecret(cleaned);
  const res = await sbFetch<SiteIntegrationRecord[]>(
    `crm_site_integrations?qr_link_token_hash=eq.${encodeURIComponent(tokenHash)}&limit=1`
  );
  if (!res.ok || !res.data?.[0]) return null;
  const rec = res.data[0];
  if (rec.qr_link_expires_at && Date.parse(rec.qr_link_expires_at) < Date.now()) {
    return null;
  }
  return rec;
}

export async function isSiteOnlyTenant(tenantId: string): Promise<boolean> {
  if (!tenantId) return false;
  const redis = await ensureRedisReady();
  const cacheKey = `crm:tenant:account_type:${tenantId}`;
  if (redis) {
    try {
      const cached = await redis.get(cacheKey);
      if (cached === "site_only") return true;
      if (cached === "standard") return false;
    } catch {}
  }

  const res = await sbFetch<Array<{ business_description?: unknown }>>(
    `crm_tenant_settings?tenant_id=eq.${encodeURIComponent(tenantId)}&select=business_description&limit=1`
  );
  if (!res.ok || !res.data?.[0]) return false;
  const raw = res.data[0].business_description;
  let isSiteOnly = false;
  try {
    const parsed = typeof raw === "string" && raw.trim().startsWith("{") ? JSON.parse(raw) : raw;
    if (parsed && typeof parsed === "object") {
      const rec = parsed as Record<string, unknown>;
      const plan = rec.plan && typeof rec.plan === "object" ? (rec.plan as Record<string, unknown>) : null;
      const hasStandardPlan = Boolean(
        typeof plan?.planId === "string" &&
          plan.planId.trim() !== "" &&
          plan.planId !== SITE_INTEGRATION_PLAN_ID &&
          plan.isSiteOnly !== true
      );
      isSiteOnly =
        !hasStandardPlan &&
        (rec.accountType === "site_only" ||
          plan?.isSiteOnly === true ||
          plan?.planId === SITE_INTEGRATION_PLAN_ID);
    }
  } catch {}

  if (redis) {
    await redis.set(cacheKey, isSiteOnly ? "site_only" : "standard", "EX", 300).catch(() => {});
  }
  return isSiteOnly;
}

async function resolveConnectedSiteInstance(integration: SiteIntegrationRecord): Promise<{
  instanceName: string | null;
  connected: boolean;
}> {
  if (!integration.tenant_id) {
    return { instanceName: integration.channel_instance_name, connected: false };
  }

  const chRes = await sbFetch<Array<{ instance_name: string; status: string }>>(
    `crm_channels?tenant_id=eq.${encodeURIComponent(integration.tenant_id)}&select=instance_name,status&order=created_at.desc&limit=5`
  );
  const channels = chRes.ok && Array.isArray(chRes.data) ? chRes.data : [];
  const preferred =
    channels.find((c) => c.instance_name === integration.channel_instance_name) ||
    channels.find((c) => c.status === "connected") ||
    channels[0];

  const instanceName = preferred?.instance_name || integration.channel_instance_name;
  if (!instanceName) return { instanceName: null, connected: false };
  if (preferred?.status === "paused") return { instanceName, connected: false };
  if (preferred?.status === "connected") return { instanceName, connected: true };

  // Live check on Evolution API in case DB sync lagged behind QR scan
  const evoUrl = normalizeLocalServiceUrl(process.env.EVOLUTION_API_URL, "http://127.0.0.1:8080");
  const evoKey = process.env.EVOLUTION_API_KEY?.trim() || "";
  if (evoUrl && evoKey) {
    try {
      const rState = await fetch(
        `${evoUrl}/instance/connectionState/${encodeURIComponent(instanceName)}`,
        {
          headers: { apikey: evoKey },
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        }
      );
      if (rState.ok) {
        const data = (await rState.json().catch(() => null)) as {
          instance?: { state?: string };
          state?: string;
        } | null;
        const state = String(data?.instance?.state ?? data?.state ?? "").toLowerCase();
        if (state === "open") {
          await sbFetch(
            `crm_channels?tenant_id=eq.${encodeURIComponent(integration.tenant_id)}&instance_name=eq.${encodeURIComponent(instanceName)}&status=neq.paused`,
            { method: "PATCH", prefer: "return=minimal", body: { status: "connected" } }
          ).catch(() => {});
          return { instanceName, connected: true };
        }
      }
    } catch {}
  }

  return { instanceName, connected: false };
}

async function logSiteOrderEvent(row: Omit<SiteOrderEventRecord, "id" | "created_at">): Promise<void> {
  await sbFetch("crm_site_order_events", {
    method: "POST",
    prefer: "return=minimal",
    body: row,
  }).catch(() => {});
}

export async function dispatchSiteOrderNotification(params: {
  integration: SiteIntegrationRecord;
  orderId: string;
  eventType: SiteOrderEventType;
  customerName?: string;
  customerPhone: string;
  storeWhatsapp?: string;
  deliveryMode?: SiteDeliveryMode;
  estimatedMinutes?: number | string | null;
  itemsSummary?: string;
  courierName?: string;
  source?: string;
  skipDedupe?: boolean;
}): Promise<{
  ok: boolean;
  statusHttp: number;
  status: string;
  message: string;
  duplicate?: boolean;
  whatsappMismatch?: boolean;
  messageId?: string;
}> {
  const { integration } = params;
  const orderId = String(params.orderId || "").trim().slice(0, 80);
  const deliveryMode: SiteDeliveryMode = params.deliveryMode === "pickup" ? "pickup" : "delivery";
  const source = String(params.source || "store_panel").trim().slice(0, 40) || "store_panel";
  const customerDigits = normalizeBrWhatsappDigits(params.customerPhone);
  const maskedCustomer = maskWhatsappForLog(params.customerPhone);
  const reportedStoreDigits = params.storeWhatsapp ? normalizeBrWhatsappDigits(params.storeWhatsapp) : "";

  if (!orderId) {
    return { ok: false, statusHttp: 400, status: "invalid_order_id", message: "Informe o número/ID do pedido." };
  }

  if (integration.status !== "approved") {
    await logSiteOrderEvent({
      integration_id: integration.id,
      tenant_id: integration.tenant_id,
      order_id: orderId,
      event_type: params.eventType,
      delivery_mode: deliveryMode,
      source,
      customer_phone_masked: maskedCustomer,
      store_whatsapp_reported: reportedStoreDigits || null,
      whatsapp_mismatch: false,
      delivery_status: "blocked_not_approved",
      error_detail: `Integração com status ${integration.status}`,
    });
    return {
      ok: false,
      statusHttp: 403,
      status: "not_approved",
      message:
        integration.status === "pending_approval"
          ? "Loja aguardando aprovação no Painel Master."
          : "Integração da loja está pausada ou recusada no Painel Master.",
    };
  }

  if (!customerDigits) {
    await logSiteOrderEvent({
      integration_id: integration.id,
      tenant_id: integration.tenant_id,
      order_id: orderId,
      event_type: params.eventType,
      delivery_mode: deliveryMode,
      source,
      customer_phone_masked: maskedCustomer,
      store_whatsapp_reported: reportedStoreDigits || null,
      whatsapp_mismatch: false,
      delivery_status: "failed_invalid_phone",
      error_detail: "WhatsApp do cliente inválido ou sem DDD.",
    });
    return { ok: false, statusHttp: 400, status: "invalid_customer_phone", message: "Número de WhatsApp do cliente inválido." };
  }

  // Check store WhatsApp mismatch (user decision A3: keep sending & log alert in Master)
  const whatsappMismatch = Boolean(
    reportedStoreDigits &&
      integration.store_whatsapp &&
      !isSameWhatsappNumber(reportedStoreDigits, integration.store_whatsapp)
  );
  if (whatsappMismatch) {
    await sbFetch(`crm_site_integrations?id=eq.${encodeURIComponent(integration.id)}`, {
      method: "PATCH",
      prefer: "return=minimal",
      body: {
        mismatch_alert_whatsapp: reportedStoreDigits,
        mismatch_alert_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    }).catch(() => {});
  }

  // Double idempotency check (Redis + Supabase sent events)
  const dedupeKey = `crm:site-order-sent:${integration.id}:${orderId}:${params.eventType}`;
  const redis = await ensureRedisReady();
  if (!params.skipDedupe) {
    let alreadySent = false;
    if (redis) {
      try {
        const hit = await redis.get(dedupeKey);
        if (hit) alreadySent = true;
      } catch {}
    }
    if (!alreadySent) {
      const existing = await sbFetch<Array<{ id: string }>>(
        `crm_site_order_events?integration_id=eq.${encodeURIComponent(integration.id)}&order_id=eq.${encodeURIComponent(orderId)}&event_type=eq.${encodeURIComponent(params.eventType)}&delivery_status=eq.sent&select=id&limit=1`
      );
      if (existing.ok && Array.isArray(existing.data) && existing.data.length > 0) {
        alreadySent = true;
      }
    }
    if (alreadySent) {
      await logSiteOrderEvent({
        integration_id: integration.id,
        tenant_id: integration.tenant_id,
        order_id: orderId,
        event_type: params.eventType,
        delivery_mode: deliveryMode,
        source,
        customer_phone_masked: maskedCustomer,
        store_whatsapp_reported: reportedStoreDigits || null,
        whatsapp_mismatch: whatsappMismatch,
        delivery_status: "skipped_duplicate",
        error_detail: "Etapa já enviada anteriormente para este pedido.",
      });
      return {
        ok: true,
        statusHttp: 200,
        status: "duplicate_skipped",
        duplicate: true,
        whatsappMismatch,
        message: "Aviso já enviado anteriormente para este pedido/etapa (duplicidade evitada).",
      };
    }
  }

  // Ensure store's own WhatsApp instance is connected
  const channelState = await resolveConnectedSiteInstance(integration);
  if (!channelState.connected || !channelState.instanceName) {
    await logSiteOrderEvent({
      integration_id: integration.id,
      tenant_id: integration.tenant_id,
      order_id: orderId,
      event_type: params.eventType,
      delivery_mode: deliveryMode,
      source,
      customer_phone_masked: maskedCustomer,
      store_whatsapp_reported: reportedStoreDigits || null,
      whatsapp_mismatch: whatsappMismatch,
      delivery_status: "failed_disconnected",
      error_detail: "WhatsApp da loja não conectado (QR Code pendente ou desconectado).",
    });
    return {
      ok: false,
      statusHttp: 503,
      status: "whatsapp_not_connected",
      whatsappMismatch,
      message: "O WhatsApp desta loja ainda não está conectado. Leia o QR Code no Painel Master ou pelo link de conexão.",
    };
  }

  // Acquire short in-flight lock in Redis so simultaneous clicks (owner + courier) don't race
  const lockKey = `crm:site-order-lock:${integration.id}:${orderId}:${params.eventType}`;
  if (!params.skipDedupe && redis) {
    try {
      const acquired = await redis.set(lockKey, "1", "EX", 25, "NX");
      if (!acquired) {
        return {
          ok: true,
          statusHttp: 200,
          status: "duplicate_skipped",
          duplicate: true,
          whatsappMismatch,
          message: "Envio já em andamento para este pedido/etapa.",
        };
      }
    } catch {}
  }

  const evoUrl = normalizeLocalServiceUrl(process.env.EVOLUTION_API_URL, "http://127.0.0.1:8080");
  const evoKey = process.env.EVOLUTION_API_KEY?.trim() || "";
  if (!evoUrl || !evoKey) {
    return { ok: false, statusHttp: 503, status: "evolution_unconfigured", message: "Evolution API não configurada." };
  }

  const templates = mergeSiteOrderTemplates(integration.templates);
  const messageText = renderSiteOrderMessage(templates, params.eventType, deliveryMode, {
    customerName: params.customerName,
    storeName: integration.store_name,
    orderId,
    estimatedMinutes: params.estimatedMinutes,
    itemsSummary: params.itemsSummary,
    courierName: params.courierName,
  });

  try {
    const sendResult = await sendText(
      customerDigits,
      messageText,
      {
        evolutionUrl: evoUrl,
        evolutionKey: evoKey,
        instance: channelState.instanceName,
        sendFormat: process.env.EVOLUTION_SEND_FORMAT === "legacy" ? "legacy" : "v2",
      },
      channelState.instanceName
    );

    if (redis && !params.skipDedupe) {
      await redis.set(dedupeKey, "1", "EX", 7 * 24 * 60 * 60).catch(() => {});
    }

    const nowIso = new Date().toISOString();
    await Promise.allSettled([
      logSiteOrderEvent({
        integration_id: integration.id,
        tenant_id: integration.tenant_id,
        order_id: orderId,
        event_type: params.eventType,
        delivery_mode: deliveryMode,
        source,
        customer_phone_masked: maskedCustomer,
        store_whatsapp_reported: reportedStoreDigits || null,
        whatsapp_mismatch: whatsappMismatch,
        delivery_status: "sent",
        error_detail: whatsappMismatch
          ? `Alerta: site informou WhatsApp ${reportedStoreDigits} diferente do aprovado (${integration.store_whatsapp}).`
          : null,
      }),
      sbFetch(`crm_site_integrations?id=eq.${encodeURIComponent(integration.id)}`, {
        method: "PATCH",
        prefer: "return=minimal",
        body: { last_event_at: nowIso, updated_at: nowIso },
      }),
    ]);

    return {
      ok: true,
      statusHttp: 200,
      status: "sent",
      whatsappMismatch,
      messageId: sendResult.messageId,
      message: "Aviso de pedido enviado com sucesso pelo WhatsApp da loja.",
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "send_failed";
    const isInvalidPhone =
      err instanceof EvolutionSendError &&
      err.outcome === "rejected" &&
      /exists|number|jid|400/i.test(errMsg);
    await logSiteOrderEvent({
      integration_id: integration.id,
      tenant_id: integration.tenant_id,
      order_id: orderId,
      event_type: params.eventType,
      delivery_mode: deliveryMode,
      source,
      customer_phone_masked: maskedCustomer,
      store_whatsapp_reported: reportedStoreDigits || null,
      whatsapp_mismatch: whatsappMismatch,
      delivery_status: isInvalidPhone ? "failed_invalid_phone" : "failed_provider",
      error_detail: errMsg.slice(0, 220),
    });
    return {
      ok: false,
      statusHttp: isInvalidPhone ? 400 : 502,
      status: isInvalidPhone ? "invalid_customer_phone" : "provider_error",
      whatsappMismatch,
      message: isInvalidPhone
        ? "Número do cliente não possui WhatsApp válido."
        : "Falha temporária ao enviar pelo WhatsApp da loja.",
    };
  } finally {
    if (redis && !params.skipDedupe) {
      await redis.del(lockKey).catch(() => {});
    }
  }
}

export async function listSiteIntegrationsForMaster(): Promise<{
  integrations: Array<
    Omit<SiteIntegrationRecord, "api_key_hash" | "qr_link_token_hash"> & {
      whatsappConnected: boolean;
      whatsappStatus: string;
      templates: SiteOrderTemplates;
      hasQrLink: boolean;
      recentEvents: SiteOrderEventRecord[];
    }
  >;
  invites: Array<Omit<SiteInviteRecord, "token_hash">>;
}> {
  const [intRes, chRes, evRes, invRes] = await Promise.all([
    sbFetch<SiteIntegrationRecord[]>("crm_site_integrations?select=*&order=created_at.desc&limit=100"),
    sbFetch<Array<{ tenant_id: string; instance_name: string; status: string }>>(
      "crm_channels?select=tenant_id,instance_name,status&limit=400"
    ),
    sbFetch<SiteOrderEventRecord[]>("crm_site_order_events?select=*&order=created_at.desc&limit=250"),
    sbFetch<SiteInviteRecord[]>("crm_site_invites?select=*&order=created_at.desc&limit=30"),
  ]);

  const rawInts = intRes.ok && Array.isArray(intRes.data) ? intRes.data : [];
  const rawChs = chRes.ok && Array.isArray(chRes.data) ? chRes.data : [];
  const rawEvs = evRes.ok && Array.isArray(evRes.data) ? evRes.data : [];
  const rawInvs = invRes.ok && Array.isArray(invRes.data) ? invRes.data : [];

  const chByInstance = new Map<string, { status: string }>();
  const chByTenant = new Map<string, { status: string; instance_name: string }>();
  for (const ch of rawChs) {
    if (ch.instance_name) chByInstance.set(ch.instance_name, { status: ch.status });
    if (ch.tenant_id && (!chByTenant.has(ch.tenant_id) || ch.status === "connected")) {
      chByTenant.set(ch.tenant_id, { status: ch.status, instance_name: ch.instance_name });
    }
  }

  const eventsByInt = new Map<string, SiteOrderEventRecord[]>();
  for (const ev of rawEvs) {
    const list = eventsByInt.get(ev.integration_id) || [];
    if (list.length < 30) list.push(ev);
    eventsByInt.set(ev.integration_id, list);
  }

  const integrations = rawInts.map((rec) => {
    const ch =
      (rec.channel_instance_name ? chByInstance.get(rec.channel_instance_name) : undefined) ||
      (rec.tenant_id ? chByTenant.get(rec.tenant_id) : undefined);
    const whatsappStatus = ch?.status || "disconnected";
    const hasQrLink = Boolean(
      rec.qr_link_token_hash &&
        (!rec.qr_link_expires_at || Date.parse(rec.qr_link_expires_at) > Date.now())
    );
    const { api_key_hash: _ak, qr_link_token_hash: _qk, ...safeRec } = rec;
    return {
      ...safeRec,
      templates: mergeSiteOrderTemplates(rec.templates),
      whatsappConnected: whatsappStatus === "connected",
      whatsappStatus,
      hasQrLink,
      recentEvents: eventsByInt.get(rec.id) || [],
    };
  });

  const invites = rawInvs.map(({ token_hash: _th, ...safeInv }) => safeInv);
  return { integrations, invites };
}

export async function updateSiteIntegrationStatus(
  integrationId: string,
  status: SiteIntegrationStatus
): Promise<{ ok: boolean; error?: string }> {
  const res = await sbFetch(`crm_site_integrations?id=eq.${encodeURIComponent(integrationId)}`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: { status, updated_at: new Date().toISOString() },
  });
  return { ok: res.ok, error: res.errorText };
}

export async function updateSiteIntegrationTemplates(
  integrationId: string,
  templates: Partial<SiteOrderTemplates>
): Promise<{ ok: boolean; templates: SiteOrderTemplates; error?: string }> {
  const merged = mergeSiteOrderTemplates(templates);
  const res = await sbFetch(`crm_site_integrations?id=eq.${encodeURIComponent(integrationId)}`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: { templates: merged, updated_at: new Date().toISOString() },
  });
  return { ok: res.ok, templates: merged, error: res.errorText };
}

export async function clearSiteMismatchAlert(integrationId: string): Promise<{ ok: boolean }> {
  const res = await sbFetch(`crm_site_integrations?id=eq.${encodeURIComponent(integrationId)}`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: {
      mismatch_alert_whatsapp: null,
      mismatch_alert_at: null,
      updated_at: new Date().toISOString(),
    },
  });
  return { ok: res.ok };
}

export async function getSiteIntegrationById(integrationId: string): Promise<SiteIntegrationRecord | null> {
  const res = await sbFetch<SiteIntegrationRecord[]>(
    `crm_site_integrations?id=eq.${encodeURIComponent(integrationId)}&limit=1`
  );
  if (!res.ok || !res.data?.[0]) return null;
  return res.data[0];
}
