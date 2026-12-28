export type StandardDepartmentKey =
  | "geral"
  | "vendas"
  | "financeiro"
  | "suporte"
  | "entregas"
  | "pos_venda"
  | "agendamento";

export type DepartmentOption = {
  key: StandardDepartmentKey;
  label: string;
  description: string;
  keywords: string[];
};

export const OPERATOR_DEPARTMENTS: DepartmentOption[] = [
  {
    key: "geral",
    label: "Atendimento Geral",
    description: "Recebe dúvidas gerais e conversas sem setor específico",
    keywords: [],
  },
  {
    key: "vendas",
    label: "Vendas / Comercial",
    description: "Orçamentos, preços, contratação, propostas e fechamento",
    keywords: [
      "venda", "vendas", "vendedor", "vendedora", "comercial", "orcamento", "orcamentos",
      "comprar", "compra", "contratar", "plano", "planos", "proposta", "preco", "precos",
      "valor", "valores", "desconto", "fechar pedido", "quero fechar", "catalogo",
    ],
  },
  {
    key: "financeiro",
    label: "Financeiro",
    description: "Boletos, PIX, faturas, cobranças, 2ª via, notas fiscais e reembolsos",
    keywords: [
      "financeiro", "financeira", "boleto", "boletos", "fatura", "faturas", "cobranca",
      "pagamento", "pagamentos", "pagar", "pix", "nota fiscal", "nf", "recibo", "comprovante",
      "reembolso", "estorno", "estornar", "parcela", "parcelamento", "vencimento", "segunda via",
      "2 via", "2a via", "cartao", "mensalidade", "divida", "negociar",
    ],
  },
  {
    key: "suporte",
    label: "Suporte Técnico",
    description: "Ajuda técnica, acesso, senha, falhas e configurações",
    keywords: [
      "suporte", "tecnico", "tecnica", "erro", "bug", "travou", "nao funciona",
      "nao consigo entrar", "acesso", "senha", "login", "configurar", "configuracao",
      "conexao", "desconectou", "qr code", "sistema fora", "problema tecnico", "ajuda tecnica",
    ],
  },
  {
    key: "entregas",
    label: "Entregas / Pedidos",
    description: "Acompanhamento de pedidos, entregas, motoboy, frete e rastreio",
    keywords: [
      "entrega", "entregas", "entregador", "motoboy", "rastreio", "rastrear", "codigo de rastreio",
      "atraso", "atrasado", "atrasada", "cadê meu pedido", "cade meu pedido", "meu pedido",
      "despacho", "envio", "correios", "transportadora", "frete", "logistica", "prazo de entrega",
    ],
  },
  {
    key: "pos_venda",
    label: "Pós-Venda / Trocas",
    description: "Trocas, garantia, defeitos, devoluções e reclamações",
    keywords: [
      "pos venda", "pos-venda", "troca", "trocar", "defeito", "garantia", "devolucao",
      "devolver produto", "veio errado", "veio quebrado", "reclamacao", "insatisfeito",
    ],
  },
  {
    key: "agendamento",
    label: "Agendamento / Recepção",
    description: "Marcação, remarcação e confirmação de horários e consultas",
    keywords: [
      "agendamento", "agendar", "remarcar", "consulta", "horario", "horarios",
      "marcar hora", "agenda", "recepcao", "recepcionista",
    ],
  },
];

export type RoutableOperator = {
  id: string;
  name: string;
  role?: string;
  status?: string;
  department?: string;
  departmentLabel?: string;
};

export type DepartmentRoutingResult = {
  matched: boolean;
  explicitRequest: boolean;
  operatorId: string | null;
  operatorName: string | null;
  departmentKey: string | null;
  departmentLabel: string | null;
  customerReply: string | null;
  handoffReason: string | null;
};

