import type { Metadata } from "next";
import { LegalPageShell } from "@/components/crm/LegalPageShell";
import { NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY } from "@/lib/crm/support-contact";

export const metadata: Metadata = {
  title: "Termos de Uso — Novaes CRM IA",
  description:
    "Termos de Uso do Novaes CRM IA: funcionamento, limites por plano, teste grátis de 7 dias, uso justo, responsabilidades da loja e regras contra spam.",
  alternates: { canonical: "https://crm.novaesweb.site/termos" },
  robots: { index: true, follow: true },
};

export default function TermosDeUsoPage() {
  return (
    <LegalPageShell
      badge="DOCUMENTO LEGAL · TERMOS DE USO"
      title="Termos de Uso — Novaes CRM IA"
      subtitle="Condições gerais de utilização da plataforma Novaes CRM IA, desenvolvida pela NovaesWeb para atendimento inteligente e gestão de conversas no WhatsApp."
      activePage="termos"
    >
      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>1. Objeto e Funcionamento da Plataforma</h2>
        <p style={{ margin: 0 }}>
          O <strong>Novaes CRM IA</strong> é uma plataforma online (SaaS) que permite a empresas e profissionais centralizar o atendimento via WhatsApp, configurar um assistente de Inteligência Artificial (IA) com informações próprias do negócio, gerenciar equipe de operadores humanos por setor e acompanhar indicadores de atendimento.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>2. Planos, Capacidade e Limites de Recursos</h2>
        <p style={{ margin: "0 0 8px" }}>
          O acesso às funcionalidades da plataforma varia conforme o plano contratado (ou selecionado durante o período de teste):
        </p>
        <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "6px" }}>
          <li><strong>Plano Essencial:</strong> IA Recepcionista 24h, 1 número de WhatsApp conectado, até 2 operadores humanos (incluindo o titular) e 6 recursos essenciais de atendimento. Recursos exclusivos dos planos superiores (como Disparos no WhatsApp) permanecem bloqueados até um upgrade.</li>
          <li><strong>Plano Profissional:</strong> IA Vendedora 24h, até 3 números de WhatsApp conectados, até 10 operadores humanos (incluindo o titular) e 15 recursos (Essencial + Profissional, incluindo Disparos no WhatsApp com limite diário de até 100 envios, etiquetas comerciais, prioridade, pesquisa de satisfação e resumo para humano).</li>
          <li><strong>Plano Empresarial:</strong> IA Completa + Gestão 24h, até 5 números de WhatsApp conectados, até 20 operadores humanos (incluindo o titular) e todos os 19 recursos liberados (incluindo Disparos no WhatsApp em múltiplos números com limite diário de até 300 envios, relatórios avançados, indicadores por operador e filtros comerciais avançados).</li>
        </ul>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>3. Teste Grátis de 7 Dias (Sem Cobrança Automática)</h2>
        <p style={{ margin: 0 }}>
          Novas contas podem testar a plataforma gratuitamente por <strong>7 (sete) dias corridos</strong> (ou até atingir a cota demonstrativa de 50 respostas da IA, o que ocorrer primeiro), <strong>sem exigência de cartão de crédito e sem cobrança automática</strong> ao final do período. Encerrado o teste, o atendimento automático da IA é pausado e todos os dados cadastrados permanecem preservados até que a empresa opte por ativar um plano pago.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>4. Franquia de Mensagens e Política de Uso Justo</h2>
        <p style={{ margin: 0 }}>
          Os planos pagos operam em modelo de mensalidade fixa por estrutura e recursos com <strong>Política de Uso Justo</strong> e teto técnico de proteção de mensagens de IA por ciclo mensal, garantindo estabilidade e baixa latência para todas as empresas. Caso a empresa atinja o limite mensal do plano, poderá aguardar a renovação do ciclo, contratar pacotes avulsos de recarga de mensagens ou migrar para um plano superior.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>5. Responsabilidade da Loja Contratante (IA e Dados de Clientes Finais)</h2>
        <p style={{ margin: "0 0 8px" }}>
          A empresa contratante (loja) é a <strong>única e exclusiva responsável</strong> por:
        </p>
        <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "6px" }}>
          <li>Todas as informações cadastradas na base de conhecimento, preços, prazos, cardápios, políticas comerciais e instruções fornecidas à Inteligência Artificial;</li>
          <li>Revisar, validar e monitorar as respostas enviadas pela IA e por seus operadores humanos aos seus clientes finais;</li>
          <li>Possuir base legal adequada (LGPD) para coletar, armazenar e responder às mensagens dos seus próprios clientes finais no WhatsApp conectado, atuando como Controladora desses dados;</li>
          <li>Manter a confidencialidade das senhas, do link exclusivo de acesso ao painel e das permissões concedidas aos operadores da sua equipe.</li>
        </ul>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>6. Proibição de Spam, Mau Uso e Risco de Banimento no WhatsApp</h2>
        <p style={{ margin: "0 0 8px" }}>
          É <strong>estritamente proibido</strong> utilizar o Novaes CRM IA para:
        </p>
        <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "6px" }}>
          <li>Envio de spam, mensagens não solicitadas em massa, golpes, fraudes, conteúdo ilegal, ofensivo ou que viole os Termos de Serviço do WhatsApp / Meta;</li>
          <li>Tentativas de burlar limites do plano, engenharia reversa ou acesso indevido a contas de terceiros.</li>
        </ul>
        <p style={{ margin: "8px 0 0" }}>
          <strong>Regras específicas de Disparos no WhatsApp:</strong> o módulo de disparos (disponível exclusivamente a partir do Plano Profissional, bloqueado no período de teste grátis de 7 dias e no Plano Essencial) inclui travas automáticas de intervalo aleatório entre mensagens, pausas de respiro por lote, teto diário de envios e lista de descadastro automático (quando o destinatário responde &ldquo;SAIR&rdquo; ou &ldquo;PARAR&rdquo;). Ainda assim, <strong>o WhatsApp (Meta) possui sistemas próprios de detecção de comportamento abusivo</strong>. O envio de mensagens para listas frias, contatos sem relacionamento prévio ou em excesso pode levar à <strong>restrição temporária ou banimento definitivo do número pelo próprio WhatsApp</strong>. A responsabilidade pela origem da lista de contatos, pelo consentimento LGPD e pelo conteúdo enviado é <strong>100% da loja contratante</strong>, não cabendo à NovaesWeb responsabilidade por penalidades aplicadas pela Meta. A NovaesWeb reserva-se o direito de suspender contas que pratiquem spam ou violações graves.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>7. Disponibilidade, Alterações e Suporte</h2>
        <p style={{ margin: 0 }}>
          A NovaesWeb emprega boas práticas de disponibilidade em nuvem, podendo realizar manutenções programadas para melhoria e segurança. Dúvidas sobre estes Termos de Uso podem ser tratadas pelo suporte oficial no WhatsApp <strong>{NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}</strong>.
        </p>
      </section>
    </LegalPageShell>
  );
}
