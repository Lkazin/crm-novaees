import test from "node:test";
import assert from "node:assert/strict";
import {
  buildClientOverduePaymentEmail,
  buildClientPaymentConfirmedEmail,
  buildClientRechargeConfirmedEmail,
  buildClientTrialWelcomeEmail,
  buildMasterRecoveryOtpEmail,
  buildMasterTrialAlertEmail,
  buildPasswordRecoveryEmail,
  buildTrialExpiredEmail,
  buildTrialExpiring2hEmail,
  escapeHtml,
  notifyPaymentConfirmedEmails,
  notifyTrialSignupEmails,
} from "./resend-email";

test("escapeHtml protege contra injeção de HTML nos e-mails do Resend", () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
});

test("buildClientTrialWelcomeEmail inclui link exclusivo, e-mail, WhatsApp de suporte e validade", () => {
  const mail = buildClientTrialWelcomeEmail({
    storeName: "Pizzaria Bella Massa",
    ownerName: "João Silva",
    ownerPhone: "5521981309575",
    ownerEmail: "joao@bellamassa.com.br",
    panelUrl: "https://crm.novaesweb.site/acesso-abc123",
    trialExpiresAt: "2027-01-04T03:00:00.000Z",
  });
  assert.ok(mail.subject.includes("Novaes CRM IA"));
  assert.ok(mail.html.includes("Pizzaria Bella Massa"));
  assert.ok(mail.html.includes("https://crm.novaesweb.site/acesso-abc123"));
  assert.ok(mail.html.includes("(21) 98130-9575"));
  assert.ok(mail.text.includes("joao@bellamassa.com.br"));
});

test("buildMasterTrialAlertEmail inclui dados completos e botão wa.me do cliente", () => {
  const mail = buildMasterTrialAlertEmail({
    storeName: "Hamburgueria Top",
    ownerName: "Maria <Admin>",
    ownerPhone: "21999998888",
    ownerEmail: "maria@top.com",
    panelUrl: "https://crm.novaesweb.site/acesso-xyz789",
    trialExpiresAt: "2027-01-04T03:00:00.000Z",
    interestedPlanLabel: "Profissional",
  });
  assert.ok(mail.subject.includes("Hamburgueria Top"));
  assert.ok(mail.html.includes("Maria &lt;Admin&gt;"));
  assert.ok(mail.html.includes("https://wa.me/5521999998888"));
  assert.ok(mail.html.includes("Profissional"));
});

test("notifyTrialSignupEmails dispara 2 e-mails via Resend (cliente + novaesweb@gmail.com) com remetente verificado", async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFrom = process.env.RESEND_FROM_EMAIL;
  const prevMaster = process.env.MASTER_NOTIFICATION_EMAIL;
  process.env.RESEND_API_KEY = "re_test_fixture_key";
  process.env.RESEND_FROM_EMAIL = "Novaes CRM IA <contato@send.novaesweb.site>";
  process.env.MASTER_NOTIFICATION_EMAIL = "novaesweb@gmail.com";

  const sentPayloads: Array<Record<string, unknown>> = [];
  const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
    sentPayloads.push(body);
    return Response.json({ id: `email_${sentPayloads.length}` }, { status: 200 });
  }) as typeof fetch;

  try {
    const result = await notifyTrialSignupEmails(
      {
        storeName: "Loja Exemplo",
        ownerName: "Carlos",
        ownerPhone: "5521981309575",
        ownerEmail: "carlos@loja.com.br",
        panelUrl: "https://crm.novaesweb.site/acesso-123456",
        trialExpiresAt: "2027-01-04T03:00:00.000Z",
        interestedPlanLabel: "Profissional",
      },
      mockFetch
    );

    assert.equal(result.client.ok, true);
    assert.equal(result.master.ok, true);
    assert.equal(sentPayloads.length, 2);
    assert.deepEqual(sentPayloads[0].to, ["carlos@loja.com.br"]);
    assert.deepEqual(sentPayloads[1].to, ["novaesweb@gmail.com"]);
    assert.equal(sentPayloads[0].from, "Novaes CRM IA <contato@send.novaesweb.site>");
    assert.equal(sentPayloads[1].from, "Novaes CRM IA <contato@send.novaesweb.site>");
  } finally {
    if (prevKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
    if (prevFrom === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = prevFrom;
    if (prevMaster === undefined) delete process.env.MASTER_NOTIFICATION_EMAIL;
    else process.env.MASTER_NOTIFICATION_EMAIL = prevMaster;
  }
});

