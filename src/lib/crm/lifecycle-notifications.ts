import "server-only";
import { dispatchRecoveryWhatsappMessage } from "./recovery-store";
import { ensureRedisReady, getEffectiveTenantPlan, getSupabaseConfig } from "./plans";
import { patchCrmConfig } from "./tenant-access";
import {
  buildTrialExpiredEmail,
  buildTrialExpiring2hEmail,
  notifyPaymentConfirmedEmails,
  resolveResendConfig,
  sendResendEmail,
} from "./resend-email";
import { NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY } from "./support-contact";
import { resolveClientAppHost } from "./surface";

function resolveMasterAlertPhone(): string {
  return (
    process.env.MASTER_NOTIFICATION_PHONE ||
    process.env.CRM_MASTER_RECOVERY_WHATSAPP ||
    process.env.MASTER_RECOVERY_PHONE ||
    ""
  )
    .trim()
    .replace(/\D/g, "");
}

function normalizePhoneDigits(raw: string | undefined | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 10) return "";
  return digits.startsWith("55") ? digits : `55${digits}`;
}

export async function notifyTrialSignupWhatsapp(params: {
  storeName: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  panelUrl: string;
  trialExpiresAt: string;
}): Promise<void> {
  const clientPhone = normalizePhoneDigits(params.ownerPhone);
  const masterPhone = resolveMasterAlertPhone();
  const expiresBr = new Date(params.trialExpiresAt).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });

  if (clientPhone) {
    const welcomeText = [
      `🚀 *Bem-vindo(a) ao Novaes CRM IA, ${params.ownerName}!*`,
      ``,
      `Sua conta da empresa *${params.storeName}* foi criada com sucesso e o seu *Teste Grátis de 7 Dias* já está ativo (até ${expiresBr}).`,
      ``,
      `🔒 *Link exclusivo do seu painel (guarde esta mensagem):*`,
      `${params.panelUrl}`,
      ``,
      `📧 *E-mail de acesso:* ${params.ownerEmail}`,
      ``,
      `*Próximos 3 passos rápidos:*`,
      `1️⃣ Abra o link do seu painel acima`,
      `2️⃣ Vá em *Conectar WhatsApp* e leia o QR Code`,
      `3️⃣ Preencha as informações da sua empresa em *Minha IA* e ative o atendimento 24h!`,
      ``,
      `Se precisar de qualquer ajuda, é só responder por aqui. 💜`,
    ].join("\n");

    const clientSent = await dispatchRecoveryWhatsappMessage(clientPhone, "", "phone_verification", welcomeText).catch((err) => ({
      success: false,
      error: err instanceof Error ? err.message : "dispatch_exception",
    }));
    if (!clientSent.success) {
      console.warn("[trial-welcome-whatsapp] Failed to send welcome message:", clientSent.error);
    }
  }

  if (masterPhone) {
    const masterText = [
      `🆕 *Novo Cadastro Teste Grátis (Site)*`,
      ``,
      `🏢 *Empresa:* ${params.storeName}`,
      `👤 *Responsável:* ${params.ownerName}`,
      `📱 *WhatsApp:* ${params.ownerPhone}`,
      `📧 *E-mail:* ${params.ownerEmail}`,
      `⏳ *Expira em:* ${expiresBr}`,
      ``,
      `Acompanhe no Painel Master → Empresas & Lojas (filtro *Cadastros do Site*).`,
    ].join("\n");

    const masterSent = await dispatchRecoveryWhatsappMessage(masterPhone, "", "phone_verification", masterText).catch((err) => ({
      success: false,
      error: err instanceof Error ? err.message : "dispatch_exception",
    }));
    if (!masterSent.success) {
      console.warn("[trial-welcome-whatsapp] Failed to send Master alert:", masterSent.error);
    }
  }
}

