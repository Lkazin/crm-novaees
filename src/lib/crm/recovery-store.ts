import "server-only";
import crypto from "crypto";
import { getRedis } from "./plans";
import { supabaseSettings } from "./supabase-server";
import { resolveMasterOwnTenant } from "./master-own-tenant";
import { saveMasterPassword, resetLoginAttempts, timingSafeMatch } from "./master-auth";
import { normalizeLocalServiceUrl } from "@/lib/runtime-url";
import { buildMasterRecoveryOtpEmail, resolveResendConfig, sendResendEmail } from "./resend-email";

// Types
export interface RecoveryChallenge {
  id: string;
  scope: "master" | "client";
  identifier: string; // "master" or user email
  userId?: string; // Supabase user ID if client
  phone: string;
  code: string;
  attemptsRemaining: number;
  expiresAt: number;
  createdAt: number;
}

export interface PhoneVerificationChallenge {
  id: string;
  actorId: string; // "master" or user ID
  scope: "master" | "client";
  phone: string;
  code: string;
  attemptsRemaining: number;
  expiresAt: number;
  createdAt: number;
}

export interface RecoveryTicket {
  ticket: string;
  scope: "master" | "client";
  identifier: string;
  userId?: string;
  expiresAt: number;
}

// In-Memory Fallback Stores
const inMemoryChallenges = new Map<string, RecoveryChallenge>();
const inMemoryPhoneVerifications = new Map<string, PhoneVerificationChallenge>();
const inMemoryTickets = new Map<string, RecoveryTicket>();

let inMemoryMasterRecoveryPhone = process.env.CRM_MASTER_RECOVERY_WHATSAPP || "5551981964238";
let inMemoryMasterRecoveryVerified = true;

/**
 * Normalizes a Brazilian phone number to standard international format (55XXXXXXXXXXX)
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return "55" + digits;
  }
  return digits;
}

/**
 * Builds Brazilian WhatsApp delivery candidates to handle accounts registered
 * with or without the 9th digit in Evolution API (common in DDDs like 51, 41, 48, 21, etc.).
 */
export function buildBrazilianWhatsappCandidates(normalizedPhone: string): string[] {
  const clean = normalizePhone(normalizedPhone);
  if (!clean) return [];
  const candidates = [clean];
  // 13 digits: 55 + DD + 9 + 8 digits -> fallback without the 9th digit (12 digits)
  const m13 = clean.match(/^55(\d{2})9(\d{8})$/);
  if (m13) {
    candidates.push(`55${m13[1]}${m13[2]}`);
  }
  // 12 digits: 55 + DD + 8 digits -> fallback with leading 9 (13 digits)
  const m12 = clean.match(/^55(\d{2})([6-9]\d{7})$/);
  if (m12) {
    candidates.push(`55${m12[1]}9${m12[2]}`);
  }
  return Array.from(new Set(candidates));
}

function maskSinglePhone(phone: string): string {
  const norm = normalizePhone(phone);
  if (!norm || norm.length < 8) return "Número não configurado";

  // E.g. 5551981964238 -> +55 (51) 9****-4238
  if (norm.startsWith("55") && norm.length >= 12) {
    const ddd = norm.slice(2, 4);
    const rest = norm.slice(4);
    const firstDigit = rest[0];
    const lastDigits = rest.slice(-4);
    return `+55 (${ddd}) ${firstDigit}****-${lastDigits}`;
  }

  // Fallback generic mask: keep first 4 and last 3
  const start = norm.slice(0, 4);
  const end = norm.slice(-3);
  return `${start}****${end}`;
}

/**
 * Masks a phone number (or multiple comma-separated phones) for secure UI display
 */
export function maskPhone(phone: string): string {
  if (!phone) return "Número não configurado";
  const items = phone.split(/[,;]/).map(p => p.trim()).filter(Boolean);
  if (items.length > 1) {
    return items.map(maskSinglePhone).join(" / ");
  }
  return maskSinglePhone(phone);
}

/**
 * Generates a cryptographically secure 6-digit OTP
 */
export function generateSecureOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Resolves live connected ("open") WhatsApp instances in Evolution API for sending OTP codes.
 * Priority:
 * 1. Official Master / NovaesWeb connected WhatsApp instance(s) (CRM NovaesWeb / env).
 * 2. Any other currently connected ("open") WhatsApp instance in the CRM so OTP delivery
 *    always uses whichever WhatsApp is actively connected right now.
 */
