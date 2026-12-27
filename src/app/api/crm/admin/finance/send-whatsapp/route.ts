import { NextRequest } from "next/server";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { verifyMasterRequest } from "@/lib/crm/master-auth";
import { dispatchRecoveryWhatsappMessage } from "@/lib/crm/recovery-store";
import { getSupabaseConfig } from "@/lib/crm/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/crm/admin/finance/send-whatsapp
 * Sends a payment receipt, open charge reminder, or financial summary directly to the client's WhatsApp
 * through the connected Master Evolution API instance (never disconnecting or modifying active sessions).
 */
export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }

  try {
    const auth = await verifyMasterRequest(request);
    if (!auth.authorized) {
      return privateJson({ error: "unauthorized", message: "Acesso restrito ao Painel Master." }, 401);
    }

    const body = await request.json().catch(() => ({}));
    const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
    let phone = typeof body.phone === "string" ? body.phone.replace(/\D/g, "") : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!message || message.length < 5) {
      return privateJson({ error: "missing_message", message: "Mensagem do comprovante/cobrança é obrigatória." }, 400);
    }

    if (phone.length < 10 && tenantId && UUID_RE.test(tenantId)) {
      const { url, serviceKey } = getSupabaseConfig();
      if (url && serviceKey) {
        try {
          const res = await fetch(
            `${url}/rest/v1/crm_tenant_settings?tenant_id=eq.${encodeURIComponent(tenantId)}&select=business_description&limit=1`,
            {
              headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
              cache: "no-store",
              signal: AbortSignal.timeout(5000),
            }
          );
          if (res.ok) {
            const rows = (await res.json()) as Array<{ business_description?: string | null }>;
            const raw = rows[0]?.business_description;
            if (raw && raw.trim().startsWith("{")) {
              const parsed = JSON.parse(raw) as { businessDetails?: { businessWhatsapp?: string } };
              phone = String(parsed?.businessDetails?.businessWhatsapp || "").replace(/\D/g, "");
            }
          }
        } catch {
          // Handled by phone validation below
        }
      }
    }

    if (phone.length < 10) {
      return privateJson(
        {
          error: "missing_whatsapp",
          message: "Esta empresa ainda não possui um número de WhatsApp cadastrado na ficha.",
        },
        400
      );
    }

    const normalized = phone.startsWith("55") ? phone : `55${phone}`;
    const dispatched = await dispatchRecoveryWhatsappMessage(normalized, "", "phone_verification", message);

    if (!dispatched.success) {
      return privateJson(
        {
          error: dispatched.error || "whatsapp_dispatch_failed",
          message:
            "Não foi possível enviar automaticamente pelo WhatsApp do CRM agora (verifique se o WhatsApp do Painel Master está conectado). Você pode abrir direto no WhatsApp Web.",
          fallbackWaUrl: `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`,
        },
        502
      );
    }

    return privateJson({
      success: true,
      sentTo: normalized,
      instanceUsed: dispatched.instanceUsed || null,
      message: "Enviado diretamente no WhatsApp do cliente com sucesso!",
    });
  } catch {
    return privateJson({ error: "internal_error", message: "Erro interno ao enviar mensagem no WhatsApp." }, 500);
  }
}
