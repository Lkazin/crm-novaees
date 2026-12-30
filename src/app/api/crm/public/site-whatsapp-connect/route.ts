import { NextRequest, NextResponse } from "next/server";
import { resolveSiteIntegrationByQrToken } from "@/lib/crm/site-integrations";
import { getSupabaseConfig } from "@/lib/crm/plans";
import { normalizeLocalServiceUrl } from "@/lib/runtime-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

function sanitizeQr(val: unknown): string | null {
  if (!val || typeof val !== "string") return null;
  const trimmed = val.trim();
  if (trimmed.startsWith("data:image/")) return trimmed;
  if (trimmed.length > 80 && /^[A-Za-z0-9+/=\r\n]+$/.test(trimmed)) {
    return `data:image/png;base64,${trimmed.replace(/[\r\n]/g, "")}`;
  }
  return null;
}

function getEvolutionCfg() {
  return {
    url: normalizeLocalServiceUrl(process.env.EVOLUTION_API_URL, "http://127.0.0.1:8080"),
    key: process.env.EVOLUTION_API_KEY?.trim() || "",
    secret: process.env.CRM_WEBHOOK_SECRET?.trim() || "",
  };
}

async function syncChannelConnected(tenantId: string, instanceName: string, connected: boolean) {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return;
  const status = connected ? "connected" : "disconnected";
  const res = await fetch(
    `${url}/rest/v1/crm_channels?tenant_id=eq.${encodeURIComponent(tenantId)}&instance_name=eq.${encodeURIComponent(instanceName)}`,
    {
      method: "PATCH",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({ status }),
      cache: "no-store",
    }
  ).catch(() => null);
  if (res?.ok) {
    const rows = await res.json().catch(() => []);
    if (Array.isArray(rows) && rows.length === 0) {
      await fetch(`${url}/rest/v1/crm_channels`, {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tenant_id: tenantId,
          provider: "evolution",
          instance_name: instanceName,
          status,
        }),
        cache: "no-store",
      }).catch(() => {});
    }
  }
}