export async function resolveOfficialConnectedWhatsappInstances(
  evoUrl: string,
  evoKey: string
): Promise<string[]> {
  if (!evoUrl || !evoKey) return [];

  const preferred: string[] = [];
  const pushPreferred = (name: unknown) => {
    if (typeof name !== "string") return;
    const clean = name.trim();
    if (clean && !preferred.includes(clean)) preferred.push(clean);
  };

  pushPreferred(process.env.CRM_RECOVERY_INSTANCE);
  pushPreferred(process.env.MASTER_NOTIFICATION_INSTANCE);

  // Discover Master's own CRM WhatsApp channels from Supabase
  try {
    const { url } = supabaseSettings();
    const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
    if (url && serviceKey.length >= 30) {
      const tenant = await resolveMasterOwnTenant<{ id: string }>(async (path: string) => {
        const res = await fetch(`${url}/rest/v1/${path}`, {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store",
          signal: AbortSignal.timeout(4000)
        });
        if (!res.ok) return [];
        return (await res.json()) as { id: string }[];
      }).catch(() => null);

      if (tenant?.id) {
        const chRes = await fetch(
          `${url}/rest/v1/crm_channels?tenant_id=eq.${encodeURIComponent(tenant.id)}&select=instance_name,status&order=updated_at.desc`,
          {
            headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
            cache: "no-store",
            signal: AbortSignal.timeout(4000)
          }
        ).catch(() => null);

        if (chRes && chRes.ok) {
          const rows = (await chRes.json()) as Array<{ instance_name?: string; status?: string }>;
          for (const row of rows) {
            if (row.status === "connected" || row.status === "open") pushPreferred(row.instance_name);
          }
          for (const row of rows) {
            pushPreferred(row.instance_name);
          }
        }
      }
    }
  } catch {}

  pushPreferred(process.env.EVOLUTION_INSTANCE);

  // 1. Query Evolution API /instance/fetchInstances to discover ALL currently connected ("open") instances
  const openFromEvolution: string[] = [];
  try {
    const res = await fetch(`${evoUrl}/instance/fetchInstances`, {
      headers: { apikey: evoKey },
      cache: "no-store",
      signal: AbortSignal.timeout(5000)
    });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      for (const item of list as Array<Record<string, unknown>>) {
        const nested = item?.instance as Record<string, unknown> | undefined;
        const name = String(item?.name || nested?.instanceName || item?.instanceName || "").trim();
        const state = String(item?.connectionStatus || nested?.status || nested?.state || item?.state || "").toLowerCase();
        if (name && (state === "open" || state === "connected") && !openFromEvolution.includes(name)) {
          openFromEvolution.push(name);
        }
      }
    }
  } catch {}

  if (openFromEvolution.length > 0) {
    // Prioritize preferred/Master/NovaesWeb instances first, then any other connected CRM instance
    const ordered: string[] = [];
    for (const p of preferred) {
      const match = openFromEvolution.find(n => n.toLowerCase() === p.toLowerCase());
      if (match && !ordered.includes(match)) ordered.push(match);
    }
    for (const n of openFromEvolution) {
      if (n.toLowerCase().includes("novaes") && !ordered.includes(n)) ordered.push(n);
    }
    for (const n of openFromEvolution) {
      if (!ordered.includes(n)) ordered.push(n);
    }
    return ordered;
  }

  // 2. Fallback: verify connectionState directly on preferred candidates
  if (preferred.length === 0) return [];
  const checks = await Promise.all(
    preferred.map(async (inst) => {
      try {
        const stRes = await fetch(
          `${evoUrl}/instance/connectionState/${encodeURIComponent(inst)}`,
          {
            headers: { apikey: evoKey },
            cache: "no-store",
            signal: AbortSignal.timeout(4500)
          }
        );
        if (!stRes.ok) return { inst, open: false };
        const stJson = (await stRes.json().catch(() => null)) as
          | { instance?: { state?: string }; state?: string }
          | null;
        const state = String(stJson?.instance?.state ?? stJson?.state ?? "close").toLowerCase();
        return { inst, open: state === "open" || state === "connected" };
      } catch {
        return { inst, open: false };
      }
    })
  );

  return checks.filter(c => c.open).map(c => c.inst);
}

