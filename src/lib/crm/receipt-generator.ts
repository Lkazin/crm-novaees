export type ReceiptInvoiceLike = {
  paymentId: string;
  subscriptionId?: string | null;
  planId: string;
  planName: string;
  billingCycle: string;
  billingType: string;
  value: number;
  setupFeeIncluded?: boolean;
  status: string;
  dueDate: string;
  paidAt?: string | null;
  invoiceUrl?: string | null;
  bankSlipUrl?: string | null;
  transactionReceiptUrl?: string | null;
  createdAt?: string | null;
};

export type ReceiptManualPaymentLike = {
  id?: string | null;
  billingCycleKey?: string | null;
  planName?: string | null;
  amount?: string | number | null;
  dueDate?: string | null;
  paidAt?: string | null;
  status?: string | null;
  method?: string | null;
  asaasPaymentId?: string | null;
  receiptUrl?: string | null;
};

export type ReceiptClientLike = {
  id: string;
  name: string;
  email?: string;
  ownerName?: string;
  isMasterOwnTenant?: boolean;
  businessDetails?: {
    ownerName?: string;
    ownerEmail?: string;
    businessWhatsapp?: string;
    document?: string;
  };
  plan: {
    name: string;
    price: string;
    dueDate: string;
    status: string;
    isOverdue?: boolean;
    isTrial?: boolean;
    trialStatus?: string;
    trialExpiresAt?: string;
  };
  asaasBilling?: {
    invoices?: ReceiptInvoiceLike[];
  } | null;
  paymentHistory?: ReceiptManualPaymentLike[];
};

export type UnifiedPaymentEntry = {
  id: string;
  source: "asaas" | "manual" | "plan_balance";
  kind: "paid" | "pending";
  statusLabel: string;
  isOverdue: boolean;
  amount: number;
  planName: string;
  billingCycleLabel: string;
  methodLabel: string;
  dueDate: string;
  paidAt?: string;
  asaasPaymentId?: string;
  receiptUrl?: string;
  invoiceUrl?: string;
  setupFeeIncluded?: boolean;
};

export type ClientPaymentSummary = {
  paidItems: UnifiedPaymentEntry[];
  pendingItems: UnifiedPaymentEntry[];
  totalPaid: number;
  totalPending: number;
  nextDueDate: string | null;
};

