export interface SeoFaqItem {
  question: string;
  answer: string;
}

export interface SeoBenefitItem {
  title: string;
  description: string;
}

export interface SeoPageConfig {
  slug: string;
  path: string;
  shortLabel: string;
  badge: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  h1: string;
  heroSubtitle: string;
  introTitle: string;
  introParagraphs: string[];
  benefitsTitle: string;
  benefits: SeoBenefitItem[];
  useCasesTitle: string;
  useCases: string[];
  faqTitle: string;
  faqs: SeoFaqItem[];
  whatsappPrefill: string;
}

export const SEO_LANDING_PAGES: SeoPageConfig[] = [
  {
    slug: "chatbot-whatsapp-ia",
    path: "/chatbot-whatsapp-ia",
    shortLabel: "Chatbot WhatsApp com IA",
    badge: "CHATBOT COM IA PARA WHATSAPP · 24 HORAS",
    metaTitle: "Chatbot com IA para WhatsApp 24h | Atendimento Automático — Novaes CRM IA",
    metaDescription:
      "Chatbot com Inteligência Artificial para WhatsApp da sua loja: responde clientes em segundos 24 horas, envia preços e transfere para sua equipe. Teste grátis 7 dias sem cartão.",
    keywords: [
      "chatbot whatsapp ia",
      "chatbot para whatsapp",
      "robô para whatsapp da loja",
      "atendimento automático whatsapp 24 horas",
      "ia que responde cliente no whatsapp",
    ],
    h1: "Chatbot com IA para WhatsApp que atende e vende 24 horas pela sua loja",
    heroSubtitle:
      "Chega de robô engessado com menu 'digite 1 ou 2'. O Novaes CRM IA conversa de forma natural, entende o que o cliente pede, responde com os dados reais da sua empresa e passa para sua equipe quando precisa de atendimento humano.",
    introTitle: "Por que um chatbot com Inteligência Artificial vende mais que robôs comuns?",
    introParagraphs: [
      "Muitos clientes desistem da compra quando mandam mensagem no WhatsApp e recebem silêncio ou um menu numérico confuso. Com o chatbot com IA do Novaes CRM IA, cada mensagem é respondida em poucos segundos com linguagem humana, educada e baseada exatamente nos seus produtos, serviços, preços e horários.",
      "Você cadastra as informações da sua loja na Base de Conhecimento, conecta seu número via QR Code em minutos e acompanha tudo ao vivo no painel — com funil de vendas integrado e transferência em 1 clique para o atendente do setor certo.",
    ],
    benefitsTitle: "O que o Chatbot com IA da NovaesWeb faz no seu WhatsApp",
    benefits: [
      {
        title: "Respostas naturais em segundos, 24h por dia",
        description:
          "Atende de madrugada, domingo e feriado sem deixar nenhum cliente esperando — respondendo sobre preços, entregas, prazos e disponibilidade.",
      },
      {
        title: "Treinado exclusivamente na sua empresa",
        description:
          "A IA usa apenas a sua base de conhecimento e nunca inventa preços ou promoções fora do que você cadastrou.",
      },
      {
        title: "Transferência inteligente para humanos por setor",
        description:
          "Quando o cliente pede para falar com vendas, financeiro ou suporte, o chatbot pausa automaticamente e direciona para o atendente certo.",
      },
      {
        title: "Funil de vendas + histórico completo no mesmo painel",
        description:
          "Cada conversa vira oportunidade organizada em etapas, com valor estimado e etiquetas comerciais para sua equipe não perder nenhuma venda.",
      },
    ],
    useCasesTitle: "Para quem o Chatbot com IA para WhatsApp é ideal",
    useCases: [
      "Lojas físicas e e-commerces que recebem dezenas de perguntas repetidas sobre preços, tamanhos e frete.",
      "Pizzarias, hamburguerias e deliveries que não podem deixar o cliente esperando no horário de pico.",
      "Clínicas, consultórios, salões e barbearias que precisam tirar dúvidas e agendar clientes rapidamente.",
      "Empresas de serviços e escritórios que querem qualificar leads antes de passar para o vendedor.",
    ],
    faqTitle: "Perguntas frequentes sobre Chatbot com IA no WhatsApp",
    faqs: [
      {
        question: "Qual a diferença entre um chatbot comum e um chatbot com IA para WhatsApp?",
        answer:
          "Um chatbot comum depende de opções fixas ('digite 1 para vendas'). Já o chatbot com IA do Novaes CRM IA entende perguntas abertas do cliente, conversa de forma natural e responde usando os dados reais cadastrados da sua empresa.",
      },
      {
        question: "Preciso trocar meu número de WhatsApp para usar o robô com IA?",
        answer:
          "Não. Você continua usando o mesmo número comercial da sua loja, conectando pelo QR Code direto no painel em menos de 2 minutos.",
      },
      {
        question: "E quando eu quiser assumir a conversa manualmente?",
        answer:
          "Com 1 clique no painel você assume o atendimento humano e a IA pausa automaticamente naquela conversa até você decidir reativar.",
      },
      {
        question: "Quanto custa e existe teste grátis?",
        answer:
          "Você testa gratuitamente por 7 dias sem cartão de crédito e sem taxa de implantação. Depois do teste, os planos começam em R$ 79,80/mês.",
      },
    ],
    whatsappPrefill: "Olá! Vim pela página de Chatbot com IA para WhatsApp e quero saber como funciona na minha loja.",
  },
  {
    slug: "crm-whatsapp-multiatendente",
    path: "/crm-whatsapp-multiatendente",
    shortLabel: "CRM WhatsApp Multiatendente",
    badge: "CRM IA · VÁRIOS ATENDENTES NO MESMO NÚMERO",
    metaTitle: "CRM com IA para WhatsApp Multiatendente e Funil de Vendas — Novaes CRM IA",
    metaDescription:
      "Organize sua equipe no WhatsApp com vários atendentes no mesmo número, setores (Vendas, Financeiro, Suporte), funil de vendas Kanban e IA 24h. Teste grátis 7 dias.",
    keywords: [
      "crm ia",
      "crm para whatsapp",
      "whatsapp com vários atendentes no mesmo número",
      "funil de vendas whatsapp",
      "crm multiatendente whatsapp",
    ],
    h1: "CRM com IA para WhatsApp com vários atendentes no mesmo número e Funil de Vendas",
    heroSubtitle:
      "Centralize todo o WhatsApp comercial da sua empresa em um único painel: cada operador tem login próprio e setor definido, a IA faz a triagem inicial 24h e o Funil de Vendas mostra exatamente quanto está prestes a fechar.",
    introTitle: "Acabe com conversas espalhadas em vários celulares pessoais",
    introParagraphs: [
      "Quando cada vendedor atende no próprio celular, a loja perde histórico, demora para responder e não sabe quantos orçamentos ficaram parados. O Novaes CRM IA reúne toda a equipe em torno do mesmo número comercial da empresa.",
      "Enquanto a Inteligência Artificial atende novos contatos em segundos e identifica o assunto, cada conversa é encaminhada automaticamente para o setor responsável (Vendas, Financeiro, Suporte ou Pós-Venda) e acompanhada no Funil de Vendas visual.",
    ],
    benefitsTitle: "Recursos do CRM Multiatendente com IA",
    benefits: [
      {
        title: "Vários atendentes no mesmo número de WhatsApp",
        description:
          "Cada colaborador acessa de qualquer computador ou celular com seu próprio login, nome e histórico auditável, respondendo pelo WhatsApp oficial da empresa.",
      },
      {
        title: "Divisão por setores com roteamento automático da IA",
        description:
          "Defina quem cuida de Vendas, Financeiro ou Suporte — a IA identifica a necessidade do cliente e transfere para o setor certo na hora.",
      },
      {
        title: "Funil de Vendas Kanban liberado em todos os planos",
        description:
          "Visualize cada lead em colunas (Novo Contato, Em Atendimento, Proposta Enviada, Fechado), acompanhe valores em reais e taxa de conversão.",
      },
      {
        title: "Indicadores, etiquetas e disparo seguro de campanhas",
        description:
          "Acompanhe tempo de resposta, satisfação do cliente (CSAT) e envie comunicados organizados para sua base com proteção anti-bloqueio.",
      },
    ],
    useCasesTitle: "Resultados práticos para sua equipe comercial",
    useCases: [
      "Zero clientes esquecidos: filtros de conversas pendentes, etiquetas comerciais e prioridades.",
      "Histórico 100% da empresa: mesmo se um atendente sair de férias, toda a conversa continua salva no CRM.",
      "Escala real: planos com 2, 10 ou até 20 acessos simultâneos e múltiplos números de WhatsApp.",
      "Sem taxa de implantação: você cria a conta sozinho, configura em minutos e paga apenas a mensalidade.",
    ],
    faqTitle: "Perguntas frequentes sobre CRM IA Multiatendente",
    faqs: [
      {
        question: "Quantos atendentes podem usar o mesmo número de WhatsApp ao mesmo tempo?",
        answer:
          "No plano Essencial você conta com até 2 acessos (incluindo o titular), no Profissional até 10 acessos e no Empresarial até 20 acessos simultâneos no mesmo número comercial.",
      },
      {
        question: "Cada vendedor tem login próprio e setor definido?",
        answer:
          "Sim. O dono da loja cria, edita o nome e define o setor de cada operador (como Vendas, Financeiro ou Suporte) diretamente pelo painel, podendo alterar quando quiser.",
      },
      {
        question: "O Funil de Vendas está incluso em todos os planos?",
        answer:
          "Sim! O Funil de Vendas Kanban completo com etapas, valores e métricas de conversão está liberado em todos os planos, inclusive durante os 7 dias grátis.",
      },
      {
        question: "Os dados da minha empresa ficam isolados de outras lojas?",
        answer:
          "Sim. O Novaes CRM IA opera em arquitetura multi-empresa isolada por identificador único, mantendo contatos, conversas, IA e WhatsApp 100% privados da sua loja.",
      },
    ],
    whatsappPrefill: "Olá! Quero conhecer o CRM com IA e WhatsApp multiatendente para minha equipe.",
  },
  {
    slug: "crm-para-pizzaria",
    path: "/crm-para-pizzaria",
    shortLabel: "CRM para Pizzaria",
    badge: "CRM & CHATBOT PARA PIZZARIA · DELIVERY 24H",
    metaTitle: "CRM para Pizzaria e Chatbot WhatsApp 24h | Atenda Mais Pedidos — Novaes CRM IA",
    metaDescription:
      "CRM para pizzaria com chatbot IA no WhatsApp: responde cardápio, sabores, bordas, taxas de entrega e promoções em segundos no horário de pico. Teste grátis 7 dias.",
    keywords: [
      "crm para pizzaria",
      "chatbot para pizzaria whatsapp",
      "robô whatsapp pizzaria",
      "atendimento automático pizzaria",
      "sistema whatsapp delivery pizza",
    ],
    h1: "CRM para Pizzaria com IA no WhatsApp: zero cliente esperando na sexta à noite",
    heroSubtitle:
      "Enquanto a cozinha acelera no horário de pico, a IA do Novaes CRM IA responde cardápio, sabores, tamanhos, taxas de entrega e tempo estimado em segundos no WhatsApp da sua pizzaria.",
    introTitle: "Pare de perder pedidos por demora no WhatsApp no fim de semana",
    introParagraphs: [
      "Na sexta, sábado e domingo à noite, dezenas de clientes chamam ao mesmo tempo perguntando o cardápio, valor da taxa por bairro e promoções de combo. Quando a resposta demora 10 minutos, o cliente já pediu em outra pizzaria.",
      "Com o Novaes CRM IA configurado para sua pizzaria, a Inteligência Artificial responde na hora, informa os sabores e valores exatos do seu cardápio, envia seu link de pedido ou anota os dados e passa pronto para sua equipe no balcão.",
    ],
    benefitsTitle: "Como o Novaes CRM IA turbina o delivery da sua pizzaria",
    benefits: [
      {
        title: "Cardápio, sabores e taxas respondidos em segundos",
        description:
          "Cadastre sabores, tamanhos, bordas recheadas, combos e bairros atendidos uma única vez — a IA responde tudo sem errar preço.",
      },
      {
        title: "Atendimento simultâneo para dezenas de clientes",
        description:
          "Mesmo com 30 pessoas chamando ao mesmo tempo na sexta à noite, ninguém fica no vácuo esperando resposta.",
      },
      {
        title: "Equipe de balcão e caixa no mesmo WhatsApp",
        description:
          "Atendente, gerente e caixa acompanham todas as conversas pelo painel sem precisar dividir um único celular.",
      },
      {
        title: "Organização de clientes recorrentes e campanhas",
        description:
          "Use etiquetas (VIP, Bairro Centro, Pedido em Andamento) e envie promoções de quinta ou combos do fim de semana com segurança.",
      },
    ],
    useCasesTitle: "O que sua pizzaria resolve já na primeira semana",
    useCases: [
      "Responde automaticamente 'qual o cardápio?', 'entrega no meu bairro?' e 'qual o horário de funcionamento?'.",
      "Envia o link oficial do seu cardápio digital ou coleta sabor, endereço e forma de pagamento para agilizar o caixa.",
      "Informa automaticamente quando a pizzaria está fechada e qual horário abre, sem perder o contato do cliente.",
      "Sem taxa de implantação e com 7 dias grátis para testar direto no movimento real do fim de semana.",
    ],
    faqTitle: "Perguntas frequentes sobre CRM e Chatbot para Pizzaria",
    faqs: [
      {
        question: "A IA consegue responder todos os sabores, bordas e taxas de entrega da minha pizzaria?",
        answer:
          "Sim! Você coloca seu cardápio, promoções, horários e bairros na Base de Conhecimento (ou cola o texto do cardápio) e a IA passa a responder tudo com precisão.",
      },
      {
        question: "A IA pode enviar o link do meu cardápio online de delivery?",
        answer:
          "Sim. Você pode cadastrar o link oficial do seu cardápio ou site de pedidos para a IA enviar automaticamente sempre que o cliente quiser fazer um pedido.",
      },
      {
        question: "E se o cliente tiver um problema com a entrega e precisar falar com alguém?",
        answer:
          "A IA identifica pedidos de suporte ou reclamações e transfere imediatamente a conversa para o atendente humano da pizzaria assumir no painel.",
      },
      {
        question: "Posso testar na minha pizzaria antes de pagar?",
        answer:
          "Sim! Você cria sua conta em 1 minuto, ganha 7 dias grátis sem cartão de crédito e testa no seu próprio WhatsApp comercial.",
      },
    ],
    whatsappPrefill: "Olá! Tenho uma pizzaria e quero testar o CRM com IA no WhatsApp por 7 dias grátis.",
  },
  {
    slug: "crm-para-hamburgueria",
    path: "/crm-para-hamburgueria",
    shortLabel: "CRM para Hamburgueria",
    badge: "CRM & CHATBOT PARA HAMBURGUERIA · DELIVERY",
    metaTitle: "CRM para Hamburgueria e Chatbot WhatsApp 24h | Venda Mais — Novaes CRM IA",
    metaDescription:
      "CRM para hamburgueria com atendimento automático no WhatsApp por IA: responde cardápio, combos, adicionais, entrega e organiza pedidos sem fila. Teste grátis 7 dias.",
    keywords: [
      "crm para hamburgueria",
      "chatbot para hamburgueria whatsapp",
      "robô de atendimento hamburgueria",
      "atendimento automático hamburgueria",
      "whatsapp delivery hamburgueria",
    ],
    h1: "CRM para Hamburgueria com IA no WhatsApp: atenda mais pedidos sem perder vendas no pico",
    heroSubtitle:
      "Automatize o WhatsApp da sua hamburgueria artesanal ou delivery: a IA responde cardápio, combos, ponto da carne, adicionais e taxa de entrega em segundos enquanto sua equipe foca na chapa.",
    introTitle: "Transforme mensagens no WhatsApp em pedidos rápidos e clientes fiéis",
    introParagraphs: [
      "Quem pede hambúrguer pelo WhatsApp está com fome e quer resposta imediata. Se o atendimento trava quando chegam vários pedidos juntos, o cliente fecha a conversa e compra no concorrente.",
      "O Novaes CRM IA coloca uma Inteligência Artificial treinada no seu cardápio atendendo 24h, reduzindo perguntas repetitivas e permitindo que toda a equipe acompanhe conversas e vendas no mesmo painel.",
    ],
    benefitsTitle: "Vantagens do Novaes CRM IA para Hamburguerias",
    benefits: [
      {
        title: "Cardápio, combos e adicionais na ponta da língua",
        description:
          "A IA apresenta seus burgers, porções, bebidas, combos promocionais e envia o link do seu cardápio digital em segundos.",
      },
      {
        title: "Zero gargalo nos horários de maior movimento",
        description:
          "Atende dezenas de clientes ao mesmo tempo sem atraso e sem precisar contratar mais pessoas só para responder WhatsApp.",
      },
      {
        title: "Vários atendentes no mesmo número da hamburgueria",
        description:
          "Caixa, atendimento e gerente acompanham tudo de qualquer tela, assumindo a conversa humana com 1 clique quando necessário.",
      },
      {
        title: "Funil de vendas e base de clientes organizada",
        description:
          "Salve contatos automaticamente, aplique etiquetas de preferência e faça campanhas de retorno em dias de movimento mais calmo.",
      },
    ],
    useCasesTitle: "Como hamburguerias usam o Novaes CRM IA no dia a dia",
    useCases: [
      "Resposta imediata para perguntas de cardápio, horários, endereço da loja física e tempo médio de entrega.",
      "Envio automático do link oficial de pedido ou coleta rápida dos dados do cliente para o caixa.",
      "Atendimento fora do horário avisando quando a chapa abre e apresentando os destaques do cardápio.",
      "Planos acessíveis a partir de R$ 79,80/mês, sem taxa de implantação e com 7 dias grátis.",
    ],
    faqTitle: "Perguntas frequentes sobre CRM para Hamburgueria",
    faqs: [
      {
        question: "É difícil cadastrar o cardápio da hamburgueria na IA?",
        answer:
          "Não! Em poucos minutos você informa os burgers, combos, preços, horários e regras de entrega na Base de Conhecimento e já pode testar no Simulador de IA antes de ativar.",
      },
      {
        question: "Funciona tanto para delivery quanto para atendimento na loja física?",
        answer:
          "Sim. A IA responde sobre retirada no balcão, consumo no local, endereço, estacionamento e delivery conforme o que você cadastrar.",
      },
      {
        question: "Preciso deixar o computador ligado 24 horas?",
        answer:
          "Não! O Novaes CRM IA roda 100% na nuvem. Mesmo com seu computador desligado, a IA continua respondendo seus clientes no WhatsApp.",
      },
      {
        question: "Como começo o teste grátis de 7 dias?",
        answer:
          "Basta criar sua conta pelo site sem cartão de crédito. Em menos de 2 minutos você já acessa o painel e conecta o WhatsApp da hamburgueria.",
      },
    ],
    whatsappPrefill: "Olá! Tenho uma hamburgueria e quero testar o CRM com IA no WhatsApp por 7 dias grátis.",
  },
  {
    slug: "crm-para-lojas-e-clinicas",
    path: "/crm-para-lojas-e-clinicas",
    shortLabel: "CRM para Lojas e Clínicas",
    badge: "SISTEMA DE ATENDIMENTO · LOJAS, CLÍNICAS E SERVIÇOS",
    metaTitle: "Sistema de Atendimento e CRM com IA para Lojas, Clínicas e Salões — Novaes CRM IA",
    metaDescription:
      "Automatize o WhatsApp da sua loja, clínica, salão ou empresa de serviços com IA 24h, vários atendentes por setor e funil de vendas. Teste grátis 7 dias sem cartão.",
    keywords: [
      "sistema de atendimento para loja",
      "automatizar atendimento da loja",
      "chatbot whatsapp para clínica",
      "crm para loja de roupas",
      "crm com ia para comércio local",
    ],
    h1: "Sistema de atendimento com IA no WhatsApp para Lojas, Clínicas, Salões e Serviços",
    heroSubtitle:
      "Não perca vendas nem agendamentos por falta de tempo para responder o WhatsApp. Automatize dúvidas frequentes, organize cada cliente no Funil de Vendas e atenda com toda a equipe no mesmo número.",
    introTitle: "Feito para quem precisa atender bem no balcão e no WhatsApp ao mesmo tempo",
    introParagraphs: [
      "Em lojas de roupas, autopeças, estética, clínicas odontológicas, salões de beleza e prestadores de serviços, a equipe está ocupada atendendo quem chegou pessoalmente — e o WhatsApp acaba acumulando mensagens sem resposta.",
      "Com o Novaes CRM IA, sua loja responde cada pessoa em segundos 24 horas por dia, tira dúvidas de preços, horários, endereço e serviços, registra tudo no Funil de Vendas e avisa o atendente certo na hora de fechar ou agendar.",
    ],
    benefitsTitle: "Por que lojas e clínicas escolhem o Novaes CRM IA",
    benefits: [
      {
        title: "Atendimento instantâneo enquanto você atende no balcão",
        description:
          "A IA responde dúvidas de horários, endereço, catálogo, serviços e valores em segundos sem interromper seu atendimento presencial.",
      },
      {
        title: "Roteamento por setor (Recepção, Vendas, Financeiro)",
        description:
          "Separe atendimentos por departamento para que cada colaborador veja e resolva exatamente o que é sua responsabilidade.",
      },
      {
        title: "Funil de Vendas e acompanhamento de orçamentos",
        description:
          "Saiba exatamente quais clientes pediram orçamento e ainda não fecharam, com histórico completo de todas as mensagens.",
      },
      {
        title: "Zero fidelidade e sem taxa de implantação",
        description:
          "Você testa 7 dias grátis sem cartão de crédito e paga somente a mensalidade do plano escolhido quando decidir continuar.",
      },
    ],
    useCasesTitle: "Segmentos que já colhem resultados com CRM + IA no WhatsApp",
    useCases: [
      "Lojas de roupas, calçados, cosméticos, celulares, eletrônicos e comércio local.",
      "Clínicas médicas, odontológicas, estética, psicologia, barbearias e salões de beleza.",
      "Oficinas, autopeças, imobiliárias, academias, escolas de cursos e prestadores de serviço.",
      "Empresas B2B que querem qualificar leads no WhatsApp e organizar propostas no Funil de Vendas.",
    ],
    faqTitle: "Perguntas frequentes sobre o sistema de atendimento para lojas e clínicas",
    faqs: [
      {
        question: "A IA aprende sobre os produtos ou procedimentos específicos da minha loja/clínica?",
        answer:
          "Sim! Você cadastra serviços, produtos, convênios, endereços, horários e políticas na Base de Conhecimento e pode atualizar tudo em segundos quando quiser.",
      },
      {
        question: "A recepção e o financeiro conseguem atender no mesmo WhatsApp?",
        answer:
          "Sim. Cada pessoa entra com seu próprio login e setor, e a IA encaminha automaticamente assuntos financeiros para o setor Financeiro e orçamentos para Vendas/Recepção.",
      },
      {
        question: "Posso testar antes de assinar?",
        answer:
          "Sim! O teste grátis dura 7 dias completos sem pedir cartão de crédito e sem cobrança automática no final.",
      },
      {
        question: "Tem suporte humano se eu precisar de ajuda na configuração?",
        answer:
          "Sim, você conta com suporte oficial da NovaesWeb no WhatsApp (21) 98130-9575 para tirar dúvidas e deixar sua IA redondinha.",
      },
    ],
    whatsappPrefill: "Olá! Quero testar o sistema de atendimento com IA no WhatsApp para minha loja/empresa.",
  },
];

export const SEO_LANDING_PATHS = SEO_LANDING_PAGES.map((p) => p.path);

export function getSeoPageBySlug(slug: string): SeoPageConfig {
  const found = SEO_LANDING_PAGES.find((p) => p.slug === slug);
  if (!found) {
    throw new Error(`Unknown SEO page slug: ${slug}`);
  }
  return found;
}