/**
 * Dispatches an OTP via WhatsApp using Evolution API to one or multiple phones
 */
export async function dispatchRecoveryWhatsappMessage(
  phone: string,
  code: string,
  reason: "password_recovery" | "phone_verification",
  customMessageText?: string
): Promise<{ success: boolean; error?: string; instanceUsed?: string }> {
  const rawList = phone.split(/[,;]/).map(p => p.trim()).filter(Boolean);
  const targetPhones = Array.from(new Set(rawList.map(p => normalizePhone(p)).filter(p => p.length >= 10)));

  if (targetPhones.length === 0) {
    return { success: false, error: "invalid_phone_number" };
  }

  const rawEvoUrl = process.env.EVOLUTION_API_URL || process.env.CRM_EVOLUTION_API_URL || "http://127.0.0.1:8080";
  const evoUrl = normalizeLocalServiceUrl(rawEvoUrl, "http://127.0.0.1:8080").replace(/\/$/, "");
  const evoKey = (process.env.EVOLUTION_API_KEY || process.env.CRM_EVOLUTION_API_KEY || "").trim();

  const messageText = customMessageText || (reason === "password_recovery"
    ? `🔐 *NovaesWeb CRM IA*\n\nRecebemos uma solicitação de recuperação de senha.\n\nSeu código de verificação é: *${code}*\n\nNão compartilhe este código com ninguém. Válido por 10 minutos.\n\nSe você não solicitou a recuperação, ignore esta mensagem.`
    : `🔐 *NovaesWeb CRM IA*\n\nConfirmação de WhatsApp de Recuperação de Senha.\n\nSeu código de verificação é: *${code}*\n\nVálido por 10 minutos. Digite este código no painel para ativar a proteção da sua conta.`);

  const shouldDispatch = !process.env.SKIP_WHATSAPP_DISPATCH && process.env.NODE_ENV !== "test" && !process.env.CI;
  if (!shouldDispatch) {
    return { success: true };
  }

  const openInstances = await resolveOfficialConnectedWhatsappInstances(evoUrl, evoKey);
  if (openInstances.length === 0) {
    console.warn("[recovery-otp-warn] No connected official Master WhatsApp instance found in Evolution API.");
    return { success: false, error: "whatsapp_instance_disconnected" };
  }

  try {
    for (const instance of openInstances) {
      const results = await Promise.allSettled(
        targetPhones.map(async (target) => {
          const candidates = buildBrazilianWhatsappCandidates(target);
          for (const candidate of candidates) {
            const res = await fetch(`${evoUrl}/message/sendText/${encodeURIComponent(instance)}`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                apikey: evoKey
              },
              body: JSON.stringify({
                number: candidate,
                text: messageText,
                options: { delay: 400, presence: "composing", linkPreview: false }
              }),
              signal: AbortSignal.timeout(8000)
            });

            if (res.ok) {
              console.log(`[recovery-otp-sent] WhatsApp message sent via "${instance}" to ${maskSinglePhone(candidate)}`);
              return true;
            }

            const errText = await res.text().catch(() => "");
            console.warn(`[recovery-otp-warn] Evolution API (${instance}) returned HTTP ${res.status} for ${maskSinglePhone(candidate)}: ${errText}`);
            // Retry alternate 9th-digit Brazilian variant only when Evolution says the JID does not exist
            if (res.status === 400 && errText.includes('"exists":false')) {
              continue;
            }
            break;
          }
          return false;
        })
      );

      const hasSuccess = results.some(r => r.status === "fulfilled" && r.value === true);
      if (hasSuccess) {
        return { success: true, instanceUsed: instance };
      }
    }

    return { success: false, error: "evolution_delivery_failed" };
  } catch (err) {
    console.warn("[recovery-otp-dispatch-err]", err);
    return { success: false, error: err instanceof Error ? err.message : "evolution_unreachable" };
  }
}

// =============================================================================
// CHALLENGE MANAGEMENT (IN-MEMORY + REDIS)
// =============================================================================

