import type { Metadata } from "next";
import { LegalPageShell } from "@/components/crm/LegalPageShell";
import { NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY } from "@/lib/crm/support-contact";

export const metadata: Metadata = {
  title: "Política de Privacidade (LGPD) — Novaes CRM IA",
  description:
    "Política de Privacidade e Proteção de Dados (LGPD) do Novaes CRM IA: dados coletados, finalidade, compartilhamento estrito, retenção e direitos do titular.",
  alternates: { canonical: "https://crm.novaesweb.site/privacidade" },
  robots: { index: true, follow: true },
};

export default function PoliticaDePrivacidadePage() {
  return (
    <LegalPageShell
      badge="DOCUMENTO LEGAL · LGPD (LEI Nº 13.709/2018)"
      title="Política de Privacidade (LGPD)"
      subtitle="Explicação clara e transparente sobre quais dados coletamos, como protegemos suas informações e como você pode exercer seus direitos de privacidade."
      activePage="privacidade"
    >
      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>1. Dados Coletados e Finalidade</h2>
        <p style={{ margin: "0 0 8px" }}>
          Coletamos apenas os dados estritamente necessários para criar sua conta, operar o atendimento com IA e emitir cobranças quando você escolher contratar um plano:
        </p>
        <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "6px" }}>
          <li><strong>Dados cadastrais da conta:</strong> nome da empresa/loja, nome do responsável, e-mail de acesso e número de WhatsApp comercial — usados para autenticação, suporte, recuperação de senha e envio de alertas operacionais da conta;</li>
          <li><strong>Dados de faturamento (somente na contratação paga):</strong> CPF ou CNPJ, nome/razão social e e-mail financeiro — usados exclusivamente para emissão de cobrança e comprovante oficial de pagamento;</li>
          <li><strong>Dados operacionais da loja:</strong> base de conhecimento, horários, equipe de operadores e histórico de conversas do WhatsApp conectado — mantidos de forma isolada para funcionamento exclusivo do CRM da própria empresa;</li>
          <li><strong>Comunicações promocionais (opcional):</strong> somente enviamos novidades, dicas ou ofertas se você marcar expressamente a caixa opcional de consentimento de marketing, podendo cancelar a qualquer momento.</li>
        </ul>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>2. Dados de Cartão de Crédito Nunca São Armazenados</h2>
        <p style={{ margin: 0 }}>
          A NovaesWeb <strong>não coleta, não armazena e não consegue visualizar</strong> números de cartão de crédito, códigos de segurança (CVV) ou senhas bancárias. Todo pagamento online (PIX, Cartão de Crédito ou Boleto) é processado diretamente em ambiente criptografado da instituição de pagamento regulamentada (Asaas), em conformidade com o padrão de segurança PCI-DSS.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>3. Compartilhamento Estritamente Necessário</h2>
        <p style={{ margin: "0 0 8px" }}>
          <strong>Nunca vendemos ou comercializamos seus dados.</strong> O compartilhamento técnico ocorre exclusivamente com fornecedores indispensáveis para o funcionamento da plataforma:
        </p>
        <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "6px" }}>
          <li><strong>Processador de Pagamentos (Asaas):</strong> recebe os dados cadastrais de faturamento apenas para gerar cobranças, QR Code PIX, faturas e comprovantes oficiais;</li>
          <li><strong>Provedores de Inteligência Artificial:</strong> processam o contexto e a mensagem da conversa para gerar as respostas automáticas configuradas pela loja;</li>
          <li><strong>Infraestrutura de Servidor e Banco de Dados em Nuvem:</strong> hospedagem segura com criptografia em trânsito (HTTPS/TLS) e isolamento lógico por empresa (multi-tenant).</li>
        </ul>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>4. Papel da Loja sobre Dados de Clientes Finais</h2>
        <p style={{ margin: 0 }}>
          Em relação às conversas, telefones e mensagens dos clientes finais atendidos pelo WhatsApp da loja contratante, a <strong>loja atua como Controladora</strong> dos dados e a <strong>NovaesWeb atua como Operadora tecnológica</strong>, processando tais dados exclusivamente conforme as configurações e instruções definidas pela loja no painel.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>5. Retenção e Exclusão de Dados</h2>
        <p style={{ margin: 0 }}>
          Os dados permanecem armazenados enquanto a conta estiver ativa ou pelo prazo necessário para cumprimento de obrigações legais, fiscais e de segurança. Ao encerrar a conta ou solicitar exclusão, os dados operacionais são removidos ou anonimizados após os prazos legais aplicáveis.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>6. Seus Direitos sob a LGPD e Canal de Contato</h2>
        <p style={{ margin: "0 0 8px" }}>
          Nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você pode solicitar a qualquer momento:
        </p>
        <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "6px" }}>
          <li>Confirmação da existência de tratamento e acesso aos seus dados cadastrais;</li>
          <li>Correção de dados incompletos, inexatos ou desatualizados;</li>
          <li>Eliminação de dados desnecessários ou tratados mediante consentimento;</li>
          <li>Revogação do consentimento de comunicações promocionais (marketing) sem qualquer prejuízo ao uso da plataforma.</li>
        </ul>
        <p style={{ margin: "8px 0 0" }}>
          Para exercer qualquer direito LGPD ou tirar dúvidas sobre privacidade, entre em contato pelo nosso canal oficial de suporte no WhatsApp <strong>{NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}</strong>.
        </p>
      </section>
    </LegalPageShell>
  );
}