function norm(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeDepartmentInput(
  rawDepartment?: unknown,
  rawLabel?: unknown
): { department: string; departmentLabel: string } {
  const depStr = typeof rawDepartment === "string" ? rawDepartment.trim() : "";
  const labelStr = typeof rawLabel === "string" ? rawLabel.trim() : "";

  const known = OPERATOR_DEPARTMENTS.find(
    (d) =>
      d.key === depStr.toLowerCase() ||
      norm(d.label) === norm(depStr) ||
      (labelStr && norm(d.label) === norm(labelStr))
  );
  if (known) {
    return { department: known.key, departmentLabel: known.label };
  }

  const customLabel = (labelStr || depStr).slice(0, 48).trim();
  if (customLabel) {
    const slug = norm(customLabel).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "geral";
    return { department: slug, departmentLabel: customLabel };
  }

  return { department: "geral", departmentLabel: "Atendimento Geral" };
}

export function getDepartmentLabel(department?: string, departmentLabel?: string): string {
  return normalizeDepartmentInput(department, departmentLabel).departmentLabel;
}

function getEligibleOperators(operators: RoutableOperator[]): RoutableOperator[] {
  return operators.filter(
    (op) =>
      Boolean(op?.id) &&
      op.status !== "revoked" &&
      op.role !== "viewer"
  );
}

function pickBestOperator(candidates: RoutableOperator[], seedText: string): RoutableOperator | null {
  if (!candidates.length) return null;
  // Prefer dedicated agents over admins/owners when multiple people cover the same department
  const agents = candidates.filter((c) => c.role === "agent");
  const pool = agents.length > 0 ? agents : candidates;
  if (pool.length === 1) return pool[0];
  let hash = 0;
  for (let i = 0; i < seedText.length; i += 1) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}

function isExplicitTransferCue(normalizedText: string): boolean {
  return /\b(fala(r)? com|passa(r)?|passe|transfer(ir|e|a)?|encaminh(ar|a|e)?|chama(r)?|chame|direcion(ar|a|e)?|setor|departamento|atendente|equipe|preciso do|preciso da|quero o|quero a|me coloca com|me passa)\b/.test(
    normalizedText
  );
}

/**
 * Matches a customer message (and optional escalation category) against the store's active
 * operators and their configured departments (e.g. Julia -> Financeiro, Marcos -> Vendas).
 */
export function resolveDepartmentForRouting(params: {
  text: string;
  escalationCategory?: string;
  operators: RoutableOperator[];
  forceHandoff?: boolean;
}): DepartmentRoutingResult {
  const empty: DepartmentRoutingResult = {
    matched: false,
    explicitRequest: false,
    operatorId: null,
    operatorName: null,
    departmentKey: null,
    departmentLabel: null,
    customerReply: null,
    handoffReason: null,
  };

  const eligible = getEligibleOperators(params.operators);
  if (!eligible.length) return empty;

  const textNorm = norm(params.text);
  const explicitCue = isExplicitTransferCue(textNorm);

  // 1. Direct mention of an active operator by first/full name (e.g., "quero falar com a Julia" or "chama o Marcos")
  if (textNorm && (explicitCue || params.forceHandoff)) {
    for (const op of eligible) {
      const fullNorm = norm(op.name);
      const firstName = fullNorm.split(" ")[0] || "";
      if (firstName.length < 3) continue;
      const nameRe = new RegExp(`\\b${firstName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
      if (nameRe.test(textNorm)) {
        const dep = normalizeDepartmentInput(op.department, op.departmentLabel);
        return {
          matched: true,
          explicitRequest: true,
          operatorId: op.id,
          operatorName: op.name,
          departmentKey: dep.department,
          departmentLabel: dep.departmentLabel,
          customerReply: `Claro! 😊 Já encaminhei sua conversa para *${op.name}* (${dep.departmentLabel}), que continuará seu atendimento agora mesmo.`,
          handoffReason: `Direcionado para ${op.name} (${dep.departmentLabel}) por solicitação do cliente`,
        };
      }
    }
  }

  // 2. Direct mention of a custom or standard department configured on the store's team
  let matchedDeptKey: string | null = null;
  let matchedDeptLabel: string | null = null;
  let explicitDeptRequest = false;

  // Check custom department names first (e.g., "falar com o setor de cozinha")
  for (const op of eligible) {
    const dep = normalizeDepartmentInput(op.department, op.departmentLabel);
    if (dep.department === "geral") continue;
    const labelNorm = norm(dep.departmentLabel);
    if (labelNorm.length >= 3 && textNorm.includes(labelNorm)) {
      matchedDeptKey = dep.department;
      matchedDeptLabel = dep.departmentLabel;
      explicitDeptRequest = explicitCue || textNorm.includes(`setor ${labelNorm}`) || textNorm.includes(`departamento ${labelNorm}`);
      break;
    }
  }

  // Check standard department keywords (weighted by number of keyword hits)
  if (!matchedDeptKey && textNorm) {
    let bestScore = 0;
    for (const dept of OPERATOR_DEPARTMENTS) {
      if (dept.key === "geral") continue;
      let score = 0;
      for (const kw of dept.keywords) {
        const kwNorm = norm(kw);
        if (!kwNorm) continue;
        const re = new RegExp(`\\b${kwNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
        if (re.test(textNorm)) {
          score += kwNorm.includes(" ") ? 2 : 1;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        matchedDeptKey = dept.key;
        matchedDeptLabel = dept.label;
      }
    }
    if (matchedDeptKey && explicitCue) {
      explicitDeptRequest = true;
    }
  }

  // Fallback to escalation category when already in handoff flow
  if (!matchedDeptKey && params.forceHandoff && params.escalationCategory) {
    if (params.escalationCategory === "refund") {
      matchedDeptKey = "financeiro";
      matchedDeptLabel = "Financeiro";
    } else if (params.escalationCategory === "delay") {
      matchedDeptKey = "entregas";
      matchedDeptLabel = "Entregas / Pedidos";
    } else if (params.escalationCategory === "complaint") {
      matchedDeptKey = "pos_venda";
      matchedDeptLabel = "Pós-Venda / Trocas";
    }
  }

  if (matchedDeptKey) {
    const deptOps = eligible.filter((op) => {
      const dep = normalizeDepartmentInput(op.department, op.departmentLabel);
      return dep.department === matchedDeptKey;
    });
    const chosen = pickBestOperator(deptOps, textNorm || matchedDeptKey);
    if (chosen) {
      const dep = normalizeDepartmentInput(chosen.department, chosen.departmentLabel);
      return {
        matched: true,
        explicitRequest: explicitDeptRequest,
        operatorId: chosen.id,
        operatorName: chosen.name,
        departmentKey: dep.department,
        departmentLabel: dep.departmentLabel,
        customerReply: `Claro! 😊 Já direcionei sua conversa para *${chosen.name}* do setor *${dep.departmentLabel}*, que vai continuar seu atendimento agora mesmo.`,
        handoffReason: `Encaminhado automaticamente para ${chosen.name} (${dep.departmentLabel})`,
      };
    }
  }

  // If forced handoff and no specific department operator matched, try an operator in "geral"
  if (params.forceHandoff) {
    const generalOps = eligible.filter(
      (op) => normalizeDepartmentInput(op.department, op.departmentLabel).department === "geral"
    );
    const chosenGeneral = pickBestOperator(generalOps.length > 0 ? generalOps : eligible, textNorm);
    if (chosenGeneral) {
      const dep = normalizeDepartmentInput(chosenGeneral.department, chosenGeneral.departmentLabel);
      return {
        matched: true,
        explicitRequest: false,
        operatorId: chosenGeneral.id,
        operatorName: chosenGeneral.name,
        departmentKey: dep.department,
        departmentLabel: dep.departmentLabel,
        customerReply: `Claro! 😊 Já encaminhei sua conversa para *${chosenGeneral.name}* (${dep.departmentLabel}), que continuará com você agora mesmo.`,
        handoffReason: `Encaminhado para ${chosenGeneral.name} (${dep.departmentLabel})`,
      };
    }
  }

  return empty;
}