export async function createRecoveryChallenge(
  scope: "master" | "client",
  identifier: string,
  phone: string,
  userId?: string
): Promise<{ success: boolean; challengeId: string; maskedPhone: string; error?: string }> {
  const normalized = normalizePhone(phone);
  if (!normalized || normalized.length < 10) return { success: false, challengeId: "", maskedPhone: "", error: "phone_not_found" };

  const challengeId = crypto.randomUUID();
  const code = generateSecureOtp();
  const now = Date.now();
  const expiresAt = now + 10 * 60 * 1000; // 10 minutes

  const challenge: RecoveryChallenge = {
    id: challengeId,
    scope,
    identifier,
    userId,
    phone: normalized,
    code,
    attemptsRemaining: 3,
    expiresAt,
    createdAt: now
  };

  inMemoryChallenges.set(challengeId, challenge);

  try {
    const redis = getRedis();
    if (redis && redis.status !== "end") {
      await redis.set(`crm:rec_challenge:${challengeId}`, JSON.stringify(challenge), "EX", 600);
    }
  } catch {}

  const dispatchResult = await dispatchRecoveryWhatsappMessage(normalized, code, "password_recovery");
  if (!dispatchResult.success) {
    inMemoryChallenges.delete(challengeId);
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") await redis.del(`crm:rec_challenge:${challengeId}`);
    } catch {}
    console.warn(`[recovery-challenge] WhatsApp dispatch failed: ${dispatchResult.error}`);
    return {
      success: false,
      challengeId: "",
      maskedPhone: maskPhone(normalized),
      error: dispatchResult.error || "evolution_delivery_failed"
    };
  }

  return {
    success: true,
    challengeId,
    maskedPhone: maskPhone(normalized)
  };
}

