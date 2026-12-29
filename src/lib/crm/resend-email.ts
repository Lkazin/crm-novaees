import "server-only";
import { NOVAESWEB_SUPPORT_WHATSAPP_DIGITS, NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY } from "./support-contact";

export interface ResendAttachment {
  filename: string;
  content: string; // base64-encoded content
}

export interface ResendSendParams {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  from?: string;
  attachments?: ResendAttachment[];
  headers?: Record<string, string>;
}

export interface ResendSendResult {
  ok: boolean;
  id?: string;
  skipped?: boolean;
  error?: string;
}

export interface TrialSignupEmailPayload {
  storeName: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  panelUrl: string;
  trialExpiresAt: string;
  interestedPlanLabel?: string;
  niche?: string;
}

const DEFAULT_FROM_EMAIL = "Novaes CRM IA <contato@send.novaesweb.site>";
const DEFAULT_MASTER_EMAIL = "novaesweb@gmail.com";

export function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBrPhoneDisplay(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  const br = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  if (br.length === 11) return `(${br.slice(0, 2)}) ${br.slice(2, 7)}-${br.slice(7)}`;
  if (br.length === 10) return `(${br.slice(0, 2)}) ${br.slice(2, 6)}-${br.slice(6)}`;
  return raw;
}

function formatWhatsappHref(raw: string, text?: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  const full = digits.startsWith("55") ? digits : `55${digits}`;
  const qs = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${full}${qs}`;
}

export function resolveResendConfig(): {
  apiKey: string;
  fromEmail: string;
  masterEmail: string;
} {
  return {
    apiKey: (process.env.RESEND_API_KEY || "").trim(),
    fromEmail: (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim(),
    masterEmail: (process.env.MASTER_NOTIFICATION_EMAIL || DEFAULT_MASTER_EMAIL).trim(),
  };
}

export async function sendResendEmail(
  params: ResendSendParams,
  fetchImpl: typeof fetch = fetch
): Promise<ResendSendResult> {
  const { apiKey, fromEmail } = resolveResendConfig();
  if (!apiKey) {
    return { ok: false, skipped: true, error: "resend_api_key_not_configured" };
  }

  const toList = (Array.isArray(params.to) ? params.to : [params.to])
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

  if (toList.length === 0) {
    return { ok: false, error: "invalid_recipient_email" };
  }

  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: params.from || fromEmail,
        to: toList,
        subject: params.subject,
        html: params.html,
        ...(params.text ? { text: params.text } : {}),
        ...(params.replyTo ? { reply_to: params.replyTo } : {}),
        ...(params.attachments && params.attachments.length > 0 ? { attachments: params.attachments } : {}),
        ...(params.headers && Object.keys(params.headers).length > 0 ? { headers: params.headers } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (!res.ok) {
      return {
        ok: false,
        error: data.message || data.name || `resend_http_${res.status}`,
      };
    }

    return { ok: true, id: data.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "resend_network_error",
    };
  }
}

export function buildClientTrialWelcomeEmail(params: TrialSignupEmailPayload): {
  subject: string;
  html: string;
  text: string;
} {
  const expiresBr = new Date(params.trialExpiresAt).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
  const safeOwner = escapeHtml(params.ownerName);
  const safeStore = escapeHtml(params.storeName);
  const safeEmail = escapeHtml(params.ownerEmail);
  const safePhone = escapeHtml(formatBrPhoneDisplay(params.ownerPhone));
  const safeUrl = escapeHtml(params.panelUrl);
  const safeExpires = escapeHtml(expiresBr);
  const supportUrl = formatWhatsappHref(
    NOVAESWEB_SUPPORT_WHATSAPP_DIGITS,
    `Olá! Acabei de criar minha conta da ${params.storeName} no Novaes CRM IA e preciso de ajuda.`
  );

  const subject = `🚀 Bem-vindo(a) ao Novaes CRM IA — Seu teste de 7 dias já está ativo!`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f3fa;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#6b03cc 0%,#9806bf 45%,#ec4084 100%);padding:28px 28px 24px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">NovaesWeb · Novaes CRM IA</div>
              <h1 style="margin:8px 0 6px;font-size:24px;line-height:1.25;font-weight:800;color:#ffffff;">Bem-vindo(a), ${safeOwner}!</h1>
              <p style="margin:0;font-size:14.5px;line-height:1.5;color:#f5f3ff;">
                A conta da empresa <strong>${safeStore}</strong> foi criada com sucesso e seu <strong>Teste Grátis de 7 Dias</strong> já está ativo.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <div style="background-color:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:16px 18px;margin-bottom:20px;">
                <div style="font-size:12px;font-weight:800;color:#5b21b6;text-transform:uppercase;margin-bottom:8px;">Dados do seu acesso exclusivo</div>
                <p style="margin:0 0 6px;font-size:13.5px;color:#1e293b;"><strong>Empresa:</strong> ${safeStore}</p>
                <p style="margin:0 0 6px;font-size:13.5px;color:#1e293b;"><strong>E-mail de login:</strong> ${safeEmail}</p>
                <p style="margin:0 0 6px;font-size:13.5px;color:#1e293b;"><strong>WhatsApp cadastrado:</strong> ${safePhone}</p>
                <p style="margin:0 0 10px;font-size:13.5px;color:#1e293b;"><strong>Teste grátis válido até:</strong> ${safeExpires} (sem cartão e sem cobrança automática)</p>
                <p style="margin:0;font-size:12.5px;color:#4c1d95;">
                  🔒 <strong>Guarde este e-mail:</strong> seu link exclusivo de acesso é:<br />
                  <a href="${safeUrl}" style="color:#6d28d9;word-break:break-all;font-weight:700;">${safeUrl}</a>
                </p>
              </div>

              <div style="text-align:center;margin:22px 0;">
                <a href="${safeUrl}" style="display:inline-block;padding:14px 28px;border-radius:12px;background:linear-gradient(135deg,#6b03cc,#ec4084);color:#ffffff;font-size:15px;font-weight:800;text-decoration:none;">
                  Acessar Meu Painel Agora →
                </a>
              </div>

              <h2 style="margin:22px 0 10px;font-size:16px;color:#0f172a;">3 passos rápidos para começar hoje:</h2>
              <ol style="margin:0 0 20px;padding-left:20px;font-size:13.5px;line-height:1.65;color:#334155;">
                <li>Abra o link exclusivo do seu painel acima e entre com seu e-mail e senha.</li>
                <li>Clique em <strong>Conectar WhatsApp</strong> e leia o QR Code em menos de 2 minutos.</li>
                <li>Preencha as informações da sua empresa em <strong>Minha IA</strong> e ative o atendimento 24h!</li>
              </ol>

              <div style="border-top:1px solid #e2e8f0;padding-top:16px;font-size:13px;color:#475569;line-height:1.55;">
                Precisa de ajuda para configurar sua IA ou conectar o WhatsApp?<br />
                Fale com o suporte oficial da NovaesWeb no WhatsApp:
                <a href="${escapeHtml(supportUrl)}" style="color:#16a34a;font-weight:800;text-decoration:none;">${escapeHtml(NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}</a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;text-align:center;font-size:11.5px;color:#64748b;">
              Novaes CRM IA — Uma solução NovaesWeb · <a href="https://crm.novaesweb.site/termos" style="color:#6d28d9;">Termos de Uso</a> · <a href="https://crm.novaesweb.site/privacidade" style="color:#6d28d9;">Privacidade (LGPD)</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Bem-vindo(a) ao Novaes CRM IA, ${params.ownerName}!`,
    ``,
    `A conta da empresa ${params.storeName} foi criada com sucesso e seu Teste Grátis de 7 Dias já está ativo até ${expiresBr} (sem cartão e sem cobrança automática).`,
    ``,
    `Link exclusivo do seu painel (guarde este e-mail):`,
    params.panelUrl,
    ``,
    `E-mail de login: ${params.ownerEmail}`,
    `WhatsApp cadastrado: ${formatBrPhoneDisplay(params.ownerPhone)}`,
    ``,
    `Próximos 3 passos:`,
    `1. Abra o link exclusivo do seu painel acima.`,
    `2. Vá em Conectar WhatsApp e leia o QR Code.`,
    `3. Preencha os dados da empresa em Minha IA e ative o atendimento 24h.`,
    ``,
    `Suporte NovaesWeb no WhatsApp: ${NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}`,
  ].join("\n");

  return { subject, html, text };
}

