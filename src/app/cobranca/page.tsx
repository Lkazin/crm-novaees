import type { Metadata } from "next";
import { LegalPageShell } from "@/components/crm/LegalPageShell";
import { NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY } from "@/lib/crm/support-contact";

export const metadata: Metadata = {
  title: "Regras de Cobrança, Assinatura e Cancelamento — Novaes CRM IA",
  description:
    "Regras transparentes de cobrança, mensalidade sem taxa de implantação, renovação, cancelamento pelo painel, atraso, recargas e reembolso em 7 dias.",
  alternates: { canonical: "https://crm.novaesweb.site/cobranca" },
  robots: { index: true, follow: true },
};

export default function RegrasDeCobrancaPage() {
  return (
    <LegalPageShell
      badge="DOCUMENTO LEGAL · COBRANÇA & CANCELAMENTO"
      title="Regras de Cobrança e Cancelamento"
      subtitle="Transparência completa sobre preços, ausência de taxa de implantação, renovação, atraso, recarga de mensagens, reajustes e política de reembolso."
      activePage="cobranca"
    >
      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>1. Preços Transparentes e Sem Taxa de Implantação</h2>
        <p style={{ margin: 0 }}>
          O Novaes CRM IA <strong>não cobra taxa de implantação</strong>. Você cria sua conta sozinho pelo site conforme o plano escolhido e, ao ativar sua assinatura, paga <strong>somente o valor do plano selecionado</strong> (ciclo Mensal ou ciclo Anual com 20% de desconto). Os pagamentos podem ser realizados via PIX (QR Code com validade de segurança de 4 minutos e liberação automática), Cartão de Crédito ou Boleto Bancário por meio da instituição financeira Asaas.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>2. Teste Grátis de 7 Dias</h2>
        <p style={{ margin: 0 }}>
          O período gratuito de 7 dias não exige cartão de crédito e <strong>não gera cobrança automática</strong> ao terminar. A cobrança só existe se e quando você escolher um plano e confirmar o pagamento dentro do painel.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>3. Renovação e Cancelamento Direto pelo Painel</h2>
        <p style={{ margin: 0 }}>
          Após a contratação de um plano pago, a assinatura renova automaticamente no ciclo escolhido (mensal ou anual) para evitar interrupções no seu atendimento. Você pode <strong>cancelar a renovação a qualquer momento diretamente pelo painel do cliente</strong> (na aba <em>Meu Plano &amp; Recargas</em>), sem multa e sem burocracia. Ao cancelar, futuras cobranças são imediatamente interrompidas e o acesso permanece liberado até o último dia do período já pago.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>4. Atraso no Pagamento e Bloqueio</h2>
        <p style={{ margin: 0 }}>
          Em caso de vencimento sem confirmação de pagamento, o sistema poderá suspender automaticamente as respostas da IA e recursos operacionais até a regularização da fatura em aberto. Durante a suspensão, <strong>seus contatos, histórico de conversas e configurações continuam preservados</strong>, sendo reativados automaticamente assim que o pagamento for confirmado.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>5. Recarga de Mensagens Adicionais</h2>
        <p style={{ margin: 0 }}>
          Caso sua operação ultrapasse a franquia mensal de respostas da IA do plano contratado, você pode adquirir pacotes avulsos de recarga diretamente pelo painel. Os créditos de recarga são consumidos somente após o uso da franquia principal do mês e não alteram o valor da sua mensalidade fixa.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>6. Reajuste e Mudança de Preço com Aviso Prévio</h2>
        <p style={{ margin: 0 }}>
          Eventuais atualizações nos valores dos planos para assinantes ativos serão comunicadas com <strong>aviso prévio antes da renovação seguinte</strong>, garantindo a você tempo hábil para avaliar, migrar de plano ou cancelar antes da aplicação do novo valor.
        </p>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>7. Política de Reembolso</h2>
        <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "6px" }}>
          <li><strong>Primeiros 7 dias da primeira assinatura:</strong> você tem direito ao arrependimento e <strong>reembolso integral (100%)</strong> em até 7 (sete) dias corridos contados da confirmação da primeira contratação paga, conforme o art. 49 do Código de Defesa do Consumidor;</li>
          <li><strong>Após os 7 primeiros dias ou em renovações seguintes:</strong> não há reembolso proporcional de ciclos já iniciados; ao solicitar o cancelamento pelo painel, nenhuma nova cobrança será feita e você continua utilizando normalmente todos os recursos do plano <strong>até o término do período já pago</strong>.</li>
        </ul>
        <p style={{ margin: "10px 0 0" }}>
          Para solicitar reembolso dentro dos 7 dias da primeira assinatura ou tirar dúvidas financeiras, fale com nosso suporte oficial no WhatsApp <strong>{NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}</strong>.
        </p>
      </section>
    </LegalPageShell>
  );
}