function maskRecoveryEmail(email: string): string {
  const clean = String(email || "").trim().toLowerCase();
  const [local, domain] = clean.split("@");
  if (!local || !domain) return "***";
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

/**
 * Plan B for Master Admin password recovery: sends a 6-digit cryptographic OTP
 * strictly to the configured official Master email (MASTER_NOTIFICATION_EMAIL / novaesweb@gmail.com)
 * via Resend, reusing the exact same Redis challenge & single-use reset ticket store.
 */
export async function createMasterEmailRecoveryChallenge(): Promise<{
  success: boolean;
  challengeId: string;
  maskedEmail: string;
  error?: string;
}> {
  const { apiKey, masterEmail } = resolveResendConfig();
  const cleanEmail = String(masterEmail || "").trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { success: false, challengeId: "", maskedEmail: "", error: "master_email_not_configured" };
  }

  const shouldDispatch = !process.env.SKIP_EMAIL_DISPATCH && process.env.NODE_ENV !== "test" && !process.env.CI;
  if (shouldDispatch && !apiKey) {
    return { success: false, challengeId: "", maskedEmail: maskRecoveryEmail(cleanEmail), error: "resend_not_configured" };
  }

  const challengeId = crypto.randomUUID();
  const code = generateSecureOtp();
  const now = Date.now();
  const expiresAt = now + 10 * 60 * 1000;

  const challenge: RecoveryChallenge = {
    id: challengeId,
    scope: "master",
    identifier: "master",
    phone: `email:${cleanEmail}`,
    code,
    attemptsRemaining: 3,
    expiresAt,
    createdAt: now,
  };

  inMemoryChallenges.set(challengeId, challenge);
  try {
    const redis = getRedis();
    if (redis && redis.status !== "end") {
      await redis.set(`crm:rec_challenge:${challengeId}`, JSON.stringify(challenge), "EX", 600);
    }
  } catch {}

  if (shouldDispatch) {
    const mail = buildMasterRecoveryOtpEmail({ code, recipientEmail: cleanEmail });
    const sent = await sendResendEmail({
      to: cleanEmail,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
    if (!sent.ok) {
      inMemoryChallenges.delete(challengeId);
      try {
        const redis = getRedis();
        if (redis && redis.status !== "end") await redis.del(`crm:rec_challenge:${challengeId}`);
      } catch {}
      console.warn(`[master-email-otp] Resend dispatch failed: ${sent.error}`);
      return {
        success: false,
        challengeId: "",
        maskedEmail: maskRecoveryEmail(cleanEmail),
        error: sent.error || "resend_delivery_failed",
      };
    }
  }

  return {
    success: true,
    challengeId,
    maskedEmail: maskRecoveryEmail(cleanEmail),
  };
}

export async function verifyRecoveryChallenge(
  challengeId: string,
  inputCode: string
): Promise<{ success: boolean; ticket?: string; error?: string; attemptsRemaining?: number }> {
  let challenge = inMemoryChallenges.get(challengeId);

  if (!challenge) {
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") {
        const raw = await redis.get(`crm:rec_challenge:${challengeId}`);
        if (raw) challenge = JSON.parse(raw);
      }
    } catch {}
  }

  if (!challenge) {
    return { success: false, error: "challenge_expired_or_invalid" };
  }

  if (Date.now() > challenge.expiresAt) {
    inMemoryChallenges.delete(challengeId);
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") await redis.del(`crm:rec_challenge:${challengeId}`);
    } catch {}
    return { success: false, error: "code_expired" };
  }

  if (challenge.attemptsRemaining <= 0) {
    inMemoryChallenges.delete(challengeId);
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") await redis.del(`crm:rec_challenge:${challengeId}`);
    } catch {}
    return { success: false, error: "max_attempts_exceeded" };
  }

  // Check code timing-safe
  const cleanInput = inputCode.trim();
  const isMatch = cleanInput.length === 6 && timingSafeMatch(cleanInput, challenge.code);

  if (!isMatch) {
    challenge.attemptsRemaining -= 1;
    inMemoryChallenges.set(challengeId, challenge);
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") {
        await redis.set(`crm:rec_challenge:${challengeId}`, JSON.stringify(challenge), "EX", 600);
      }
    } catch {}

    if (challenge.attemptsRemaining <= 0) {
      return { success: false, error: "max_attempts_exceeded", attemptsRemaining: 0 };
    }
    return { success: false, error: "invalid_code", attemptsRemaining: challenge.attemptsRemaining };
  }

  // Code verified! Invalidate challenge immediately (anti-replay)
  inMemoryChallenges.delete(challengeId);
  try {
    const redis = getRedis();
    if (redis && redis.status !== "end") await redis.del(`crm:rec_challenge:${challengeId}`);
  } catch {}

  // Issue single-use recovery ticket (valid for 10 minutes)
  const ticket = crypto.randomBytes(32).toString("hex");
  const ticketRecord: RecoveryTicket = {
    ticket,
    scope: challenge.scope,
    identifier: challenge.identifier,
    userId: challenge.userId,
    expiresAt: Date.now() + 10 * 60 * 1000
  };

  inMemoryTickets.set(ticket, ticketRecord);
  try {
    const redis = getRedis();
    if (redis && redis.status !== "end") {
      await redis.set(`crm:rec_ticket:${ticket}`, JSON.stringify(ticketRecord), "EX", 600);
    }
  } catch {}

  return { success: true, ticket };
}

export async function consumeRecoveryTicket(
  ticket: string
): Promise<{ valid: boolean; scope?: "master" | "client"; identifier?: string; userId?: string; error?: string }> {
  let record = inMemoryTickets.get(ticket);
  if (!record) {
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") {
        const raw = await redis.get(`crm:rec_ticket:${ticket}`);
        if (raw) record = JSON.parse(raw);
      }
    } catch {}
  }

  if (!record) return { valid: false, error: "ticket_invalid_or_used" };
  if (Date.now() > record.expiresAt) {
    inMemoryTickets.delete(ticket);
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") await redis.del(`crm:rec_ticket:${ticket}`);
    } catch {}
    return { valid: false, error: "ticket_expired" };
  }

  // Invalidate ticket on consumption (Strict single-use)
  inMemoryTickets.delete(ticket);
  try {
    const redis = getRedis();
    if (redis && redis.status !== "end") await redis.del(`crm:rec_ticket:${ticket}`);
  } catch {}

  return {
    valid: true,
    scope: record.scope,
    identifier: record.identifier,
    userId: record.userId
  };
}

// =============================================================================
// PHONE VERIFICATION CHALLENGES (CONFIGURAÇÕES -> SEGURANÇA)
// =============================================================================