export async function notifyAsaasPaymentConfirmed(params: {
  tenantName: string;
  ownerName?: string;
  ownerPhone?: string;
  ownerEmail?: string;
  planName: string;
  billingCycle: "monthly" | "annual";
  valueBrl: number;
  billingType: string;
  paymentId: string;
  paidAt?: string;
  nextDueDate: string;
  panelUrl?: string;
  receiptUrl?: string;
}): Promise<void> {
  const valueFmt = params.valueBrl.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cycleLabel = params.billingCycle === "annual" ? "Anual (-20%)" : "Mensal";
  const clientPhone = normalizePhoneDigits(params.ownerPhone);
  const masterPhone = resolveMasterAlertPhone();

  if (clientPhone) {
    const clientMsg = [
      `✅ *Pagamento Confirmado — Novaes CRM IA*`,
      ``,
      `Recebemos seu pagamento de *R$ ${valueFmt}* (${params.billingType}) para o plano *${params.planName} (${cycleLabel})* da empresa *${params.tenantName}*.`,
      ``,
      `🚀 Seu plano já foi liberado automaticamente e seus dados/WhatsApp continuam 100% preservados.`,
      `📅 Próxima renovação prevista: *${params.nextDueDate}*`,
      params.receiptUrl ? `🧾 Comprovante oficial: ${params.receiptUrl}` : ``,
      ``,
      `Também enviamos o comprovante completo no seu e-mail. Obrigado por confiar na NovaesWeb! 💜`,
    ]
      .filter(Boolean)
      .join("\n");
    await dispatchRecoveryWhatsappMessage(clientPhone, "", "phone_verification", clientMsg).catch(() => {});
  }

  if (masterPhone) {
    const masterMsg = [
      `💰 *Novo Pagamento Confirmado no Asaas!*`,
      ``,
      `🏢 *Empresa:* ${params.tenantName}`,
      `📦 *Plano:* ${params.planName} (${cycleLabel})`,
      `💵 *Valor:* R$ ${valueFmt} (${params.billingType})`,
      `🧾 *ID Asaas:* ${params.paymentId}`,
      `📅 *Próximo vencimento:* ${params.nextDueDate}`,
    ].join("\n");
    await dispatchRecoveryWhatsappMessage(masterPhone, "", "phone_verification", masterMsg).catch(() => {});
  }

  // Send branded Resend confirmation + printable HTML receipt attachment to client AND novaesweb@gmail.com
  await notifyPaymentConfirmedEmails({
    tenantName: params.tenantName,
    ownerName: params.ownerName,
    ownerEmail: params.ownerEmail,
    ownerPhone: params.ownerPhone,
    planName: params.planName,
    billingCycle: params.billingCycle,
    valueBrl: params.valueBrl,
    billingType: params.billingType,
    paymentId: params.paymentId,
    paidAt: params.paidAt,
    nextDueDate: params.nextDueDate,
    panelUrl: params.panelUrl,
    receiptUrl: params.receiptUrl,
  }).catch(() => {});
}

