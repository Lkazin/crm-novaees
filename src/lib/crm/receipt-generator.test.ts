import test from "node:test";
import assert from "node:assert/strict";
import {
  parseBrlValue,
  summarizeClientPayments,
  isExpiredCheckoutInvoice,
  buildReceiptHtml,
  buildReceiptWhatsappText,
  buildChargeWhatsappText,
  type ReceiptClientLike,
} from "./receipt-generator";

test("parseBrlValue parses Brazilian currency strings and numbers safely", () => {
  assert.equal(parseBrlValue("79,80"), 79.8);
  assert.equal(parseBrlValue("R$ 1.298,50"), 1298.5);
  assert.equal(parseBrlValue(298), 298);
  assert.equal(parseBrlValue(""), 0);
});

test("summarizeClientPayments separates paid receipts and pending balances without duplicating Asaas payments", () => {
  const client: ReceiptClientLike = {
    id: "t-1",
    name: "Pizzaria Bella",
    businessDetails: { ownerName: "João", businessWhatsapp: "(11) 98888-7777", document: "11.222.333/0001-81" },
    plan: { name: "Profissional", price: "139,90", dueDate: "2027-01-27", status: "pending", isOverdue: false },
    asaasBilling: {
      invoices: [
        {
          paymentId: "pay_paid_1",
          planId: "crm-professional",
          planName: "Profissional",
          billingCycle: "monthly",
          billingType: "PIX",
          value: 436.9,
          setupFeeIncluded: true,
          status: "RECEIVED",
          dueDate: "2026-12-27",
          paidAt: "2026-12-27T18:00:00.000Z",
          transactionReceiptUrl: "https://www.asaas.com/comprovantes/pay_paid_1",
        },
        {
          paymentId: "pay_open_2",
          planId: "crm-professional",
          planName: "Profissional",
          billingCycle: "monthly",
          billingType: "PIX",
          value: 139.9,
          status: "PENDING",
          dueDate: "2027-01-27",
          invoiceUrl: "https://www.asaas.com/i/pay_open_2",
        },
        {
          paymentId: "pay_del_3",
          planId: "crm-professional",
          planName: "Profissional",
          billingCycle: "monthly",
          billingType: "PIX",
          value: 139.9,
          status: "DELETED",
          dueDate: "2026-12-27",
        },
      ],
    },
    paymentHistory: [
      { asaasPaymentId: "pay_paid_1", amount: "436,90", planName: "Profissional", paidAt: "2026-12-27T18:00:00.000Z" },
      { id: "man_1", amount: "50,00", planName: "Adicional", method: "PIX manual", paidAt: "2026-12-20T12:00:00.000Z" },
    ],
  };

  const summary = summarizeClientPayments(client);
  assert.equal(summary.paidItems.length, 2);
  assert.equal(summary.pendingItems.length, 1);
  assert.equal(summary.totalPaid, 486.9);
  assert.equal(summary.totalPending, 139.9);

  const html = buildReceiptHtml({ client, entry: summary.paidItems[0] });
  assert.match(html, /Pizzaria Bella/);
  assert.match(html, /PAGAMENTO CONFIRMADO/);
  assert.match(html, /nunca armazena nem exibe números de cartão/i);

  const waReceipt = buildReceiptWhatsappText({ client, entry: summary.paidItems[0] });
  assert.match(waReceipt, /Comprovante de Pagamento/);
  assert.match(waReceipt, /https:\/\/www\.asaas\.com\/comprovantes\/pay_paid_1/);

  const waCharge = buildChargeWhatsappText({ client, entry: summary.pendingItems[0] });
  assert.match(waCharge, /Lembrete Financeiro/);
  assert.match(waCharge, /https:\/\/www\.asaas\.com\/i\/pay_open_2/);
});

test("summarizeClientPayments ignores expired (>5min) unpaid checkout PIX QR Codes while keeping real overdue bills", () => {
  const nowMs = Date.parse("2026-12-28T16:30:00.000Z");
  const trialClient: ReceiptClientLike = {
    id: "t-trial",
    name: "Pizzaria Noa",
    plan: { name: "Grátis 7 dias", price: "0,00", dueDate: "2027-01-04", status: "trial", isTrial: true },
    asaasBilling: {
      invoices: [
        {
          paymentId: "pay_expired_qr",
          subscriptionId: null,
          planId: "crm-professional",
          planName: "Profissional",
          billingCycle: "monthly",
          billingType: "PIX",
          value: 139.9,
          status: "PENDING",
          dueDate: "2026-12-28",
          createdAt: "2026-12-28T16:20:00.000Z", // 10 min ago -> expired!
        },
      ],
    },
  };

  const trialSummary = summarizeClientPayments(trialClient, nowMs);
  assert.equal(trialSummary.pendingItems.length, 0);
  assert.equal(trialSummary.totalPending, 0);

  const overdueClient: ReceiptClientLike = {
    id: "t-paid",
    name: "Loja Pagante",
    plan: { name: "Profissional", price: "139,90", dueDate: "2026-12-20", status: "pending", isOverdue: true },
    asaasBilling: {
      invoices: [
        {
          paymentId: "pay_real_overdue",
          subscriptionId: "sub_999",
          planId: "crm-professional",
          planName: "Profissional",
          billingCycle: "monthly",
          billingType: "PIX",
          value: 139.9,
          status: "OVERDUE",
          dueDate: "2026-12-20",
          createdAt: "2026-12-15T10:00:00.000Z",
        },
      ],
    },
  };

  const overdueSummary = summarizeClientPayments(overdueClient, nowMs);
  assert.equal(overdueSummary.pendingItems.length, 1);
  assert.equal(overdueSummary.pendingItems[0].isOverdue, true);
  assert.equal(overdueSummary.totalPending, 139.9);

  // Critical regression test: a freshly created PIX QR Code (< 5 min) MUST NEVER be marked expired
  // (otherwise GET /api/crm/operator/checkout would delete it on Asaas right after creation!).
  const freshPix = {
    paymentId: "pay_fresh_5brl",
    subscriptionId: null,
    planId: "crm-test-5",
    planName: "Teste Pagamento (R$ 5)",
    billingCycle: "monthly" as const,
    billingType: "PIX",
    value: 5,
    status: "PENDING",
    dueDate: "2026-12-28",
    createdAt: "2026-12-28T16:29:45.000Z", // 15 seconds ago -> MUST stay active!
  };
  assert.equal(isExpiredCheckoutInvoice(freshPix, nowMs), false);
  assert.equal(
    isExpiredCheckoutInvoice(
      { ...freshPix, createdAt: "2026-12-28T16:24:00.000Z" }, // 6 minutes ago -> expired!
      nowMs
    ),
    true
  );
  // Even while the fresh PIX QR Code is active in Asaas, a trial tenant still shows 0 fake pending debt in Master
  const trialWithFreshPix: ReceiptClientLike = {
    ...trialClient,
    asaasBilling: { invoices: [freshPix] },
  };
  assert.equal(summarizeClientPayments(trialWithFreshPix, nowMs).totalPending, 0);
});
