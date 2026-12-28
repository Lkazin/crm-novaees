import "server-only";
import { dispatchRecoveryWhatsappMessage } from "./recovery-store";
import { getEffectiveTenantPlan, getSupabaseConfig } from "./plans";
import { patchCrmConfig } from "./tenant-access";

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
  ownerPhone?: string;
  planName: string;
  billingCycle: "monthly" | "annual";
  valueBrl: number;
  billingType: string;
  paymentId: string;
  nextDueDate: string;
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
      ``,
      `Obrigado por confiar na NovaesWeb! 💜`,
    ].join("\n");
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
}

export async function runTrialLifecycleReminders(): Promise<{
  checked: number;
  day5Sent: number;
  expiredSent: number;
  details: Array<{ tenantId: string; name: string; kind: "day5" | "expired"; delivered: boolean }>;
}> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) {
    return { checked: 0, day5Sent: 0, expiredSent: 0, details: [] };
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
    return { checked: 0, day5Sent: 0, expiredSent: 0, details: [] };
  }

  const tenants = (await rTenants.json()) as Array<{ id: string; name: string; status: string }>;
  const settings = (await rSettings.json()) as Array<{ tenant_id: string; business_description?: string }>;
  const settingsByTenant = new Map(settings.map((s) => [s.tenant_id, s.business_description || ""]));

  const customDomain = (process.env.CRM_CUSTOM_DOMAIN || "crm.novaesweb.site").trim();
  let checked = 0;
  let day5Sent = 0;
  let expiredSent = 0;
  const details: Array<{ tenantId: string; name: string; kind: "day5" | "expired"; delivered: boolean }> = [];

  for (const t of tenants) {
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
    if (!phone) continue;

    const reminders = (parsed.trialRemindersSent && typeof parsed.trialRemindersSent === "object"
      ? { ...(parsed.trialRemindersSent as Record<string, string>) }
      : {}) as Record<string, string>;
    const accessSlug = typeof parsed.privateAccessSlug === "string" && parsed.privateAccessSlug
      ? `/acesso-${parsed.privateAccessSlug}`
      : "/acesso-9f4k2m8x7q3p6v1z5n0w4r2b9d6c";
    const panelUrl = `https://${customDomain}${accessSlug}`;

    let effective;
    try {
      effective = await getEffectiveTenantPlan(t.id);
    } catch {
      continue;
    }

    if ((effective.trialStatus === "expired" || effective.trialStatus === "quota_exhausted") && !reminders.expiredSentAt) {
      const msg = [
        `⏳ *Seu Teste Grátis de 7 Dias encerrou — ${t.name}*`,
        ``,
        `Suas conversas, contatos, base de conhecimento e WhatsApp continuam *100% salvos*.`,
        `Para a IA voltar a responder seus clientes 24h por dia, escolha seu plano (PIX na hora ou Cartão):`,
        ``,
        `👉 ${panelUrl}`,
      ].join("\n");
      const sent = await dispatchRecoveryWhatsappMessage(phone, "", "phone_verification", msg);
      if (sent.success) {
        reminders.expiredSentAt = new Date().toISOString();
        await patchCrmConfig(t.id, { trialRemindersSent: reminders }).catch(() => {});
        expiredSent += 1;
      }
      details.push({ tenantId: t.id, name: t.name, kind: "expired", delivered: sent.success });
    } else if (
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
      const sent = await dispatchRecoveryWhatsappMessage(phone, "", "phone_verification", msg);
      if (sent.success) {
        reminders.day5SentAt = new Date().toISOString();
        await patchCrmConfig(t.id, { trialRemindersSent: reminders }).catch(() => {});
        day5Sent += 1;
      }
      details.push({ tenantId: t.id, name: t.name, kind: "day5", delivered: sent.success });
    }
  }

  return { checked, day5Sent, expiredSent, details };
}
