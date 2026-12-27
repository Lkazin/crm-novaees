import { NextRequest } from "next/server";
import { isAllowedOrigin, privateJson, supabaseSettings } from "@/lib/crm/supabase-server";
import { verifyMasterRequest } from "@/lib/crm/master-auth";
import {
  listAllSupabaseAuthUsers,
  normalizePhone,
  maskPhone,
  saveClientRecoveryPhoneConfig,
  createRecoveryChallenge
} from "@/lib/crm/recovery-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/crm/admin/security/client-recovery
 * Lists all client accounts with their WhatsApp password recovery phone & verification status.
 */
export async function GET(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "forbidden" }, 403);
  }
  const auth = await verifyMasterRequest(request);
  if (!auth.authorized) return privateJson({ error: "unauthorized" }, 401);

  try {
    const { url } = supabaseSettings();
    const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
    if (!url || serviceKey.length < 30) {
      return privateJson({ error: "backend_not_configured" }, 503);
    }

    const [authUsers, rMemb, rTenants] = await Promise.all([
      listAllSupabaseAuthUsers(url, serviceKey),
      fetch(`${url}/rest/v1/crm_tenant_memberships?select=tenant_id,user_id,is_active`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store"
      }),
      fetch(`${url}/rest/v1/crm_tenants?select=id,name`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store"
      })
    ]);

    const memberships = rMemb.ok
      ? ((await rMemb.json()) as Array<{ tenant_id: string; user_id: string; is_active?: boolean }>)
      : [];
    const tenants = rTenants.ok
      ? ((await rTenants.json()) as Array<{ id: string; name: string }>)
      : [];
    const tenantMap = new Map(tenants.map(t => [t.id, t.name]));

    const items = authUsers.map(u => {
      const meta = u.user_metadata || {};
      const rawPhone =
        (typeof meta.recovery_whatsapp === "string" && meta.recovery_whatsapp.trim()) ||
        (typeof meta.recoveryWhatsapp === "string" && meta.recoveryWhatsapp.trim()) ||
        "";
      const phone = rawPhone ? normalizePhone(rawPhone) : "";
      const verified = Boolean(phone) && meta.recovery_whatsapp_verified === true;
      const stores = memberships
        .filter(m => m.user_id === u.id && m.is_active !== false)
        .map(m => tenantMap.get(m.tenant_id))
        .filter((n): n is string => Boolean(n));
      const name =
        (typeof meta.name === "string" && meta.name.trim()) ||
        (typeof meta.storeName === "string" && meta.storeName.trim()) ||
        (u.email ? u.email.split("@")[0] : "Cliente");

      return {
        userId: u.id,
        email: u.email || "",
        name,
        stores,
        phone,
        maskedPhone: phone ? maskPhone(phone) : "Não cadastrado",
        verified,
        updatedAt: typeof meta.recovery_whatsapp_updated_at === "string" ? meta.recovery_whatsapp_updated_at : null
      };
    });

    return privateJson({ clients: items });
  } catch (err) {
    return privateJson(
      { error: "internal_error", message: err instanceof Error ? err.message : "Erro ao listar números de recuperação." },
      500
    );
  }
}

/**
 * PATCH /api/crm/admin/security/client-recovery
 * Allows Master Admin to set or edit any client's WhatsApp password recovery number directly.
 */
export async function PATCH(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "forbidden" }, 403);
  }
  const auth = await verifyMasterRequest(request);
  if (!auth.authorized) return privateJson({ error: "unauthorized" }, 401);

  try {
    const body = await request.json();
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";

    if (!UUID_REGEX.test(userId)) {
      return privateJson({ error: "invalid_user_id", message: "Usuário inválido." }, 400);
    }

    const normalized = rawPhone ? normalizePhone(rawPhone) : "";
    if (rawPhone && normalized.length < 10) {
      return privateJson({ error: "invalid_phone", message: "Informe um número de WhatsApp válido com DDD (ex: 51999998888)." }, 400);
    }

    const saved = await saveClientRecoveryPhoneConfig(userId, normalized, Boolean(normalized));
    if (!saved) {
      return privateJson({ error: "save_failed", message: "Não foi possível salvar o WhatsApp de recuperação deste cliente." }, 500);
    }

    return privateJson({
      ok: true,
      userId,
      phone: normalized,
      maskedPhone: normalized ? maskPhone(normalized) : "Não cadastrado",
      verified: Boolean(normalized),
      message: normalized
        ? `WhatsApp de recuperação atualizado e ativado para ${maskPhone(normalized)}.`
        : "WhatsApp de recuperação removido com sucesso."
    });
  } catch {
    return privateJson({ error: "internal_error", message: "Erro ao atualizar WhatsApp de recuperação." }, 500);
  }
}

/**
 * POST /api/crm/admin/security/client-recovery
 * Sends a test/recovery 6-digit OTP code to a client's registered WhatsApp number.
 */
export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "forbidden" }, 403);
  }
  const auth = await verifyMasterRequest(request);
  if (!auth.authorized) return privateJson({ error: "unauthorized" }, 401);

  try {
    const body = await request.json();
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";

    if (!UUID_REGEX.test(userId) || !rawPhone) {
      return privateJson({ error: "invalid_input", message: "Cliente sem WhatsApp de recuperação cadastrado." }, 400);
    }

    const challenge = await createRecoveryChallenge("client", email || userId, rawPhone, userId);
    if (!challenge.success) {
      const msg = challenge.error === "whatsapp_instance_disconnected"
        ? "Nenhum WhatsApp está conectado no CRM no momento. Conecte um WhatsApp em CRM NovaesWeb → WhatsApp para enviar códigos."
        : "Não foi possível entregar o código de teste no WhatsApp deste cliente.";
      return privateJson({ error: challenge.error || "dispatch_failed", message: msg }, 503);
    }

    return privateJson({
      ok: true,
      maskedPhone: challenge.maskedPhone,
      message: `Código de 6 dígitos enviado com sucesso para ${challenge.maskedPhone}!`
    });
  } catch {
    return privateJson({ error: "internal_error", message: "Erro ao testar envio de código." }, 500);
  }
}
