export type SalesFunnelStageId =
  | "novo_lead"
  | "qualificando"
  | "orcamento"
  | "negociacao"
  | "ganho"
  | "perdido";

export type SalesFunnelStageMeta = {
  id: SalesFunnelStageId;
  label: string;
  shortLabel: string;
  description: string;
  accent: string;
  bg: string;
  border: string;
  badgeBg: string;
  badgeColor: string;
  isClosed: boolean;
  isWon: boolean;
};

export const SALES_FUNNEL_STAGES: readonly SalesFunnelStageMeta[] = [
  {
    id: "novo_lead",
    label: "Novo Lead",
    shortLabel: "Novo Lead",
    description: "Clientes novos que chegaram no WhatsApp ou foram cadastrados agora.",
    accent: "#7c3aed",
    bg: "#faf5ff",
    border: "#ddd6fe",
    badgeBg: "#f3e8ff",
    badgeColor: "#6d28d9",
    isClosed: false,
    isWon: false,
  },
  {
    id: "qualificando",
    label: "Qualificando",
    shortLabel: "Qualificando",
    description: "IA ou equipe entendendo necessidade, produto ou pedido do cliente.",
    accent: "#2563eb",
    bg: "#eff6ff",
    border: "#bfdbfe",
    badgeBg: "#dbeafe",
    badgeColor: "#1d4ed8",
    isClosed: false,
    isWon: false,
  },
  {
    id: "orcamento",
    label: "Orçamento Enviado",
    shortLabel: "Orçamento",
    description: "Cliente pediu preço, cardápio, proposta ou condição de pagamento.",
    accent: "#9333ea",
    bg: "#fdf4ff",
    border: "#e9d5ff",
    badgeBg: "#f3e8ff",
    badgeColor: "#7e22ce",
    isClosed: false,
    isWon: false,
  },
  {
    id: "negociacao",
    label: "Em Negociação",
    shortLabel: "Negociação",
    description: "Ajustes finais, escolha de pagamento ou confirmação de entrega.",
    accent: "#d97706",
    bg: "#fffbeb",
    border: "#fde68a",
    badgeBg: "#fef3c7",
    badgeColor: "#b45309",
    isClosed: false,
    isWon: false,
  },
  {
    id: "ganho",
    label: "Venda Fechada",
    shortLabel: "Fechado",
    description: "Pedido confirmado ou venda concluída com sucesso.",
    accent: "#059669",
    bg: "#ecfdf5",
    border: "#a7f3d0",
    badgeBg: "#d1fae5",
    badgeColor: "#047857",
    isClosed: true,
    isWon: true,
  },
  {
    id: "perdido",
    label: "Perdido",
    shortLabel: "Perdido",
    description: "Cliente desistiu, adiou ou optou por não fechar agora.",
    accent: "#64748b",
    bg: "#f8fafc",
    border: "#cbd5e1",
    badgeBg: "#f1f5f9",
    badgeColor: "#475569",
    isClosed: true,
    isWon: false,
  },
] as const;

const VALID_STAGE_SET = new Set<string>(SALES_FUNNEL_STAGES.map((s) => s.id));

export function isValidFunnelStage(value: unknown): value is SalesFunnelStageId {
  return typeof value === "string" && VALID_STAGE_SET.has(value);
}

export function normalizeFunnelStage(value: unknown, fallback: SalesFunnelStageId = "novo_lead"): SalesFunnelStageId {
  return isValidFunnelStage(value) ? value : fallback;
}

export type StoredFunnelDeal = {
  id: string;
  conversationId?: string | null;
  contactName: string;
  contactPhone: string;
  title: string;
  stage: SalesFunnelStageId;
  valueCents: number;
  notes: string;
  assignedOperatorName?: string | null;
  assignedDepartment?: string | null;
  source: "whatsapp" | "manual";
  movedBy?: "ai" | "operator";
  hidden?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type StoredSalesFunnelConfig = {
  deals: Record<string, StoredFunnelDeal>;
  updatedAt?: string;
};

export type FunnelBoardDeal = StoredFunnelDeal & {
  lastMessagePreview?: string;
  lastMessageAt?: string | null;
  conversationMode?: string | null;
};

export type FunnelSummary = {
  totalDeals: number;
  openCount: number;
  openValueCents: number;
  wonCount: number;
  wonValueCents: number;
  lostCount: number;
  conversionRatePercent: number;
  byStage: Record<SalesFunnelStageId, { count: number; valueCents: number }>;
};

export function parseBrlToCentsSafe(raw: string | number | undefined | null): number {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 0) return 0;
    return Math.min(100_000_000_00, Math.round(raw * 100));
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
  return Math.min(100_000_000_00, Math.round(num * 100));
}

export function formatCentsToBrlCurrency(cents: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(cents) ? cents : 0));
  return (safe / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function foldAccent(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Lightweight deterministic detector to automatically place active WhatsApp conversations
 * in the right initial commercial stage when no manual override was made yet.
 */
export function detectFunnelStageHint(messagesText: string, conversationMode?: string | null): {
  stage: SalesFunnelStageId;
  detectedByAi: boolean;
} {
  const norm = foldAccent(messagesText || "");
  if (!norm.trim()) {
    return { stage: "novo_lead", detectedByAi: false };
  }

  if (/\b(manda o pix|chave pix|vou pagar|pode fechar|fechado|confirmo o pedido|quero fechar|link de pagamento|passa o cartao)\b/.test(norm)) {
    return { stage: "negociacao", detectedByAi: true };
  }

  if (/\b(orcamento|quanto custa|qual o valor|preco|precos|tabela|cardapio|valores|planos|mensalidade|quanto fica|frete|entrega)\b/.test(norm)) {
    return { stage: "orcamento", detectedByAi: true };
  }

  if (conversationMode === "human" || norm.length > 45) {
    return { stage: "qualificando", detectedByAi: true };
  }

  return { stage: "novo_lead", detectedByAi: false };
}

export function computeFunnelSummary(deals: FunnelBoardDeal[]): FunnelSummary {
  const byStage: Record<SalesFunnelStageId, { count: number; valueCents: number }> = {
    novo_lead: { count: 0, valueCents: 0 },
    qualificando: { count: 0, valueCents: 0 },
    orcamento: { count: 0, valueCents: 0 },
    negociacao: { count: 0, valueCents: 0 },
    ganho: { count: 0, valueCents: 0 },
    perdido: { count: 0, valueCents: 0 },
  };

  let openCount = 0;
  let openValueCents = 0;
  let wonCount = 0;
  let wonValueCents = 0;
  let lostCount = 0;

  for (const deal of deals) {
    if (deal.hidden) continue;
    const stage = normalizeFunnelStage(deal.stage);
    const val = Math.max(0, Math.round(Number(deal.valueCents || 0)));
    byStage[stage].count += 1;
    byStage[stage].valueCents += val;

    if (stage === "ganho") {
      wonCount += 1;
      wonValueCents += val;
    } else if (stage === "perdido") {
      lostCount += 1;
    } else {
      openCount += 1;
      openValueCents += val;
    }
  }

  const closedTotal = wonCount + lostCount;
  const conversionRatePercent = closedTotal > 0
    ? Math.round((wonCount / closedTotal) * 100)
    : wonCount > 0
      ? 100
      : 0;

  return {
    totalDeals: openCount + wonCount + lostCount,
    openCount,
    openValueCents,
    wonCount,
    wonValueCents,
    lostCount,
    conversionRatePercent,
    byStage,
  };
}
