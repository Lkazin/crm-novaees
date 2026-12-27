const LID_PATTERN = /^\d{6,24}@lid$/i;
const LID_TTL_MS = 24 * 60 * 60 * 1000;
const UNSUPPORTED_TTL_MS = 10 * 60 * 1000;

const lidMemoryCache = new Map<string, { lid: string; expiresAt: number }>();
const unsupportedLidInstances = new Map<string, number>();

function normalizeInstance(instance: string): string {
  return (instance || "").trim().toLowerCase();
}

export function brPhoneVariants(rawPhone: string): string[] {
  const clean = (rawPhone || "").replace(/@.*$/, "").split(":")[0].trim();
  const variants = new Set<string>();
  const digits = clean.replace(/\D/g, "");
  if (digits) {
    variants.add(digits);
    const brWith9 = digits.match(/^55(\d{2})9(\d{8})$/);
    if (brWith9) variants.add(`55${brWith9[1]}${brWith9[2]}`);
    const brWithout9 = digits.match(/^55(\d{2})(\d{8})$/);
    if (brWithout9) variants.add(`55${brWithout9[1]}9${brWithout9[2]}`);
  }
  return Array.from(variants);
}

export function canonicalPhoneKey(rawPhone: string): string {
  const digits = (rawPhone || "").replace(/@.*$/, "").split(":")[0].replace(/\D/g, "");
  if (!digits || digits.length < 10 || digits.length > 15) return "";
  const brWith9 = digits.match(/^55(\d{2})9(\d{8})$/);
  if (brWith9) return `55${brWith9[1]}${brWith9[2]}`;
  return digits;
}

export function normalizeLid(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const base = trimmed.includes(":") ? `${trimmed.split(":")[0]}@${trimmed.split("@")[1] || ""}` : trimmed;
  return LID_PATTERN.test(base) ? base.toLowerCase() : "";
}

function normalizePhoneFromJid(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.endsWith("@lid") || trimmed.endsWith("@g.us") || trimmed.endsWith("@newsletter") || trimmed === "status@broadcast") {
    return "";
  }
  const digits = trimmed.replace(/@.*$/, "").split(":")[0].replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 ? digits : "";
}

export function isLidSendUnsupported(instance: string): boolean {
  const norm = normalizeInstance(instance);
  if (!norm) return false;
  const exp = unsupportedLidInstances.get(norm);
  if (!exp) return false;
  if (exp <= Date.now()) {
    unsupportedLidInstances.delete(norm);
    return false;
  }
  return true;
}

export function markLidSendUnsupported(instance: string): void {
  const norm = normalizeInstance(instance);
  if (!norm) return;
  unsupportedLidInstances.set(norm, Date.now() + UNSUPPORTED_TTL_MS);
}

export function clearLidCacheForTests(): void {
  lidMemoryCache.clear();
  unsupportedLidInstances.clear();
}

export async function rememberContactLid(instance: string, phone: string, lid: string): Promise<boolean> {
  const normInst = normalizeInstance(instance);
  const canonPhone = canonicalPhoneKey(phone);
  const validLid = normalizeLid(lid);
  if (!normInst || !canonPhone || !validLid) return false;

  const cacheKey = `${normInst}:${canonPhone}`;
  const now = Date.now();
  lidMemoryCache.set(cacheKey, { lid: validLid, expiresAt: now + LID_TTL_MS });
  if (lidMemoryCache.size > 2000) {
    for (const [k, v] of lidMemoryCache.entries()) {
      if (v.expiresAt <= now) lidMemoryCache.delete(k);
    }
  }

  if (process.env.CRM_REDIS_URL) {
    try {
      const { ensureRedisReady } = await import("./plans");
      const redis = await ensureRedisReady();
      if (redis) {
        await redis.set(`crm:wa:lid:${normInst}:${canonPhone}`, validLid, "EX", 86400);
      }
    } catch {}
  }
  return true;
}

