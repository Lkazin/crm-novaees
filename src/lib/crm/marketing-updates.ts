import "server-only";
import crypto from "node:crypto";
import { escapeHtml } from "./resend-email";
import { NOVAESWEB_SUPPORT_WHATSAPP_DIGITS, NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY } from "./support-contact";

export interface MarketingUnsubscribePayload {
  tenantId: string;
  email: string;
  iat: number;
}

export interface MarketingUpdateHistoryEntry {
  id: string;
  sentAt: string;
  subject: string;
  headline: string;
  messagePreview: string;
  segment: "all" | "active" | "trial";
  channels: {
    email: boolean;
    whatsapp: boolean;
  };
  totalTargeted: number;
  emailSent: number;
  emailFailed: number;
  whatsappQueued: number;
  whatsappCampaignId?: string | null;
}

const TENANT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveUnsubscribeSecret(explicitSecret?: string): string {
  const secret = (
    explicitSecret ??
    process.env.CRM_MASTER_SESSION_SECRET ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    ""
  ).trim();
  return secret;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Generates an HMAC-SHA256 signed token so a client can unsubscribe in 1 click
 * without logging in, while preventing anyone from unsubscribing another tenant.
 */
export function createMarketingUnsubscribeToken(
  tenantId: string,
  email: string,
  options?: { secret?: string; nowMs?: number }
): string {
  const secret = resolveUnsubscribeSecret(options?.secret);
  if (!secret || secret.length < 16) {
    throw new Error("marketing_unsubscribe_secret_missing");
  }
  const cleanTenant = String(tenantId || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const payloadObj: MarketingUnsubscribePayload = {
    tenantId: cleanTenant,
    email: cleanEmail,
    iat: Math.floor((options?.nowMs ?? Date.now()) / 1000),
  };
  const encoded = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", `nw-mkt-unsub:${secret}`)
    .update(encoded)
    .digest("hex");
  return `${encoded}.${sig}`;
}

export function verifyMarketingUnsubscribeToken(
  token: string,
  options?: { secret?: string }
): MarketingUnsubscribePayload | null {
  const secret = resolveUnsubscribeSecret(options?.secret);
  if (!secret || secret.length < 16) return null;

  const raw = String(token || "").trim();
  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0 || dotIdx === raw.length - 1) return null;

  const encoded = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sig)) return null;

  const expected = crypto
    .createHmac("sha256", `nw-mkt-unsub:${secret}`)
    .update(encoded)
    .digest("hex");
  if (!timingSafeEqualHex(sig, expected)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<MarketingUnsubscribePayload>;
    const tenantId = typeof parsed.tenantId === "string" ? parsed.tenantId.trim() : "";
    const email = typeof parsed.email === "string" ? parsed.email.trim().toLowerCase() : "";
    const iat = typeof parsed.iat === "number" ? parsed.iat : 0;
    if (!TENANT_UUID_RE.test(tenantId) || !email.includes("@")) return null;
    return { tenantId, email, iat };
  } catch {
    return null;
  }
}

export function maskEmailForPublicDisplay(email: string): string {
  const clean = String(email || "").trim().toLowerCase();
  const [local, domain] = clean.split("@");
  if (!local || !domain) return "***";
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

export function resolvePublicSiteBaseUrl(): string {
  const customDomain = (process.env.CRM_CUSTOM_DOMAIN || "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (customDomain) return `https://${customDomain}`;
  const explicit = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "");
  if (explicit) return explicit;
  return "https://crm.novaesweb.site";
}

export function buildMarketingUnsubscribeUrl(token: string, baseUrl = resolvePublicSiteBaseUrl()): string {
  return `${baseUrl.replace(/\/+$/, "")}/descadastrar?token=${encodeURIComponent(token)}`;
}

export function interpolateMarketingCopy(
  template: string,
  vars: { ownerName: string; storeName: string }
): string {
  const firstName = String(vars.ownerName || "").trim().split(/\s+/)[0] || "Cliente";
  const storeName = String(vars.storeName || "").trim() || "sua loja";
  return String(template || "")
    .replace(/\{\{\s*nome\s*\}\}/gi, firstName)
    .replace(/\{\{\s*loja\s*\}\}/gi, storeName);
}

function renderMessageHtmlParagraphs(message: string): string {
  const lines = String(message || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const blocks: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      blocks.push(`<div style="height:10px;"></div>`);
      continue;
    }
    const isBullet = /^[-•*]\s+/.test(trimmed);
    if (isBullet) {
      const text = escapeHtml(trimmed.replace(/^[-•*]\s+/, ""));
      blocks.push(
        `<div style="display:flex;gap:8px;margin:0 0 8px;color:#334155;font-size:15px;line-height:1.6;">` +
          `<span style="color:#7c3aed;font-weight:800;">•</span><span>${text}</span></div>`
      );
    } else {
      blocks.push(
        `<p style="margin:0 0 12px;color:#334155;font-size:15px;line-height:1.65;">${escapeHtml(trimmed)}</p>`
      );
    }
  }
  return blocks.join("");
}

export function sanitizeOptionalCtaUrl(rawUrl?: string | null): string | null {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return null;
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) return trimmed;
  return null;
}

