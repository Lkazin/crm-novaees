import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateCheckoutBreakdown,
  isValidCpfCnpj,
  buildCrmExternalReference,
  parseCrmExternalReference,
  timingSafeTokenEqual,
  computeNextCycleDate,
} from "./checkout-provider";

test("calculateCheckoutBreakdown includes one-time setupFee on first activation and excludes on upgrade", () => {
  const firstMonthly = calculateCheckoutBreakdown({
    planId: "crm-professional",
    planName: "Profissional",
    price: "139,90",
    setupFee: "297,00",
    billingCycle: "monthly",
    includeSetupFee: true,
  });
  assert.equal(firstMonthly.recurringAmountCents, 13990);
  assert.equal(firstMonthly.setupFeeCents, 29700);
  assert.equal(firstMonthly.totalDueTodayCents, 43690);
  assert.equal(firstMonthly.totalDueTodayBrl, 436.9);
  assert.equal(firstMonthly.includeSetupFee, true);

  const upgradeMonthly = calculateCheckoutBreakdown({
    planId: "crm-enterprise",
    planName: "Empresarial",
    price: "298,00",
    setupFee: "497,00",
    billingCycle: "monthly",
    includeSetupFee: false,
  });
  assert.equal(upgradeMonthly.setupFeeCents, 0);
  assert.equal(upgradeMonthly.totalDueTodayCents, 29800);
  assert.equal(upgradeMonthly.includeSetupFee, false);
});

test("calculateCheckoutBreakdown applies 20% discount on annual cycle plus setupFee", () => {
  const annual = calculateCheckoutBreakdown({
    planId: "crm-essential",
    planName: "Essencial",
    price: "100,00",
    setupFee: "197,00",
    billingCycle: "annual",
    includeSetupFee: true,
  });
  // 20% off 100,00 = 80,00/month * 12 = 960,00 + 197,00 setup = 1157,00
  assert.equal(annual.monthlyPriceCents, 8000);
  assert.equal(annual.recurringAmountCents, 96000);
  assert.equal(annual.setupFeeCents, 19700);
  assert.equal(annual.totalDueTodayCents, 115700);
});

test("buildCrmExternalReference & parseCrmExternalReference isolate CRM payments from Novaes Connect", () => {
  const tenantId = "11111111-2222-3333-4444-555555555555";
  const ref = buildCrmExternalReference("act", tenantId, "crm-professional", "monthly");
  assert.ok(ref.startsWith("crm_"));
  assert.ok(ref.length <= 100);
  assert.deepEqual(parseCrmExternalReference(ref), {
    kind: "act",
    tenantId,
    planId: "crm-professional",
    cycle: "monthly",
  });

  // External references from other apps (e.g. Novaes Connect) MUST return null
  assert.equal(parseCrmExternalReference("novaes_connect_order_123"), null);
  assert.equal(parseCrmExternalReference("order-998877"), null);
  assert.equal(parseCrmExternalReference(null), null);
  assert.equal(parseCrmExternalReference("crm_act:not-a-uuid:crm-essential:m"), null);
});

test("isValidCpfCnpj validates real Brazilian CPF/CNPJ check digits and rejects invalid ones", () => {
  assert.equal(isValidCpfCnpj("11.222.333/0001-81"), true);
  assert.equal(isValidCpfCnpj("52998224725"), true);
  assert.equal(isValidCpfCnpj("111.111.111-11"), false);
  assert.equal(isValidCpfCnpj("00.000.000/0000-00"), false);
  assert.equal(isValidCpfCnpj("12345678900"), false);
  assert.equal(isValidCpfCnpj(""), false);
});

test("timingSafeTokenEqual compares tokens safely", () => {
  assert.equal(timingSafeTokenEqual("abc123", "abc123"), true);
  assert.equal(timingSafeTokenEqual("abc124", "abc123"), false);
  assert.equal(timingSafeTokenEqual("abc", "abc123"), false);
  assert.equal(timingSafeTokenEqual(null, "abc123"), false);
});

test("computeNextCycleDate computes +30 days for monthly and +1 year for annual", () => {
  const base = new Date("2026-05-01T12:00:00Z");
  assert.equal(computeNextCycleDate("monthly", base), "2026-05-31");
  assert.equal(computeNextCycleDate("annual", base), "2027-05-01");
});
