import { NextRequest, NextResponse } from "next/server";
import {
  dispatchSiteOrderNotification,
  resolveSiteIntegrationByApiKey,
} from "@/lib/crm/site-integrations";
import type { SiteDeliveryMode, SiteOrderEventType } from "@/lib/crm/site-integrations-prompts";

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

const VALID_EVENTS = new Set<SiteOrderEventType>(["order_received", "out_for_delivery", "delivered"]);

export async function POST(request: NextRequest) {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return jsonNoStore({ error: "json_required", message: "Envie JSON com Content-Type: application/json." }, 415);
  }

  const rawKey = extractApiKey(request);
  if (!rawKey) {
    return jsonNoStore({ error: "api_key_required", message: "Envie Authorization: Bearer <CRM_SITE_API_KEY>." }, 401);
  }

  const integration = await resolveSiteIntegrationByApiKey(rawKey);
  if (!integration) {
    return jsonNoStore({ error: "invalid_api_key", message: "Chave de integração inválida ou revogada." }, 401);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonNoStore({ error: "invalid_json" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonNoStore({ error: "invalid_json" }, 400);
  }

  const eventRaw = String(body.event ?? body.eventType ?? "").trim() as SiteOrderEventType;
  if (!VALID_EVENTS.has(eventRaw)) {
    return jsonNoStore(
      {
        error: "invalid_event",
        message: "Evento inválido. Use: order_received, out_for_delivery ou delivered.",
      },
      400
    );
  }

  const deliveryModeRaw = String(body.deliveryMode ?? body.delivery_mode ?? "delivery").trim().toLowerCase();
  const deliveryMode: SiteDeliveryMode = deliveryModeRaw === "pickup" ? "pickup" : "delivery";

  const result = await dispatchSiteOrderNotification({
    integration,
    orderId: String(body.orderId ?? body.order_id ?? ""),
    eventType: eventRaw,
    customerName: String(body.customerName ?? body.customer_name ?? ""),
    customerPhone: String(body.customerPhone ?? body.customer_phone ?? ""),
    storeWhatsapp: String(body.storeWhatsapp ?? body.store_whatsapp ?? ""),
    deliveryMode,
    estimatedMinutes:
      typeof body.estimatedMinutes === "number" || typeof body.estimatedMinutes === "string"
        ? body.estimatedMinutes
        : null,
    itemsSummary: String(body.itemsSummary ?? body.items_summary ?? ""),
    courierName: String(body.courierName ?? body.courier_name ?? ""),
    source: String(body.source ?? "store_panel"),
  });

  return jsonNoStore(
    {
      ok: result.ok,
      status: result.status,
      duplicate: Boolean(result.duplicate),
      whatsappMismatch: Boolean(result.whatsappMismatch),
      messageId: result.messageId,
      message: result.message,
      siteCode: integration.site_code,
    },
    result.statusHttp
  );
}