async function ensureWebhook(url: string, key: string, secret: string, instanceName: string) {
  const webhookBase = process.env.EVOLUTION_WEBHOOK_TARGET_URL || "http://host.docker.internal:3040/api/evolution/webhook";
  const targetWebhookUrl = secret
    ? `${webhookBase.replace(/\/$/, "")}?secret=${encodeURIComponent(secret)}`
    : webhookBase.replace(/\/$/, "");
  const events = ["CONNECTION_UPDATE", "QRCODE_UPDATED", "MESSAGES_UPSERT"];
  await fetch(`${url}/webhook/set/${encodeURIComponent(instanceName)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key },
    body: JSON.stringify({
      webhook: {
        enabled: true,
        url: targetWebhookUrl,
        byEvents: false,
        base64: false,
        events,
        headers: { "x-crm-webhook-secret": secret },
      },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  }).catch(() => {});
}

export async function GET(request: NextRequest) {
  const token = (request.nextUrl.searchParams.get("token") || "").trim();
  const integration = await resolveSiteIntegrationByQrToken(token);
  if (!integration || integration.status !== "approved" || !integration.channel_instance_name || !integration.tenant_id) {
    return jsonNoStore({ error: "link_invalid_or_expired", message: "Link de conexão inválido, expirado ou loja ainda não aprovada." }, 404);
  }

  const { url, key } = getEvolutionCfg();
  let state = "close";
  if (url && key) {
    try {
      const rState = await fetch(
        `${url}/instance/connectionState/${encodeURIComponent(integration.channel_instance_name)}`,
        { headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(5000) }
      );
      if (rState.ok) {
        const data = await rState.json().catch(() => ({}));
        state = String(data?.instance?.state ?? data?.state ?? "close").toLowerCase();
      }
    } catch {}
  }

  const connected = state === "open";
  if (connected) {
    await syncChannelConnected(integration.tenant_id, integration.channel_instance_name, true);
  }

  return jsonNoStore({
    ok: true,
    storeName: integration.store_name,
    siteCode: integration.site_code,
    storeWhatsapp: integration.store_whatsapp,
    connected,
    state,
  });
}

export async function POST(request: NextRequest) {
  let token = "";
  try {
    const body = (await request.json()) as { token?: string };
    token = String(body.token || "").trim();
  } catch {
    return jsonNoStore({ error: "invalid_json" }, 400);
  }

  const integration = await resolveSiteIntegrationByQrToken(token);
  if (!integration || integration.status !== "approved" || !integration.channel_instance_name || !integration.tenant_id) {
    return jsonNoStore({ error: "link_invalid_or_expired", message: "Link de conexão inválido, expirado ou loja ainda não aprovada." }, 404);
  }

  const { url, key, secret } = getEvolutionCfg();
  if (!url || !key) {
    return jsonNoStore({ error: "evolution_unavailable", message: "Servidor de WhatsApp indisponível no momento." }, 503);
  }

  const instanceName = integration.channel_instance_name;

  // 1. Check current state first — NEVER reset an already connected WhatsApp!
  let state = "close";
  try {
    const rState = await fetch(`${url}/instance/connectionState/${encodeURIComponent(instanceName)}`, {
      headers: { apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (rState.ok) {
      const data = await rState.json().catch(() => ({}));
      state = String(data?.instance?.state ?? data?.state ?? "close").toLowerCase();
    }
  } catch {}

  if (state === "open") {
    await ensureWebhook(url, key, secret, instanceName);
    await syncChannelConnected(integration.tenant_id, instanceName, true);
    return jsonNoStore({
      ok: true,
      storeName: integration.store_name,
      siteCode: integration.site_code,
      connected: true,
      state: "open",
      qrCode: null,
      message: "WhatsApp já está conectado e pronto para enviar os avisos de pedido!",
    });
  }

  // 2. Request QR Code or create isolated site_* instance if missing
  let qrCode: string | null = null;
  try {
    const rConn = await fetch(`${url}/instance/connect/${encodeURIComponent(instanceName)}`, {
      headers: { apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    if (rConn.ok) {
      const data = await rConn.json().catch(() => ({}));
      qrCode = sanitizeQr(data?.base64) || sanitizeQr(data?.qrcode?.base64) || sanitizeQr(data?.code) || null;
    }
  } catch {}

  if (!qrCode) {
    try {
      const rCreate = await fetch(`${url}/instance/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key },
        body: JSON.stringify({ instanceName, qrcode: true, integration: "WHATSAPP-BAILEYS" }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (rCreate.ok) {
        const data = await rCreate.json().catch(() => ({}));
        qrCode = sanitizeQr(data?.qrcode?.base64) || sanitizeQr(data?.base64) || sanitizeQr(data?.code) || null;
      }
    } catch {}
  }

  if (!qrCode) {
    for (let i = 0; i < 2; i++) {
      await new Promise((r) => setTimeout(r, 700));
      try {
        const rRetry = await fetch(`${url}/instance/connect/${encodeURIComponent(instanceName)}`, {
          headers: { apikey: key },
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (rRetry.ok) {
          const data = await rRetry.json().catch(() => ({}));
          qrCode = sanitizeQr(data?.base64) || sanitizeQr(data?.qrcode?.base64) || sanitizeQr(data?.code) || null;
          if (qrCode) break;
        }
      } catch {}
    }
  }

  await ensureWebhook(url, key, secret, instanceName);

  return jsonNoStore({
    ok: true,
    storeName: integration.store_name,
    siteCode: integration.site_code,
    storeWhatsapp: integration.store_whatsapp,
    connected: false,
    state,
    qrCode,
    message: qrCode
      ? "Escaneie o QR Code com o WhatsApp da loja para ativar os avisos automáticos."
      : "Aguardando geração do QR Code. Clique em Atualizar QR Code em alguns segundos.",
  });
}
