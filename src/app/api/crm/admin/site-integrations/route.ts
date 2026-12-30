import { NextRequest } from "next/server";
import { verifyMasterRequest } from "@/lib/crm/master-auth";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { resolveClientAppHost } from "@/lib/crm/surface";
import {
  approveSiteIntegration,
  clearSiteMismatchAlert,
  createSiteInvite,
  dispatchSiteOrderNotification,
  getSiteIntegrationById,
  listSiteIntegrationsForMaster,
  rotateSiteApiKey,
  rotateSiteQrLink,
  updateSiteIntegrationStatus,
  updateSiteIntegrationTemplates,
} from "@/lib/crm/site-integrations";
import type { SiteDeliveryMode, SiteIntegrationStatus, SiteOrderEventType } from "@/lib/crm/site-integrations-prompts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveApiBaseUrl(request: NextRequest): string {
  const clientHost = resolveClientAppHost();
  if (clientHost) return `https://${clientHost}`;
  const origin = request.nextUrl.origin;
  return origin || "https://app.novaesweb.site";
}

export async function GET(request: NextRequest) {
  const auth = await verifyMasterRequest(request);
  if (!auth.authorized) return privateJson({ error: "unauthorized" }, 401);

  const data = await listSiteIntegrationsForMaster();
  return privateJson({
    ...data,
    apiBaseUrl: resolveApiBaseUrl(request),
  });
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }
  const auth = await verifyMasterRequest(request);
  if (!auth.authorized) return privateJson({ error: "unauthorized" }, 401);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return privateJson({ error: "invalid_json" }, 400);
  }

  const action = String(body.action || "").trim();
  const baseUrl = resolveApiBaseUrl(request);

  if (action === "create_invite") {
    const res = await createSiteInvite({
      label: typeof body.label === "string" ? body.label : "",
      createdBy: auth.actor || "master",
      ttlHours: typeof body.ttlHours === "number" ? body.ttlHours : 48,
    });
    if (!res.ok) return privateJson({ error: res.error }, 500);
    return privateJson({ ...res, apiBaseUrl: baseUrl }, 201);
  }

  if (action === "approve") {
    const integrationId = String(body.integrationId || "").trim();
    if (!integrationId) return privateJson({ error: "integration_id_required" }, 400);
    const res = await approveSiteIntegration({
      integrationId,
      approvedBy: auth.actor || "master",
    });
    if (!res.ok) return privateJson({ error: res.error, message: res.message }, res.statusHttp);
    return privateJson({
      ok: true,
      tenantId: res.tenantId,
      instanceName: res.instanceName,
      qrLinkPath: res.qrLinkPath,
      qrLinkUrl: `${baseUrl}${res.qrLinkPath}`,
      message: "Loja aprovada! Empresa de Site criada automaticamente sem plano e sem cobrança.",
    });
  }

  if (action === "rotate_qr_link") {
    const integrationId = String(body.integrationId || "").trim();
    if (!integrationId) return privateJson({ error: "integration_id_required" }, 400);
    const res = await rotateSiteQrLink(integrationId);
    if (!res.ok) return privateJson({ error: res.error }, 500);
    return privateJson({
      ok: true,
      qrLinkPath: res.qrLinkPath,
      qrLinkUrl: `${baseUrl}${res.qrLinkPath}`,
      expiresAt: res.expiresAt,
    });
  }

  if (action === "rotate_api_key") {
    const integrationId = String(body.integrationId || "").trim();
    if (!integrationId) return privateJson({ error: "integration_id_required" }, 400);
    const res = await rotateSiteApiKey(integrationId);
    if (!res.ok) return privateJson({ error: res.error }, 500);
    return privateJson({
      ok: true,
      apiKey: res.apiKey,
      apiKeyPrefix: res.apiKeyPrefix,
    });
  }

  if (action === "test_send") {
    const integrationId = String(body.integrationId || "").trim();
    const testPhone = String(body.testPhone || "").trim();
    const eventType = (String(body.eventType || "order_received").trim() as SiteOrderEventType);
    const deliveryMode = (body.deliveryMode === "pickup" ? "pickup" : "delivery") as SiteDeliveryMode;
    if (!integrationId || !testPhone) {
      return privateJson({ error: "params_required", message: "Informe a loja e o WhatsApp de destino para o teste." }, 400);
    }
    const integration = await getSiteIntegrationById(integrationId);
    if (!integration) return privateJson({ error: "integration_not_found" }, 404);

    const res = await dispatchSiteOrderNotification({
      integration,
      orderId: `TESTE-${Date.now().toString().slice(-4)}`,
      eventType,
      customerName: "Cliente Teste",
      customerPhone: testPhone,
      storeWhatsapp: integration.store_whatsapp,
      deliveryMode,
      estimatedMinutes: 35,
      itemsSummary: "1x Pedido de Teste (Integração Novaes CRM IA)",
      courierName: "Entregador Teste",
      source: "master_test",
      skipDedupe: true,
    });
    return privateJson(res, res.ok ? 200 : res.statusHttp);
  }

  return privateJson({ error: "unknown_action" }, 400);
}

export async function PATCH(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }
  const auth = await verifyMasterRequest(request);
  if (!auth.authorized) return privateJson({ error: "unauthorized" }, 401);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return privateJson({ error: "invalid_json" }, 400);
  }

  const action = String(body.action || "").trim();
  const integrationId = String(body.integrationId || "").trim();
  if (!integrationId) return privateJson({ error: "integration_id_required" }, 400);

  if (action === "set_status") {
    const status = String(body.status || "").trim() as SiteIntegrationStatus;
    if (!["approved", "paused", "rejected"].includes(status)) {
      return privateJson({ error: "invalid_status" }, 400);
    }
    const res = await updateSiteIntegrationStatus(integrationId, status);
    if (!res.ok) return privateJson({ error: res.error || "status_update_failed" }, 500);
    return privateJson({ ok: true, status });
  }

  if (action === "update_templates") {
    const templates = body.templates && typeof body.templates === "object"
      ? (body.templates as Record<string, string>)
      : {};
    const res = await updateSiteIntegrationTemplates(integrationId, templates);
    if (!res.ok) return privateJson({ error: res.error || "templates_update_failed" }, 500);
    return privateJson({ ok: true, templates: res.templates });
  }

  if (action === "clear_mismatch_alert") {
    const res = await clearSiteMismatchAlert(integrationId);
    return privateJson({ ok: res.ok });
  }

  return privateJson({ error: "unknown_action" }, 400);
}
