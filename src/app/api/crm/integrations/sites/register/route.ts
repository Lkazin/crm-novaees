import { NextRequest, NextResponse } from "next/server";
import { ensureRedisReady } from "@/lib/crm/plans";
import { registerSiteIntegration } from "@/lib/crm/site-integrations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export async function POST(request: NextRequest) {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return jsonNoStore({ error: "json_required", message: "Envie JSON com Content-Type: application/json." }, 415);
  }

  // Basic per-IP rate limit via Redis
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";
  const redis = await ensureRedisReady();
  if (redis) {
    try {
      const rlKey = `crm:site-register:rl:${ip}`;
      const count = await redis.incr(rlKey);
      if (count === 1) await redis.expire(rlKey, 600);
      if (count > 20) {
        return jsonNoStore({ error: "rate_limited", message: "Muitas tentativas. Aguarde alguns minutos." }, 429);
      }
    } catch {}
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

  const result = await registerSiteIntegration({
    inviteToken: String(body.inviteToken ?? body.invite_token ?? ""),
    storeName: String(body.storeName ?? body.store_name ?? ""),
    storeWhatsapp: String(body.storeWhatsapp ?? body.store_whatsapp ?? ""),
    storeAddress: String(body.storeAddress ?? body.store_address ?? ""),
    storeUrl: String(body.storeUrl ?? body.store_url ?? ""),
    storeSegment: String(body.storeSegment ?? body.store_segment ?? ""),
    ownerName: String(body.ownerName ?? body.owner_name ?? ""),
    ownerEmail: String(body.ownerEmail ?? body.owner_email ?? ""),
  });

  if (!result.ok) {
    return jsonNoStore({ error: result.error, message: result.message }, result.statusHttp);
  }

  return jsonNoStore(
    {
      ok: true,
      siteId: result.siteId,
      siteCode: result.siteCode,
      apiKey: result.apiKey,
      apiKeyPrefix: result.apiKeyPrefix,
      status: result.status,
      message:
        "Loja registrada com sucesso! Agora ela já aparece na aba Aprovação de Lojas do Painel Master. Guarde a apiKey somente no servidor da loja.",
    },
    201
  );
}