export function buildMasterTrialAlertEmail(params: TrialSignupEmailPayload): {
  subject: string;
  html: string;
  text: string;
} {
  const nowBr = new Date().toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
  const expiresBr = new Date(params.trialExpiresAt).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });

  const safeOwner = escapeHtml(params.ownerName);
  const safeStore = escapeHtml(params.storeName);
  const safeEmail = escapeHtml(params.ownerEmail);
  const safePhone = escapeHtml(formatBrPhoneDisplay(params.ownerPhone));
  const safePlan = escapeHtml(params.interestedPlanLabel || "Teste Grátis 7 dias");
  const safeNiche = escapeHtml(params.niche || "Não informado");
  const safeUrl = escapeHtml(params.panelUrl);
  const waClientHref = formatWhatsappHref(
    params.ownerPhone,
    `Olá ${params.ownerName}! Vi que você acabou de criar sua conta da ${params.storeName} no Novaes CRM IA. Posso te ajudar a conectar seu WhatsApp?`
  );

  const subject = `🆕 Novo Cadastro Teste 7 Dias — ${params.storeName}`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f3fa;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#5b21b6 0%,#7c3aed 55%,#db2777 100%);padding:22px 26px;color:#ffffff;">
              <div style="font-size:11.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Alerta Painel Master · Novaes CRM IA</div>
              <h1 style="margin:6px 0 0;font-size:21px;font-weight:800;color:#ffffff;">Novo cadastro de Teste Grátis (7 dias)</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 26px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13.5px;">
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#64748b;width:155px;"><strong>Empresa / Loja:</strong></td>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#0f172a;font-weight:700;">${safeStore}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Responsável:</strong></td>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#0f172a;">${safeOwner}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>WhatsApp:</strong></td>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#0f172a;font-weight:700;">${safePhone}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>E-mail:</strong></td>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#0f172a;">${safeEmail}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Plano de interesse:</strong></td>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#6d28d9;font-weight:700;">${safePlan}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Segmento:</strong></td>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#0f172a;">${safeNiche}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Cadastrado em:</strong></td>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#0f172a;">${escapeHtml(nowBr)}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Expira em:</strong></td>
                  <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#0f172a;">${escapeHtml(expiresBr)}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#64748b;"><strong>Link do cliente:</strong></td>
                  <td style="padding:8px 0;"><a href="${safeUrl}" style="color:#6d28d9;word-break:break-all;font-size:12.5px;">${safeUrl}</a></td>
                </tr>
              </table>

              <div style="margin-top:22px;text-align:center;">
                <a href="${escapeHtml(waClientHref)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background-color:#16a34a;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;">
                  💬 Chamar ${safeOwner} no WhatsApp
                </a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Novo Cadastro Teste Grátis 7 Dias — Novaes CRM IA`,
    ``,
    `Empresa: ${params.storeName}`,
    `Responsável: ${params.ownerName}`,
    `WhatsApp: ${formatBrPhoneDisplay(params.ownerPhone)} (${waClientHref})`,
    `E-mail: ${params.ownerEmail}`,
    `Plano de interesse: ${params.interestedPlanLabel || "Teste Grátis 7 dias"}`,
    `Cadastrado em: ${nowBr}`,
    `Expira em: ${expiresBr}`,
    `Link exclusivo: ${params.panelUrl}`,
  ].join("\n");

  return { subject, html, text };
}

export async function notifyTrialSignupEmails(
  params: TrialSignupEmailPayload,
  fetchImpl: typeof fetch = fetch
): Promise<{ client: ResendSendResult; master: ResendSendResult }> {
  const { apiKey, masterEmail } = resolveResendConfig();
  if (!apiKey) {
    return {
      client: { ok: false, skipped: true, error: "resend_api_key_not_configured" },
      master: { ok: false, skipped: true, error: "resend_api_key_not_configured" },
    };
  }

  const clientTemplate = buildClientTrialWelcomeEmail(params);
  const masterTemplate = buildMasterTrialAlertEmail(params);

  const [clientRes, masterRes] = await Promise.all([
    sendResendEmail(
      {
        to: params.ownerEmail,
        subject: clientTemplate.subject,
        html: clientTemplate.html,
        text: clientTemplate.text,
        replyTo: masterEmail,
      },
      fetchImpl
    ),
    sendResendEmail(
      {
        to: masterEmail,
        subject: masterTemplate.subject,
        html: masterTemplate.html,
        text: masterTemplate.text,
        replyTo: params.ownerEmail,
      },
      fetchImpl
    ),
  ]);

  if (!clientRes.ok && !clientRes.skipped) {
    console.warn("[trial-welcome-email] Failed to send client welcome email:", clientRes.error);
  }
  if (!masterRes.ok && !masterRes.skipped) {
    console.warn("[trial-welcome-email] Failed to send Master alert email:", masterRes.error);
  }

  return { client: clientRes, master: masterRes };
}

export function buildMasterRecoveryOtpEmail(params: {
  code: string;
  recipientEmail: string;
}): { subject: string; html: string; text: string } {
  const safeCode = escapeHtml(params.code.trim());
  const subject = `🔐 Código de segurança Master (${params.code.trim()}) — Novaes CRM IA`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 10px 30px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#3b0764 0%,#6d28d9 55%,#ec4899 100%);padding:26px 28px;color:#ffffff;">
              <div style="display:inline-block;background:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.3);padding:4px 11px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;">
                Segurança Painel Master · Plano B por E-mail
              </div>
              <h1 style="margin:12px 0 4px;font-size:22px;line-height:1.25;font-weight:900;color:#ffffff;">
                Código de recuperação da senha Master
              </h1>
              <p style="margin:0;font-size:13px;color:rgba(255,255,255,0.9);">
                Envio exclusivo para o e-mail oficial da administração NovaesWeb.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 14px;font-size:15px;color:#334155;line-height:1.6;">
                Recebemos uma solicitação para redefinir a senha do seu <strong>Painel Master</strong>. Digite o código de 6 dígitos abaixo na tela de login administrativa:
              </p>
              <div style="margin:22px 0;padding:18px;border-radius:14px;background:#f5f3ff;border:2px dashed #8b5cf6;text-align:center;">
                <span style="display:block;font-size:11.5px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#6d28d9;margin-bottom:6px;">
                  SEU CÓDIGO DE VERIFICAÇÃO (VÁLIDO POR 10 MINUTOS)
                </span>
                <strong style="font-size:34px;font-weight:900;letter-spacing:8px;color:#0f172a;font-family:'Courier New',Courier,monospace;">
                  ${safeCode}
                </strong>
              </div>
              <div style="padding:14px 16px;background:#fff1f2;border:1px solid #fecdd3;border-radius:12px;font-size:12.5px;color:#9f1239;line-height:1.55;">
                <strong>Aviso de segurança:</strong> Este código é de uso único e expira em <strong>10 minutos</strong>. Nunca compartilhe este código com terceiros. Se você não solicitou a recuperação, basta ignorar este e-mail — sua senha atual continua protegida.
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#64748b;">
              Novaes CRM IA · Proteção Administrativa (${escapeHtml(params.recipientEmail)})
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    "Novaes CRM IA — Código de Segurança do Painel Master",
    "",
    `Seu código de 6 dígitos é: ${params.code.trim()}`,
    "",
    "Este código é de uso único e expira em 10 minutos.",
    "Nunca compartilhe este código. Se não foi você quem solicitou, ignore este e-mail.",
  ].join("\n");

  return { subject, html, text };
}

export function buildPasswordRecoveryEmail(params: {
  email: string;
  resetUrl: string;
}): { subject: string; html: string; text: string } {
  const safeEmail = escapeHtml(params.email);
  const safeUrl = escapeHtml(params.resetUrl);
  const supportUrl = formatWhatsappHref(
    NOVAESWEB_SUPPORT_WHATSAPP_DIGITS,
    "Olá! Preciso de ajuda para recuperar a senha do meu painel no Novaes CRM IA."
  );

  const subject = "🔐 Redefinição de senha — Novaes CRM IA";

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f3fa;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#6b03cc 0%,#9806bf 50%,#ec4084 100%);padding:26px 28px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">NovaesWeb · Segurança da Conta</div>
              <h1 style="margin:8px 0 4px;font-size:22px;font-weight:800;color:#ffffff;">Recuperação de Senha</h1>
              <p style="margin:0;font-size:14px;color:#f5f3ff;">Recebemos um pedido para criar uma nova senha para <strong>${safeEmail}</strong>.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <p style="margin:0 0 18px;font-size:14.5px;line-height:1.6;color:#334155;">
                Clique no botão abaixo para definir sua nova senha de acesso ao <strong>Novaes CRM IA</strong>. Por segurança, este link é de uso único e expira em breve.
              </p>
              <div style="text-align:center;margin:24px 0;">
                <a href="${safeUrl}" style="display:inline-block;padding:14px 28px;border-radius:12px;background:linear-gradient(135deg,#6b03cc,#ec4084);color:#ffffff;font-size:15px;font-weight:800;text-decoration:none;">
                  Criar Nova Senha →
                </a>
              </div>
              <p style="margin:0 0 14px;font-size:12.5px;line-height:1.55;color:#64748b;">
                Se o botão não abrir, copie e cole este link no navegador:<br />
                <a href="${safeUrl}" style="color:#6d28d9;word-break:break-all;">${safeUrl}</a>
              </p>
              <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:12.5px;color:#475569;line-height:1.5;">
                <strong>Não foi você?</strong> Pode ignorar este e-mail com tranquilidade — sua senha atual continua intacta. Se precisar de ajuda, fale no WhatsApp <a href="${escapeHtml(supportUrl)}" style="color:#16a34a;font-weight:700;text-decoration:none;">${escapeHtml(NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}</a>.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Recuperação de senha — Novaes CRM IA`,
    ``,
    `Recebemos um pedido para redefinir a senha da conta ${params.email}.`,
    `Abra o link abaixo para criar sua nova senha:`,
    params.resetUrl,
    ``,
    `Se você não solicitou a troca, ignore este e-mail.`,
    `Suporte NovaesWeb no WhatsApp: ${NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}`,
  ].join("\n");

  return { subject, html, text };
}

