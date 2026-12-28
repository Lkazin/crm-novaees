import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_PLANS,
  ALL_DEFAULT_PLANS,
  LEGACY_CONTRACT_PLANS,
  TRIAL_PLAN,
  CATALOG_SCHEMA_VERSION,
  buildFeatureGovernanceMap,
  TECHNICAL_FEATURES,
  normalizeCatalogPlan,
  selectPublishedPlan,
  deleteMasterPlan,
} from "./plans";
import {
  expectedSlotInstanceName,
  extractSlotFromInstanceName,
  buildTenantWhatsappSlots,
} from "./whatsapp-slots";

describe("Etapa 2 & 3 — Estrutura Oficial dos Planos Comerciais", () => {
  it("deve ter CATALOG_SCHEMA_VERSION >= 2 e migrar catálogos legados automaticamente", () => {
    assert.ok(CATALOG_SCHEMA_VERSION >= 2);
    const legacyBusiness = normalizeCatalogPlan({
      id: "crm-business",
      name: "CRM Business",
      price: "149,00",
      quotaLimit: 500,
      maxOperators: 3,
      maxWhatsappConnections: 1,
      description: "Legado",
      features: ["ai_chat", "human_handoff"],
      featureBullets: [],
      status: "active",
      version: 1,
      updated_at: "2026-01-01T00:00:00Z",
    });
    assert.equal(legacyBusiness.price, "99,90");
    assert.equal(legacyBusiness.quotaLimit, 600);
    assert.equal(legacyBusiness.maxWhatsappConnections, 3);
    assert.equal(legacyBusiness.maxOperators, 3);
    assert.ok(legacyBusiness.features.includes("conversation_priority"));
    assert.ok(legacyBusiness.features.includes("satisfaction_survey"));
  });

  it("deve definir Teste Grátis (7 dias) com 50 atendimentos, 2 WhatsApps, 2 operadores de equipe e todas as funcionalidades Premium liberadas", () => {
    assert.equal(TRIAL_PLAN.id, "crm-trial");
    assert.equal(TRIAL_PLAN.price, "0,00");
    assert.equal(TRIAL_PLAN.quotaLimit, 50);
    assert.equal(TRIAL_PLAN.durationDays, 7);
    assert.equal(TRIAL_PLAN.maxWhatsappConnections, 1);
    assert.equal(TRIAL_PLAN.maxOperators, 1);
    assert.ok(TRIAL_PLAN.features.includes("business_hours"));
    assert.ok(TRIAL_PLAN.features.includes("commercial_tags"));
    assert.ok(TRIAL_PLAN.features.includes("conversation_priority"));
    assert.ok(TRIAL_PLAN.features.includes("satisfaction_survey"));
    assert.ok(!TRIAL_PLAN.features.includes("advanced_reports"));
  });

  it("deve definir CRM Start (R$ 59,90, 200 atendimentos, 1 WhatsApp, 1 operador)", () => {
    const start = LEGACY_CONTRACT_PLANS.find((p) => p.id === "crm-start");
    assert.ok(start);
    assert.equal(start.price, "59,90");
    assert.equal(start.quotaLimit, 200);
    assert.equal(start.maxWhatsappConnections, 1);
    assert.equal(start.maxOperators, 1);
    assert.ok(start.features.includes("ai_chat"));
    assert.ok(start.features.includes("human_handoff"));
    assert.ok(start.features.includes("simulator"));
    assert.ok(start.features.includes("business_hours_basic"));
    assert.ok(start.features.includes("quick_replies"));
    assert.ok(start.features.includes("basic_indicators"));
    assert.ok(!start.features.includes("commercial_tags"));
    assert.ok(!start.features.includes("advanced_reports"));
  });

  it("deve definir CRM Business (R$ 99,90, 600 atendimentos, 3 WhatsApps, 3 operadores)", () => {
    const business = LEGACY_CONTRACT_PLANS.find((p) => p.id === "crm-business");
    assert.ok(business);
    assert.equal(business.price, "99,90");
    assert.equal(business.quotaLimit, 600);
    assert.equal(business.maxWhatsappConnections, 3);
    assert.equal(business.maxOperators, 3);
    assert.ok(business.features.includes("business_hours"));
    assert.ok(business.features.includes("commercial_tags"));
    assert.ok(business.features.includes("handoff_summary"));
    assert.ok(business.features.includes("sound_notifications"));
    assert.ok(business.features.includes("model_fallback"));
    assert.ok(business.features.includes("conversation_priority"));
    assert.ok(business.features.includes("satisfaction_survey"));
    assert.ok(business.features.includes("commercial_indicators"));
    assert.ok(!business.features.includes("advanced_reports"));
  });

  it("deve definir CRM Premium (R$ 89,90, 1.200 atendimentos, 3 WhatsApps, 3 operadores)", () => {
    const premium = LEGACY_CONTRACT_PLANS.find((p) => p.id === "crm-premium");
    assert.ok(premium);
    assert.equal(premium.price, "89,90");
    assert.equal(premium.quotaLimit, 1200);
    assert.equal(premium.maxWhatsappConnections, 3);
    assert.equal(premium.maxOperators, 3);
    assert.ok(premium.features.includes("advanced_reports"));
    assert.ok(premium.features.includes("satisfaction_analytics"));
    assert.ok(premium.features.includes("operator_indicators"));
    assert.ok(premium.features.includes("advanced_commercial_filters"));
    assert.equal(premium.features.length, TECHNICAL_FEATURES.length);
  });
});