export async function createPhoneVerificationChallenge(
  actorId: string,
  scope: "master" | "client",
  phone: string
): Promise<{ success: boolean; challengeId: string; maskedPhone: string; error?: string }> {
  const normalized = normalizePhone(phone);
  if (!normalized || normalized.length < 10) {
    return { success: false, challengeId: "", maskedPhone: "", error: "invalid_phone_number" };
  }

  const challengeId = crypto.randomUUID();
  const code = generateSecureOtp();
  const now = Date.now();
  const expiresAt = now + 10 * 60 * 1000;

  const challenge: PhoneVerificationChallenge = {
    id: challengeId,
    actorId,
    scope,
    phone: normalized,
    code,
    attemptsRemaining: 3,
    expiresAt,
    createdAt: now
  };

  inMemoryPhoneVerifications.set(challengeId, challenge);
  try {
    const redis = getRedis();
    if (redis && redis.status !== "end") {
      await redis.set(`crm:phone_verif:${challengeId}`, JSON.stringify(challenge), "EX", 600);
    }
  } catch {}

  const dispatchResult = await dispatchRecoveryWhatsappMessage(normalized, code, "phone_verification");
  if (!dispatchResult.success) {
    inMemoryPhoneVerifications.delete(challengeId);
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") await redis.del(`crm:phone_verif:${challengeId}`);
    } catch {}
    return {
      success: false,
      challengeId: "",
      maskedPhone: maskPhone(normalized),
      error: dispatchResult.error || "evolution_delivery_failed"
    };
  }

  return {
    success: true,
    challengeId,
    maskedPhone: maskPhone(normalized)
  };
}

export async function verifyPhoneVerificationChallenge(
  challengeId: string,
  inputCode: string
): Promise<{ success: boolean; phone?: string; actorId?: string; scope?: "master" | "client"; error?: string }> {
  let challenge = inMemoryPhoneVerifications.get(challengeId);
  if (!challenge) {
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") {
        const raw = await redis.get(`crm:phone_verif:${challengeId}`);
        if (raw) challenge = JSON.parse(raw);
      }
    } catch {}
  }

  if (!challenge) return { success: false, error: "challenge_expired_or_invalid" };
  if (Date.now() > challenge.expiresAt) {
    inMemoryPhoneVerifications.delete(challengeId);
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") await redis.del(`crm:phone_verif:${challengeId}`);
    } catch {}
    return { success: false, error: "code_expired" };
  }

  const cleanInput = inputCode.trim();
  const isMatch = cleanInput.length === 6 && timingSafeMatch(cleanInput, challenge.code);
  if (!isMatch) {
    challenge.attemptsRemaining -= 1;
    if (challenge.attemptsRemaining <= 0) {
      inMemoryPhoneVerifications.delete(challengeId);
      try {
        const redis = getRedis();
        if (redis && redis.status !== "end") await redis.del(`crm:phone_verif:${challengeId}`);
      } catch {}
      return { success: false, error: "max_attempts_exceeded" };
    }
    inMemoryPhoneVerifications.set(challengeId, challenge);
    try {
      const redis = getRedis();
      if (redis && redis.status !== "end") {
        const remainingTtlSec = Math.max(60, Math.ceil((challenge.expiresAt - Date.now()) / 1000));
        await redis.set(`crm:phone_verif:${challengeId}`, JSON.stringify(challenge), "EX", remainingTtlSec);
      }
    } catch {}
    return { success: false, error: "invalid_code" };
  }

  // Validated!
  inMemoryPhoneVerifications.delete(challengeId);
  try {
    const redis = getRedis();
    if (redis && redis.status !== "end") await redis.del(`crm:phone_verif:${challengeId}`);
  } catch {}

  return {
    success: true,
    phone: challenge.phone,
    actorId: challenge.actorId,
    scope: challenge.scope
  };
}

// =============================================================================
// PERSISTENT STORAGE HELPERS
// =============================================================================