export async function getCachedContactLid(instance: string, phone: string): Promise<string | null> {
  const normInst = normalizeInstance(instance);
  const canonPhone = canonicalPhoneKey(phone);
  if (!normInst || !canonPhone) return null;

  const cacheKey = `${normInst}:${canonPhone}`;
  const mem = lidMemoryCache.get(cacheKey);
  if (mem) {
    if (mem.expiresAt > Date.now()) return mem.lid;
    lidMemoryCache.delete(cacheKey);
  }

  if (process.env.CRM_REDIS_URL) {
    try {
      const { ensureRedisReady } = await import("./plans");
      const redis = await ensureRedisReady();
      if (redis) {
        const stored = await redis.get(`crm:wa:lid:${normInst}:${canonPhone}`);
        const validLid = normalizeLid(stored);
        if (validLid) {
          lidMemoryCache.set(cacheKey, { lid: validLid, expiresAt: Date.now() + LID_TTL_MS });
          return validLid;
        }
      }
    } catch {}
  }

  return null;
}

export type WebhookLidInfo = {
  instance: string;
  phone: string;
  lid: string;
  addressingMode: string;
  messageId: string;
};

export function extractLidFromWebhookPayload(payload: unknown): WebhookLidInfo | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const rec = payload as Record<string, unknown>;
  const data = rec.data && typeof rec.data === "object" && !Array.isArray(rec.data)
    ? (rec.data as Record<string, unknown>)
    : null;
  if (!data) return null;

  const key = data.key && typeof data.key === "object" && !Array.isArray(data.key)
    ? (data.key as Record<string, unknown>)
    : null;

  const instance = String(rec.instance ?? rec.instanceName ?? data.instance ?? "").trim();
  const candidates = [
    key?.remoteJid,
    key?.remoteJidAlt,
    key?.senderLid,
    key?.lid,
    key?.participant,
    key?.participantAlt,
    key?.senderPn,
    data.remoteJid,
    data.remoteJidAlt,
    data.senderPn,
    data.lid
  ];

  let lid = "";
  let phone = "";
  for (const c of candidates) {
    if (!lid) lid = normalizeLid(c);
    if (!phone) phone = normalizePhoneFromJid(c);
  }

  const addressingMode = String(key?.addressingMode ?? data.addressingMode ?? "").trim().toLowerCase();
  const messageId = String(key?.id ?? data.keyId ?? "").trim();

  if (!instance && !lid && !phone && !addressingMode) return null;
  return { instance, phone, lid, addressingMode, messageId };
}

function recordMatchesPhoneVariants(obj: unknown, variantSet: Set<string>): boolean {
  if (!obj || typeof obj !== "object") return false;
  const rec = obj as Record<string, unknown>;
  const directFields = [
    rec.remoteJid,
    rec.remoteJidAlt,
    rec.senderPn,
    rec.participantAlt,
    rec.phoneNumber,
    rec.number,
    rec.jid,
    rec.id
  ];
  for (const field of directFields) {
    const ph = normalizePhoneFromJid(field);
    if (ph && variantSet.has(ph)) return true;
  }
  const keyObj = rec.key && typeof rec.key === "object" ? (rec.key as Record<string, unknown>) : null;
  if (keyObj && recordMatchesPhoneVariants(keyObj, variantSet)) return true;
  const lastMsg = rec.lastMessage && typeof rec.lastMessage === "object" ? (rec.lastMessage as Record<string, unknown>) : null;
  if (lastMsg && recordMatchesPhoneVariants(lastMsg, variantSet)) return true;
  return false;
}

function extractLidFromRecord(obj: unknown): string {
  if (!obj || typeof obj !== "object") return "";
  const rec = obj as Record<string, unknown>;
  const direct =
    normalizeLid(rec.lid) ||
    normalizeLid(rec.remoteJid) ||
    normalizeLid(rec.remoteJidAlt) ||
    normalizeLid(rec.jid) ||
    normalizeLid(rec.id);
  if (direct) return direct;
  const lastMsg = rec.lastMessage && typeof rec.lastMessage === "object" ? (rec.lastMessage as Record<string, unknown>) : null;
  const keyObj = lastMsg?.key && typeof lastMsg.key === "object" ? (lastMsg.key as Record<string, unknown>) : null;
  if (keyObj) {
    return normalizeLid(keyObj.remoteJid) || normalizeLid(keyObj.remoteJidAlt) || normalizeLid(keyObj.lid);
  }
  return "";
}