export async function runTrialLifecycleReminders(): Promise<{
  checked: number;
  day5Sent: number;
  lastHoursSent: number;
  expiredSent: number;
  details: Array<{ tenantId: string; name: string; kind: "day5" | "last_hours" | "expired"; delivered: boolean; emailDelivered?: boolean }>;
}> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) {
    return { checked: 0, day5Sent: 0, lastHoursSent: 0, expiredSent: 0, details: [] };
  }

  const [rTenants, rSettings] = await Promise.all([
    fetch(`${url}/rest/v1/crm_tenants?select=id,name,status`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    }),
    fetch(`${url}/rest/v1/crm_tenant_settings?select=tenant_id,business_description`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    }),
  ]);

  if (!rTenants.ok || !rSettings.ok) {
    return { checked: 0, day5Sent: 0, lastHoursSent: 0, expiredSent: 0, details: [] };
  }

  const tenants = (await rTenants.json()) as Array<{ id: string; name: string; status: string }>;
  const settings = (await rSettings.json()) as Array<{ tenant_id: string; business_description?: string }>;
  const settingsByTenant = new Map(settings.map((s) => [s.tenant_id, s.business_description || ""]));

  const customDomain = (process.env.CRM_CUSTOM_DOMAIN || "crm.novaesweb.site").trim();
  const { masterEmail } = resolveResendConfig();
  let checked = 0;
  let day5Sent = 0;
  let lastHoursSent = 0;
  let expiredSent = 0;
  const details: Array<{ tenantId: string; name: string; kind: "day5" | "last_hours" | "expired"; delivered: boolean; emailDelivered?: boolean }> = [];

  for (const t of tenants) {
    if (t.status === "deleted") continue;
    const raw = settingsByTenant.get(t.id) || "";
    if (!raw.startsWith("{")) continue;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    const rawPlan = parsed.plan as Record<string, unknown> | undefined;
    if (!rawPlan || (!rawPlan.isTrial && rawPlan.planId !== "crm-trial" && rawPlan.status !== "trial")) {
      continue;
    }

    checked += 1;
    const biz = (parsed.businessDetails && typeof parsed.businessDetails === "object"
      ? parsed.businessDetails
      : {}) as Record<string, string>;
    const phone = normalizePhoneDigits(biz.businessWhatsapp);
    const ownerEmail = String(biz.ownerEmail || "").trim().toLowerCase();
    const ownerName = String(biz.ownerName || t.name || "empreendedor(a)").trim();
    if (!phone && !ownerEmail) continue;

    const reminders = (parsed.trialRemindersSent && typeof parsed.trialRemindersSent === "object"
      ? { ...(parsed.trialRemindersSent as Record<string, string>) }
      : {}) as Record<string, string>;
    const clientAppHost = resolveClientAppHost();
    const accessSlug = typeof parsed.privateAccessSlug === "string" && parsed.privateAccessSlug
      ? `/acesso-${parsed.privateAccessSlug}`
      : "/acesso-9f4k2m8x7q3p6v1z5n0w4r2b9d6c";
    const panelUrl = clientAppHost ? `https://${clientAppHost}/` : `https://${customDomain}${accessSlug}`;

    let effective;
    try {
      effective = await getEffectiveTenantPlan(t.id);
    } catch {
      continue;
    }

    const expiresMs = effective.trialExpiresAt ? Date.parse(effective.trialExpiresAt) : Number.NaN;
    const msLeft = Number.isFinite(expiresMs) ? expiresMs - Date.now() : Number.NaN;

    // 1. Trial expired or quota exhausted
    if ((effective.trialStatus === "expired" || effective.trialStatus === "quota_exhausted") && !reminders.expiredSentAt) {
      const msg = [
        `⏳ *Seu Teste Grátis de 7 Dias encerrou — ${t.name}*`,
        ``,
        `Suas conversas, contatos, funil de vendas e o treinamento da IA continuam *100% salvos* (e sem nenhuma cobrança automática).`,
        ``,
        `Para a IA voltar a responder seus clientes 24h por dia, escolha seu plano (sem taxa de implantação, PIX na hora ou Cartão):`,
        `👉 ${panelUrl}`,
        ``,
        `Ficou com alguma dúvida? Chama a gente no WhatsApp ${NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY} 💜`,
      ].join("\n");

      const waRes = phone
        ? await dispatchRecoveryWhatsappMessage(phone, "", "phone_verification", msg).catch(() => ({ success: false }))
        : { success: false };

      let emailOk = false;
      if (ownerEmail) {
        const mail = buildTrialExpiredEmail({ storeName: t.name, ownerName, panelUrl });
        const em = await sendResendEmail({
          to: ownerEmail,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          replyTo: masterEmail,
        }).catch(() => ({ ok: false }));
        emailOk = em.ok;
      }

      if (waRes.success || emailOk) {
        reminders.expiredSentAt = new Date().toISOString();
        await patchCrmConfig(t.id, { trialRemindersSent: reminders }).catch(() => {});
        expiredSent += 1;
      }
      details.push({ tenantId: t.id, name: t.name, kind: "expired", delivered: waRes.success || emailOk, emailDelivered: emailOk });
      continue;
    }

    // 2. Final ~2 hours before expiry (0 < msLeft <= 2h30m) — persuasive WhatsApp + Resend email!
    if (Number.isFinite(msLeft) && msLeft > 0 && msLeft <= 2.5 * 3600 * 1000 && !reminders.lastHoursSentAt) {
      const hoursLeft = Math.max(1, Math.round(msLeft / (3600 * 1000)));
      const hoursLabel = hoursLeft <= 1 ? "cerca de 1 hora" : `cerca de ${hoursLeft} horas`;

      const msg = [
        `⏰ *Oi ${ownerName}! Faltam ${hoursLabel} para encerrar o seu Teste Grátis no Novaes CRM IA*`,
        ``,
        `Passando rapidinho para avisar que o período de 7 dias gratuitos da *${t.name}* está quase terminando — mas o seu atendimento 24h não precisa parar!`,
        ``,
        `💜 *Fica tranquilo(a):* todas as suas conversas, contatos, funil de vendas e o treinamento da sua IA continuam *100% salvos* (nada se perde).`,
        ``,
        `🚀 *Quer continuar vendendo 24h no WhatsApp?*`,
        `Ative seu plano em 1 minuto direto no painel (sem taxa de implantação, PIX na hora ou Cartão):`,
        `👉 ${panelUrl}`,
        ``,
        `💬 *Ficou com alguma dúvida ou quer ajuda para escolher o melhor plano?*`,
        `É só responder por aqui ou chamar no WhatsApp ${NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY} — vai ser um prazer te ajudar!`,
      ].join("\n");

      const waRes = phone
        ? await dispatchRecoveryWhatsappMessage(phone, "", "phone_verification", msg).catch(() => ({ success: false }))
        : { success: false };

      let emailOk = false;
      if (ownerEmail) {
        const mail = buildTrialExpiring2hEmail({ storeName: t.name, ownerName, panelUrl, hoursLabel });
        const em = await sendResendEmail({
          to: ownerEmail,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          replyTo: masterEmail,
        }).catch(() => ({ ok: false }));
        emailOk = em.ok;
      }

      if (waRes.success || emailOk) {
        reminders.lastHoursSentAt = new Date().toISOString();
        await patchCrmConfig(t.id, { trialRemindersSent: reminders }).catch(() => {});
        lastHoursSent += 1;
      }
      details.push({ tenantId: t.id, name: t.name, kind: "last_hours", delivered: waRes.success || emailOk, emailDelivered: emailOk });
      continue;
    }

    // 3. Day 5 reminder (~1-2 days left)
    if (
      effective.trialStatus === "expiring_soon" &&
      typeof effective.trialDaysLeft === "number" &&
      effective.trialDaysLeft <= 2 &&
      effective.trialDaysLeft > 0 &&
      !reminders.day5SentAt
    ) {
      const msg = [
        `⚡ *Faltam apenas ${effective.trialDaysLeft} dia(s) do seu Teste Grátis — ${t.name}*`,
        ``,
        `Para não interromper o atendimento 24h da sua IA no WhatsApp, você já pode escolher seu plano definitivo (Essencial, Profissional ou Empresarial) direto no seu painel:`,
        ``,
        `👉 ${panelUrl}`,
      ].join("\n");
      const sent = phone
        ? await dispatchRecoveryWhatsappMessage(phone, "", "phone_verification", msg).catch(() => ({ success: false }))
        : { success: false };
      if (sent.success) {
        reminders.day5SentAt = new Date().toISOString();
        await patchCrmConfig(t.id, { trialRemindersSent: reminders }).catch(() => {});
        day5Sent += 1;
      }
      details.push({ tenantId: t.id, name: t.name, kind: "day5", delivered: sent.success });
    }
  }

  return { checked, day5Sent, lastHoursSent, expiredSent, details };
}

/**
 * Safe single-leader runner called every 15 minutes from Next.js instrumentation on Railway
 * so the 2-hour-before-expiry WhatsApp + Resend reminders fire automatically.
 */
export async function runTrialLifecycleRemindersWithLock(): Promise<void> {
  try {
    const redis = await ensureRedisReady();
    if (redis) {
      const acquired = await redis.set("crm:lock:trial_reminders_tick", "1", "EX", 14 * 60, "NX").catch(() => null);
      if (acquired !== "OK") return;
    }
    const res = await runTrialLifecycleReminders();
    if (res.lastHoursSent > 0 || res.expiredSent > 0 || res.day5Sent > 0) {
      console.log("[trial-reminders-auto]", JSON.stringify(res));
    }
  } catch (err) {
    console.warn("[trial-reminders-auto] tick skipped:", err instanceof Error ? err.message : err);
  }
}
