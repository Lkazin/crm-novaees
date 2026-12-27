import { billingQuote, annualPeriodEnd } from "./billing";
import { resolvePlanSetupFee } from "./commercial-catalog";

export type CheckoutBillingCycle = "monthly" | "annual";
export type CheckoutPaymentMethod = "PIX" | "CREDIT_CARD" | "BOLETO";

export type CheckoutQuoteBreakdown = {
  planId: string;
  planName: string;
  billingCycle: CheckoutBillingCycle;
  monthlyPriceCents: number;
  recurringAmountCents: number;
  setupFeeCents: number;
  includeSetupFee: boolean;
  totalDueTodayCents: number;
  monthlyPriceFormatted: string;
  recurringAmountFormatted: string;
  setupFeeFormatted: string;
  totalDueTodayFormatted: string;
  totalDueTodayBrl: number;
  recurringAmountBrl: number;
};

export type CrmExternalReferenceKind = "act" | "sub" | "upg" | "rec";

export type ParsedCrmExternalReference = {
  kind: CrmExternalReferenceKind;
  tenantId: string;
  planId: string;
  cycle: CheckoutBillingCycle;
};

export function parseBrlToCents(raw: string | number | undefined | null): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) : 0;
  }
  const str = String(raw ?? "").trim();
  if (!str) return 0;
  const cleaned = str.replace(/[^\d.,]/g, "");
  if (!cleaned) return 0;
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function formatCentsToBrl(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  return (safe / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function calculateCheckoutBreakdown(params: {
  planId: string;
  planName: string;
  price: string;
  setupFee?: string;
  billingCycle: CheckoutBillingCycle;
  includeSetupFee: boolean;
}): CheckoutQuoteBreakdown {
  const quote = billingQuote(params.price, params.billingCycle);
  const resolvedSetupStr = resolvePlanSetupFee({
    id: params.planId,
    name: params.planName,
    setupFee: params.setupFee,
  });
  const rawSetupCents = parseBrlToCents(resolvedSetupStr);
  const setupFeeCents = params.includeSetupFee ? rawSetupCents : 0;
  const totalDueTodayCents = quote.billingAmountCents + setupFeeCents;

  return {
    planId: params.planId,
    planName: params.planName,
    billingCycle: params.billingCycle,
    monthlyPriceCents: quote.monthlyEquivalentCents,
    recurringAmountCents: quote.billingAmountCents,
    setupFeeCents,
    includeSetupFee: params.includeSetupFee && rawSetupCents > 0,
    totalDueTodayCents,
    monthlyPriceFormatted: formatCentsToBrl(quote.monthlyEquivalentCents),
    recurringAmountFormatted: formatCentsToBrl(quote.billingAmountCents),
    setupFeeFormatted: formatCentsToBrl(setupFeeCents),
    totalDueTodayFormatted: formatCentsToBrl(totalDueTodayCents),
    totalDueTodayBrl: Number((totalDueTodayCents / 100).toFixed(2)),
    recurringAmountBrl: Number((quote.billingAmountCents / 100).toFixed(2)),
  };
}

/**
 * Validates Brazilian CPF (11 digits) or CNPJ (14 digits) with check digits.
 */
export function normalizeCpfCnpj(raw: string | undefined | null): string {
  return String(raw ?? "").replace(/\D/g, "");
}

export function isValidCpfCnpj(raw: string | undefined | null): boolean {
  const digits = normalizeCpfCnpj(raw);
  if (digits.length === 11) {
    if (/^(\d)\1{10}$/.test(digits)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
    let check1 = (sum * 10) % 11;
    if (check1 === 10) check1 = 0;
    if (check1 !== Number(digits[9])) return false;

    sum = 0;
    for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
    let check2 = (sum * 10) % 11;
    if (check2 === 10) check2 = 0;
    return check2 === Number(digits[10]);
  }
  if (digits.length === 14) {
    if (/^(\d)\1{13}$/.test(digits)) return false;
    const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(digits[i]) * weights1[i];
    let check1 = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    if (check1 !== Number(digits[12])) return false;

    sum = 0;
    for (let i = 0; i < 13; i++) sum += Number(digits[i]) * weights2[i];
    let check2 = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    return check2 === Number(digits[13]);
  }
  return false;
}

/**
 * Encodes a compact Asaas externalReference (max 100 chars) strictly prefixed with `crm_`
 * so webhooks belonging to other apps (e.g. Novaes Connect) are safely ignored.
 */
export function buildCrmExternalReference(
  kind: CrmExternalReferenceKind,
  tenantId: string,
  planId: string,
  cycle: CheckoutBillingCycle
): string {
  const shortCycle = cycle === "annual" ? "a" : "m";
  return `crm_${kind}:${tenantId}:${planId}:${shortCycle}`;
}

export function parseCrmExternalReference(raw: string | undefined | null): ParsedCrmExternalReference | null {
  if (typeof raw !== "string" || !raw.startsWith("crm_")) return null;
  const parts = raw.split(":");
  if (parts.length < 4) return null;
  const kindRaw = parts[0].slice(4);
  if (kindRaw !== "act" && kindRaw !== "sub" && kindRaw !== "upg" && kindRaw !== "rec") return null;
  const tenantId = parts[1];
  const planId = parts[2];
  const cycleChar = parts[3];
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) return null;
  if (!planId || !/^[a-z0-9_-]{2,64}$/i.test(planId)) return null;
  return {
    kind: kindRaw,
    tenantId,
    planId,
    cycle: cycleChar === "a" ? "annual" : "monthly",
  };
}

export function computeNextCycleDate(cycle: CheckoutBillingCycle, from = new Date()): string {
  if (cycle === "annual") {
    return annualPeriodEnd(from.toISOString());
  }
  return new Date(from.getTime() + 30 * 86400000).toISOString().slice(0, 10);
}

export function formatBrazilDateYmd(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function timingSafeTokenEqual(provided: string | null | undefined, expected: string): boolean {
  if (!provided || !expected || provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

export function isAsaasPaidEvent(event: string): boolean {
  return event === "PAYMENT_RECEIVED" || event === "PAYMENT_CONFIRMED";
}

export function isAsaasOverdueEvent(event: string): boolean {
  return event === "PAYMENT_OVERDUE";
}
