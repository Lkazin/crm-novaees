export interface SeoFaqItem {
  question: string;
  answer: string;
}

export interface SeoBenefitItem {
  tag: string;
  title: string;
  description: string;
}

export interface SeoChatBubble {
  sender: "client" | "ai" | "system";
  time: string;
  text: string;
}

export interface SeoStatItem {
  value: string;
  label: string;
}

export interface SeoPageConfig {
  slug: string;
  path: string;
  shortLabel: string;
  badge: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  h1Prefix: string;
  h1Highlight: string;
  h1Suffix?: string;
  heroSubtitle: string;
  heroImage: string;
  heroImageAlt: string;
  heroFloatingTag: string;
  heroFloatingSub: string;
  stats: SeoStatItem[];
  demoTitle: string;
  demoSubtitle: string;
  demoContactName: string;
  demoContactStatus: string;
  demoChat: SeoChatBubble[];
  introParagraphs: string[];
  beforeItems: string[];
  afterItems: string[];
  benefitsTitle: string;
  benefitsSubtitle: string;
  benefits: SeoBenefitItem[];
  useCasesTitle: string;
  useCases: string[];
  faqTitle: string;
  faqs: SeoFaqItem[];
  finalCtaTitle: string;
  finalCtaSubtitle: string;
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
    h1Prefix: "Chatbot com IA para WhatsApp que ",
    h1Highlight: "atende e vende 24 horas",
    h1Suffix: " pela sua loja",
    heroSubtitle:
      "Esqueça aqueles robôs travados de 'digite 1 ou 2'. O Novaes CRM IA conversa de forma natural, entende exatamente o que o cliente pediu, responde com os preços reais da sua empresa e transfere para sua equipe quando precisa de um humano.",
    heroImage: "/sitecrm/assets/seo-chatbot-whatsapp.jpg",
    heroImageAlt: "Ilustração do Chatbot com Inteligência Artificial atendendo clientes 24 horas no WhatsApp",
    heroFloatingTag: "IA respondendo em 2 segundos",
    heroFloatingSub: "Linguagem humana · Base real da sua loja",
    stats: [
      { value: "2 seg", label: "Tempo médio de primeira resposta no WhatsApp" },
      { value: "24h / 7d", label: "Atendimento contínuo inclusive domingos e feriados" },
      { value: "R$ 0", label: "Taxa de implantação — teste grátis por 7 dias" },
    ],
    demoTitle: "Veja como o Chatbot com IA conversa de verdade",
    demoSubtitle:
      "Nada de respostas robóticas. A IA lê sua Base de Conhecimento, tira dúvidas com clareza e conduz o cliente até a compra ou até o setor humano certo.",
    demoContactName: "Atendimento IA · Sua Loja",
    demoContactStatus: "online · respondendo 24h",
    demoChat: [
      {
        sender: "client",
        time: "22:14",
        text: "Oi! Vocês entregam amanhã ainda? Qual o valor do kit completo?",
      },
      {
        sender: "ai",
        time: "22:14",
        text: "Olá! Sim, fazemos entregas todos os dias até as 20h. O Kit Completo sai por R$ 149,90 com frete grátis acima de R$ 120. Quer que eu já reserve o seu ou prefere ver as opções de pagamento?",
      },
      {
        sender: "client",
        time: "22:15",
        text: "Quero reservar 1 e pagar no PIX, pode chamar alguém pra fechar?",
      },
      {
        sender: "system",
        time: "22:15",
        text: "IA qualificou o lead (R$ 149,90) e transferiu para o setor Vendas",
      },
    ],
    introParagraphs: [
      "Mais de 70% dos clientes que mandam mensagem no WhatsApp compram da primeira loja que responde com clareza. Quando o atendimento demora — ou trava num menu numérico confuso — a venda vai embora para o concorrente.",
      "Com o Novaes CRM IA você conecta o número comercial que já usa via QR Code em menos de 2 minutos, cadastra produtos, preços e regras na Base de Conhecimento e coloca uma Inteligência Artificial educada trabalhando 24 horas por dia.",
    ],
    beforeItems: [
      "Clientes esperando horas por resposta à noite e nos fins de semana",
      "Robô engessado com menu 'digite 1 ou 2' que irrita quem só quer comprar",
      "Equipe perdendo o dia inteiro respondendo sempre as mesmas perguntas",
      "Conversas perdidas sem saber quem já comprou ou quem faltou fechar",
    ],
    afterItems: [
      "Resposta humana e personalizada em segundos, 24 horas por dia",
      "IA treinada somente nos seus produtos, preços, fretes e políticas reais",
      "Transferência em 1 clique para o atendente humano do setor certo",
      "Todas as conversas organizadas no Funil de Vendas com histórico completo",
    ],
    benefitsTitle: "Tudo que o Chatbot com IA entrega para sua operação",
    benefitsSubtitle: "Tecnologia pensada para donos de loja venderem mais sem complicação técnica.",
    benefits: [
      {
        tag: "VELOCIDADE 24H",
        title: "Respostas naturais em segundos, dia e noite",
        description:
          "Atende de madrugada, sábado, domingo e feriado sem deixar nenhum cliente no vácuo — informando preços, entregas, prazos e formas de pagamento.",
      },
      {
        tag: "ZERO ALUCINAÇÃO",
        title: "Treinado exclusivamente nos dados da sua loja",
        description:
          "A IA usa apenas a sua Base de Conhecimento cadastrada e nunca inventa preços, descontos ou promessas fora do que você definiu.",
      },
      {
        tag: "IA + HUMANO",
        title: "Transferência inteligente por setor em 1 clique",
        description:
          "Quando o cliente pede atendimento humano ou precisa do financeiro, a IA pausa na hora e encaminha a conversa com resumo pronto para sua equipe.",
      },
      {
        tag: "FUNIL INTEGRADO",
        title: "Cada conversa organizada até virar venda",
        description:
          "Acompanhe novos contatos, negociações em aberto e vendas fechadas em um Funil de Vendas visual liberado em todos os planos.",
      },
    ],
    useCasesTitle: "Para quais negócios o Chatbot com IA é ideal?",
    useCases: [
      "Lojas físicas e online que recebem dezenas de perguntas repetidas sobre preços, tamanhos e frete.",
      "Pizzarias, hamburguerias e deliveries que precisam atender dezenas de clientes simultaneamente no pico.",
      "Clínicas, consultórios, estética e salões que querem tirar dúvidas e acelerar agendamentos.",
      "Empresas de serviços e equipes comerciais que precisam qualificar leads antes do vendedor assumir.",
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
          "Não. Você continua usando exatamente o mesmo número comercial da sua loja, conectando pelo QR Code direto no painel em menos de 2 minutos.",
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
    finalCtaTitle: "Coloque um Chatbot com IA atendendo seu WhatsApp ainda hoje",
    finalCtaSubtitle: "Crie sua conta em 1 minuto, teste grátis por 7 dias sem cartão e veja a IA responder como sua melhor vendedora.",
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
    h1Prefix: "CRM com IA para WhatsApp com ",
    h1Highlight: "vários atendentes no mesmo número",
    h1Suffix: " e Funil de Vendas",
    heroSubtitle:
      "Centralize todo o WhatsApp comercial da sua empresa em um só lugar: cada vendedor tem login próprio e setor definido, a IA faz a triagem 24h e o Funil Kanban mostra exatamente quanto você tem para fechar.",
    heroImage: "/sitecrm/assets/seo-crm-multiatendente.jpg",
    heroImageAlt: "Ilustração do painel CRM Multiatendente com Funil de Vendas Kanban e múltiplos operadores no mesmo WhatsApp",
    heroFloatingTag: "Até 20 operadores no mesmo número",
    heroFloatingSub: "Setores: Vendas · Financeiro · Suporte",
    stats: [
      { value: "1 número", label: "Toda a equipe respondendo centralizada no WhatsApp oficial" },
      { value: "Até 20", label: "Operadores com login individual, nome e setor definido" },
      { value: "100%", label: "Funil de Vendas Kanban liberado em todos os planos" },
    ],
    demoTitle: "Veja a triagem por setor acontecendo automaticamente",
    demoSubtitle:
      "A IA identifica o assunto da mensagem e direciona cada conversa para a pessoa certa — sem precisar ficar passando celular de mão em mão.",
    demoContactName: "Central Comercial · Equipe",
    demoContactStatus: "Vendas · Financeiro · Suporte",
    demoChat: [
      {
        sender: "client",
        time: "14:08",
        text: "Boa tarde! Já sou cliente e preciso da 2ª via da minha nota fiscal de março.",
      },
      {
        sender: "ai",
        time: "14:08",
        text: "Boa tarde! Já identifiquei que seu atendimento é de Financeiro. Estou transferindo sua conversa agora para a Júlia do nosso Financeiro com todo o histórico pronto!",
      },
      {
        sender: "system",
        time: "14:08",
        text: "Roteamento automático → Setor Financeiro (Júlia)",
      },
      {
        sender: "ai",
        time: "14:09",
        text: "Oi! Aqui é a Júlia do Financeiro. Já localizei sua nota fiscal, estou enviando o PDF agora mesmo!",
      },
    ],
    introParagraphs: [
      "Quando cada atendente usa o WhatsApp no próprio celular, a empresa perde o controle: conversas somem, clientes ficam sem retorno e o dono nunca sabe quantos orçamentos esfriaram na semana.",
      "O Novaes CRM IA resolve isso de vez. Você conecta o número da empresa uma única vez, cria acessos individuais para sua equipe por setor (Vendas, Financeiro, Suporte) e acompanha cada negociação em tempo real no Funil de Vendas.",
    ],
    beforeItems: [
      "Vários celulares espalhados e conversas no WhatsApp pessoal de vendedores",
      "Cliente manda mensagem e ninguém sabe quem já respondeu ou assumiu",
      "Zero visão de quantos orçamentos estão abertos ou perdidos no mês",
      "Se um atendente falta ou sai da empresa, o histórico vai embora junto",
    ],
    afterItems: [
      "Toda a equipe atendendo pelo mesmo WhatsApp comercial de qualquer lugar",
      "Login próprio por operador com nome, setor e histórico auditável",
      "IA faz o primeiro atendimento 24h e transfere para o setor certo",
      "Funil de Vendas Kanban com valores em reais e taxa de conversão",
    ],
    benefitsTitle: "Recursos feitos para equipes que querem vender mais",
    benefitsSubtitle: "Organização profissional sem precisar pagar sistemas caros ou difíceis de configurar.",
    benefits: [
      {
        tag: "MULTIATENDENTE",
        title: "Vários operadores no mesmo WhatsApp oficial",
        description:
          "Cada colaborador acessa pelo navegador de qualquer computador ou celular, sem depender de WhatsApp Web caindo o tempo todo.",
      },
      {
        tag: "SETORES INTELIGENTES",
        title: "Divisão por departamento com roteamento da IA",
        description:
          "Cadastre Júlia no Financeiro, Marcos em Vendas e Ana no Suporte — você edita nomes e setores em segundos sempre que precisar.",
      },
      {
        tag: "FUNIL KANBAN",
        title: "Pipeline visual de vendas em todos os planos",
        description:
          "Arraste e acompanhe leads por etapa (Novo Contato, Em Atendimento, Proposta, Fechado) com valor total do funil atualizado na hora.",
      },
      {
        tag: "GESTÃO COMPLETA",
        title: "Etiquetas, relatórios e disparo seguro de campanhas",
        description:
          "Acompanhe satisfação (CSAT), produtividade da equipe e envie comunicados em lotes seguros com proteção anti-bloqueio.",
      },
    ],
    useCasesTitle: "O que muda na prática para o dono da empresa",
    useCases: [
      "Visão total de todas as conversas em andamento, pendentes e encerradas em um só painel.",
      "Histórico 100% protegido e pertencente à sua empresa (isolado por conta exclusiva).",
      "Escala real: planos com 2, 10 ou até 20 acessos simultâneos e múltiplos números de WhatsApp.",
      "Sem taxa de implantação: crie a conta agora, teste 7 dias grátis e pague só a mensalidade.",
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
    finalCtaTitle: "Organize sua equipe no WhatsApp em menos de 5 minutos",
    finalCtaSubtitle: "Teste gratuitamente por 7 dias sem cartão de crédito e descubra como é fácil centralizar vendas e atendimento.",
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
    h1Prefix: "CRM para Pizzaria com IA no WhatsApp: ",
    h1Highlight: "zero cliente esperando",
    h1Suffix: " na sexta à noite",
    heroSubtitle:
      "Enquanto o forno trabalha a todo vapor no horário de pico, a IA do Novaes CRM IA responde cardápio, sabores, bordas recheadas, taxas por bairro e envia seu link de pedido em segundos no WhatsApp.",
    heroImage: "/sitecrm/assets/seo-pizzaria.jpg",
    heroImageAlt: "Pizza artesanal quentinha com atendimento automático pelo WhatsApp da pizzaria usando Inteligência Artificial",
    heroFloatingTag: "Pico de sexta sem fila no WhatsApp",
    heroFloatingSub: "Sabores · Bordas · Taxa por bairro",
    stats: [
      { value: "30+ chats", label: "Clientes atendidos ao mesmo tempo sem atraso no pico" },
      { value: "2 seg", label: "Cardápio, sabores e taxa de entrega respondidos na hora" },
      { value: "7 dias", label: "Grátis para testar direto no movimento do fim de semana" },
    ],
    demoTitle: "Veja sua pizzaria atendendo na velocidade da fome",
    demoSubtitle:
      "Mesmo com o telefone tocando e o balcão lotado, o cliente recebe o cardápio certo, os combos e a taxa do bairro em segundos.",
    demoContactName: "Pizzaria Bella Massa · Delivery",
    demoContactStatus: "IA ativa · respondendo pedidos",
    demoChat: [
      {
        sender: "client",
        time: "20:32",
        text: "Boa noite! Tem combo de 2 pizzas grandes hoje? Entrega no Centro?",
      },
      {
        sender: "ai",
        time: "20:32",
        text: "Boa noite! Temos sim: Combo Família (2 Pizzas Grandes + Refrigerante 2L) por R$ 119,90! Entregamos no Centro com taxa de R$ 7,00 e tempo médio de 35 min. Quais sabores você quer escolher?",
      },
      {
        sender: "client",
        time: "20:33",
        text: "Quero 1 Calabresa com borda de catupiry e 1 Quatro Queijos!",
      },
      {
        sender: "system",
        time: "20:33",
        text: "Pedido pré-anotado · Enviado ao caixa/balcão com endereço e PIX",
      },
    ],
    introParagraphs: [
      "Sexta, sábado e domingo entre 19h e 22h são a hora da verdade de toda pizzaria. Quando 20 pessoas mandam 'oi, qual o cardápio?' juntas e demora 10 minutos para responder, metade já fechou pedido no concorrente.",
      "Com o Novaes CRM IA configurado com seu cardápio real, a Inteligência Artificial responde cada cliente na hora com simpatia, informa valores de bordas, combos e taxas por bairro, manda seu link de delivery ou já deixa o pedido mastigado para o caixa.",
    ],
    beforeItems: [
      "Fila gigante de mensagens sem resposta na sexta e no sábado à noite",
      "Cliente com fome desiste e pede em outra pizzaria por causa da demora",
      "Caixa sobrecarregado digitando os mesmos sabores e taxas 50 vezes por noite",
      "Zero cadastro organizado dos clientes para mandar promoção na terça ou quarta",
    ],
    afterItems: [
      "Todos os clientes respondidos em 2 segundos, mesmo com 30 chamando juntos",
      "Cardápio, bordas, promoções e taxa por bairro respondidos sem erro de preço",
      "Balcão e caixa atendendo pelo mesmo WhatsApp sem dividir um único celular",
      "Base de clientes salva com etiquetas para divulgar combos nos dias fracos",
    ],
    benefitsTitle: "Feito sob medida para o ritmo real de pizzarias e deliveries",
    benefitsSubtitle: "Menos correria no WhatsApp, mais pizzas saindo do forno toda noite.",
    benefits: [
      {
        tag: "CARDÁPIO NA PONTA DA LÍNGUA",
        title: "Sabores, tamanhos, bordas e combos sem erro",
        description:
          "Você cadastra seu cardápio uma vez e atualiza em segundos quando mudar um preço ou lançar uma promoção relâmpago.",
      },
      {
        tag: "HORÁRIO DE PICO",
        title: "Atendimento simultâneo ilimitado na hora do rush",
        description:
          "Enquanto sua equipe monta as caixas e despacha os motoboys, a IA atende todos os novos clientes sem deixar ninguém esperando.",
      },
      {
        tag: "CAIXA + BALCÃO",
        title: "Mais de um atendente no mesmo WhatsApp da pizzaria",
        description:
          "Gerente, caixa e atendimento veem todas as conversas pelo computador ou celular e assumem em 1 clique se houver dúvida na entrega.",
      },
      {
        tag: "VENDA NOS DIAS CALMOS",
        title: "Etiquetas e campanhas seguras para trazer clientes de volta",
        description:
          "Separe clientes fiéis e bairros atendidos para divulgar aquela promoção especial de terça, quarta ou quinta-feira com segurança.",
      },
    ],
    useCasesTitle: "O que sua pizzaria resolve já no primeiro fim de semana",
    useCases: [
      "Responde instantaneamente 'qual o cardápio?', 'entrega no meu bairro?' e 'qual o tempo de entrega?'.",
      "Envia o link oficial do seu cardápio digital ou coleta sabores, borda, endereço e forma de pagamento.",
      "Avisa automaticamente fora do expediente que horas a pizzaria abre e mostra as promoções do dia.",
      "Zero taxa de implantação e 7 dias grátis para provar o resultado direto nas vendas da semana.",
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
    finalCtaTitle: "Teste na sua pizzaria já neste fim de semana — grátis por 7 dias",
    finalCtaSubtitle: "Conecte o WhatsApp da sua pizzaria em 2 minutos, sem cartão de crédito e sem taxa de implantação.",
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
    h1Prefix: "CRM para Hamburgueria com IA no WhatsApp: ",
    h1Highlight: "atenda mais pedidos",
    h1Suffix: " sem travar no pico",
    heroSubtitle:
      "Automatize o WhatsApp da sua hamburgueria artesanal ou delivery: a IA apresenta seus smash burgers, combos, adicionais, ponto da carne e taxa de entrega em segundos enquanto sua equipe foca na chapa.",
    heroImage: "/sitecrm/assets/seo-hamburgueria.jpg",
    heroImageAlt: "Hambúrguer artesanal suculento com batatas fritas e atendimento automático no WhatsApp com IA",
    heroFloatingTag: "Mais combos vendidos no WhatsApp",
    heroFloatingSub: "Burgers · Adicionais · Entrega rápida",
    stats: [
      { value: "2 seg", label: "Cliente recebe cardápio, combos e adicionais na hora" },
      { value: "0 fila", label: "Dezenas de pedidos atendidos juntos no horário de pico" },
      { value: "R$ 79,80", label: "Planos a partir de R$ 79,80/mês sem taxa de implantação" },
    ],
    demoTitle: "Veja a IA atendendo e oferecendo combo na sua hamburgueria",
    demoSubtitle:
      "Além de responder rápido, a IA pode apresentar seus combos com batata e bebida para aumentar o ticket médio de cada pedido.",
    demoContactName: "Brava Burger Artesanal · WhatsApp",
    demoContactStatus: "IA ativa · delivery & salão",
    demoChat: [
      {
        sender: "client",
        time: "21:05",
        text: "E aí, qual o smash mais pedido de vocês? Vem com batata?",
      },
      {
        sender: "ai",
        time: "21:05",
        text: "Fala! Nosso campeão é o Duplo Smash Bacon (2 carnes 90g, cheddar inglês e bacon crocante) por R$ 36,90. No Combo com batata rústica + refri lata sai por R$ 47,90! Quer pedir para entrega ou retirada?",
      },
      {
        sender: "client",
        time: "21:06",
        text: "Manda 2 combos desses pra entrega, com maionese da casa extra!",
      },
      {
        sender: "system",
        time: "21:06",
        text: "Cliente pronto para fechar (R$ 95,80) · Encaminhado ao caixa",
      },
    ],
    introParagraphs: [
      "Quem chama uma hamburgueria no WhatsApp está com fome agora — se demorar 5 minutos para receber o cardápio ou o link do pedido, abre outro app e compra no concorrente.",
      "O Novaes CRM IA coloca um atendente inteligente 24h no seu WhatsApp que conhece cada burger, adicional, combo, horário de salão e taxa de entrega, mantendo o caixa leve e as vendas aceleradas.",
    ],
    beforeItems: [
      "Mensagens acumulando enquanto a equipe corre para montar pedidos na chapa",
      "Clientes desistindo no meio do caminho esperando o cardápio ou o preço",
      "Atendente digitando os mesmos combos e taxas de entrega toda noite",
      "Dificuldade para reativar clientes antigos em dias de movimento fraco",
    ],
    afterItems: [
      "Cardápio, combos, adicionais e link de pedido enviados em 2 segundos",
      "Sugestão natural de combos e acompanhamentos aumentando o ticket médio",
      "Toda a equipe do caixa e gerência acompanhando o mesmo WhatsApp",
      "Lista de clientes organizada no CRM para ações promocionais seguras",
    ],
    benefitsTitle: "Por que hamburguerias vendem mais com o Novaes CRM IA",
    benefitsSubtitle: "Rápido de configurar, roda 100% na nuvem e não precisa deixar computador ligado.",
    benefits: [
      {
        tag: "COMBOS & ADICIONAIS",
        title: "Cardápio artesanal explicado com clareza",
        description:
          "A IA detalha ingredientes, opções vegetarianas, adicionais de bacon/cheddar e envia seu link oficial de pedido sem errar valores.",
      },
      {
        tag: "ZERO GARGALO",
        title: "Atende o pico sem precisar contratar mais gente",
        description:
          "Mesmo em sexta à noite ou dia de jogo com chuva, nenhum cliente fica sem resposta esperando no WhatsApp.",
      },
      {
        tag: "SALÃO & DELIVERY",
        title: "Responde entrega, retirada e endereço da loja",
        description:
          "A IA informa horário do salão, reservas, endereço, retirada no balcão e área de entrega conforme o que você cadastrar.",
      },
      {
        tag: "CLIENTES FIÉIS",
        title: "Base organizada para trazer o cliente de volta",
        description:
          "Salve cada contato automaticamente com etiquetas e avise quando sair burger novo do mês ou promoção de quarta-feira.",
      },
    ],
    useCasesTitle: "Como hamburguerias usam o Novaes CRM IA todos os dias",
    useCases: [
      "Resposta imediata para perguntas de cardápio, combos, horários e tempo médio de entrega.",
      "Envio automático do link oficial de pedido ou coleta dos dados do pedido para agilizar o caixa.",
      "Atendimento fora do horário avisando quando a chapa abre e destacando os burgers mais pedidos.",
      "Planos acessíveis sem taxa de implantação e 7 dias grátis para testar na prática.",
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
    finalCtaTitle: "Acelere os pedidos da sua hamburgueria no WhatsApp",
    finalCtaSubtitle: "Comece agora seu teste grátis de 7 dias sem cartão de crédito e veja sua IA respondendo em segundos.",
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
    h1Prefix: "Sistema de atendimento com IA no WhatsApp para ",
    h1Highlight: "Lojas, Clínicas, Salões",
    h1Suffix: " e Serviços",
    heroSubtitle:
      "Não perca vendas nem agendamentos enquanto atende no balcão. Automatize dúvidas frequentes 24h, organize cada cliente no Funil de Vendas e atenda com toda a equipe no mesmo WhatsApp.",
    heroImage: "/sitecrm/assets/seo-lojas-clinicas.jpg",
    heroImageAlt: "Ilustração de loja moderna e clínica com tablet e smartphone atendendo clientes no WhatsApp com IA",
    heroFloatingTag: "Balcão livre · WhatsApp em dia",
    heroFloatingSub: "Agendamentos · Orçamentos · Setores",
    stats: [
      { value: "24h", label: "Dúvidas de preços, endereço e serviços respondidas na hora" },
      { value: "Setores", label: "Recepção, Vendas e Financeiro separados no mesmo número" },
      { value: "7 dias", label: "Teste grátis completo sem cartão e sem fidelidade" },
    ],
    demoTitle: "Atendimento impecável no WhatsApp mesmo com a loja cheia",
    demoSubtitle:
      "Enquanto você cuida de quem está presencialmente na loja ou clínica, a IA acolhe quem chama no WhatsApp e deixa tudo pronto para agendar ou fechar.",
    demoContactName: "Clínica & Boutique · Recepção IA",
    demoContactStatus: "online · triagem & agendamentos",
    demoChat: [
      {
        sender: "client",
        time: "18:45",
        text: "Oi! Vocês fazem limpeza de pele no sábado de manhã? Qual o valor?",
      },
      {
        sender: "ai",
        time: "18:45",
        text: "Olá! Fazemos sim, atendemos aos sábados das 9h às 14h. A Limpeza de Pele Profunda com LED sai por R$ 160,00 (duração de 1h). Você prefere agendar para este sábado às 10h ou às 11h30?",
      },
      {
        sender: "client",
        time: "18:46",
        text: "Sábado às 10h fica ótimo!",
      },
      {
        sender: "system",
        time: "18:46",
        text: "Lead qualificado no Funil · Recepção notificada para confirmar horário",
      },
    ],
    introParagraphs: [
      "Em lojas de roupas, clínicas, consultórios, estética, barbearias e empresas de serviços, o maior gargalo é dar atenção para quem chegou presencialmente sem abandonar quem chamou no WhatsApp.",
      "Com o Novaes CRM IA, ninguém fica esperando: a Inteligência Artificial responde horários, endereço, valores e procedimentos em segundos, registra o interessado no Funil de Vendas e encaminha para a recepção ou vendedora finalizar.",
    ],
    beforeItems: [
      "Mensagens acumulando durante o expediente enquanto você atende no balcão",
      "Pacientes e clientes desistindo de agendar por demora no retorno",
      "Orçamentos enviados no WhatsApp que caem no esquecimento sem acompanhamento",
      "Recepção, vendas e financeiro misturados sem saber quem deve responder",
    ],
    afterItems: [
      "Atendimento acolhedor e instantâneo no WhatsApp 24 horas por dia",
      "Triagem inteligente separando Recepção, Vendas e Financeiro automaticamente",
      "Funil de Vendas visual mostrando cada orçamento e agendamento pendente",
      "Suporte humano da NovaesWeb no WhatsApp para ajudar você a configurar",
    ],
    benefitsTitle: "Por que lojas, clínicas e salões escolhem o Novaes CRM IA",
    benefitsSubtitle: "Simples para qualquer equipe usar desde o primeiro dia, com visual limpo e suporte próximo.",
    benefits: [
      {
        tag: "BALCÃO + WHATSAPP",
        title: "Atendimento instantâneo sem interromper o presencial",
        description:
          "A IA responde endereço, horários, catálogo, procedimentos e formas de pagamento enquanto sua equipe foca em quem está na loja.",
      },
      {
        tag: "POR SETOR",
        title: "Recepção, Vendas e Financeiro organizados",
        description:
          "Cada colaborador entra com seu próprio login e cuida apenas das conversas do seu setor — tudo pelo mesmo número oficial.",
      },
      {
        tag: "ZERO ESQUECIMENTO",
        title: "Funil de Vendas para não perder nenhum orçamento",
        description:
          "Veja em segundos quem pediu preço ontem e ainda não fechou, com histórico completo e etiquetas de acompanhamento.",
      },
      {
        tag: "TRANSPARÊNCIA",
        title: "Sem taxa de implantação e sem contrato amarrado",
        description:
          "Você testa 7 dias grátis sem cartão de crédito e paga somente a mensalidade do plano escolhido quando decidir continuar.",
      },
    ],
    useCasesTitle: "Segmentos que já transformam o WhatsApp com o Novaes CRM IA",
    useCases: [
      "Lojas de roupas, calçados, cosméticos, celulares, eletrônicos e comércio local.",
      "Clínicas médicas, odontológicas, estética, psicologia, barbearias e salões de beleza.",
      "Oficinas, autopeças, imobiliárias, academias, escolas de cursos e prestadores de serviço.",
      "Empresas que querem qualificar leads no WhatsApp e organizar propostas no Funil de Vendas.",
    ],
    faqTitle: "Perguntas frequentes sobre o sistema para lojas e clínicas",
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
    finalCtaTitle: "Deixe sua loja ou clínica atendendo no WhatsApp 24 horas",
    finalCtaSubtitle: "Comece grátis por 7 dias sem cartão de crédito e veja como o Novaes CRM IA economiza horas toda semana.",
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
