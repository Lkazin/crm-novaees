import type { AgentConfig } from "./config";
import { getCachedContactLid, isLidSendUnsupported, markLidSendUnsupported } from "@/lib/crm/whatsapp-lid";

export type EvolutionSendConfig = Pick<AgentConfig, "evolutionUrl" | "evolutionKey" | "instance" | "sendFormat">;

export class EvolutionSendError extends Error {
  constructor(message: string, public readonly outcome: "rejected" | "uncertain") {
    super(message);
    this.name = "EvolutionSendError";
  }
}

export type SendResult = { messageId?: string };

export type EvolutionQuotedMessage = {
  key: {
    id: string;
    remoteJid?: string;
    fromMe?: boolean;
  };
  message?: {
    conversation?: string;
  };
};

export async function sendText(
  number: string,
  text: string,
  cfg: EvolutionSendConfig,
  targetInstance?: string,
  quoted?: EvolutionQuotedMessage
): Promise<SendResult> {
  const rawInstance = targetInstance || cfg.instance;
  const instance = encodeURIComponent(rawInstance);
  const endpoint = `${cfg.evolutionUrl}/message/sendText/${instance}`;

  let resolvedNumber = number;
  let usedCachedLid = false;
  if (!number.includes("@lid") && !isLidSendUnsupported(rawInstance)) {
    const cachedLid = await getCachedContactLid(rawInstance, number).catch(() => null);
    if (cachedLid) {
      resolvedNumber = cachedLid;
      usedCachedLid = true;
    }
  }

  const buildPayload = (targetNum: string) => {
    const targetQuoted = quoted
      ? {
          ...quoted,
          key: {
            ...quoted.key,
            remoteJid: targetNum.includes("@") ? targetNum : quoted.key.remoteJid
          }
        }
      : undefined;
    // Evolution v2 commonly accepts flat `text`; legacy installations can use textMessage.
    return cfg.sendFormat === "legacy"
      ? { number: targetNum, textMessage: { text }, ...(targetQuoted ? { options: { quoted: targetQuoted } } : {}) }
      : { number: targetNum, text, ...(targetQuoted ? { quoted: targetQuoted } : {}) };
  };

  const executePost = async (targetNum: string) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      return await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: cfg.evolutionKey },
        body: JSON.stringify(buildPayload(targetNum)),
        signal: controller.signal,
        cache: "no-store",
      });
    } finally {
      clearTimeout(timeout);
    }
  };

  let response = await executePost(resolvedNumber);
  if (!response.ok && usedCachedLid && response.status === 400) {
    console.warn(`[evolution-lid-fallback] HTTP 400 ao enviar texto via @lid em ${rawInstance}; tentando número padrão.`);
    markLidSendUnsupported(rawInstance);
    response = await executePost(number);
  }

  if (!response.ok) {
    console.error(`[evolution-send-error] HTTP ${response.status}`);
    let detail = "";
    try {
      const errJson = await response.json();
      detail = Array.isArray(errJson?.response?.message)
        ? errJson.response.message.join("; ")
        : (errJson?.message || errJson?.error || "");
    } catch {
      try {
        detail = await response.text();
      } catch {}
    }
    const fullMsg = `Evolution retornou HTTP ${response.status}${detail ? `: ${detail}` : ""}`;
    // A timeout or server error may happen after provider acceptance: do not retry/refund automatically.
    throw new EvolutionSendError(fullMsg, response.status >= 400 && response.status < 500 && response.status !== 408 ? "rejected" : "uncertain");
  }
  try {
    const data = await response.json();
    const messageId = data?.key?.id || data?.messageId || data?.id || undefined;
    if (messageId) {
      // Registra o eco IMEDIATAMENTE (antes de gravacoes de cota/banco) para que o webhook fromMe
      // nunca confunda bolhas 2/3, avisos de horario ou auto-close com resposta manual no celular.
      try {
        const { markOutboundEcho } = await import("@/lib/crm/chat-sync");
        await markOutboundEcho(String(messageId));
      } catch {}
    }
    return { messageId };
  } catch {
    return {};
  }
}

export type PresenceType = "composing" | "recording" | "paused" | "available" | "unavailable";

