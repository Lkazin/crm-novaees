import type { CrmPlan, FeatureId } from "./plans";

export type AiIntelligenceTier = "recepcionista" | "vendedora" | "completa";

export type AiIntelligenceTierMeta = {
  id: AiIntelligenceTier;
  label: string;
  shortLabel: string;
  badgeColor: string;
  badgeBg: string;
  badgeBorder: string;
  summary: string;
  capabilities: string[];
  recommendedPlanName: string;
};

export const AI_INTELLIGENCE_TIERS: Record<AiIntelligenceTier, AiIntelligenceTierMeta> = {
  recepcionista: {
    id: "recepcionista",
    label: "IA Recepcionista",
    shortLabel: "Recepcionista",
    badgeColor: "#5b21b6",
    badgeBg: "#f5f3ff",
    badgeBorder: "#ddd6fe",
    summary: "Atende 24h, responde dúvidas frequentes, informa horários/serviços e transfere para humano quando necessário.",
    capabilities: [
      "Atendimento automático 24h no WhatsApp",
      "Base de conhecimento e respostas rápidas",
      "Transferência organizada para atendimento humano"
    ],
    recommendedPlanName: "Essencial"
  },
  vendedora: {
    id: "vendedora",
    label: "IA Vendedora",
    shortLabel: "Vendedora",
    badgeColor: "#6d28d9",
    badgeBg: "#ede9fe",
    badgeBorder: "#c4b5fd",
    summary: "Qualifica leads, apresenta catálogo/valores, organiza o funil com etiquetas e entrega resumo pronto para fechamento.",
    capabilities: [
      "Tudo da IA Recepcionista + qualificação comercial",
      "Etiquetas de funil e resumo automático para o vendedor",
      "Pesquisa de satisfação e modelo reserva (fallback)"
    ],
    recommendedPlanName: "Profissional"
  },
  completa: {
    id: "completa",
    label: "IA Completa + Gestão",
    shortLabel: "Completa",
    badgeColor: "#9d174d",
    badgeBg: "#fdf2f8",
    badgeBorder: "#fbcfe8",
    summary: "Operação completa multi-número com prioridade de fila, indicadores por operador e relatórios gerenciais avançados.",
    capabilities: [
      "Tudo da IA Vendedora em escala multi-equipe",
      "Prioridade de fila, filtros avançados e CSAT completo",
      "Indicadores individuais por atendente e suporte prioritário"
    ],
    recommendedPlanName: "Empresarial"
  }
};

export const AI_INTELLIGENCE_TIER_LIST: AiIntelligenceTierMeta[] = [
  AI_INTELLIGENCE_TIERS.recepcionista,
  AI_INTELLIGENCE_TIERS.vendedora,
  AI_INTELLIGENCE_TIERS.completa
];

export function resolvePlanAiTier(plan?: { id?: string; name?: string; aiTier?: AiIntelligenceTier } | null): AiIntelligenceTier {
  if (plan?.aiTier && AI_INTELLIGENCE_TIERS[plan.aiTier]) return plan.aiTier;
  const id = (plan?.id || "").toLowerCase();
  const name = (plan?.name || "").toLowerCase();
  if (id === "crm-enterprise" || id === "crm-premium" || name.includes("empresarial") || name.includes("premium")) return "completa";
  if (id === "crm-professional" || id === "crm-business" || id === "crm-trial" || name.includes("profissional") || name.includes("business")) return "vendedora";
  return "recepcionista";
}

export function resolvePlanSetupFee(_plan?: { id?: string; name?: string; setupFee?: string } | null): string {
  // Taxa de implantação removida definitivamente: clientes pagam apenas a mensalidade/anuidade do plano.
  return "0,00";
}

export function isPlanFairUseUnlimited(plan?: { id?: string; fairUseUnlimited?: boolean } | null): boolean {
  if (typeof plan?.fairUseUnlimited === "boolean") return plan.fairUseUnlimited;
  return (plan?.id || "").toLowerCase() !== "crm-trial";
}

export const ESSENTIAL_FEATURES: FeatureId[] = [
  "ai_chat", "human_handoff", "simulator", "business_hours_basic",
  "quick_replies", "basic_indicators"
];
export const PROFESSIONAL_FEATURES: FeatureId[] = [
  ...ESSENTIAL_FEATURES, "business_hours", "commercial_tags", "handoff_summary",
  "sound_notifications", "model_fallback", "conversation_priority",
  "satisfaction_survey", "commercial_indicators", "whatsapp_broadcast"
];
export const TRIAL_FEATURES: FeatureId[] = PROFESSIONAL_FEATURES.filter(
  (f) => f !== "whatsapp_broadcast"
);
export const ENTERPRISE_FEATURES: FeatureId[] = [
  ...PROFESSIONAL_FEATURES, "advanced_reports", "satisfaction_analytics",
  "operator_indicators", "advanced_commercial_filters"
];

