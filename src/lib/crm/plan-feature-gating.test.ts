import test from "node:test";
import assert from "node:assert/strict";
import {
  COMMERCIAL_PLANS,
  ESSENTIAL_FEATURES,
  PROFESSIONAL_FEATURES,
  TRIAL_FEATURES,
  ENTERPRISE_FEATURES,
  resolvePlanSetupFee,
  getBroadcastDailyLimitForPlan,
} from "./commercial-catalog";
import { buildFeatureGovernanceMap, TECHNICAL_FEATURES } from "./plans";

test("all commercial plans have zero setup fee (no taxa de implantação)", () => {
  for (const plan of COMMERCIAL_PLANS) {
    assert.equal(plan.setupFee, "0,00");
    assert.equal(resolvePlanSetupFee(plan), "0,00");
  }
  assert.equal(resolvePlanSetupFee({ id: "crm-essential", setupFee: "197,00" }), "0,00");
  assert.equal(resolvePlanSetupFee({ id: "crm-professional", setupFee: "297,00" }), "0,00");
  assert.equal(resolvePlanSetupFee({ id: "crm-enterprise", setupFee: "497,00" }), "0,00");
});

test("Essencial allows only Essencial features (6) and locks Profissional + Empresarial features (12)", () => {
  const gov = buildFeatureGovernanceMap(ESSENTIAL_FEATURES, false, undefined, [], COMMERCIAL_PLANS);
  const allowed = Object.values(gov).filter((f) => f.state === "allowed").map((f) => f.id);
  const locked = Object.values(gov).filter((f) => f.state === "locked_by_plan").map((f) => f.id);

  assert.equal(allowed.length, 6);
  assert.equal(locked.length, TECHNICAL_FEATURES.length - 6);
  assert.equal(gov.ai_chat.state, "allowed");
  assert.equal(gov.quick_replies.state, "allowed");
  assert.equal(gov.commercial_tags.state, "locked_by_plan");
  assert.equal(gov.commercial_tags.minPlanId, "crm-professional");
  assert.equal(gov.advanced_reports.state, "locked_by_plan");
  assert.equal(gov.advanced_reports.minPlanId, "crm-enterprise");
});

test("Grátis 7 dias e Essencial bloqueiam Disparos no WhatsApp (whatsapp_broadcast)", () => {
  const trialGov = buildFeatureGovernanceMap(TRIAL_FEATURES, false, undefined, [], COMMERCIAL_PLANS);
  const essentialGov = buildFeatureGovernanceMap(ESSENTIAL_FEATURES, false, undefined, [], COMMERCIAL_PLANS);
  assert.equal(trialGov.whatsapp_broadcast.state, "locked_by_plan");
  assert.equal(trialGov.whatsapp_broadcast.minPlanId, "crm-professional");
  assert.equal(essentialGov.whatsapp_broadcast.state, "locked_by_plan");
  assert.equal(essentialGov.whatsapp_broadcast.minPlanId, "crm-professional");
  assert.equal(getBroadcastDailyLimitForPlan("crm-trial", true), 0);
  assert.equal(getBroadcastDailyLimitForPlan("crm-essential", false), 0);
  assert.equal(getBroadcastDailyLimitForPlan("crm-professional", false), 100);
  assert.equal(getBroadcastDailyLimitForPlan("crm-enterprise", false), 300);
});

test("Profissional allows Essencial + Profissional features (15) including whatsapp_broadcast and locks Empresarial features (4)", () => {
  const gov = buildFeatureGovernanceMap(PROFESSIONAL_FEATURES, false, undefined, [], COMMERCIAL_PLANS);
  const allowed = Object.values(gov).filter((f) => f.state === "allowed").map((f) => f.id);
  const locked = Object.values(gov).filter((f) => f.state === "locked_by_plan").map((f) => f.id);

  assert.equal(allowed.length, 15);
  assert.equal(locked.length, 4);
  for (const f of ESSENTIAL_FEATURES) {
    assert.equal(gov[f].state, "allowed", `Essencial feature ${f} must be allowed in Profissional`);
  }
  assert.equal(gov.commercial_tags.state, "allowed");
  assert.equal(gov.whatsapp_broadcast.state, "allowed");
  assert.equal(gov.satisfaction_survey.state, "allowed");
  assert.equal(gov.advanced_reports.state, "locked_by_plan");
  assert.equal(gov.satisfaction_analytics.state, "locked_by_plan");
  assert.equal(gov.operator_indicators.state, "locked_by_plan");
  assert.equal(gov.advanced_commercial_filters.state, "locked_by_plan");
});

test("Empresarial unlocks all 19 features with zero locked", () => {
  const gov = buildFeatureGovernanceMap(ENTERPRISE_FEATURES, false, undefined, [], COMMERCIAL_PLANS);
  const locked = Object.values(gov).filter((f) => f.state !== "allowed");
  assert.equal(Object.values(gov).length, 19);
  assert.equal(locked.length, 0);
});