export function buildTrialExpiring2hEmail(params: {
  storeName: string;
  ownerName: string;
  panelUrl: string;
  hoursLabel?: string;
}): { subject: string; html: string; text: string } {
  const safeOwner = escapeHtml(params.ownerName || "empreendedor(a)");
  const safeStore = escapeHtml(params.storeName);
  const safeUrl = escapeHtml(params.panelUrl);
  const safeHours = escapeHtml(params.hoursLabel || "cerca de 2 horas");
  const supportUrl = formatWhatsappHref(
    NOVAESWEB_SUPPORT_WHATSAPP_DIGITS,
    `Olá! Meu teste grátis da ${params.storeName} no Novaes CRM IA está quase acabando e gostaria de tirar uma dúvida sobre os planos.`
  );

  const subject = `⏰ Faltam ${params.hoursLabel || "poucas horas"} para encerrar seu Teste Grátis — ${params.storeName}`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f3fa;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#6b03cc 0%,#a21caf 50%,#ec4084 100%);padding:28px 28px 24px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Novaes CRM IA · Aviso Importante</div>
              <h1 style="margin:8px 0 6px;font-size:23px;line-height:1.25;font-weight:800;color:#ffffff;">Faltam ${safeHours} para o fim do seu Teste Grátis</h1>
              <p style="margin:0;font-size:14.5px;color:#f5f3ff;">Seu atendimento 24h da <strong>${safeStore}</strong> não precisa parar hoje!</p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <p style="margin:0 0 14px;font-size:14.5px;line-height:1.65;color:#1e293b;">
                Oi <strong>${safeOwner}</strong>, tudo bem? 👋
              </p>
              <p style="margin:0 0 14px;font-size:14.5px;line-height:1.65;color:#334155;">
                Passando rapidinho para avisar que faltam <strong>${safeHours}</strong> para encerrar o seu período de 7 dias gratuitos no <strong>Novaes CRM IA</strong>.
              </p>
              <div style="background-color:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:15px 18px;margin:18px 0;">
                <p style="margin:0;font-size:13.5px;line-height:1.6;color:#4c1d95;">
                  💜 <strong>Fica tranquilo(a):</strong> todas as suas conversas, contatos, funil de vendas e o treinamento da sua IA continuam <strong>100% salvos</strong>. Nada é apagado!
                </p>
              </div>
              <p style="margin:0 0 18px;font-size:14.5px;line-height:1.65;color:#334155;">
                Se você gostou e quer continuar com seu WhatsApp respondendo e vendendo 24 horas por dia, pode ativar seu plano em 1 minuto direto no painel — <strong>sem taxa de implantação</strong>, no PIX na hora ou Cartão.
              </p>
              <div style="text-align:center;margin:24px 0 14px;">
                <a href="${safeUrl}" style="display:inline-block;padding:14px 28px;border-radius:12px;background:linear-gradient(135deg,#6b03cc,#ec4084);color:#ffffff;font-size:15px;font-weight:800;text-decoration:none;">
                  Escolher Meu Plano e Continuar 24h →
                </a>
              </div>
              <div style="text-align:center;margin:0 0 22px;">
                <a href="${escapeHtml(supportUrl)}" style="display:inline-block;padding:11px 22px;border-radius:10px;background-color:#ecfdf5;border:1px solid #86efac;color:#065f46;font-size:13.5px;font-weight:800;text-decoration:none;">
                  💬 Ficou com alguma dúvida? Fale no WhatsApp
                </a>
              </div>
              <p style="margin:0;font-size:13px;color:#64748b;text-align:center;">
                Atendimento humano NovaesWeb: <strong>${escapeHtml(NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}</strong>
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
    `Oi ${params.ownerName || "tudo bem"}!`,
    ``,
    `Passando rapidinho para avisar que faltam ${params.hoursLabel || "cerca de 2 horas"} para encerrar o Teste Grátis de 7 dias da ${params.storeName} no Novaes CRM IA.`,
    ``,
    `Fica tranquilo(a): todas as suas conversas, contatos, funil de vendas e o treinamento da sua IA continuam 100% salvos!`,
    ``,
    `Para continuar com seu WhatsApp atendendo e vendendo 24h (sem taxa de implantação, PIX ou Cartão), basta escolher seu plano direto no painel:`,
    params.panelUrl,
    ``,
    `Se ficou com qualquer dúvida antes de escolher, chama a gente no WhatsApp ${NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY} — vai ser um prazer te ajudar!`,
  ].join("\n");

  return { subject, html, text };
}