test("templates de recuperação de senha, aviso 2h antes e expirado montam HTML e links corretos", () => {
  const rec = buildPasswordRecoveryEmail({
    email: "loja@teste.com",
    resetUrl: "https://crm.novaesweb.site/reset-password#token=abc",
  });
  assert.ok(rec.subject.includes("Redefinição de senha"));
  assert.ok(rec.html.includes("Criar Nova Senha"));
  assert.ok(rec.html.includes("https://crm.novaesweb.site/reset-password#token=abc"));

  const exp2h = buildTrialExpiring2hEmail({
    storeName: "Pizzaria Bella",
    ownerName: "Ana",
    panelUrl: "https://crm.novaesweb.site/acesso-123",
    hoursLabel: "cerca de 2 horas",
  });
  assert.ok(exp2h.subject.includes("cerca de 2 horas"));
  assert.ok(exp2h.html.includes("100% salvos"));
  assert.ok(exp2h.html.includes("(21) 98130-9575"));

  const expired = buildTrialExpiredEmail({
    storeName: "Pizzaria Bella",
    ownerName: "Ana",
    panelUrl: "https://crm.novaesweb.site/acesso-123",
  });
  assert.ok(expired.subject.includes("Pizzaria Bella"));
  assert.ok(expired.html.includes("Ativar Meu Plano Agora"));
});

test("e-mails de pagamento confirmado (com comprovante HTML anexado), recarga e atraso funcionam corretamente", async () => {
  const paidMail = buildClientPaymentConfirmedEmail({
    tenantName: "Pizzaria Bella",
    ownerName: "Ana",
    ownerEmail: "ana@bella.com",
    planName: "Profissional",
    billingCycle: "monthly",
    valueBrl: 139.9,
    billingType: "PIX",
    paymentId: "pay_123456",
    nextDueDate: "2027-01-28",
    receiptUrl: "https://www.asaas.com/comprovantes/pay_123456",
  });
  assert.ok(paidMail.subject.includes("Pagamento confirmado"));
  assert.ok(paidMail.html.includes("139,90"));
  assert.ok(paidMail.html.includes("https://www.asaas.com/comprovantes/pay_123456"));
  assert.equal(paidMail.attachment.filename, "comprovante-novaes-crm-pay_123456.html");
  assert.ok(Buffer.from(paidMail.attachment.content, "base64").toString("utf-8").includes("PAGO / CONFIRMADO"));

  const rechargeMail = buildClientRechargeConfirmedEmail({
    tenantName: "Pizzaria Bella",
    ownerName: "Ana",
    ownerEmail: "ana@bella.com",
    messagesAdded: 100,
    valueBrl: 20,
    rechargeId: "rec_999",
  });
  assert.ok(rechargeMail.subject.includes("+100"));
  assert.ok(rechargeMail.attachment.filename.includes("comprovante-recarga"));

  const overdueMail = buildClientOverduePaymentEmail({
    tenantName: "Pizzaria Bella",
    ownerName: "Ana",
    ownerEmail: "ana@bella.com",
    planName: "Profissional",
    valueBrl: 139.9,
    dueDate: "2027-01-28",
    paymentId: "pay_overdue",
    invoiceUrl: "https://www.asaas.com/i/pay_overdue",
  });
  assert.ok(overdueMail.subject.includes("Fatura em aberto"));
  assert.ok(overdueMail.html.includes("https://www.asaas.com/i/pay_overdue"));

  // Disparo via mock inclui attachment no payload do Resend para cliente e novaesweb@gmail.com
  const prevKey = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "re_fixture_test";
  const payloads: Array<Record<string, unknown>> = [];
  const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    payloads.push(JSON.parse(String(init?.body || "{}")));
    return Response.json({ id: `em_${payloads.length}` }, { status: 200 });
  }) as typeof fetch;
  try {
    const out = await notifyPaymentConfirmedEmails(
      {
        tenantName: "Pizzaria Bella",
        ownerName: "Ana",
        ownerEmail: "ana@bella.com",
        ownerPhone: "5521981309575",
        planName: "Profissional",
        billingCycle: "monthly",
        valueBrl: 139.9,
        billingType: "PIX",
        paymentId: "pay_123456",
        nextDueDate: "2027-01-28",
      },
      mockFetch
    );
    assert.equal(out.client.ok, true);
    assert.equal(out.master.ok, true);
    assert.equal(payloads.length, 2);
    assert.ok(Array.isArray(payloads[0].attachments));
    assert.equal((payloads[0].attachments as unknown[]).length, 1);
  } finally {
    if (prevKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test("buildMasterRecoveryOtpEmail gera e-mail de segurança com código de 6 dígitos e validade de 10 minutos", () => {
  const mail = buildMasterRecoveryOtpEmail({
    code: "482910",
    recipientEmail: "novaesweb@gmail.com",
  });
  assert.ok(mail.subject.includes("482910"));
  assert.ok(mail.html.includes("482910"));
  assert.ok(mail.html.includes("10 minutos"));
  assert.ok(mail.html.includes("novaesweb@gmail.com"));
  assert.ok(mail.text.includes("482910"));
});