export async function getMasterRecoveryPhoneConfig(): Promise<{ phone: string; masked: string; verified: boolean }> {
  try {
    const { url } = supabaseSettings();
    const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || "";
    if (url && serviceKey.length >= 30) {
      const tenant = await resolveMasterOwnTenant<{ id: string }>(async (path: string) => {
        const res = await fetch(`${url}/rest/v1/${path}`, {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store"
        });
        if (!res.ok) return [];
        return await res.json() as { id: string }[];
      });

      if (tenant?.id) {
        const rSettings = await fetch(`${url}/rest/v1/crm_tenant_settings?tenant_id=eq.${tenant.id}&select=business_description&limit=1`, {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store"
        });
        if (rSettings.ok) {
          const rows = await rSettings.json() as Array<{ business_description?: string }>;
          if (rows[0]?.business_description) {
            try {
              const parsed = JSON.parse(rows[0].business_description);
              if (parsed?.securitySettings?.recoveryWhatsapp) {
                const phone = normalizePhone(parsed.securitySettings.recoveryWhatsapp);
                const verified = parsed.securitySettings.recoveryWhatsappVerified === true;
                inMemoryMasterRecoveryPhone = phone;
                inMemoryMasterRecoveryVerified = verified;
                return { phone, masked: maskPhone(phone), verified };
              }
            } catch {}
          }
        }
      }
    }
  } catch {}

  return {
    phone: inMemoryMasterRecoveryPhone,
    masked: maskPhone(inMemoryMasterRecoveryPhone),
    verified: inMemoryMasterRecoveryVerified
  };
}

export async function saveMasterRecoveryPhoneConfig(phone: string, verified: boolean): Promise<boolean> {
  const normalized = normalizePhone(phone);
  if (!normalized) return false;

  inMemoryMasterRecoveryPhone = normalized;
  inMemoryMasterRecoveryVerified = verified;

  try {
    const { url } = supabaseSettings();
    const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || "";
    if (url && serviceKey.length >= 30) {
      const tenant = await resolveMasterOwnTenant<{ id: string }>(async (path: string) => {
        const res = await fetch(`${url}/rest/v1/${path}`, {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store"
        });
        if (!res.ok) return [];
        return await res.json() as { id: string }[];
      });

      if (tenant?.id) {
        const rSettings = await fetch(`${url}/rest/v1/crm_tenant_settings?tenant_id=eq.${tenant.id}&select=business_description&limit=1`, {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store"
        });
        let currentDesc: Record<string, unknown> = {};
        if (rSettings.ok) {
          const rows = await rSettings.json() as Array<{ business_description?: string }>;
          if (rows[0]?.business_description) {
            try { currentDesc = JSON.parse(rows[0].business_description); } catch {}
          }
        }
        const updatedDesc = {
          ...currentDesc,
          securitySettings: {
            ...((currentDesc.securitySettings as Record<string, unknown>) || {}),
            recoveryWhatsapp: normalized,
            recoveryWhatsappVerified: verified,
            recoveryWhatsappUpdatedAt: new Date().toISOString()
          }
        };

        await fetch(`${url}/rest/v1/crm_tenant_settings?tenant_id=eq.${tenant.id}`, {
          method: "PATCH",
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ business_description: JSON.stringify(updatedDesc) })
        });
      }
    }
  } catch (err) {
    console.warn("[save-master-phone-warn]", err);
  }

  return true;
}

export async function getClientRecoveryPhoneConfig(userId: string): Promise<{ phone: string; masked: string; verified: boolean }> {
  try {
    const { url } = supabaseSettings();
    const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || "";
    if (url && serviceKey.length >= 30 && userId) {
      const res = await fetch(`${url}/auth/v1/admin/users/${userId}`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store"
      });
      if (res.ok) {
        const userData = await res.json() as { user_metadata?: Record<string, unknown> };
        const rawPhone =
          (typeof userData.user_metadata?.recovery_whatsapp === "string" && userData.user_metadata.recovery_whatsapp.trim()) ||
          (typeof userData.user_metadata?.recoveryWhatsapp === "string" && userData.user_metadata.recoveryWhatsapp.trim()) ||
          "";
        const phone = rawPhone ? normalizePhone(rawPhone) : "";
        const verified = userData.user_metadata?.recovery_whatsapp_verified === true;
        if (phone) {
          return { phone, masked: maskPhone(phone), verified };
        }
      }
    }
  } catch {}

  return { phone: "", masked: "Não cadastrado", verified: false };
}