export function parseBrlValue(raw: string | number | null | undefined): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? Math.max(0, raw) : 0;
  if (!raw) return 0;
  const cleaned = String(raw).replace(/[^\d,.-]/g, "").trim();
  if (!cleaned) return 0;
  // Handle Brazilian format "1.234,56" vs standard "1234.56"
  if (cleaned.includes(",")) {
    const normalized = cleaned.replace(/\./g, "").replace(",", ".");
    const num = Number(normalized);
    return Number.isFinite(num) ? Math.max(0, num) : 0;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

export function formatBrl(value: number): string {
  return `R$ ${Number(value || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatBrDate(isoOrYmd?: string | null): string {
  if (!isoOrYmd) return "—";
  const trimmed = String(isoOrYmd).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split("-");
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return trimmed;
  return dt.toLocaleDateString("pt-BR");
}

function formatMethodLabel(raw?: string): string {
  const upper = String(raw || "").toUpperCase();
  if (upper === "PIX") return "PIX";
  if (upper === "CREDIT_CARD") return "Cartão de Crédito (Asaas)";
  if (upper === "BOLETO") return "Boleto Bancário";
  return raw ? String(raw) : "Pagamento registrado";
}

const PAID_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "PAID"]);
const OPEN_STATUSES = new Set(["PENDING", "OVERDUE", "AWAITING_RISK_ANALYSIS"]);
export const PIX_CHECKOUT_EXPIRY_MS = 5 * 60 * 1000;

/**
 * Unpaid one-off checkout attempts (e.g. a PIX QR Code generated in the checkout screen)
 * expire strictly after 5 minutes (PIX_CHECKOUT_EXPIRY_MS).
 * IMPORTANT: Never treat a fresh (< 5 min) PENDING PIX QR Code as expired here, because
 * GET /api/crm/operator/checkout uses this helper to delete expired charges on Asaas!
 */
export function isExpiredCheckoutInvoice(
  inv: ReceiptInvoiceLike,
  nowMs = Date.now()
): boolean {
  const statusUpper = String(inv.status || "").toUpperCase();
  if (statusUpper === "EXPIRED" || statusUpper === "DELETED" || statusUpper === "CANCELED" || statusUpper === "REFUNDED") {
    return true;
  }
  if (statusUpper === "OVERDUE") return false;
  if (inv.subscriptionId) return false;

  if (statusUpper === "PENDING") {
    const methodUpper = String(inv.billingType || "").toUpperCase();
    const isInstantCheckout = methodUpper === "PIX" || methodUpper === "CREDIT_CARD" || methodUpper === "UNDEFINED" || !methodUpper;
    if (isInstantCheckout) {
      const createdMs = inv.createdAt ? Date.parse(inv.createdAt) : Number.NaN;
      if (Number.isFinite(createdMs) && nowMs - createdMs >= PIX_CHECKOUT_EXPIRY_MS) {
        return true;
      }
    }
  }
  return false;
}

export function summarizeClientPayments(client: ReceiptClientLike, nowMs = Date.now()): ClientPaymentSummary {
  const paidItems: UnifiedPaymentEntry[] = [];
  const pendingItems: UnifiedPaymentEntry[] = [];
  const seenAsaasIds = new Set<string>();
  const isTrialTenant = Boolean(client.plan?.isTrial);

  const asaasInvoices = client.asaasBilling?.invoices || [];
  for (const inv of asaasInvoices) {
    if (!inv?.paymentId) continue;
    seenAsaasIds.add(inv.paymentId);
    const statusUpper = String(inv.status || "").toUpperCase();
    if (statusUpper === "DELETED" || statusUpper === "REFUNDED" || statusUpper === "CANCELED" || statusUpper === "EXPIRED") {
      continue;
    }

    const amount = parseBrlValue(inv.value);
    const cycleLabel = inv.billingCycle === "annual" ? "Anual" : "Mensal";
    const receiptHref = inv.transactionReceiptUrl || inv.invoiceUrl || inv.bankSlipUrl || undefined;
    const invoiceHref = inv.invoiceUrl || inv.bankSlipUrl || undefined;

    if (PAID_STATUSES.has(statusUpper)) {
      paidItems.push({
        id: inv.paymentId,
        source: "asaas",
        kind: "paid",
        statusLabel: "Pago",
        isOverdue: false,
        amount,
        planName: inv.planName || client.plan.name,
        billingCycleLabel: cycleLabel,
        methodLabel: formatMethodLabel(inv.billingType),
        dueDate: inv.dueDate || "",
        paidAt: inv.paidAt || inv.createdAt || undefined,
        asaasPaymentId: inv.paymentId,
        receiptUrl: receiptHref,
        invoiceUrl: invoiceHref,
        setupFeeIncluded: Boolean(inv.setupFeeIncluded),
      });
    } else if (OPEN_STATUSES.has(statusUpper)) {
      // Trial accounts that only generated a checkout QR Code/link have NOT become paying customers yet -> never show as pending debt in Master
      if (isTrialTenant && statusUpper === "PENDING" && !inv.subscriptionId) {
        continue;
      }
      if (isExpiredCheckoutInvoice(inv, nowMs)) {
        continue;
      }
      pendingItems.push({
        id: inv.paymentId,
        source: "asaas",
        kind: "pending",
        statusLabel: statusUpper === "OVERDUE" ? "Vencido" : "Aguardando pagamento",
        isOverdue: statusUpper === "OVERDUE",
        amount,
        planName: inv.planName || client.plan.name,
        billingCycleLabel: cycleLabel,
        methodLabel: formatMethodLabel(inv.billingType),
        dueDate: inv.dueDate || "",
        asaasPaymentId: inv.paymentId,
        invoiceUrl: invoiceHref,
        receiptUrl: receiptHref,
        setupFeeIncluded: Boolean(inv.setupFeeIncluded),
      });
    }
  }

  const manualHistory = client.paymentHistory || [];
  for (let idx = 0; idx < manualHistory.length; idx += 1) {
    const p = manualHistory[idx];
    if (!p) continue;
    if (p.asaasPaymentId && seenAsaasIds.has(p.asaasPaymentId)) continue;
    const amount = parseBrlValue(p.amount);
    paidItems.push({
      id: p.id || `manual_${idx}_${p.paidAt || p.dueDate || idx}`,
      source: "manual",
      kind: "paid",
      statusLabel: "Pago",
      isOverdue: false,
      amount,
      planName: p.planName || client.plan.name,
      billingCycleLabel: "Mensal",
      methodLabel: formatMethodLabel(p.method || undefined),
      dueDate: p.dueDate || "",
      paidAt: p.paidAt || undefined,
      asaasPaymentId: p.asaasPaymentId || undefined,
      receiptUrl: p.receiptUrl || undefined,
    });
  }

  // If the client's current active paid plan is pending/overdue and there is no open Asaas invoice representing it, add it to pendingItems
  const planPriceNum = parseBrlValue(client.plan.price);
  if (
    !client.isMasterOwnTenant &&
    !client.plan.isTrial &&
    client.plan.status !== "paid" &&
    pendingItems.length === 0 &&
    planPriceNum > 0
  ) {
    pendingItems.push({
      id: `plan_due_${client.id}_${client.plan.dueDate || "current"}`,
      source: "plan_balance",
      kind: "pending",
      statusLabel: client.plan.isOverdue ? "Mensalidade vencida" : "Mensalidade em aberto",
      isOverdue: Boolean(client.plan.isOverdue),
      amount: planPriceNum,
      planName: client.plan.name,
      billingCycleLabel: "Mensal",
      methodLabel: "PIX / Asaas",
      dueDate: client.plan.dueDate || "",
    });
  }

  // Sort paid newest first, pending earliest due first
  paidItems.sort((a, b) => {
    const ta = new Date(a.paidAt || a.dueDate || 0).getTime();
    const tb = new Date(b.paidAt || b.dueDate || 0).getTime();
    return tb - ta;
  });
  pendingItems.sort((a, b) => {
    const ta = new Date(a.dueDate || "9999-12-31").getTime();
    const tb = new Date(b.dueDate || "9999-12-31").getTime();
    return ta - tb;
  });

  const totalPaid = Math.round(paidItems.reduce((acc, item) => acc + item.amount, 0) * 100) / 100;
  const totalPending = Math.round(pendingItems.reduce((acc, item) => acc + item.amount, 0) * 100) / 100;
  const nextDueDate = pendingItems[0]?.dueDate || client.plan.dueDate || null;

  return {
    paidItems,
    pendingItems,
    totalPaid,
    totalPending,
    nextDueDate,
  };
}

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildReceiptHtml(params: {
  client: ReceiptClientLike;
  entry: UnifiedPaymentEntry;
  beneficiaryName?: string;
}): string {
  const { client, entry } = params;
  const owner = client.businessDetails?.ownerName || client.ownerName || "Responsável não informado";
  const doc = client.businessDetails?.document || "Não informado";
  const whatsapp = client.businessDetails?.businessWhatsapp || "Não informado";
  const issuer = params.beneficiaryName || "NovaesWeb Soluções Digitais";
  const issuedAt = new Date().toLocaleString("pt-BR");
  const isPaid = entry.kind === "paid";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Comprovante NovaesWeb CRM AI — ${escapeHtml(client.name)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px 16px; }
    .sheet { max-width: 680px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08); }
    .head { background: linear-gradient(135deg, #4c1d95, #7c3aed, #ec4084); color: #ffffff; padding: 26px 28px; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
    .head h1 { margin: 0 0 4px; font-size: 20px; letter-spacing: -0.3px; }
    .head p { margin: 0; font-size: 12.5px; opacity: 0.9; }
    .badge { padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 800; background: ${isPaid ? "#dcfce7" : "#fef3c7"}; color: ${isPaid ? "#166534" : "#92400e"}; white-space: nowrap; }
    .body { padding: 26px 28px; display: flex; flex-direction: column; gap: 18px; }
    .amount-box { background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 12px; padding: 18px 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
    .amount-box span { font-size: 12px; text-transform: uppercase; font-weight: 700; color: #6d28d9; display: block; }
    .amount-box strong { font-size: 28px; color: #0f172a; letter-spacing: -0.5px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .cell { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
    .cell label { display: block; font-size: 11px; text-transform: uppercase; font-weight: 700; color: #64748b; margin-bottom: 4px; }
    .cell span { font-size: 13.5px; font-weight: 700; color: #0f172a; word-break: break-word; }
    .note { font-size: 12px; line-height: 1.55; color: #475569; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 10px; padding: 12px 14px; }
    .foot { padding: 16px 28px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 11.5px; color: #64748b; }
    .print-btn { background: #6d28d9; color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 700; font-size: 12px; cursor: pointer; }
    @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; border: 1px solid #cbd5e1; } .print-btn { display: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <h1>NovaesWeb CRM AI</h1>
        <p>${isPaid ? "Comprovante Oficial de Pagamento" : "Demonstrativo de Cobrança em Aberto"}</p>
      </div>
      <div class="badge">${isPaid ? "✅ PAGAMENTO CONFIRMADO" : `⏳ ${escapeHtml(entry.statusLabel.toUpperCase())}`}</div>
    </div>
    <div class="body">
      <div class="amount-box">
        <div>
          <span>${isPaid ? "Valor Pago" : "Valor em Aberto"}</span>
          <strong>${escapeHtml(formatBrl(entry.amount))}</strong>
        </div>
        <div style="text-align: right;">
          <span>Plano / Referência</span>
          <strong style="font-size: 16px;">${escapeHtml(entry.planName)} (${escapeHtml(entry.billingCycleLabel)})</strong>
        </div>
      </div>

      <div class="grid">
        <div class="cell"><label>Empresa / Cliente</label><span>${escapeHtml(client.name)}</span></div>
        <div class="cell"><label>Responsável</label><span>${escapeHtml(owner)}</span></div>
        <div class="cell"><label>CPF / CNPJ</label><span>${escapeHtml(doc)}</span></div>
        <div class="cell"><label>WhatsApp Cadastrado</label><span>${escapeHtml(whatsapp)}</span></div>
        <div class="cell"><label>Forma de Pagamento</label><span>${escapeHtml(entry.methodLabel)}</span></div>
        <div class="cell"><label>Data de Vencimento</label><span>${escapeHtml(formatBrDate(entry.dueDate))}</span></div>
        <div class="cell"><label>${isPaid ? "Data de Confirmação" : "Situação Atual"}</label><span>${escapeHtml(isPaid ? (entry.paidAt ? new Date(entry.paidAt).toLocaleString("pt-BR") : formatBrDate(entry.dueDate)) : entry.statusLabel)}</span></div>
        <div class="cell"><label>Identificador da Transação</label><span>${escapeHtml(entry.asaasPaymentId || entry.id)}</span></div>
      </div>

      ${entry.setupFeeIncluded ? `<div class="note"><strong>Observação:</strong> Este pagamento inclui a taxa de implantação única da conta.</div>` : ""}
      ${entry.receiptUrl ? `<div class="note"><strong>Link oficial do recibo/fatura Asaas:</strong> <a href="${escapeHtml(entry.receiptUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.receiptUrl)}</a></div>` : ""}

      <div class="note">
        🔒 <strong>Segurança &amp; Privacidade (LGPD / PCI-DSS):</strong> A NovaesWeb nunca armazena nem exibe números de cartão de crédito ou códigos de segurança. Este comprovante confirma exclusivamente o registro financeiro da assinatura em nome de <strong>${escapeHtml(issuer)}</strong>.
      </div>
    </div>
    <div class="foot">
      <span>Emitido em ${escapeHtml(issuedAt)} · ${escapeHtml(issuer)}</span>
      <button class="print-btn" onclick="window.print()">🖨️ Salvar em PDF / Imprimir</button>
    </div>
  </div>
</body>
</html>`;
}

export function buildStatementHtml(params: {
  client: ReceiptClientLike;
  summary: ClientPaymentSummary;
  beneficiaryName?: string;
}): string {
  const { client, summary } = params;
  const owner = client.businessDetails?.ownerName || client.ownerName || "Não informado";
  const doc = client.businessDetails?.document || "Não informado";
  const issuer = params.beneficiaryName || "NovaesWeb Soluções Digitais";
  const issuedAt = new Date().toLocaleString("pt-BR");

  const renderRows = (items: UnifiedPaymentEntry[], emptyText: string) => {
    if (!items.length) {
      return `<tr><td colspan="5" style="text-align:center;color:#64748b;padding:14px;">${escapeHtml(emptyText)}</td></tr>`;
    }
    return items
      .map(
        (item) => `<tr>
          <td><strong>${escapeHtml(item.planName)}</strong> (${escapeHtml(item.billingCycleLabel)})</td>
          <td>${escapeHtml(item.methodLabel)}</td>
          <td>${escapeHtml(formatBrDate(item.dueDate))}</td>
          <td>${escapeHtml(item.kind === "paid" ? (item.paidAt ? new Date(item.paidAt).toLocaleDateString("pt-BR") : "Pago") : item.statusLabel)}</td>
          <td style="text-align:right;font-weight:800;color:${item.kind === "paid" ? "#059669" : "#b91c1c"};">${escapeHtml(formatBrl(item.amount))}</td>
        </tr>`
      )
      .join("");
  };

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Extrato Financeiro — ${escapeHtml(client.name)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px 16px; }
    .sheet { max-width: 780px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08); }
    .head { background: linear-gradient(135deg, #4c1d95, #7c3aed); color: #fff; padding: 24px 28px; display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
    .head h1 { margin: 0 0 4px; font-size: 20px; }
    .head p { margin: 0; font-size: 13px; opacity: 0.9; }
    .body { padding: 24px 28px; display: flex; flex-direction: column; gap: 20px; }
    .kpis { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .kpi { padding: 16px; border-radius: 12px; border: 1px solid #e2e8f0; background: #f8fafc; }
    .kpi span { display: block; font-size: 11px; text-transform: uppercase; font-weight: 700; color: #64748b; }
    .kpi strong { display: block; font-size: 24px; margin-top: 4px; }
    h2 { margin: 0 0 8px; font-size: 14px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: left; }
    th { font-size: 11px; text-transform: uppercase; color: #64748b; background: #f8fafc; }
    .foot { padding: 16px 28px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: #64748b; }
    .print-btn { background: #6d28d9; color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 700; font-size: 12px; cursor: pointer; }
    @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; } .print-btn { display: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <h1>Extrato Financeiro — ${escapeHtml(client.name)}</h1>
        <p>Responsável: ${escapeHtml(owner)} · CPF/CNPJ: ${escapeHtml(doc)}</p>
      </div>
      <div style="font-size:12px;font-weight:700;">Plano atual: ${escapeHtml(client.plan.name)}</div>
    </div>
    <div class="body">
      <div class="kpis">
        <div class="kpi" style="background:#ecfdf5;border-color:#a7f3d0;">
          <span style="color:#047857;">✅ Total Já Pago</span>
          <strong style="color:#047857;">${escapeHtml(formatBrl(summary.totalPaid))}</strong>
        </div>
        <div class="kpi" style="background:${summary.totalPending > 0 ? "#fef2f2" : "#f8fafc"};border-color:${summary.totalPending > 0 ? "#fecaca" : "#e2e8f0"};">
          <span style="color:${summary.totalPending > 0 ? "#b91c1c" : "#64748b"};">⏳ Total Falta Pagar</span>
          <strong style="color:${summary.totalPending > 0 ? "#b91c1c" : "#0f172a"};">${escapeHtml(formatBrl(summary.totalPending))}</strong>
        </div>
      </div>

      <div>
        <h2>⏳ Pendências (O que falta pagar)</h2>
        <table>
          <thead><tr><th>Plano</th><th>Forma</th><th>Vencimento</th><th>Situação</th><th style="text-align:right;">Valor</th></tr></thead>
          <tbody>${renderRows(summary.pendingItems, "Nenhuma pendência em aberto. Conta em dia!")}</tbody>
        </table>
      </div>

      <div>
        <h2>✅ Pagamentos Confirmados (Comprovantes)</h2>
        <table>
          <thead><tr><th>Plano</th><th>Forma</th><th>Vencimento</th><th>Pago em</th><th style="text-align:right;">Valor</th></tr></thead>
          <tbody>${renderRows(summary.paidItems, "Nenhum pagamento confirmado registrado até o momento.")}</tbody>
        </table>
      </div>
    </div>
    <div class="foot">
      <span>Emitido em ${escapeHtml(issuedAt)} · ${escapeHtml(issuer)}</span>
      <button class="print-btn" onclick="window.print()">🖨️ Salvar em PDF / Imprimir</button>
    </div>
  </div>
</body>
</html>`;
}

export function buildReceiptWhatsappText(params: {
  client: ReceiptClientLike;
  entry: UnifiedPaymentEntry;
}): string {
  const { client, entry } = params;
  const owner = client.businessDetails?.ownerName || client.ownerName || client.name;
  const paidWhen = entry.paidAt ? new Date(entry.paidAt).toLocaleString("pt-BR") : formatBrDate(entry.dueDate);
  const lines = [
    `🧾 *Comprovante de Pagamento — NovaesWeb CRM AI*`,
    ``,
    `Olá, *${owner}*! Segue o comprovante do seu pagamento confirmado:`,
    ``,
    `🏢 *Empresa:* ${client.name}`,
    `📦 *Plano:* ${entry.planName} (${entry.billingCycleLabel})`,
    `💰 *Valor pago:* ${formatBrl(entry.amount)}`,
    `💳 *Forma:* ${entry.methodLabel}`,
    `📅 *Confirmado em:* ${paidWhen}`,
    entry.asaasPaymentId ? `🆔 *Ref. Transação:* ${entry.asaasPaymentId}` : "",
    entry.receiptUrl ? `\n🔗 *Link oficial do comprovante:*\n${entry.receiptUrl}` : "",
    ``,
    `Qualquer dúvida, estamos à disposição! 🚀`,
  ].filter(Boolean);
  return lines.join("\n");
}

export function buildChargeWhatsappText(params: {
  client: ReceiptClientLike;
  entry: UnifiedPaymentEntry;
  pixKey?: string;
  beneficiaryName?: string;
}): string {
  const { client, entry, pixKey, beneficiaryName } = params;
  const owner = client.businessDetails?.ownerName || client.ownerName || client.name;
  const lines = [
    `💳 *Lembrete Financeiro — NovaesWeb CRM AI*`,
    ``,
    `Olá, *${owner}*! Tudo bem?`,
    `Consta uma cobrança em aberto referente à empresa *${client.name}*:`,
    ``,
    `📦 *Plano:* ${entry.planName} (${entry.billingCycleLabel})`,
    `💰 *Valor em aberto:* ${formatBrl(entry.amount)}`,
    `📅 *Vencimento:* ${formatBrDate(entry.dueDate)}`,
    entry.invoiceUrl ? `\n🔗 *Link para pagar online (PIX / Cartão / Boleto):*\n${entry.invoiceUrl}` : "",
    !entry.invoiceUrl && pixKey
      ? `\n🔑 *Chave PIX:* ${pixKey}${beneficiaryName ? ` (${beneficiaryName})` : ""}`
      : "",
    ``,
    `Se você já realizou o pagamento, basta desconsiderar ou nos enviar o comprovante por aqui. Obrigado!`,
  ].filter(Boolean);
  return lines.join("\n");
}

export function buildStatementWhatsappText(params: {
  client: ReceiptClientLike;
  summary: ClientPaymentSummary;
  pixKey?: string;
  beneficiaryName?: string;
}): string {
  const { client, summary, pixKey, beneficiaryName } = params;
  const owner = client.businessDetails?.ownerName || client.ownerName || client.name;
  const lines = [
    `📊 *Resumo Financeiro — NovaesWeb CRM AI*`,
    ``,
    `Olá, *${owner}*! Segue o resumo financeiro atualizado da empresa *${client.name}*:`,
    ``,
    `✅ *Total já pago:* ${formatBrl(summary.totalPaid)} (${summary.paidItems.length} pagamento${summary.paidItems.length === 1 ? "" : "s"})`,
    `⏳ *Falta pagar:* ${summary.totalPending > 0 ? formatBrl(summary.totalPending) : "R$ 0,00 (Tudo em dia!)"}`,
    summary.nextDueDate ? `📅 *Próximo vencimento:* ${formatBrDate(summary.nextDueDate)}` : "",
  ].filter(Boolean);

  if (summary.pendingItems[0]?.invoiceUrl) {
    lines.push("", `🔗 *Link da fatura em aberto:*`, summary.pendingItems[0].invoiceUrl);
  } else if (summary.totalPending > 0 && pixKey) {
    lines.push("", `🔑 *Chave PIX:* ${pixKey}${beneficiaryName ? ` (${beneficiaryName})` : ""}`);
  }

  if (summary.paidItems[0]?.receiptUrl) {
    lines.push("", `🧾 *Último comprovante oficial:*`, summary.paidItems[0].receiptUrl);
  }

  lines.push("", `Qualquer dúvida, conte com a equipe NovaesWeb!`);
  return lines.join("\n");
}