export async function sendPresence(
  number: string,
  presence: PresenceType = "composing",
  cfg: Pick<AgentConfig, "evolutionUrl" | "evolutionKey" | "instance">,
  targetInstance?: string,
  delayMs = 1000
): Promise<boolean> {
  const instance = encodeURIComponent(targetInstance || cfg.instance);
  const endpoint = `${cfg.evolutionUrl}/chat/sendPresence/${instance}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2_500);
  const safeDelay = presence === "paused" ? 0 : Math.min(Math.max(0, delayMs), 1500);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: cfg.evolutionKey },
      body: JSON.stringify({ number, presence, delay: safeDelay }),
      signal: controller.signal,
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Tempo de "digitando" proporcional ao tamanho da resposta, para o cliente ver
 * alguem escrevendo de verdade. Limitado para nao travar a fila:
 *   25ms por caractere, entre 1.5s e 6s.
 * Uma resposta de 120 caracteres fica ~3s, parecido com uma pessoa digitando.
 */
export function typingDurationFor(text: string): number {
  const chars = (text || "").trim().length;
  const ms = Math.round(chars * 25);
  return Math.max(1500, Math.min(6000, ms));
}

/**
 * Mantem o "digitando..." visivel durante a espera. Renovamos em janela curta
 * para nunca deixar o indicador preso no aparelho do cliente e encadeamos o
 * envio de `paused` apos qualquer requisicao `composing` em voo.
 */
export async function holdTypingPresence(
  number: string,
  cfg: Pick<AgentConfig, "evolutionUrl" | "evolutionKey" | "instance">,
  targetInstance?: string,
  intervalMs = 4000
): Promise<() => void> {
  const holdMs = Math.max(1000, Math.min(intervalMs, 1500));
  let stopped = false;
  let inflight: Promise<unknown> = sendPresence(number, "composing", cfg, targetInstance, holdMs).catch(() => {});
  const timer = setInterval(() => {
    if (stopped) return;
    inflight = inflight.then(() => {
      if (stopped) return;
      return sendPresence(number, "composing", cfg, targetInstance, holdMs).catch(() => {});
    });
  }, intervalMs);
  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    void inflight.finally(() => {
      void sendPresence(number, "paused", cfg, targetInstance, 0).catch(() => {});
    });
  };
}

export type EvolutionMediaPayload = {
  mediatype: "image" | "audio" | "document";
  mimetype: string;
  base64: string;
  fileName?: string;
  caption?: string;
};

export async function sendMedia(
  number: string,
  media: EvolutionMediaPayload,
  cfg: EvolutionSendConfig,
  targetInstance?: string,
  quoted?: EvolutionQuotedMessage
): Promise<SendResult> {
  const rawInstance = targetInstance || cfg.instance;
  const instance = encodeURIComponent(rawInstance);
  const cleanBase64 = media.base64.replace(/^data:[^;]+;base64,/, "").trim();
  const isAudio = media.mediatype === "audio";
  const endpoint = isAudio
    ? `${cfg.evolutionUrl}/message/sendWhatsAppAudio/${instance}`
    : `${cfg.evolutionUrl}/message/sendMedia/${instance}`;

  let resolvedNumber = number;
  let usedCachedLid = false;
  if (!number.includes("@lid") && !isLidSendUnsupported(rawInstance)) {
    const cachedLid = await getCachedContactLid(rawInstance, number).catch(() => null);
    if (cachedLid) {
      resolvedNumber = cachedLid;
      usedCachedLid = true;
    }
  }

  const buildPayload = (targetNum: string) => {
    const targetQuoted = quoted
      ? {
          ...quoted,
          key: {
            ...quoted.key,
            remoteJid: targetNum.includes("@") ? targetNum : quoted.key.remoteJid
          }
        }
      : undefined;
    return isAudio
      ? {
          number: targetNum,
          audio: cleanBase64,
          ...(targetQuoted ? { quoted: targetQuoted } : {})
        }
      : {
          number: targetNum,
          mediatype: media.mediatype,
          mimetype: media.mimetype,
          caption: media.caption || "",
          media: cleanBase64,
          fileName: media.fileName || (media.mediatype === "image" ? "imagem.png" : "arquivo"),
          ...(targetQuoted ? { quoted: targetQuoted } : {})
        };
  };

  const executePost = async (targetNum: string) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    try {
      return await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: cfg.evolutionKey },
        body: JSON.stringify(buildPayload(targetNum)),
        signal: controller.signal,
        cache: "no-store"
      });
    } finally {
      clearTimeout(timeout);
    }
  };

  let response = await executePost(resolvedNumber);
  if (!response.ok && usedCachedLid && response.status === 400) {
    console.warn(`[evolution-lid-fallback] HTTP 400 ao enviar mídia via @lid em ${rawInstance}; tentando número padrão.`);
    markLidSendUnsupported(rawInstance);
    response = await executePost(number);
  }

  if (!response.ok) {
    let detail = "";
    try {
      const errJson = await response.json();
      detail = Array.isArray(errJson?.response?.message)
        ? errJson.response.message.join("; ")
        : (errJson?.message || errJson?.error || "");
    } catch {
      try {
        detail = await response.text();
      } catch {}
    }
    const fullMsg = `Evolution mídia retornou HTTP ${response.status}${detail ? `: ${detail}` : ""}`;
    throw new EvolutionSendError(fullMsg, response.status >= 400 && response.status < 500 && response.status !== 408 ? "rejected" : "uncertain");
  }
  try {
    const data = await response.json();
    const messageId = data?.key?.id || data?.messageId || data?.id || undefined;
    if (messageId) {
      // Registra o eco IMEDIATAMENTE (antes de gravacoes de cota/banco) para que o webhook fromMe
      // nunca confunda bolhas 2/3, avisos de horario ou auto-close com resposta manual no celular.
      try {
        const { markOutboundEcho } = await import("@/lib/crm/chat-sync");
        await markOutboundEcho(String(messageId));
      } catch {}
    }
    return { messageId };
  } catch {
    return {};
  }
}