export function getBroadcastDailyLimitForPlan(planId?: string | null, isTrial?: boolean): number {
  if (isTrial) return 0;
  const id = (planId || "").toLowerCase();
  if (id === "crm-enterprise" || id === "crm-premium") return 300;
  if (id === "crm-professional" || id === "crm-business") return 100;
  return 0;
}

const base = {
  status: "active" as const, version: 1, catalogSchemaVersion: 6,
  updated_at: "2026-11-16T00:00:00.000Z"
};

// Browser-safe catalog shared by Master, client UI and server provisioning.
// Operators are total accesses, including the account holder.
export const COMMERCIAL_PLANS: CrmPlan[] = [
  {
    ...base, id: "crm-trial", name: "Grátis 7 dias", price: "0,00",
    setupFee: "0,00", aiTier: "vendedora", fairUseUnlimited: false,
    quotaLimit: 50, maxOperators: 1, maxWhatsappConnections: 1,
    description: "Conheça na prática por 7 dias, sem cartão de crédito.",
    features: [...TRIAL_FEATURES],
    featureBullets: ["7 dias de acesso gratuito", "Recursos do plano escolhido (sem disparo em massa)", "1 WhatsApp conectado", "1 operador", "Base de conhecimento e transferência para humano", "Sem cartão de crédito"]
  },
  {
    ...base, id: "crm-essential", name: "Essencial", price: "79,80",
    setupFee: "0,00", aiTier: "recepcionista", fairUseUnlimited: true,
    quotaLimit: 300, maxOperators: 2, maxWhatsappConnections: 1,
    description: "Estrutura ideal para automatizar o atendimento 24h com IA Recepcionista.",
    features: [...ESSENTIAL_FEATURES],
    featureBullets: ["IA Recepcionista 24h (Uso Justo)", "1 WhatsApp conectado", "Até 2 operadores humanos", "6 recursos essenciais de atendimento", "Base de conhecimento e simulador", "Horário comercial e respostas rápidas", "Transferência para humano e suporte padrão"]
  },
  {
    ...base, id: "crm-professional", name: "Profissional", price: "139,90",
    setupFee: "0,00", aiTier: "vendedora", fairUseUnlimited: true,
    quotaLimit: 1000, maxOperators: 10, maxWhatsappConnections: 3,
    isPopular: true, description: "Para equipes que querem vender mais com IA Vendedora, funil completo e disparos no WhatsApp.",
    features: [...PROFESSIONAL_FEATURES],
    featureBullets: ["IA Vendedora 24h (Uso Justo)", "Até 3 WhatsApps conectados", "Até 10 operadores humanos", "15 recursos comerciais e de atendimento", "Disparos no WhatsApp com intervalos de segurança (até 100/dia)", "Etiquetas, funil comercial, resumo para humano e CSAT", "Suporte prioritário"]
  },
  {
    ...base, id: "crm-enterprise", name: "Empresarial", price: "298,00",
    setupFee: "0,00", aiTier: "completa", fairUseUnlimited: true,
    quotaLimit: 1400, maxOperators: 20, maxWhatsappConnections: 5,
    description: "Operação multi-equipe com IA Completa + Gestão, disparos em maior escala e acompanhamento dedicado.",
    features: [...ENTERPRISE_FEATURES],
    featureBullets: ["IA Completa + Gestão 24h (Uso Justo)", "Até 5 WhatsApps conectados", "Até 20 operadores humanos", "Todos os 19 recursos liberados", "Disparos no WhatsApp em múltiplos números (até 300/dia)", "Relatórios avançados, CSAT, indicadores por atendente e suporte VIP"]
  }
];

export const RECHARGE_DESCRIPTION = "100 respostas adicionais da IA por R$ 20";
export const AI_USAGE_DESCRIPTION = "Mensalidade fixa por estrutura, recursos e nível de inteligência da IA, com política de uso justo e teto técnico de proteção configurável no Painel Master.";

/**
 * Temporary internal payment test plan (R$ 5,00 — Asaas minimum).
 * Intentionally EXCLUDED from COMMERCIAL_PLANS so it NEVER appears on the public site crm.novaesweb.site.
 * Shown only inside the authenticated Client Panel checkout for live PIX/Card verification.
 */
export const TEST_PAYMENT_PLAN_ID = "crm-test-5";
export const TEST_PAYMENT_PLAN: CrmPlan = {
  ...base,
  id: TEST_PAYMENT_PLAN_ID,
  name: "Teste Pagamento (R$ 5)",
  price: "5,00",
  setupFee: "0,00",
  aiTier: "vendedora",
  fairUseUnlimited: true,
  quotaLimit: 100,
  maxOperators: 2,
  maxWhatsappConnections: 1,
  description: "Plano temporário de R$ 5,00 para teste real de PIX/Cartão, ativação e envio automático de comprovante.",
  features: [...PROFESSIONAL_FEATURES],
  featureBullets: [
    "Teste real de pagamento (PIX ou Cartão)",
    "Ativação imediata após confirmação no Asaas",
    "Envio automático de comprovante no e-mail e WhatsApp",
    "Sem cobrança recorrente automática no próximo mês",
  ],
};
