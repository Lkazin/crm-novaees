export type EscalationCategory =
  | "delay"
  | "refund"
  | "complaint"
  | "legal"
  | "human_request";

export interface EscalationResult {
  isEscalation: boolean;
  category?: EscalationCategory;
  reason?: string;
  customerReply?: string;
  sentiment?: "frustrated" | "urgent" | "neutral";
}

/**
 * Normalizes text: lowercase, removes diacritics/accents, collapses repeated letters
 * (e.g., "horriveeel" -> "horrivel", "socorroooo" -> "socorro"), and trims whitespace.
 */
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([aeiou])\1+/g, "$1")
    .replace(/([bcdfghjklmnpqrstvwxyz])\1{2,}/g, "$1$1")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalizes common Brazilian Portuguese phonetic typos in WhatsApp messages
 * so nervous or fast-typing customers are still accurately understood.
 */
function normalizePhoneticTypos(norm: string): string {
  return norm
    .replace(/\batrazad/g, "atrasad")
    .replace(/\batrazo\b/g, "atraso")
    .replace(/\bdemorano\b/g, "demorando")
    .replace(/\besperano\b/g, "esperando")
    .replace(/\bfaltano\b/g, "faltando")
    .replace(/\bhorivel\b/g, "horrivel")
    .replace(/\borrivel\b/g, "horrivel")
    .replace(/\bpecim(o|a)\b/g, "pessim$1")
    .replace(/\bpesim(o|a)\b/g, "pessim$1")
    .replace(/\berad(o|a)\b/g, "errad$1")
    .replace(/\brembol[cs](o|ar)\b/g, "reembols$1")
    .replace(/\breembolc(o|ar)\b/g, "reembols$1")
    .replace(/\bextorn(o|ar|a)\b/g, "estorn$1")
    .replace(/\bprocom\b/g, "procon")
    .replace(/\batedente\b/g, "atendente")
    .replace(/\batendete\b/g, "atendente")
    .replace(/\batenente\b/g, "atendente")
    .replace(/\buman(o|a)\b/g, "human$1")
    .replace(/\bpesoa\b/g, "pessoa")
    .replace(/\bgereti\b/g, "gerente");
}

/**
 * Detects if the assistant's previous message offered to transfer/connect
 * the customer to a human attendant, consultant, specialist, or team member.
 */
export function didAssistantOfferHumanHandoff(assistantMessage?: string): boolean {
  if (!assistantMessage || typeof assistantMessage !== "string") return false;
  const norm = normalizeText(assistantMessage);
  if (!norm) return false;

  const hasOfferCue = /\b(posso|quer|gostaria|deseja|prefere|se preferir|caso queira|se quiser|posso solicitar|posso chamar|posso transferir|posso encaminhar|posso passar|posso acionar|posso conectar)\b/.test(norm);
  if (!hasOfferCue) return false;

  const hasHumanTarget = /\b(atendimento humano|atendente|humano|humana|consultor|consultores|especialista|especialistas|gerente|suporte humano|alguem da (nossa )?equipe|equipe entre em contato|alguem do (nosso )?time|pessoa (real|da equipe))\b/.test(norm);
  return hasHumanTarget;
}

/**
 * Detects if a short customer reply affirms a human handoff offer
 * (e.g. "Faça", "Sim", "Pode chamar", "Quero", "Por favor").
 */
export function isAffirmativeToHandoffOffer(customerText?: string): boolean {
  if (!customerText || typeof customerText !== "string") return false;
  const norm = normalizePhoneticTypos(normalizeText(customerText));
  if (!norm || norm.length > 60) return false;

  // Reject negations or hesitations immediately
  if (/\b(nao|nunca|nem|deixa|dispenso|melhor nao|agora nao|outro dia|depois)\b/.test(norm)) {
    return false;
  }

  const affirmativeRegex = /^(sim|s|ss|claro|com certeza|por favor|pfv|pfvr|pf|faca|faz|faca isso|faz isso|faca sim|faz sim|pode|pode sim|pode chamar|pode transferir|pode encaminhar|pode solicitar|pode passar|pode ser|pode fazer|chama|chame|transfere|transfira|encaminha|encaminhe|solicita|solicite|passa|passe|quero|quero sim|prefiro|prefiro sim|prefiro humano|aceito|ok|okay|beleza|blz|ta bom|ta|tudo bem|manda|manda la|bora|isso|isso mesmo|otimo|perfeito|por gentileza)(\s+(por favor|pfv|pfvr|pf|agora|sim|mesmo|entao|por gentileza|obrigado|obrigada|valeu))?$/;
  return affirmativeRegex.test(norm);
}

/**
 * Detects when the AI's own generated reply explicitly commits to transferring
 * or forwarding the conversation to a human consultant/attendant/team
 * (excluding conditional offers like "Se preferir, posso encaminhar...").
 */