export function buildTrialExpiredEmail(params: {
  storeName: string;
  ownerName: string;
  panelUrl: string;
}): { subject: string; html: string; text: string } {
  const safeOwner = escapeHtml(params.ownerName || "empreendedor(a)");
  const safeStore = escapeHtml(params.storeName);
  const safeUrl = escapeHtml(params.panelUrl);
  const supportUrl = formatWhatsappHref(
    NOVAESWEB_SUPPORT_WHATSAPP_DIGITS,
    `Olá! Meu teste de 7 dias da ${params.storeName} encerrou e quero reativar minha conta no Novaes CRM IA.`
  );

  const subject = `⏳ Seu Teste Grátis encerrou — seus dados da ${params.storeName} continuam salvos`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f3fa;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#4c1d95 0%,#7c3aed 55%,#db2777 100%);padding:26px 28px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Novaes CRM IA</div>
              <h1 style="margin:8px 0 4px;font-size:22px;font-weight:800;color:#ffffff;">Seu período de 7 dias grátis terminou</h1>
              <p style="margin:0;font-size:14px;color:#f5f3ff;">Mas calma: tudo o que você configurou na <strong>${safeStore}</strong> está 100% guardado.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <p style="margin:0 0 14px;font-size:14.5px;line-height:1.65;color:#1e293b;">
                Oi <strong>${safeOwner}</strong>, o teste grátis da <strong>${safeStore}</strong> chegou ao fim e a IA foi pausada automaticamente (sem nenhuma cobrança automática no cartão).
              </p>
              <p style="margin:0 0 20px;font-size:14.5px;line-height:1.65;color:#334155;">
                Para sua IA voltar a atender e vender 24h no WhatsApp agora mesmo, escolha um plano no seu painel — liberação imediata no PIX ou Cartão, sem taxa de implantação:
              </p>
              <div style="text-align:center;margin:22px 0 14px;">
                <a href="${safeUrl}" style="display:inline-block;padding:14px 28px;border-radius:12px;background:linear-gradient(135deg,#6b03cc,#ec4084);color:#ffffff;font-size:15px;font-weight:800;text-decoration:none;">
                  Ativar Meu Plano Agora →
                </a>
              </div>
              <div style="text-align:center;">
                <a href="${escapeHtml(supportUrl)}" style="color:#16a34a;font-size:13.5px;font-weight:800;text-decoration:none;">
                  💬 Prefere tirar uma dúvida primeiro? Fale no WhatsApp ${escapeHtml(NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}
                </a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Oi ${params.ownerName || "tudo bem"}!`,
    ``,
    `O período de 7 dias grátis da ${params.storeName} no Novaes CRM IA encerrou (sem nenhuma cobrança automática).`,
    `Todas as suas conversas, contatos e treinamento da IA continuam 100% salvos.`,
    ``,
    `Escolha seu plano para reativar a IA 24h na hora:`,
    params.panelUrl,
    ``,
    `Qualquer dúvida, fale no WhatsApp ${NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}.`,
  ].join("\n");

  return { subject, html, text };
}

export interface PaymentConfirmedEmailPayload {
  tenantName: string;
  ownerName?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  planName: string;
  billingCycle: "monthly" | "annual";
  valueBrl: number;
  billingType: string;
  paymentId: string;
  paidAt?: string;
  nextDueDate: string;
  panelUrl?: string;
  receiptUrl?: string;
}

export interface RechargeConfirmedEmailPayload {
  tenantName: string;
  ownerName?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  messagesAdded: number;
  valueBrl: number;
  rechargeId: string;
  approvedAt?: string;
  panelUrl?: string;
}

export interface PaymentOverdueEmailPayload {
  tenantName: string;
  ownerName?: string;
  ownerEmail?: string;
  planName: string;
  valueBrl: number;
  dueDate: string;
  paymentId: string;
  invoiceUrl?: string;
  panelUrl?: string;
}

function formatBrlAmount(value: number): string {
  return Number(value || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatBillingMethodLabel(raw: string): string {
  const upper = String(raw || "").toUpperCase();
  if (upper.includes("PIX")) return "PIX";
  if (upper.includes("CARD") || upper.includes("CART")) return "Cartão de Crédito";
  if (upper.includes("BOLETO")) return "Boleto Bancário";
  return raw || "Pagamento Online";
}

function formatBrDateTime(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
}

function formatBrDateOnly(raw?: string): string {
  if (!raw) return "—";
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export function buildPaymentReceiptAttachmentHtml(params: {
  title: string;
  tenantName: string;
  ownerName?: string;
  ownerEmail?: string;
  description: string;
  valueBrl: number;
  method: string;
  referenceId: string;
  paidAt?: string;
  nextDueDate?: string;
}): string {
  const safeTitle = escapeHtml(params.title);
  const safeTenant = escapeHtml(params.tenantName);
  const safeOwner = escapeHtml(params.ownerName || params.tenantName);
  const safeEmail = escapeHtml(params.ownerEmail || "—");
  const safeDesc = escapeHtml(params.description);
  const safeVal = escapeHtml(`R$ ${formatBrlAmount(params.valueBrl)}`);
  const safeMethod = escapeHtml(formatBillingMethodLabel(params.method));
  const safeRef = escapeHtml(params.referenceId);
  const safePaidAt = escapeHtml(formatBrDateTime(params.paidAt));
  const safeNextDue = params.nextDueDate ? escapeHtml(formatBrDateOnly(params.nextDueDate)) : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Comprovante de Pagamento — Novaes CRM IA</title>
</head>
<body style="margin:0;padding:32px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#6b03cc,#9806bf,#ec4084);padding:24px 28px;color:#ffffff;">
      <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">NovaesWeb · Novaes CRM IA</div>
      <h1 style="margin:6px 0 2px;font-size:22px;font-weight:800;">${safeTitle}</h1>
      <div style="font-size:13px;opacity:0.95;">Status: <strong>PAGO / CONFIRMADO</strong></div>
    </div>
    <div style="padding:24px 28px;">
      <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;width:190px;">Empresa / Loja</td><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-weight:700;">${safeTenant}</td></tr>
        <tr><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">Responsável</td><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;">${safeOwner}</td></tr>
        <tr><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">E-mail cadastrado</td><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;">${safeEmail}</td></tr>
        <tr><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">Descrição</td><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-weight:700;">${safeDesc}</td></tr>
        <tr><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">Valor pago</td><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-size:17px;font-weight:800;color:#047857;">${safeVal}</td></tr>
        <tr><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">Forma de pagamento</td><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;">${safeMethod}</td></tr>
        <tr><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">Data da confirmação</td><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;">${safePaidAt}</td></tr>
        ${safeNextDue ? `<tr><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">Próxima renovação</td><td style="padding:9px 0;border-bottom:1px solid #f1f5f9;">${safeNextDue}</td></tr>` : ""}
        <tr><td style="padding:9px 0;color:#64748b;">Código de identificação</td><td style="padding:9px 0;font-family:monospace;font-size:13px;">${safeRef}</td></tr>
      </table>
      <p style="margin:20px 0 0;padding-top:14px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.5;">
        Comprovante gerado automaticamente pelo <strong>Novaes CRM IA (NovaesWeb)</strong>.<br />
        Suporte oficial no WhatsApp: <strong>${escapeHtml(NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}</strong>
      </p>
    </div>
  </div>
</body>
</html>`;
}

export function buildClientPaymentConfirmedEmail(params: PaymentConfirmedEmailPayload): {
  subject: string;
  html: string;
  text: string;
  attachment: ResendAttachment;
} {
  const valueFmt = formatBrlAmount(params.valueBrl);
  const cycleLabel = params.billingCycle === "annual" ? "Anual (-20%)" : "Mensal";
  const methodLabel = formatBillingMethodLabel(params.billingType);
  const paidBr = formatBrDateTime(params.paidAt);
  const nextDueBr = formatBrDateOnly(params.nextDueDate);
  const panelUrl = params.panelUrl || "https://crm.novaesweb.site/entrar";
  const supportUrl = formatWhatsappHref(
    NOVAESWEB_SUPPORT_WHATSAPP_DIGITS,
    `Olá! Acabei de receber a confirmação do pagamento da ${params.tenantName} no Novaes CRM IA e preciso de ajuda.`
  );

  const safeOwner = escapeHtml(params.ownerName || params.tenantName);
  const safeStore = escapeHtml(params.tenantName);
  const safePlan = escapeHtml(`${params.planName} (${cycleLabel})`);
  const safeVal = escapeHtml(`R$ ${valueFmt}`);
  const safeMethod = escapeHtml(methodLabel);
  const safePaid = escapeHtml(paidBr);
  const safeNextDue = escapeHtml(nextDueBr);
  const safeId = escapeHtml(params.paymentId);
  const safePanel = escapeHtml(panelUrl);
  const safeReceiptUrl = params.receiptUrl ? escapeHtml(params.receiptUrl) : "";

  const subject = `✅ Pagamento confirmado! Seu plano ${params.planName} está ativo — Novaes CRM IA`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f3fa;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#059669 0%,#6b03cc 58%,#ec4084 100%);padding:28px 28px 24px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">NovaesWeb · Pagamento Confirmado</div>
              <h1 style="margin:8px 0 6px;font-size:23px;line-height:1.25;font-weight:800;color:#ffffff;">Acabamos de confirmar o seu pagamento!</h1>
              <p style="margin:0;font-size:14.5px;color:#f5f3ff;">
                Parabéns, <strong>${safeOwner}</strong>! O plano <strong>${safePlan}</strong> da empresa <strong>${safeStore}</strong> já está 100% ativo.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:18px 20px;margin-bottom:20px;">
                <div style="font-size:12px;font-weight:800;color:#5b21b6;text-transform:uppercase;margin-bottom:10px;">🧾 Comprovante de Pagamento</div>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13.5px;">
                  <tr><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Empresa</td><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${safeStore}</td></tr>
                  <tr><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Plano ativado</td><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;color:#6d28d9;">${safePlan}</td></tr>
                  <tr><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Valor pago</td><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:800;color:#047857;font-size:15px;">${safeVal}</td></tr>
                  <tr><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Forma de pagamento</td><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;text-align:right;">${safeMethod}</td></tr>
                  <tr><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Confirmado em</td><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;text-align:right;">${safePaid}</td></tr>
                  <tr><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Próxima renovação</td><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${safeNextDue}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b;">Código Asaas</td><td style="padding:6px 0;text-align:right;font-family:monospace;font-size:12px;">${safeId}</td></tr>
                </table>
              </div>

              <p style="margin:0 0 18px;font-size:13.5px;line-height:1.6;color:#334155;">
                📎 <strong>Comprovante em anexo:</strong> enviamos uma cópia pronta para guardar ou imprimir anexada neste e-mail. Seu WhatsApp conectado, conversas e treinamento da IA continuam 100% preservados.
              </p>

              <div style="text-align:center;margin:20px 0 12px;">
                <a href="${safePanel}" style="display:inline-block;padding:14px 28px;border-radius:12px;background:linear-gradient(135deg,#6b03cc,#ec4084);color:#ffffff;font-size:15px;font-weight:800;text-decoration:none;">
                  Acessar Meu Painel Agora →
                </a>
              </div>

              ${safeReceiptUrl ? `<div style="text-align:center;margin:0 0 18px;">
                <a href="${safeReceiptUrl}" style="display:inline-block;padding:10px 20px;border-radius:10px;background-color:#f5f3ff;border:1px solid #c4b5fd;color:#5b21b6;font-size:13px;font-weight:800;text-decoration:none;">
                  🧾 Abrir Comprovante Oficial Asaas
                </a>
              </div>` : ""}

              <div style="border-top:1px solid #e2e8f0;padding-top:16px;font-size:13px;color:#475569;text-align:center;">
                Obrigado por confiar na NovaesWeb! 💜 Precisa de ajuda? WhatsApp:
                <a href="${escapeHtml(supportUrl)}" style="color:#16a34a;font-weight:800;text-decoration:none;">${escapeHtml(NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}</a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Pagamento confirmado! — Novaes CRM IA`,
    ``,
    `Olá ${params.ownerName || params.tenantName}! Acabamos de confirmar o seu pagamento de R$ ${valueFmt} (${methodLabel}).`,
    `Empresa: ${params.tenantName}`,
    `Plano ativado: ${params.planName} (${cycleLabel})`,
    `Confirmado em: ${paidBr}`,
    `Próxima renovação: ${nextDueBr}`,
    `Código Asaas: ${params.paymentId}`,
    params.receiptUrl ? `Comprovante oficial Asaas: ${params.receiptUrl}` : "",
    ``,
    `Acesse seu painel: ${panelUrl}`,
    `Uma cópia do comprovante também foi anexada a este e-mail.`,
    `Suporte NovaesWeb no WhatsApp: ${NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}`,
  ]
    .filter(Boolean)
    .join("\n");

  const receiptHtml = buildPaymentReceiptAttachmentHtml({
    title: "Comprovante de Pagamento — Assinatura",
    tenantName: params.tenantName,
    ownerName: params.ownerName,
    ownerEmail: params.ownerEmail,
    description: `Plano ${params.planName} (${cycleLabel}) — Novaes CRM IA`,
    valueBrl: params.valueBrl,
    method: methodLabel,
    referenceId: params.paymentId,
    paidAt: params.paidAt,
    nextDueDate: params.nextDueDate,
  });

  const safeFileId = params.paymentId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "pagamento";
  const attachment: ResendAttachment = {
    filename: `comprovante-novaes-crm-${safeFileId}.html`,
    content: Buffer.from(receiptHtml, "utf-8").toString("base64"),
  };

  return { subject, html, text, attachment };
}

export function buildMasterPaymentAlertEmail(params: {
  kind: "subscription" | "recharge";
  tenantName: string;
  ownerName?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  description: string;
  valueBrl: number;
  method: string;
  referenceId: string;
  paidAt?: string;
  nextDueDate?: string;
  receiptUrl?: string;
}): { subject: string; html: string; text: string } {
  const valueFmt = formatBrlAmount(params.valueBrl);
  const methodLabel = formatBillingMethodLabel(params.method);
  const paidBr = formatBrDateTime(params.paidAt);
  const nextDueBr = params.nextDueDate ? formatBrDateOnly(params.nextDueDate) : "—";
  const waHref = params.ownerPhone
    ? formatWhatsappHref(
        params.ownerPhone,
        `Olá ${params.ownerName || ""}! Recebemos seu pagamento da ${params.tenantName} no Novaes CRM IA. Obrigado pela confiança!`
      )
    : "";

  const subject =
    params.kind === "recharge"
      ? `⚡ Recarga paga (R$ ${valueFmt}) — ${params.tenantName}`
      : `💰 Pagamento confirmado (R$ ${valueFmt}) — ${params.tenantName}`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#f4f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f3fa;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#047857 0%,#6d28d9 100%);padding:22px 26px;color:#ffffff;">
              <div style="font-size:11.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Financeiro Painel Master · Novaes CRM IA</div>
              <h1 style="margin:6px 0 0;font-size:21px;font-weight:800;color:#ffffff;">${params.kind === "recharge" ? "Recarga de Mensagens Confirmada" : "Novo Pagamento Confirmado"} — R$ ${escapeHtml(valueFmt)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 26px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13.5px;">
                <tr><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#64748b;width:155px;"><strong>Empresa:</strong></td><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;font-weight:700;">${escapeHtml(params.tenantName)}</td></tr>
                <tr><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Responsável:</strong></td><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;">${escapeHtml(params.ownerName || "—")}</td></tr>
                <tr><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>E-mail:</strong></td><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;">${escapeHtml(params.ownerEmail || "—")}</td></tr>
                <tr><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>WhatsApp:</strong></td><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;">${escapeHtml(params.ownerPhone ? formatBrPhoneDisplay(params.ownerPhone) : "—")}</td></tr>
                <tr><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Item pago:</strong></td><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#6d28d9;font-weight:700;">${escapeHtml(params.description)}</td></tr>
                <tr><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Valor:</strong></td><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#047857;font-weight:800;font-size:15px;">R$ ${escapeHtml(valueFmt)} (${escapeHtml(methodLabel)})</td></tr>
                <tr><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Confirmado em:</strong></td><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;">${escapeHtml(paidBr)}</td></tr>
                ${params.nextDueDate ? `<tr><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;color:#64748b;"><strong>Próximo vencimento:</strong></td><td style="padding:7px 0;border-bottom:1px solid #f1f5f9;">${escapeHtml(nextDueBr)}</td></tr>` : ""}
                <tr><td style="padding:7px 0;color:#64748b;"><strong>Código / ID:</strong></td><td style="padding:7px 0;font-family:monospace;font-size:12px;">${escapeHtml(params.referenceId)}</td></tr>
              </table>

              <div style="margin-top:20px;text-align:center;">
                ${params.receiptUrl ? `<a href="${escapeHtml(params.receiptUrl)}" style="display:inline-block;margin:0 6px 8px;padding:10px 18px;border-radius:10px;background-color:#f5f3ff;border:1px solid #c4b5fd;color:#5b21b6;font-size:13px;font-weight:800;text-decoration:none;">🧾 Ver Comprovante Asaas</a>` : ""}
                ${waHref ? `<a href="${escapeHtml(waHref)}" style="display:inline-block;margin:0 6px 8px;padding:10px 18px;border-radius:10px;background-color:#16a34a;color:#ffffff;font-size:13px;font-weight:800;text-decoration:none;">💬 Chamar no WhatsApp</a>` : ""}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `${params.kind === "recharge" ? "Recarga Confirmada" : "Pagamento Confirmado"} — Novaes CRM IA`,
    `Empresa: ${params.tenantName}`,
    `Responsável: ${params.ownerName || "—"}`,
    `E-mail: ${params.ownerEmail || "—"}`,
    `Item: ${params.description}`,
    `Valor: R$ ${valueFmt} (${methodLabel})`,
    `Confirmado em: ${paidBr}`,
    params.nextDueDate ? `Próximo vencimento: ${nextDueBr}` : "",
    `ID: ${params.referenceId}`,
    params.receiptUrl ? `Comprovante Asaas: ${params.receiptUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

export function buildClientRechargeConfirmedEmail(params: RechargeConfirmedEmailPayload): {
  subject: string;
  html: string;
  text: string;
  attachment: ResendAttachment;
} {
  const valueFmt = formatBrlAmount(params.valueBrl);
  const approvedBr = formatBrDateTime(params.approvedAt);
  const panelUrl = params.panelUrl || "https://crm.novaesweb.site/entrar";
  const safeOwner = escapeHtml(params.ownerName || params.tenantName);
  const safeStore = escapeHtml(params.tenantName);
  const safeMsgs = escapeHtml(params.messagesAdded.toLocaleString("pt-BR"));
  const safeVal = escapeHtml(`R$ ${valueFmt}`);

  const subject = `⚡ Recarga de +${params.messagesAdded} respostas da IA liberada — Novaes CRM IA`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f3fa;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#6b03cc 0%,#9806bf 50%,#ec4084 100%);padding:26px 28px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Novaes CRM IA · Recarga Aprovada</div>
              <h1 style="margin:8px 0 4px;font-size:22px;font-weight:800;color:#ffffff;">+${safeMsgs} respostas da IA creditadas!</h1>
              <p style="margin:0;font-size:14px;color:#f5f3ff;">Olá, <strong>${safeOwner}</strong>! A recarga da empresa <strong>${safeStore}</strong> já está disponível no seu saldo.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;">
              <div style="background-color:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:16px 18px;margin-bottom:18px;">
                <p style="margin:0 0 6px;font-size:13.5px;"><strong>Créditos adicionados:</strong> +${safeMsgs} respostas da IA</p>
                <p style="margin:0 0 6px;font-size:13.5px;"><strong>Valor pago:</strong> ${safeVal}</p>
                <p style="margin:0 0 6px;font-size:13.5px;"><strong>Liberado em:</strong> ${escapeHtml(approvedBr)}</p>
                <p style="margin:0;font-size:12.5px;color:#4c1d95;">💜 <strong>Recarga não expira:</strong> esse saldo só entra em uso quando a franquia mensal do seu plano acabar.</p>
              </div>
              <p style="margin:0 0 18px;font-size:13.5px;color:#334155;">📎 O comprovante completo da sua recarga segue anexado neste e-mail.</p>
              <div style="text-align:center;margin:18px 0;">
                <a href="${escapeHtml(panelUrl)}" style="display:inline-block;padding:13px 26px;border-radius:12px;background:linear-gradient(135deg,#6b03cc,#ec4084);color:#ffffff;font-size:14.5px;font-weight:800;text-decoration:none;">
                  Ver Meu Saldo no Painel →
                </a>
              </div>
              <p style="margin:16px 0 0;font-size:12.5px;color:#64748b;text-align:center;">
                Suporte oficial NovaesWeb: <strong>${escapeHtml(NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}</strong>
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
    `Recarga aprovada! +${params.messagesAdded} respostas da IA liberadas — Novaes CRM IA`,
    `Empresa: ${params.tenantName}`,
    `Valor pago: R$ ${valueFmt}`,
    `Liberado em: ${approvedBr}`,
    `Lembrete: créditos de recarga não expiram e só entram em uso quando a franquia do plano acabar.`,
    `Acesse seu painel: ${panelUrl}`,
  ].join("\n");

  const receiptHtml = buildPaymentReceiptAttachmentHtml({
    title: "Comprovante de Recarga de Mensagens",
    tenantName: params.tenantName,
    ownerName: params.ownerName,
    ownerEmail: params.ownerEmail,
    description: `Recarga adicional de +${params.messagesAdded} respostas da IA`,
    valueBrl: params.valueBrl,
    method: "PIX",
    referenceId: params.rechargeId,
    paidAt: params.approvedAt,
  });

  const safeId = params.rechargeId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "recarga";
  return {
    subject,
    html,
    text,
    attachment: {
      filename: `comprovante-recarga-${safeId}.html`,
      content: Buffer.from(receiptHtml, "utf-8").toString("base64"),
    },
  };
}

export function buildClientOverduePaymentEmail(params: PaymentOverdueEmailPayload): {
  subject: string;
  html: string;
  text: string;
} {
  const valueFmt = formatBrlAmount(params.valueBrl);
  const dueBr = formatBrDateOnly(params.dueDate);
  const payUrl = params.invoiceUrl || params.panelUrl || "https://crm.novaesweb.site/entrar";
  const supportUrl = formatWhatsappHref(
    NOVAESWEB_SUPPORT_WHATSAPP_DIGITS,
    `Olá! Recebi o aviso de fatura vencida da ${params.tenantName} no Novaes CRM IA e gostaria de regularizar.`
  );

  const safeOwner = escapeHtml(params.ownerName || params.tenantName);
  const safeStore = escapeHtml(params.tenantName);
  const safePlan = escapeHtml(params.planName);

  const subject = `⚠️ Fatura em aberto — mantenha o WhatsApp 24h da ${params.tenantName} ativo`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f3fa;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#b45309 0%,#db2777 100%);padding:26px 28px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Novaes CRM IA · Aviso Financeiro</div>
              <h1 style="margin:8px 0 4px;font-size:22px;font-weight:800;color:#ffffff;">Sua fatura está em aberto</h1>
              <p style="margin:0;font-size:14px;color:#fffbeb;">Regularize em 1 minuto para manter o atendimento 24h da <strong>${safeStore}</strong> sem interrupções.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <p style="margin:0 0 14px;font-size:14.5px;color:#1e293b;">Oi <strong>${safeOwner}</strong>, tudo bem?</p>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
                Identificamos que a mensalidade do plano <strong>${safePlan}</strong> da empresa <strong>${safeStore}</strong> venceu em <strong>${escapeHtml(dueBr)}</strong> (valor: <strong>R$ ${escapeHtml(valueFmt)}</strong>).
              </p>
              <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:14px 16px;margin-bottom:20px;font-size:13px;color:#92400e;line-height:1.55;">
                💜 <strong>Seus dados estão protegidos:</strong> conversas, contatos e o treinamento da sua IA continuam salvos. Assim que o pagamento (PIX na hora ou Cartão) for confirmado, tudo segue funcionando normalmente!
              </div>
              <div style="text-align:center;margin:22px 0 12px;">
                <a href="${escapeHtml(payUrl)}" style="display:inline-block;padding:14px 28px;border-radius:12px;background:linear-gradient(135deg,#6b03cc,#ec4084);color:#ffffff;font-size:15px;font-weight:800;text-decoration:none;">
                  Regularizar Pagamento Agora →
                </a>
              </div>
              <div style="text-align:center;">
                <a href="${escapeHtml(supportUrl)}" style="color:#16a34a;font-size:13.5px;font-weight:800;text-decoration:none;">
                  💬 Já pagou ou precisa de ajuda? Fale no WhatsApp ${escapeHtml(NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}
                </a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Aviso financeiro — Novaes CRM IA`,
    ``,
    `Olá ${params.ownerName || params.tenantName}! A fatura do plano ${params.planName} da empresa ${params.tenantName} venceu em ${dueBr} (R$ ${valueFmt}).`,
    `Seus dados, conversas e contatos continuam salvos.`,
    `Regularize agora no PIX ou Cartão: ${payUrl}`,
    `Se já efetuou o pagamento ou tiver qualquer dúvida, fale no WhatsApp ${NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}.`,
  ].join("\n");

  return { subject, html, text };
}

export async function notifyPaymentConfirmedEmails(
  params: PaymentConfirmedEmailPayload,
  fetchImpl: typeof fetch = fetch
): Promise<{ client: ResendSendResult; master: ResendSendResult }> {
  const { apiKey, masterEmail } = resolveResendConfig();
  if (!apiKey) {
    return {
      client: { ok: false, skipped: true, error: "resend_api_key_not_configured" },
      master: { ok: false, skipped: true, error: "resend_api_key_not_configured" },
    };
  }

  const clientMail = buildClientPaymentConfirmedEmail(params);
  const cycleLabel = params.billingCycle === "annual" ? "Anual (-20%)" : "Mensal";
  const masterMail = buildMasterPaymentAlertEmail({
    kind: "subscription",
    tenantName: params.tenantName,
    ownerName: params.ownerName,
    ownerEmail: params.ownerEmail,
    ownerPhone: params.ownerPhone,
    description: `Plano ${params.planName} (${cycleLabel})`,
    valueBrl: params.valueBrl,
    method: params.billingType,
    referenceId: params.paymentId,
    paidAt: params.paidAt,
    nextDueDate: params.nextDueDate,
    receiptUrl: params.receiptUrl,
  });

  const clientPromise: Promise<ResendSendResult> = params.ownerEmail
    ? sendResendEmail(
        {
          to: params.ownerEmail,
          subject: clientMail.subject,
          html: clientMail.html,
          text: clientMail.text,
          replyTo: masterEmail,
          attachments: [clientMail.attachment],
        },
        fetchImpl
      )
    : Promise.resolve({ ok: false, skipped: true, error: "missing_client_email" });

  const masterPromise = sendResendEmail(
    {
      to: masterEmail,
      subject: masterMail.subject,
      html: masterMail.html,
      text: masterMail.text,
      replyTo: params.ownerEmail || undefined,
      attachments: [clientMail.attachment],
    },
    fetchImpl
  );

  const [client, master] = await Promise.all([clientPromise, masterPromise]);
  return { client, master };
}

export async function notifyRechargeConfirmedEmails(
  params: RechargeConfirmedEmailPayload,
  fetchImpl: typeof fetch = fetch
): Promise<{ client: ResendSendResult; master: ResendSendResult }> {
  const { apiKey, masterEmail } = resolveResendConfig();
  if (!apiKey) {
    return {
      client: { ok: false, skipped: true, error: "resend_api_key_not_configured" },
      master: { ok: false, skipped: true, error: "resend_api_key_not_configured" },
    };
  }

  const clientMail = buildClientRechargeConfirmedEmail(params);
  const masterMail = buildMasterPaymentAlertEmail({
    kind: "recharge",
    tenantName: params.tenantName,
    ownerName: params.ownerName,
    ownerEmail: params.ownerEmail,
    ownerPhone: params.ownerPhone,
    description: `Recarga de +${params.messagesAdded} respostas da IA`,
    valueBrl: params.valueBrl,
    method: "PIX",
    referenceId: params.rechargeId,
    paidAt: params.approvedAt,
  });

  const clientPromise: Promise<ResendSendResult> = params.ownerEmail
    ? sendResendEmail(
        {
          to: params.ownerEmail,
          subject: clientMail.subject,
          html: clientMail.html,
          text: clientMail.text,
          replyTo: masterEmail,
          attachments: [clientMail.attachment],
        },
        fetchImpl
      )
    : Promise.resolve({ ok: false, skipped: true, error: "missing_client_email" });

  const masterPromise = sendResendEmail(
    {
      to: masterEmail,
      subject: masterMail.subject,
      html: masterMail.html,
      text: masterMail.text,
      replyTo: params.ownerEmail || undefined,
      attachments: [clientMail.attachment],
    },
    fetchImpl
  );

  const [client, master] = await Promise.all([clientPromise, masterPromise]);
  return { client, master };
}

export async function notifyPaymentOverdueEmail(
  params: PaymentOverdueEmailPayload,
  fetchImpl: typeof fetch = fetch
): Promise<ResendSendResult> {
  const { apiKey, masterEmail } = resolveResendConfig();
  if (!apiKey || !params.ownerEmail) {
    return { ok: false, skipped: true, error: !apiKey ? "resend_api_key_not_configured" : "missing_client_email" };
  }
  const mail = buildClientOverduePaymentEmail(params);
  return sendResendEmail(
    {
      to: params.ownerEmail,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      replyTo: masterEmail,
    },
    fetchImpl
  );
}