export async function saveClientRecoveryPhoneConfig(userId: string, phone: string, verified: boolean): Promise<boolean> {
  const normalized = normalizePhone(phone);
  try {
    const { url } = supabaseSettings();
    const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || "";
    if (url && serviceKey.length >= 30 && userId) {
      // 1. Fetch current user metadata
      const rGet = await fetch(`${url}/auth/v1/admin/users/${userId}`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store"
      });
      if (!rGet.ok) return false;
      const curUser = await rGet.json() as { user_metadata?: Record<string, unknown> };
      const updatedMeta = {
        ...(curUser.user_metadata || {}),
        recovery_whatsapp: normalized,
        recoveryWhatsapp: normalized,
        recovery_whatsapp_verified: Boolean(normalized) && verified,
        recovery_whatsapp_updated_at: new Date().toISOString()
      };

      // 2. Update user metadata
      const rPut = await fetch(`${url}/auth/v1/admin/users/${userId}`, {
        method: "PUT",
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ user_metadata: updatedMeta })
      });
      return rPut.ok;
    }
  } catch (err) {
    console.warn("[save-client-phone-warn]", err);
  }
  return false;
}

export type SupabaseAuthUserRecord = {
  id: string;
  email?: string;
  created_at?: string;
  last_sign_in_at?: string | null;
  banned_until?: string | null;
  user_metadata?: Record<string, unknown>;
};

/**
 * Paginated fetch of all Supabase Auth users (avoids 200/500 truncation on large workspaces).
 */
export async function listAllSupabaseAuthUsers(
  url: string,
  serviceKey: string,
  perPage = 200,
  maxPages = 50
): Promise<SupabaseAuthUserRecord[]> {
  const allUsers: SupabaseAuthUserRecord[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=${perPage}`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(9000)
    });
    if (!res.ok) break;
    const data = (await res.json()) as { users?: SupabaseAuthUserRecord[]; nextPage?: number | null };
    const batch = Array.isArray(data?.users) ? data.users : [];
    allUsers.push(...batch);
    if (batch.length < perPage || data?.nextPage === null) break;
  }
  return allUsers;
}

/**
 * Finds user ID and recovery phone by email from Supabase Auth (paginated across all pages).
 */
export async function findUserRecoveryPhoneByEmail(email: string): Promise<{ userId: string; phone: string; verified: boolean } | null> {
  try {
    const { url } = supabaseSettings();
    const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || "";
    if (url && serviceKey.length >= 30) {
      const targetEmail = email.toLowerCase().trim();
      const users = await listAllSupabaseAuthUsers(url, serviceKey);
      const found = users.find(u => u.email?.toLowerCase().trim() === targetEmail);
      if (found) {
        const rawPhone =
          (typeof found.user_metadata?.recovery_whatsapp === "string" && found.user_metadata.recovery_whatsapp.trim()) ||
          (typeof found.user_metadata?.recoveryWhatsapp === "string" && found.user_metadata.recoveryWhatsapp.trim()) ||
          "";
        const phone = rawPhone ? normalizePhone(rawPhone) : "";
        const verified = found.user_metadata?.recovery_whatsapp_verified === true;
        return { userId: found.id, phone, verified };
      }
    }
  } catch {}
  return null;
}

/**
 * Applies the definitive permanent new password
 */
export async function applyDefinitivePasswordReset(
  ticket: string,
  newPassword: string,
  ip = "127.0.0.1"
): Promise<{ success: boolean; scope?: "master" | "client"; error?: string }> {
  if (!newPassword || newPassword.length < 8 || newPassword.length > 256) {
    return { success: false, error: "invalid_password_length" };
  }

  const consumption = await consumeRecoveryTicket(ticket);
  if (!consumption.valid || !consumption.scope) {
    return { success: false, error: consumption.error || "invalid_ticket" };
  }

  if (consumption.scope === "master") {
    await saveMasterPassword(newPassword);
    await resetLoginAttempts(ip, true);
    return { success: true, scope: "master" };
  }

  // Client Scope
  if (consumption.scope === "client" && consumption.userId) {
    const { url } = supabaseSettings();
    const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || "";
    if (!url || serviceKey.length < 30) {
      return { success: false, error: "service_not_configured" };
    }

    const rPut = await fetch(`${url}/auth/v1/admin/users/${consumption.userId}`, {
      method: "PUT",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ password: newPassword })
    });

    if (!rPut.ok) {
      return { success: false, error: "supabase_password_update_failed" };
    }

    await resetLoginAttempts(ip, false);
    return { success: true, scope: "client" };
  }

  return { success: false, error: "unsupported_scope" };
}
