import { NextRequest } from "next/server";
import { privateJson } from "@/lib/crm/supabase-server";
import {
  maskEmailForPublicDisplay,
  verifyMarketingUnsubscribeToken,
} from "@/lib/crm/marketing-updates";
import { loadTenantConfigByService } from "@/lib/crm/asaas-activation";
import { getSupabaseConfig } from "@/lib/crm/plans";
import { patchCrmConfig } from "@/lib/crm/tenant-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function loadTenantName(tenantId: string): Promise<string> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return "Sua loja";
  try {
    const res = await fetch(
      `${url}/rest/v1/crm_tenants?id=eq.${encodeURIComponent(tenantId)}&select=name&limit=1`,
      {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return "Sua loja";
    const rows = (await res.json()) as Array<{ name?: string }>;
    return rows[0]?.name?.trim() || "Sua loja";
  } catch {
    return "Sua loja";
  }
}

/**
 * GET /api/crm/public/marketing-unsubscribe?token=...
 * Validates a signed unsubscribe link and returns current consent status (no PII leaked).
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const verified = verifyMarketingUnsubscribeToken(token);
  if (!verified) {
    return privateJson(
      { ok: false, error: "invalid_token", message: "Link de descadastro inválido ou expirado." },
      400
    );
  }

  try {
    const [config, storeName] = await Promise.all([
      loadTenantConfigByService(verified.tenantId),
      loadTenantName(verified.tenantId),
    ]);
    const terms = (config as Record<string, unknown>).termsAcceptance as
      | { marketingConsent?: boolean }
      | undefined;

    return privateJson({
      ok: true,
      storeName,
      emailMasked: maskEmailForPublicDisplay(verified.email),
      currentlySubscribed: terms?.marketingConsent === true,
    });
  } catch {
    return privateJson(
      { ok: false, error: "lookup_failed", message: "Não foi possível consultar sua preferência agora." },
      500
    );
  }
}

/**
 * POST /api/crm/public/marketing-unsubscribe
 * Supports both JSON body ({ token, action?: "unsubscribe" | "resubscribe" })
 * and RFC 8058 One-Click Unsubscribe POST (?token=... with form body List-Unsubscribe=One-Click).
 * Strictly updates ONLY termsAcceptance.marketingConsent without touching any other tenant config.
 */
export async function POST(request: NextRequest) {
  let token = request.nextUrl.searchParams.get("token") ?? "";
  let action: "unsubscribe" | "resubscribe" = "unsubscribe";

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (typeof body.token === "string" && body.token.trim()) {
      token = body.token.trim();
    }
    if (body.action === "resubscribe") {
      action = "resubscribe";
    }
  }

  const verified = verifyMarketingUnsubscribeToken(token);
  if (!verified) {
    return privateJson(
      { ok: false, error: "invalid_token", message: "Link de descadastro inválido ou expirado." },
      400
    );
  }

  try {
    const [config, storeName] = await Promise.all([
      loadTenantConfigByService(verified.tenantId),
      loadTenantName(verified.tenantId),
    ]);

    const prevTerms = ((config as Record<string, unknown>).termsAcceptance || {}) as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const nextConsent = action === "resubscribe";

    await patchCrmConfig(verified.tenantId, {
      termsAcceptance: {
        ...prevTerms,
        marketingConsent: nextConsent,
        marketingConsentAt: nextConsent ? nowIso : null,
        marketingUnsubscribedAt: nextConsent ? null : nowIso,
      },
    });

    return privateJson({
      ok: true,
      storeName,
      emailMasked: maskEmailForPublicDisplay(verified.email),
      currentlySubscribed: nextConsent,
      message: nextConsent
        ? "Recebimento de novidades reativado com sucesso."
        : "Pronto! Seu e-mail foi removido da lista de novidades e ofertas do Novaes CRM IA.",
    });
  } catch {
    return privateJson(
      { ok: false, error: "update_failed", message: "Não foi possível salvar sua preferência agora. Tente novamente." },
      500
    );
  }
}