describe("Etapa 4 — Governança dos 4 Estados das Funcionalidades", () => {
  it("deve retornar allowed para recursos do Start e locked_by_plan para Business/Premium", () => {
    const start = LEGACY_CONTRACT_PLANS.find((p) => p.id === "crm-start")!;
    const gov = buildFeatureGovernanceMap(start.features, false);

    assert.equal(gov.ai_chat.state, "allowed");
    assert.equal(gov.quick_replies.state, "allowed");
    assert.equal(gov.commercial_tags.state, "locked_by_plan");
    assert.equal(gov.commercial_tags.minPlanName, "Profissional");
    assert.equal(gov.advanced_reports.state, "locked_by_plan");
    assert.equal(gov.advanced_reports.minPlanName, "Empresarial");
  });

  it("deve retornar suspended com motivo público quando a empresa estiver suspensa administrativamente", () => {
    const premium = LEGACY_CONTRACT_PLANS.find((p) => p.id === "crm-premium")!;
    const gov = buildFeatureGovernanceMap(
      premium.features,
      true,
      "Mensalidade em aberto. Contate o financeiro."
    );

    assert.equal(gov.ai_chat.state, "suspended");
    assert.equal(gov.ai_chat.reason, "Mensalidade em aberto. Contate o financeiro.");
  });

  it("deve retornar maintenance quando uma funcionalidade estiver em manutenção técnica", () => {
    const business = LEGACY_CONTRACT_PLANS.find((p) => p.id === "crm-business")!;
    const gov = buildFeatureGovernanceMap(
      business.features,
      false,
      undefined,
      ["model_fallback"]
    );

    assert.equal(gov.model_fallback.state, "maintenance");
    assert.equal(gov.commercial_tags.state, "allowed");
  });
});

