import { NextRequest, NextResponse } from "next/server";
import { resolveSiteIntegrationByApiKey } from "@/lib/crm/site-integrations";
import { getSupabaseConfig } from "@/lib/crm/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

function extractApiKey(request: NextRequest): string {
  const auth = request.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return (request.headers.get("x-crm-api-key") || "").trim();
}

export async function GET(request: NextRequest) {
  const rawKey = extractApiKey(request);
  if (!rawKey) {
    return jsonNoStore({ error: "api_key_required" }, 401);
  }
  const integration = await resolveSiteIntegrationByApiKey(rawKey);
  if (!integration) {
    return jsonNoStore({ error: "invalid_api_key" }, 401);
  }

  let whatsappConnected = false;
  if (integration.tenant_id && integration.channel_instance_name) {
    const { url, serviceKey } = getSupabaseConfig();
    if (url && serviceKey) {
      try {
        const res = await fetch(
          `${url}/rest/v1/crm_channels?tenant_id=eq.${encodeURIComponent(integration.tenant_id)}&instance_name=eq.${encodeURIComponent(integration.channel_instance_name)}&select=status&limit=1`,
          {
            headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
            cache: "no-store",
            signal: AbortSignal.timeout(4000),
          }
        );
        if (res.ok) {
          const rows = (await res.json()) as Array<{ status?: string }>;
          whatsappConnected = rows[0]?.status === "connected";
        }
      } catch {}
    }
  }

  return jsonNoStore({
    ok: true,
    siteId: integration.id,
    siteCode: integration.site_code,
    storeName: integration.store_name,
    storeWhatsapp: integration.store_whatsapp,
    status: integration.status,
    approved: integration.status === "approved",
    whatsappConnected,
    lastEventAt: integration.last_event_at,
  });
}
