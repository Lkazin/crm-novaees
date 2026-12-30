export const SITE_INTEGRATION_PLAN_ID = "site-integration-only";
export const SITE_INTEGRATION_PLAN_NAME = "Empresa de Site (Sem Plano)";

export type SiteOrderEventType = "order_received" | "out_for_delivery" | "delivered";
export type SiteDeliveryMode = "delivery" | "pickup";
export type SiteIntegrationStatus = "pending_approval" | "approved" | "paused" | "rejected";

export type SiteOrderTemplates = {
  order_received: string;
  out_for_delivery: string;
  pickup_ready: string;
  delivered: string;
};

export const DEFAULT_SITE_ORDER_TEMPLATES: SiteOrderTemplates = {
  order_received:
    "Olá, {{nome}}! ✅ Recebemos o seu pedido *#{{numero_pedido}}* na *{{loja}}* e ele já está sendo preparado!{{previsao_bloco}}{{itens_bloco}}\n\nQualquer atualização avisamos você por aqui.",
  out_for_delivery:
    "Boa notícia, {{nome}}! 🛵💨 Seu pedido *#{{numero_pedido}}* da *{{loja}}* acabou de *sair para entrega*!{{entregador_bloco}}\n\nFique de olho no portão ou interfone.",
  pickup_ready:
    "Boa notícia, {{nome}}! 🛍️ Seu pedido *#{{numero_pedido}}* na *{{loja}}* está *pronto para retirada no balcão*!\n\nPode vir buscar quando quiser.",
  delivered:
    "Pedido *#{{numero_pedido}}* entregue com sucesso! 🎉\n\nObrigado por pedir na *{{loja}}*, {{nome}}! Bom apetite e conte sempre com a gente. 💜",
};

export type SiteOrderRenderVars = {
  customerName?: string;
  storeName?: string;
  orderId: string;
  estimatedMinutes?: number | string | null;
  itemsSummary?: string;
  courierName?: string;
};

export function mergeSiteOrderTemplates(raw?: Partial<SiteOrderTemplates> | null): SiteOrderTemplates {
  return {
    order_received:
      typeof raw?.order_received === "string" && raw.order_received.trim()
        ? raw.order_received.trim()
        : DEFAULT_SITE_ORDER_TEMPLATES.order_received,
    out_for_delivery:
      typeof raw?.out_for_delivery === "string" && raw.out_for_delivery.trim()
        ? raw.out_for_delivery.trim()
        : DEFAULT_SITE_ORDER_TEMPLATES.out_for_delivery,
    pickup_ready:
      typeof raw?.pickup_ready === "string" && raw.pickup_ready.trim()
        ? raw.pickup_ready.trim()
        : DEFAULT_SITE_ORDER_TEMPLATES.pickup_ready,
    delivered:
      typeof raw?.delivered === "string" && raw.delivered.trim()
        ? raw.delivered.trim()
        : DEFAULT_SITE_ORDER_TEMPLATES.delivered,
  };
}