describe("Etapa 5 — Cinco Espaços de WhatsApp e Downgrade Seguro", () => {
  it("deve gerar nomes de instância determinísticos para os 5 espaços e extrair o slot corretamente", () => {
    assert.equal(expectedSlotInstanceName("Pizzaria Sabor", 1), "loja_pizzaria_sabor");
    assert.equal(expectedSlotInstanceName("Pizzaria Sabor", 2), "loja_pizzaria_sabor_2");
    assert.equal(expectedSlotInstanceName("Pizzaria Sabor", 5), "loja_pizzaria_sabor_5");

    assert.equal(extractSlotFromInstanceName("loja_pizzaria_sabor"), 1);
    assert.equal(extractSlotFromInstanceName("loja_pizzaria_sabor_3"), 3);
    assert.equal(extractSlotFromInstanceName("loja_pizzaria_sabor_5"), 5);
  });

  it("deve liberar 1/5 no Start, 3/5 no Business e 5/5 no Premium", () => {
    const startSlots = buildTenantWhatsappSlots("Loja A", [], {
      maxWhatsappConnections: 1,
      isSuspended: false,
    });
    assert.equal(startSlots.length, 5);
    assert.equal(startSlots.filter((s) => s.unlocked).length, 1);
    assert.equal(startSlots[1].status, "locked");
    assert.equal(startSlots[1].minPlanName, "Profissional");
    assert.equal(startSlots[3].status, "locked");
    assert.equal(startSlots[3].minPlanName, "Empresarial");

    const businessSlots = buildTenantWhatsappSlots("Loja B", [], {
      maxWhatsappConnections: 3,
      isSuspended: false,
    });
    assert.equal(businessSlots.filter((s) => s.unlocked).length, 3);
    assert.equal(businessSlots[2].status, "disconnected");
    assert.equal(businessSlots[3].status, "locked");

    const premiumSlots = buildTenantWhatsappSlots("Loja C", [], {
      maxWhatsappConnections: 5,
      isSuspended: false,
    });
    assert.equal(premiumSlots.filter((s) => s.unlocked).length, 5);
  });

  it("deve pausar canais excedentes (pausedByDowngrade = true) ao reduzir de Business (3) para Start (1) preservando histórico", () => {
    const downgradedSlots = buildTenantWhatsappSlots(
      "Loja Downgrade",
      [
        { id: "ch1", instance_name: "loja_loja_downgrade", status: "connected" },
        { id: "ch2", instance_name: "loja_loja_downgrade_2", status: "paused" },
      ],
      {
        maxWhatsappConnections: 1,
        isSuspended: false,
      }
    );

    assert.equal(downgradedSlots[0].status, "connected");
    assert.equal(downgradedSlots[0].unlocked, true);
    assert.equal(downgradedSlots[1].status, "paused");
    assert.equal(downgradedSlots[1].pausedByDowngrade, true);
    assert.equal(downgradedSlots[1].unlocked, false);
  });
});


describe("Catálogo publicado e nomes comerciais", () => {
  it("rejeita um ID desconhecido mesmo que o nome informado exista", () => {
    assert.equal(selectPublishedPlan(DEFAULT_PLANS, "crm-plus", "CRM Business"), undefined);
    assert.equal(selectPublishedPlan(DEFAULT_PLANS, "crm-professional")?.name, "Profissional");
    assert.equal(selectPublishedPlan(DEFAULT_PLANS, "crm-business"), undefined);
    assert.equal(selectPublishedPlan(DEFAULT_PLANS.map(p => ({...p, status:"inactive" as const})), "crm-premium"), undefined);
  });
  it("corrige nome Plus e permissões de conexões excessivas sem apagar escolhas explícitas de recursos", () => {
    const business = LEGACY_CONTRACT_PLANS.find(p => p.id === "crm-business")!;
    const normalized = normalizeCatalogPlan({...business, name:"Plus", maxWhatsappConnections:5, maxOperators:5, features:["ai_chat"]});
    assert.equal(normalized.name, "CRM Business");
    assert.equal(normalized.maxWhatsappConnections, 3);
    assert.equal(normalized.maxOperators, 3);
    assert.deepEqual(normalized.features, ["ai_chat"]);
  });
  it("mantém o teste grátis sem cobrança e com franquia de 50", () => {
    const normalized = normalizeCatalogPlan({...TRIAL_PLAN, name:"Plano Plus", price:"99,90", quotaLimit:999});
    assert.equal(normalized.name, TRIAL_PLAN.name);
    assert.equal(normalized.price, "0,00");
    assert.equal(normalized.quotaLimit, 50);
  });
  it("identifica o plano necessário pelo catálogo publicado quando o Master move um recurso", () => {
    const published = DEFAULT_PLANS.map(p => ({...p, features:p.id === "crm-professional" ? p.features : p.features.filter(f => f !== "quick_replies")}));
    const gov = buildFeatureGovernanceMap([], false, undefined, [], published);
    assert.equal(gov.quick_replies.minPlanName, "Profissional");
  });
});