export function detectAssistantHandoffCommitment(assistantReply?: string): boolean {
  if (!assistantReply || typeof assistantReply !== "string") return false;
  const sentences = assistantReply
    .split(/(?<=[.!?\n])|\n+/)
    .map(s => s.trim())
    .filter(Boolean);

  const conditionalOfferRegex = /\b(se preferir|se quiser|caso queira|se precisar|se desejar|posso solicitar|posso encaminhar|posso transferir|posso chamar|posso passar|posso acionar|gostaria que|quer que eu|deseja que eu|permite transferir|voce pode transferir|funcionalidade|recurso)\b/;
  const humanTargetPattern = "(?:atendimento humano|atendentes?|humanos?|humanas?|consultores?|especialistas?|gerentes?|suporte humano|equipe|time|pessoa(?:\\s+da\\s+equipe)?)";
  const activeTransferRegex = new RegExp(
    `\\b(?:(?:vou|irei|estou|ja estou|ja|acabei de|estamos)\\s+(?:encaminhar|encaminhando|transferir|transferindo|passar|passando|chamar|chamando|acionar|acionando|direcionar|direcionando|solicitar|solicitando)|encaminhei|transferi|passei|chamei|acionei|direcionei|solicitei)\\b[^.!?]{0,70}\\b${humanTargetPattern}\\b`
  );
  const imminentHumanContactRegex = /\b(alguem da (nossa )?equipe|um (de nossos |dos nossos )?(consultores?|atendentes?|especialistas?|humanos?)|nossa equipe|nosso time)\b[^.!?]{0,50}\b(entrara em contato|vai entrar em contato|falar com voce|vai falar com voce|assumira|vai assumir|vai te atender|te atendera|continuara com voce)\b/;

  for (const rawSentence of sentences) {
    // Questions are offers/prompts, never completed transfer commitments
    if (rawSentence.endsWith("?")) continue;
    const norm = normalizeText(rawSentence);
    if (!norm) continue;
    if (conditionalOfferRegex.test(norm)) continue;

    if (activeTransferRegex.test(norm) || imminentHumanContactRegex.test(norm)) {
      return true;
    }
  }

  return false;
}

/**
 * Detects customer dissatisfaction, complaints, delay protests, refund demands,
 * legal threats or explicit human requests in WhatsApp messages (including typos).
 * When `lastAssistantMessage` is provided, also detects affirmative confirmations
 * (e.g. "Faça", "Sim") right after the AI offered human support.
 */
