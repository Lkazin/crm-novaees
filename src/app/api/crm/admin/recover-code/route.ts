import { NextRequest, NextResponse } from "next/server";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import {
  MASTER_COOKIE_NAME,
  MASTER_SESSION_TTL_SEC,
  signMasterToken,
  saveMasterPassword,
  validateAndConsumeMasterOtp,
  extractClientIp,
  isMasterOtpBlocked,
  recordFailedMasterOtpAttempt
} from "@/lib/crm/master-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin, request.url)) return privateJson({ error: "origin_forbidden" }, 403);

  try {
    const ip = extractClientIp(request);

    if (await isMasterOtpBlocked(ip)) {
      return privateJson({
        error: "too_many_attempts",
        message: "Muitas tentativas de código incorretas. Aguarde 15 minutos antes de tentar novamente."
      }, 429);
    }

    const body = await request.json().catch(() => ({}));
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword.trim() : "";
    const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword.trim() : "";

    if (!code || !/^\d{6}$/.test(code)) {
      return privateJson({
        error: "invalid_code_format",
        message: "O código de segurança deve conter exatamente 6 dígitos numéricos."
      }, 400);
    }

    if (!newPassword || newPassword.length < 8) {
      return privateJson({
        error: "password_too_short",
        message: "A nova senha deve ter pelo menos 8 caracteres."
      }, 400);
    }

    if (newPassword !== confirmPassword) {
      return privateJson({
        error: "password_mismatch",
        message: "A confirmação da nova senha não confere."
      }, 400);
    }

    // Validate OTP and consume it atomically (memory + Redis, bound to IP)
    const isValid = await validateAndConsumeMasterOtp(code, ip);
    if (!isValid) {
      const blocked = await recordFailedMasterOtpAttempt(ip);
      if (blocked) {
        return privateJson({
          error: "too_many_attempts",
          message: "Código incorreto repetido muitas vezes. Validação bloqueada temporariamente por 15 minutos."
        }, 429);
      }
      return privateJson({
        error: "invalid_or_expired_code",
        message: "Código de segurança incorreto ou expirado. Verifique a mensagem mais recente no seu WhatsApp."
      }, 400);
    }

    // Save new master password in cache and memory
    await saveMasterPassword(newPassword);

    // Dispatch WhatsApp confirmation using official saved recovery phone & live connected CRM instance
    if (!process.env.SKIP_WHATSAPP_DISPATCH && process.env.NODE_ENV !== "test" && !process.env.CI) {
      try {
        const { getMasterRecoveryPhoneConfig, dispatchRecoveryWhatsappMessage } = await import("@/lib/crm/recovery-store");
        const cfg = await getMasterRecoveryPhoneConfig().catch(() => null);
        const target = cfg?.phone || process.env.CRM_MASTER_RECOVERY_WHATSAPP || process.env.MASTER_RECOVERY_PHONE || "";
        if (target) {
          const confirmMsg = `✅ *NovaesWeb CRM - Senha Master Atualizada*\n\nA senha de administrador Master foi redefinida com sucesso.\nSeu acesso administrativo foi desbloqueado com segurança.`;
          await dispatchRecoveryWhatsappMessage(target, "000000", "password_recovery", confirmMsg).catch(() => {});
        }
      } catch {}
    }

    // Issue Master session token
    const token = signMasterToken("master_admin", true);
    const response = NextResponse.json({
      success: true,
      role: "master",
      redirectTo: "/admin",
      message: "Acesso desbloqueado e senha atualizada com sucesso!"
    });

    const fwdProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    const isLocal = request.nextUrl.hostname.includes("localhost") || request.nextUrl.hostname.includes("127.0.0.1");
    const isSecure = !isLocal && (fwdProto === "https" || request.nextUrl.protocol === "https:");

    response.cookies.set({
      name: MASTER_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isSecure,
      sameSite: "lax",
      path: "/",
      maxAge: MASTER_SESSION_TTL_SEC
    });
    response.cookies.set("nw_crm_session", "", {
      httpOnly: true,
      secure: isSecure,
      sameSite: "lax",
      path: "/",
      maxAge: 0
    });

    return response;
  } catch {
    return privateJson({ error: "recovery_failed" }, 500);
  }
}