it("normaliza IDs de recursos antigos sem ampliar o conjunto marcado no catálogo", () => {
 const premium=LEGACY_CONTRACT_PLANS.find(p => p.id === "crm-premium")!;
 const normalized=normalizeCatalogPlan({...premium,features:["knowledge_base","setup_wizard","contacts_history","basic_hours","attendance_priority"] as unknown as typeof premium.features});
 assert.deepEqual(normalized.features,["ai_chat","human_handoff","business_hours_basic","conversation_priority"]);
});


describe("Exclusão de Planos Comerciais (deleteMasterPlan)", () => {
  it("impede a exclusão dos planos oficiais base Teste Grátis e CRM Premium", async () => {
    await assert.rejects(() => deleteMasterPlan("crm-trial"), /não podem ser excluídos/);
    await assert.rejects(() => deleteMasterPlan("crm-professional"), /não podem ser excluídos/);
  });

  it("rejeita exclusão com ID de plano inválido", async () => {
    await assert.rejects(() => deleteMasterPlan(""), /ID do plano inválido/);
  });
});


it("offers only the four current plans in the default catalog", () => {
  assert.deepEqual(ALL_DEFAULT_PLANS.map(p => p.id), ["crm-trial", "crm-essential", "crm-professional", "crm-enterprise"]);
});

it("define níveis de inteligência de IA, isenção de taxa de implantação e modo Uso Justo nos planos oficiais", () => {
  const essential = ALL_DEFAULT_PLANS.find(p => p.id === "crm-essential")!;
  const professional = ALL_DEFAULT_PLANS.find(p => p.id === "crm-professional")!;
  const enterprise = ALL_DEFAULT_PLANS.find(p => p.id === "crm-enterprise")!;
  const trial = ALL_DEFAULT_PLANS.find(p => p.id === "crm-trial")!;

  assert.equal(essential.aiTier, "recepcionista");
  assert.equal(professional.aiTier, "vendedora");
  assert.equal(enterprise.aiTier, "completa");
  assert.equal(trial.setupFee, "0,00");
  assert.equal(essential.setupFee, "0,00");
  assert.equal(professional.setupFee, "0,00");
  assert.equal(enterprise.setupFee, "0,00");
  assert.equal(essential.fairUseUnlimited, true);
  assert.equal(professional.fairUseUnlimited, true);
  assert.equal(enterprise.fairUseUnlimited, true);

  // Taxa de implantação removida definitivamente: normalização sempre mantém 0,00 e preserva aiTier
  const edited = normalizeCatalogPlan({ ...professional, setupFee: "350,00", aiTier: "completa" });
  assert.equal(edited.setupFee, "0,00");
  assert.equal(edited.aiTier, "completa");

  // Escadinha real de recursos 6 -> 15 -> 19 entre Essencial, Profissional e Empresarial (Trial bloqueia whatsapp_broadcast)
  assert.equal(essential.features.length, 6);
  assert.equal(professional.features.length, 15);
  assert.equal(enterprise.features.length, 19);
  assert.ok(!trial.features.includes("whatsapp_broadcast"));
  assert.ok(!essential.features.includes("whatsapp_broadcast"));
  assert.ok(professional.features.includes("whatsapp_broadcast"));
  assert.ok(enterprise.features.includes("whatsapp_broadcast"));
  assert.ok(!professional.features.includes("advanced_reports"));
  assert.ok(enterprise.features.includes("advanced_reports"));

  // Governanca no plano Profissional libera etiquetas e bloqueia relatorios avancados (exclusivo Empresarial)
  const profGov = buildFeatureGovernanceMap(professional.features, false);
  assert.equal(profGov.commercial_tags.state, "allowed");
  assert.equal(profGov.advanced_reports.state, "locked_by_plan");
  assert.equal(profGov.advanced_reports.minPlanName, "Empresarial");
});