export async function discoverAndCacheContactLid(params: {
  instance: string;
  phone: string;
  evolutionUrl: string;
  evolutionKey: string;
  messageId?: string;
  forceRefresh?: boolean;
}): Promise<string | null> {
  const { instance, phone, evolutionUrl, evolutionKey, messageId, forceRefresh } = params;
  const normInst = normalizeInstance(instance);
  const canonPhone = canonicalPhoneKey(phone);
  if (!normInst || !canonPhone || !evolutionUrl || !evolutionKey) return null;

  if (!forceRefresh) {
    const cached = await getCachedContactLid(normInst, canonPhone);
    if (cached) return cached;
  }

  const baseUrl = evolutionUrl.replace(/\/+$/, "");
  const encodedInst = encodeURIComponent(instance);
  const headers = { apikey: evolutionKey, "Content-Type": "application/json" };
  const variants = brPhoneVariants(phone);
  const variantSet = new Set(variants);

  // 1. Check /chat/whatsappNumbers/{instance} (fast, returns { exists, jid, lid } on modern Baileys)
  try {
    const rNums = await fetch(`${baseUrl}/chat/whatsappNumbers/${encodedInst}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ numbers: variants }),
      cache: "no-store",
      signal: AbortSignal.timeout(2500)
    });
    if (rNums.ok) {
      const data = await rNums.json().catch(() => null);
      const list = Array.isArray(data) ? data : [];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Record<string, unknown>;
        const lid = normalizeLid(rec.lid) || normalizeLid(rec.jid) || normalizeLid(rec.remoteJid);
        if (lid) {
          await rememberContactLid(normInst, canonPhone, lid);
          return lid;
        }
      }
    }
  } catch {}

  // 2. Check /chat/findChats/{instance} (matches exact incoming messageId or phone variants)
  try {
    const rChats = await fetch(`${baseUrl}/chat/findChats/${encodedInst}`, {
      method: "POST",
      headers,
      body: JSON.stringify({}),
      cache: "no-store",
      signal: AbortSignal.timeout(3000)
    });
    if (rChats.ok) {
      const data = await rChats.json().catch(() => null);
      const chats = Array.isArray(data) ? data : [];

      if (messageId) {
        for (const chat of chats) {
          if (!chat || typeof chat !== "object") continue;
          const rec = chat as Record<string, unknown>;
          const lastMsg = rec.lastMessage && typeof rec.lastMessage === "object" ? (rec.lastMessage as Record<string, unknown>) : null;
          const keyObj = lastMsg?.key && typeof lastMsg.key === "object" ? (lastMsg.key as Record<string, unknown>) : null;
          const lastMsgId = String(keyObj?.id ?? lastMsg?.id ?? "").trim();
          if (lastMsgId && lastMsgId === messageId) {
            const lid = extractLidFromRecord(rec);
            if (lid) {
              await rememberContactLid(normInst, canonPhone, lid);
              return lid;
            }
          }
        }
      }

      for (const chat of chats) {
        if (!chat || typeof chat !== "object") continue;
        const lid = extractLidFromRecord(chat);
        if (lid && recordMatchesPhoneVariants(chat, variantSet)) {
          await rememberContactLid(normInst, canonPhone, lid);
          return lid;
        }
      }
    }
  } catch {}

  // 3. Check /chat/findContacts/{instance}
  try {
    const rContacts = await fetch(`${baseUrl}/chat/findContacts/${encodedInst}`, {
      method: "POST",
      headers,
      body: JSON.stringify({}),
      cache: "no-store",
      signal: AbortSignal.timeout(2500)
    });
    if (rContacts.ok) {
      const data = await rContacts.json().catch(() => null);
      const contacts = Array.isArray(data) ? data : [];
      for (const contact of contacts) {
        if (!contact || typeof contact !== "object") continue;
        const lid = extractLidFromRecord(contact);
        if (lid && recordMatchesPhoneVariants(contact, variantSet)) {
          await rememberContactLid(normInst, canonPhone, lid);
          return lid;
        }
      }
    }
  } catch {}

  return null;
}