export function renderSiteOrderMessage(
  templates: SiteOrderTemplates,
  eventType: SiteOrderEventType,
  deliveryMode: SiteDeliveryMode,
  vars: SiteOrderRenderVars
): string {
  const key: keyof SiteOrderTemplates =
    eventType === "out_for_delivery" && deliveryMode === "pickup" ? "pickup_ready" : eventType;
  const tpl = templates[key] || DEFAULT_SITE_ORDER_TEMPLATES[key];

  const firstName = (vars.customerName || "").trim().split(/\s+/)[0] || "cliente";
  const storeName = (vars.storeName || "").trim() || "nossa loja";
  const orderId = String(vars.orderId || "").trim().replace(/^#+/, "") || "000";

  const estMinNum =
    typeof vars.estimatedMinutes === "number"
      ? vars.estimatedMinutes
      : typeof vars.estimatedMinutes === "string"
        ? Number.parseInt(vars.estimatedMinutes, 10)
        : NaN;
  const estText = Number.isFinite(estMinNum) && estMinNum > 0 ? `${estMinNum} min` : "";
  const previsaoBloco = estText ? `\n⏱️ *Previsão estimada:* ${estText}` : "";

  const itemsClean = (vars.itemsSummary || "").trim().slice(0, 320);
  const itensBloco = itemsClean ? `\n🧾 *Resumo:* ${itemsClean}` : "";

  const courierClean = (vars.courierName || "").trim().slice(0, 80);
  const entregadorBloco = courierClean ? `\n👤 *Entregador:* ${courierClean}` : "";

  return tpl
    .replace(/\{\{\s*nome\s*\}\}/gi, firstName)
    .replace(/\{\{\s*loja\s*\}\}/gi, storeName)
    .replace(/\{\{\s*numero_pedido\s*\}\}/gi, orderId)
    .replace(/\{\{\s*previsao\s*\}\}/gi, estText || "em breve")
    .replace(/\{\{\s*previsao_bloco\s*\}\}/gi, previsaoBloco)
    .replace(/\{\{\s*itens\s*\}\}/gi, itemsClean)
    .replace(/\{\{\s*itens_bloco\s*\}\}/gi, itensBloco)
    .replace(/\{\{\s*entregador\s*\}\}/gi, courierClean)
    .replace(/\{\{\s*entregador_bloco\s*\}\}/gi, entregadorBloco)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type StoreIntegrationPromptStep = {
  step: number;
  total: number;
  title: string;
  subtitle: string;
  expectedResult: string;
  pauseAfterForApproval?: boolean;
  prompt: string;
};

export function buildStoreIntegrationPrompts(params: {
  apiBaseUrl: string;
  inviteToken?: string;
  storeLabel?: string;
}): StoreIntegrationPromptStep[] {
  const baseUrl = (params.apiBaseUrl || "https://app.novaesweb.site").trim().replace(/\/+$/, "");
  const invite = (params.inviteToken || "").trim() || "<COLE_AQUI_O_CONVITE_GERADO_NO_MASTER>";
  const labelNote = params.storeLabel?.trim()
    ? ` (Loja: ${params.storeLabel.trim()})`
    : "";

  return [
    {
      step: 1,
      total: 6,
      title: "Diagnóstico e Mapeamento da Loja (Somente Leitura)",
      subtitle: "Faz a IA ler o projeto da loja sem alterar nada ainda, evitando chutes e erros.",
      expectedResult:
        "A IA deve listar exatamente onde ficam o WhatsApp da loja, o WhatsApp do cliente no pedido, os botões de status do painel e se existe rota de motoboy.",
      prompt: `ETAPA 1 DE 6 — DIAGNÓSTICO (NÃO ALTERE NENHUM ARQUIVO AINDA)${labelNote}

Vamos conectar este site da loja ao Novaes CRM IA para enviar avisos automáticos de pedido no WhatsApp em 3 etapas (igual iFood):
1) Pedido recebido / sendo feito
2) Pedido saiu para entrega (ou pronto para retirada)
3) Pedido entregue com sucesso

REGRAS IMPORTANTES:
- Este site NÃO vai acessar o banco de dados do CRM. A comunicação será 100% via API HTTPS do CRM.
- A única coisa que o site usa do CRM é o envio de WhatsApp para as 3 etapas do pedido.
- NESTA ETAPA 1, APENAS LEIA O CÓDIGO E MAPEIE. NÃO EDITE NENHUM ARQUIVO AINDA.

Por favor, inspecione o projeto desta loja e me responda com os caminhos exatos dos arquivos onde ficam:
1. Cadastro/configurações da loja (nome da loja, número de WhatsApp oficial da loja que envia as mensagens, endereço e URL/domínio).
2. Checkout / criação do pedido (onde o cliente digita o número de WhatsApp dele na hora da compra e onde fica o método de entrega: entrega vs. retirada no local, e pagamento PIX/cartão/entrega).
3. Painel do dono onde o status do pedido muda nas 3 etapas:
   - Aceitar pedido (sendo feito)
   - Saiu para entrega (ou pronto para retirada)
   - Pedido entregue
4. Se existe app/rota de motoboy/entregador marcando o pedido como "Entregue".

Pare assim que me entregar esse mapeamento e aguarde a Etapa 2.`,
    },
    {
      step: 2,
      total: 6,
      title: "Validar os 2 WhatsApps + Registrar a Loja no CRM",
      subtitle: "Garante WhatsApp da loja e do cliente, envia os dados da loja para o CRM e gera a chave exclusiva.",
      expectedResult:
        "A loja deve se registrar no CRM, salvar CRM_SITE_ID e CRM_SITE_API_KEY com segurança no backend e aparecer na aba Aprovação de Lojas do Master.",
      pauseAfterForApproval: true,
      prompt: `ETAPA 2 DE 6 — VALIDAÇÃO DOS 2 NÚMEROS E REGISTRO DA LOJA NO CRM${labelNote}

Agora faça SOMENTE a Etapa 2 (NÃO implemente ainda o envio das 3 etapas do pedido).

O que você deve implementar nesta etapa:
1. Garantir que o sistema da loja tenha os DOIS números de WhatsApp claros e validados (DDD + número):
   - WhatsApp oficial da LOJA (cadastrado nas configurações da loja — é o número que vai enviar as mensagens).
   - WhatsApp do CLIENTE (campo obrigatório na tela de checkout/compra — é o número que vai receber os avisos do pedido).
2. Criar uma configuração/rotina no backend da loja para registrar esta loja na API do Novaes CRM IA (sem tocar no banco do CRM):
   - URL do registro: POST ${baseUrl}/api/crm/integrations/sites/register
   - Header: Content-Type: application/json
   - Body JSON puxando automaticamente os dados já cadastrados desta loja:
     {
       "inviteToken": "${invite}",
       "storeName": "<nome oficial da loja>",
       "storeWhatsapp": "<WhatsApp oficial da loja com DDD>",
       "storeAddress": "<endereço completo da loja>",
       "storeUrl": "<URL pública do site da loja>",
       "storeSegment": "<ramo, ex: pizzaria, hamburgueria, loja>",
       "ownerName": "<nome do dono, se houver>",
       "ownerEmail": "<email do dono, se houver>"
     }
3. Ao chamar esse endpoint uma única vez, o CRM vai devolver:
   { "siteId": "...", "siteCode": "SITE-XXXX", "apiKey": "nwcrm_site_...", "status": "pending_approval" }
4. Salve "CRM_API_BASE_URL=${baseUrl}", "CRM_SITE_ID", "CRM_SITE_CODE" e "CRM_SITE_API_KEY" de forma segura no servidor/banco de configurações da loja (nunca exponha a apiKey no frontend público!).
5. Execute o registro desta loja agora (ou me diga o comando/botão para disparar) e me confirme o "siteCode" gerado.

Faça SOMENTE esta etapa, pare e aguarde eu aprovar a loja no Painel Master antes de passar para a Etapa 3.`,
    },
    {
      step: 3,
      total: 6,
      title: "Criar o Motor de Envio Seguro no Backend da Loja",
      subtitle: "Cria 1 único arquivo isolado que envia os avisos ao CRM com timeout curto e sem nunca travar um pedido.",
      expectedResult:
        "Um único helper/serviço no backend da loja pronto para ser chamado nas 3 etapas, sempre levando o WhatsApp do cliente e o WhatsApp da loja.",
      prompt: `ETAPA 3 DE 6 — CRIAR O CLIENTE DE ENVIO SEGURO (SOMENTE O MÓDULO ISOLADO)${labelNote}

A loja já foi aprovada no Painel Master do CRM. Agora faça SOMENTE a Etapa 3: crie um único arquivo/módulo isolado no backend da loja (por exemplo: crmWhatsappNotifier) — ainda NÃO conecte nos botões do pedido.

Requisitos obrigatórios desse módulo:
1. Função principal: notifyCrmOrderStage({ event, orderId, customerName, customerPhone, storeWhatsapp, deliveryMode, estimatedMinutes, itemsSummary, courierName, source })
   - "event" aceita apenas: "order_received" | "out_for_delivery" | "delivered"
   - "deliveryMode" aceita: "delivery" | "pickup" (padrão "delivery")
   - "source" aceita: "store_panel" | "courier_app"
2. O módulo SEMPRE deve ler:
   - O número de WhatsApp do CLIENTE cadastrado no pedido ("customerPhone"), limpando para só dígitos com DDD.
   - O número de WhatsApp oficial da LOJA cadastrado nas configurações da loja ("storeWhatsapp"), limpando para só dígitos com DDD, para garantir que a mensagem saia do número da loja e chegue no cliente certo.
3. Faz requisição HTTPS:
   - POST ${baseUrl}/api/crm/integrations/sites/notify
   - Headers:
     "Content-Type": "application/json"
     "Authorization": "Bearer " + CRM_SITE_API_KEY
4. Blindagem obrigatória contra falhas:
   - Timeout curto de 5 segundos (AbortController / signal).
   - Sempre envolvido em try/catch não-bloqueante: se o CRM estiver fora do ar, sem internet ou com WhatsApp desconectado, apenas registre um console.warn discreto e NUNCA lance erro que trave o pedido ou o painel do dono.
   - Se customerPhone for inválido (< 10 dígitos), não chama a API e retorna silenciosamente.
   - NUNCA exponha CRM_SITE_API_KEY no navegador/frontend.

Crie SOMENTE este módulo, rode validação de sintaxe/build rápido se houver, e pare aguardando a Etapa 4.`,
    },
    {
      step: 4,
      total: 6,
      title: "Etapa 1 do Pedido — Aviso 'Pedido Sendo Feito' (Aceitar Pedido)",
      subtitle: "Conecta o disparo 1 exclusivamente no botão/ação de Aceitar Pedido do painel do dono, bloqueando PIX não pago.",
      expectedResult:
        "Quando o dono clicar em Aceitar Pedido, o cliente recebe automaticamente 'seu pedido foi recebido / está sendo preparado'.",
      prompt: `ETAPA 4 DE 6 — ETAPA 1 DO PEDIDO: "PEDIDO SENDO FEITO" (ACEITAR PEDIDO)${labelNote}

Agora faça SOMENTE a Etapa 4: conecte o módulo criado na Etapa 3 na PRIMEIRA etapa do pedido.

Regras exatas:
1. Localize a rota/ação do backend onde o dono clica em "Aceitar pedido" (ou inicia o preparo) no painel da loja.
2. Quando o status do pedido mudar para aceito/em preparo (somente quando realmente mudar de status, nunca se já estava aceito):
   - REGRA ANTI-PIX NÃO PAGO: verifique se o pedido NÃO está com pagamento PIX pendente/aguardando pagamento. Se ainda não foi pago no PIX, NÃO dispare o aviso.
   - Chame notifyCrmOrderStage com:
     - event: "order_received"
     - orderId: número/ID do pedido
     - customerName: nome do cliente do pedido
     - customerPhone: WhatsApp do cliente salvo no pedido
     - storeWhatsapp: WhatsApp oficial da loja salvo nas configurações
     - deliveryMode: "pickup" se for retirada no local, senão "delivery"
     - estimatedMinutes: tempo estimado do pedido (se existir)
     - itemsSummary: resumo curto dos itens (opcional, até 200 caracteres)
     - source: "store_panel"
3. O disparo NÃO pode atrasar nem derrubar a ação de aceitar o pedido se o WhatsApp falhar.

Implemente SOMENTE a Etapa 1 ("order_received"), revise e pare aguardando a Etapa 5.`,
    },
    {
      step: 5,
      total: 6,
      title: "Etapas 2 e 3 — 'Saiu para Entrega' e 'Pedido Entregue' (Painel do Dono)",
      subtitle: "Conecta os avisos de saída para entrega (ou retirada pronta) e entrega concluída nos botões do painel do dono.",
      expectedResult:
        "Ao avançar o pedido no painel do dono para Saiu para Entrega e depois para Entregue, o cliente recebe cada aviso automaticamente.",
      prompt: `ETAPA 5 DE 6 — ETAPAS 2 E 3 NO PAINEL DO DONO ("SAIU PARA ENTREGA" E "ENTREGUE")${labelNote}

Agora faça SOMENTE a Etapa 5: conecte as Etapas 2 e 3 nas transições de status do painel do dono (garantindo que funcione 100% mesmo se a loja NÃO tiver app do motoboy).

Regras exatas:
1. ETAPA 2 — Quando o dono avançar o pedido para "Saiu para entrega" (ou "Pronto para retirada" quando for retirada no local):
   - Só dispare se o status anterior era diferente (evita reenvio acidental).
   - Chame notifyCrmOrderStage com:
     - event: "out_for_delivery"
     - orderId, customerName, customerPhone (WhatsApp do cliente), storeWhatsapp (WhatsApp da loja)
     - deliveryMode: "pickup" se for retirada no balcão, ou "delivery" se for entrega
     - courierName: nome do entregador (se já estiver atribuído)
     - source: "store_panel"
2. ETAPA 3 — Quando o dono marcar o pedido como "Entregue" / "Finalizado":
   - Só dispare na transição real para entregue.
   - Chame notifyCrmOrderStage com:
     - event: "delivered"
     - orderId, customerName, customerPhone (WhatsApp do cliente), storeWhatsapp (WhatsApp da loja)
     - deliveryMode: "pickup" ou "delivery"
     - courierName: nome do entregador (se houver)
     - source: "store_panel"
3. Mantenha o disparo não-bloqueante (nunca quebra a mudança de status no painel).

Implemente SOMENTE estas duas transições no painel do dono e pare aguardando a Etapa 6.`,
    },
    {
      step: 6,
      total: 6,
      title: "App do Motoboy (se tiver) + Teste Real das 3 Etapas",
      subtitle: "Liga o botão 'Entregue' do app do entregador (se existir) e valida um pedido real do começo ao fim.",
      expectedResult:
        "Se houver app de motoboy, marcar entregue lá também dispara a Etapa 3 sem duplicar; todas as 3 etapas validadas ponta a ponta.",
      prompt: `ETAPA 6 DE 6 — APP DO MOTOBOY (OPCIONAL) + CHECKLIST DE TESTE PONTA A PONTA${labelNote}

Esta é a última etapa:
1. APP DO MOTOBOY (somente se esta loja tiver app/rota de entregador):
   - Verifique a rota onde o motoboy marca o pedido como "Entregue".
   - Se ela já passa pela mesma função de mudança de status da Etapa 5, apenas garanta que envie "source: 'courier_app'" e "courierName" (se existir).
   - Se for uma rota separada, conecte notifyCrmOrderStage com event: "delivered", source: "courier_app", levando customerPhone (WhatsApp do cliente) e storeWhatsapp (WhatsApp da loja).
   - Não precisa se preocupar com duplicidade se o dono também clicar: o Novaes CRM IA já tem trava anti-duplicidade por (loja + pedido + etapa).
   - Se esta loja NÃO tiver app de motoboy, informe isso claramente e pule o item 1 sem alterar código desnecessário.
2. REVISÃO FINAL DE SEGURANÇA:
   - Confirme que CRM_SITE_API_KEY não aparece em nenhum arquivo de frontend/navegador.
   - Confirme que nenhuma consulta toca no banco de dados do CRM (apenas HTTP POST para ${baseUrl}/api/crm/integrations/sites/notify).
   - Rode typecheck/build do projeto da loja para garantir 0 erros.
3. ME ENTREGUE UM ROTEIRO RÁPIDO DE 3 PASSOS PARA EU TESTAR 1 PEDIDO REAL (Aceitar → Saiu para entrega → Entregue) e ver as 3 mensagens chegando no WhatsApp.`,
    },
  ];
}
