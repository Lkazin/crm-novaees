import test from "node:test";
import assert from "node:assert/strict";
import {
  parseBrlValue,
  summarizeClientPayments,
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