export function buildMarketingUpdateEmail(params: {
  ownerName: string;
  storeName: string;
  subject: string;
  headline: string;
  message: string;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  unsubscribeUrl: string;
}): { subject: string; html: string; text: string } {
  const firstName = String(params.ownerName || "").trim().split(/\s+/)[0] || "Cliente";
  const subject = interpolateMarketingCopy(params.subject, {
    ownerName: params.ownerName,
    storeName: params.storeName,
  }).trim();
  const headline = interpolateMarketingCopy(params.headline, {
    ownerName: params.ownerName,
    storeName: params.storeName,
  }).trim();
  const interpolatedBody = interpolateMarketingCopy(params.message, {
    ownerName: params.ownerName,
    storeName: params.storeName,
  }).trim();

  const safeCtaUrl = sanitizeOptionalCtaUrl(params.ctaUrl);
  const safeCtaLabel = String(params.ctaLabel || "").trim() || "Ver novidade no Novaes CRM IA";
  const supportHref = `https://wa.me/${NOVAESWEB_SUPPORT_WHATSAPP_DIGITS}?text=${encodeURIComponent(
    `Olá! Recebi a novidade "${subject}" do Novaes CRM IA e gostaria de tirar uma dúvida.`
  )}`;

  const ctaHtml = safeCtaUrl
    ? `<div style="margin:26px 0 8px;text-align:center;">
        <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 26px;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;font-weight:800;font-size:15px;text-decoration:none;border-radius:12px;">
          ${escapeHtml(safeCtaLabel)}
        </a>
      </div>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 10px 30px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#5b21b6 0%,#7c3aed 55%,#ec4899 100%);padding:28px 28px 24px;color:#ffffff;">
              <div style="display:inline-block;background:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.3);padding:4px 11px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;">
                Novidades &amp; Atualizações · Novaes CRM IA
              </div>
              <h1 style="margin:12px 0 4px;font-size:23px;line-height:1.25;font-weight:900;color:#ffffff;">
                ${escapeHtml(headline || subject)}
              </h1>
              <p style="margin:0;font-size:13.5px;color:rgba(255,255,255,0.9);">
                Para ${escapeHtml(params.storeName || "sua loja")}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 22px;">
              <p style="margin:0 0 14px;font-size:15.5px;color:#0f172a;font-weight:700;">
                Olá, ${escapeHtml(firstName)}!
              </p>
              ${renderMessageHtmlParagraphs(interpolatedBody)}
              ${ctaHtml}
              <div style="margin-top:24px;padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;font-size:13px;color:#475569;line-height:1.55;">
                Ficou com alguma dúvida ou quer ajuda para aproveitar essa novidade na sua loja?
                <a href="${escapeHtml(supportHref)}" target="_blank" rel="noopener noreferrer" style="color:#6d28d9;font-weight:700;text-decoration:underline;">
                  Fale com o suporte no WhatsApp ${escapeHtml(NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}
                </a>.
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;">
              <p style="margin:0 0 8px;font-size:12px;color:#64748b;line-height:1.5;">
                Você recebeu este e-mail porque autorizou receber novidades, atualizações e ofertas do <strong>Novaes CRM IA</strong> (LGPD).
              </p>
              <p style="margin:0;font-size:12px;">
                <a href="${escapeHtml(params.unsubscribeUrl)}" target="_blank" rel="noopener noreferrer" style="color:#be123c;font-weight:700;text-decoration:underline;">
                  Cancelar recebimento de novidades (1 clique)
                </a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Novaes CRM IA — ${headline || subject}`,
    "",
    `Olá, ${firstName}!`,
    "",
    interpolatedBody,
    safeCtaUrl ? `\n${safeCtaLabel}: ${safeCtaUrl}` : "",
    `\nSuporte WhatsApp: ${NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}`,
    "",
    "---",
    "Você recebeu este e-mail porque autorizou receber novidades e atualizações do Novaes CRM IA.",
    `Para cancelar o recebimento com 1 clique: ${params.unsubscribeUrl}`,
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  return { subject, html, text };
}

export function buildMarketingUpdateWhatsappTemplate(params: {
  headline: string;
  message: string;
  ctaUrl?: string | null;
}): string {
  const safeCtaUrl = sanitizeOptionalCtaUrl(params.ctaUrl);
  // renderBroadcastMessage interpolates {{nome}}, {{empresa}}, {{plano}}
  const normalizedHeadline = params.headline.trim().replace(/\{\{\s*loja\s*\}\}/gi, "{{empresa}}");
  const normalizedBody = params.message.trim().replace(/\{\{\s*loja\s*\}\}/gi, "{{empresa}}");
  const parts = [
    `✨ *Novidade Novaes CRM IA — ${normalizedHeadline}*`,
    "",
    "Olá, {{nome}}!",
    "",
    normalizedBody,
  ];
  if (safeCtaUrl) {
    parts.push("", `🔗 Acesse aqui: ${safeCtaUrl}`);
  }
  parts.push(
    "",
    "_Você recebeu esta novidade porque autorizou receber atualizações da NovaesWeb. Para não receber mais novidades por aqui, responda SAIR._"
  );
  return parts.join("\n");
}