export function detectCustomerEscalation(text: string, lastAssistantMessage?: string): EscalationResult {
  if (!text || typeof text !== "string") {
    return { isEscalation: false };
  }

  const norm = normalizePhoneticTypos(normalizeText(text));

  // 1. Legal / Regulatory / Authorities (Highest urgency)
  // "processo" e "denuncia" sozinhos davam falso positivo ("processo de entrega",
  // "denunciei um erro no cadastro"). Aqui so entra ameaca real.
  const legalRegex = /\b(procon|policia|delegacia|boletim de ocorrencia|advogad(o|a)|juizado|pequenas causas|patrulha do consumidor)\b/;
  const legalThreatRegex = /\b((vou|vamos|vai) (te |lhe |nos )?(processar|denunciar)|(acao|processo) judicial|entrar na justica|processo contra (voce|voces|a empresa|a loja))\b/;
  if (legalRegex.test(norm) || legalThreatRegex.test(norm)) {
    return {
      isEscalation: true,
      category: "legal",
      sentiment: "urgent",
      reason: "Ameaça Legal / Procon / Denúncia",
      customerReply:
        "Compreendemos totalmente a seriedade da sua mensagem e pedimos desculpas pelo transtorno. Já chamei nossa gerência com prioridade máxima para assumir a sua conversa agora mesmo. Por favor, aguarde só um instante! 🙏"
    };
  }

  // 2. Refund / Chargeback / Cancellation demands
  // "quero cancelar" sem objeto acionava estorno ate para agendamento. Agora o
  // cancelamento precisa ser de pedido, compra, plano, assinatura ou contrato.
  const refundRegex = /\b(estorno|estornar|estorne|devolver (meu|o) dinheiro|devolva (meu|o) dinheiro|devolucao do (valor|dinheiro|pix)|quero meu dinheiro( de volta)?|quero ((o|meu) )?reembolso|reembolsar|cancele(m)? meu pedido|cancela(r)? (o|meu) pedido|quero cancelar (o |meu |a |minha )?(pedido|compra|assinatura|plano|contrato|servico)|cancelamento imediato|estorna o pix|estornar no cartao)\b/;
  if (refundRegex.test(norm)) {
    return {
      isEscalation: true,
      category: "refund",
      sentiment: "frustrated",
      reason: "Solicitação de Estorno / Cancelamento",
      customerReply:
        "Entendo perfeitamente a sua solicitação e sinto muito por isso. Já passei sua conversa com prioridade urgente para a nossa equipe resolver o seu cancelamento/estorno agora mesmo. Um atendente já vai falar com você! 🙏"
    };
  }

  // 3. Severe Delay / Delivery Complaints
  // Must avoid matching innocent queries like "quanto tempo demora a entrega?"
  const delayRegex = /\b(atras(o|ado|ada)|muito atrasad(o|a)|atraso absurdo|demorando demais|demora absurda|nao aguento mais esperar|cade meu pedido|cade o pedido|onde esta o pedido|onde ta o pedido|meu pedido nao chegou|nao recebi meu pedido|ja faz mais de|faz (mais de )?\d+ (horas|hora|minutos|min)|esperando ha (mais de )?\d+ (horas|minutos|min)|esperando faz horas|duas horas esperando|mais de uma hora esperando|\d+ (horas|hora|minutos|min) atrasad(o|a))\b/;
  const orderDelayed = /\b(pedido|entrega|encomenda|lanche|pizza)\s+.*(atrasad(o|a)|demor(ando|ou))\b/;
  // "ainda nao chegou" sozinho tambem dava falso positivo ("o e-mail ainda nao
  // chegou"). So conta quando o assunto e pedido/entrega.
  const orderMissing = /\b(pedido|entrega|encomenda|lanche|pizza)[^.]{0,40}(ainda nao chegou|nao chegou|nao veio)\b/;

  if (delayRegex.test(norm) || orderDelayed.test(norm) || orderMissing.test(norm)) {
    return {
      isEscalation: true,
      category: "delay",
      sentiment: "frustrated",
      reason: "Reclamação de Atraso na Entrega",
      customerReply:
        "Sinto muito pela demora na sua entrega! Entendo sua frustração. Já acionei nossa equipe com prioridade para verificar o seu pedido agora mesmo. Só um instante que já vão falar com você! 🙏"
    };
  }

  // 4. Severe Dissatisfaction / Angry Customer / Poor Quality / Bad Experience
  // "lixo" saiu da lista: "o lixo nao foi coletado" virava reclamacao severa.
  const complaintRegex = /\b(horrivel|pessim(o|a)|absurdo|palhacada|falta de respeito|pouca vergonha|sacanagem|descaso|porcaria|comida fria|comida estragada|estragad(o|a)|veio errado|pedido errado|veio faltando|faltando coisa|tudo queimado|nunca mais peco|nunca mais compro|pior atendimento|decepcionado|decepcionada|decepcao|indignado|indignada|muito nervos(o|a)|estou furios(o|a)|to put(o|a)|muita raiva|robo burro|ia burra|atendimento ridiculo)\b/;
  if (complaintRegex.test(norm)) {
    return {
      isEscalation: true,
      category: "complaint",
      sentiment: "frustrated",
      reason: "Cliente Nervoso / Reclamação Severa",
      customerReply:
        "Peço sinceras desculpas pelo transtorno! Compreendo totalmente a sua chateação e queremos resolver isso agora mesmo para você. Já chamei nossa equipe com prioridade máxima. Aguarde só um instante! 🙏"
    };
  }

  // 5. Explicit Human Request
  const humanRegex = /\b(atendente|humano|humana|pessoa real|falar com ((um|uma|o|a|algum|alguma) )?(alguem|pessoa|atendente|humano|humana|dono|gerente|suporte|vendedor|vendedora|equipe|funcionario|gente)|chama(r)? ((um|uma|o|a) )?(atendente|alguem|pessoa|gerente|humano)|quero (atendimento humano|uma pessoa|um humano|um atendente)|passa(r)? (para|pra) ((um|uma|o|a) )?(atendente|pessoa|humano|alguem)|transfer(ir|e) (para|pra) ((um|uma|o|a) )?(atendente|pessoa|humano)|atendimento humano|nao quero (falar com )?(robo|ia|inteligencia artificial))\b/;
  if (humanRegex.test(norm)) {
    return {
      isEscalation: true,
      category: "human_request",
      sentiment: "neutral",
      reason: "Solicitação de Atendente Humano",
      customerReply:
        "Claro! 😊 Vou encaminhar nossa conversa para um atendente da equipe, que continuará com você."
    };
  }

  // 6. Affirmative confirmation right after AI offered human handoff
  if (lastAssistantMessage && didAssistantOfferHumanHandoff(lastAssistantMessage) && isAffirmativeToHandoffOffer(text)) {
    return {
      isEscalation: true,
      category: "human_request",
      sentiment: "neutral",
      reason: "Confirmação de Atendimento Humano pelo Cliente",
      customerReply:
        "Perfeito! 😊 Já encaminhei seu atendimento para um de nossos atendentes humanos. Em breve alguém da equipe continuará com você por aqui!"
    };
  }

  return { isEscalation: false };
}
