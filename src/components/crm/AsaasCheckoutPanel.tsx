"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  AlertCircle,
} from "lucide-react";

type CheckoutBreakdown = {
  planId: string;
  planName: string;
  billingCycle: "monthly" | "annual";
  monthlyPriceCents: number;
  recurringAmountCents: number;
  setupFeeCents: number;
  includeSetupFee: boolean;
  totalDueTodayCents: number;
  monthlyPriceFormatted: string;
  recurringAmountFormatted: string;
  setupFeeFormatted: string;
  totalDueTodayFormatted: string;
  totalDueTodayBrl: number;
  recurringAmountBrl: number;
};

type CheckoutPlanCard = {
  id: string;
  name: string;
  description: string;
  price: string;
  setupFee: string;
  aiTier: string;
  aiTierMeta: {
    label: string;
    badgeColor: string;
    badgeBg: string;
    badgeBorder: string;
  };
  fairUseUnlimited: boolean;
  quotaLimit: number;
  maxOperators: number;
  maxWhatsappConnections: number;
  featuresCount: number;
  featureBullets: string[];
  isPopular: boolean;
  monthly: CheckoutBreakdown;
  annual: CheckoutBreakdown;
};

type AsaasInvoiceItem = {
  paymentId: string;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "annual";
  billingType: "PIX" | "CREDIT_CARD" | "BOLETO" | "UNDEFINED";
  value: number;
  setupFeeIncluded: boolean;
  status: string;
  dueDate: string;
  paidAt?: string | null;
  invoiceUrl?: string | null;
  bankSlipUrl?: string | null;
  transactionReceiptUrl?: string | null;
  createdAt: string;
};

type LatestCheckoutState = {
  paymentId: string;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "annual";
  billingType: "PIX" | "CREDIT_CARD" | "BOLETO" | "UNDEFINED";
  value: number;
  setupFeeBrl: number;
  recurringBrl: number;
  status: string;
  dueDate: string;
  invoiceUrl?: string | null;
  bankSlipUrl?: string | null;
  pixEncodedImage?: string | null;
  pixPayload?: string | null;
  pixExpirationDate?: string | null;
};

type CheckoutPayload = {
  asaasConfigured: boolean;
  paymentConfirmedNow?: boolean;
  activatedPlanName?: string;
  includeSetupFeeForTenant: boolean;
  currentPlan: {
    planId: string;
    planName: string;
    isTrial: boolean;
    trialStatus?: string;
    trialDaysLeft?: number;
    isSuspended: boolean;
    suspensionReason?: string;
    status: string;
    dueDate: string;
  };
  customerDefaults: {
    name: string;
    email: string;
    phone: string;
    cpfCnpj: string;
  };
  plans: CheckoutPlanCard[];
  billing: {
    asaasSubscriptionId: string | null;
    subscriptionStatus: string | null;
    setupFeePaid: boolean;
    latestCheckout: LatestCheckoutState | null;
    invoices: AsaasInvoiceItem[];
  };
  commercialWhatsapp: string;
};

function formatCpfCnpjInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1-$2");
  }
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

function formatStatusLabel(status: string): { label: string; color: string; bg: string } {
  const s = (status || "").toUpperCase();
  if (s === "RECEIVED" || s === "CONFIRMED" || s === "RECEIVED_IN_CASH") {
    return { label: "Pago", color: "#047857", bg: "#d1fae5" };
  }
  if (s === "OVERDUE") {
    return { label: "Vencido", color: "#be123c", bg: "#ffe4e6" };
  }
  if (s === "REFUNDED" || s === "DELETED") {
    return { label: "Cancelado", color: "#475569", bg: "#f1f5f9" };
  }
  return { label: "Aguardando pagamento", color: "#b45309", bg: "#fef3c7" };
}

export function AsaasCheckoutPanel({
  tenantId,
  initialPlanId,
  highlightTrialPaywall = false,
  onActivated,
}: {
  tenantId: string;
  initialPlanId?: string;
  highlightTrialPaywall?: boolean;
  onActivated?: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<CheckoutPayload | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialPlanId || "crm-professional");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [billingType, setBillingType] = useState<"PIX" | "CREDIT_CARD" | "BOLETO">("PIX");

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [cpfCnpj, setCpfCnpj] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [copiedPix, setCopiedPix] = useState(false);
  const [activeCheckout, setActiveCheckout] = useState<LatestCheckoutState | null>(null);

  const loadCheckout = useCallback(
    async (pollPaymentId?: string) => {
      if (!tenantId) return;
      try {
        const qs = new URLSearchParams({ tenant: tenantId });
        if (pollPaymentId) qs.set("paymentId", pollPaymentId);
        const res = await fetch(`/api/crm/operator/checkout?${qs.toString()}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = (await res.json()) as CheckoutPayload;
        setPayload(json);

        if (!pollPaymentId) {
          setCustomerName((prev) => prev || json.customerDefaults.name || "");
          setCustomerEmail((prev) => prev || json.customerDefaults.email || "");
          setCustomerPhone((prev) => prev || json.customerDefaults.phone || "");
          setCpfCnpj((prev) => prev || formatCpfCnpjInput(json.customerDefaults.cpfCnpj || ""));
          if (initialPlanId && json.plans.some((p) => p.id === initialPlanId)) {
            setSelectedPlanId(initialPlanId);
          } else if (json.currentPlan.planId && json.plans.some((p) => p.id === json.currentPlan.planId)) {
            setSelectedPlanId(json.currentPlan.planId);
          } else if (json.plans.some((p) => p.id === "crm-professional")) {
            setSelectedPlanId("crm-professional");
          } else if (json.plans[0]) {
            setSelectedPlanId(json.plans[0].id);
          }
          if (json.billing.latestCheckout && json.billing.latestCheckout.status === "PENDING") {
            setActiveCheckout(json.billing.latestCheckout);
          }
        }

        if (json.paymentConfirmedNow) {
          setActiveCheckout(null);
          setSuccessMsg(
            `Pagamento confirmado! Seu plano ${json.activatedPlanName || ""} foi ativado automaticamente.`
          );
          onActivated?.();
        }
      } catch {
        // silent retry
      } finally {
        setLoading(false);
        setCheckingPayment(false);
      }
    },
    [tenantId, initialPlanId, onActivated]
  );

  useEffect(() => {
    void loadCheckout();
  }, [loadCheckout]);

  // Automatic status polling every 5s while waiting for a pending PIX / Credit Card payment
  useEffect(() => {
    if (!activeCheckout?.paymentId) return;
    const status = (activeCheckout.status || "").toUpperCase();
    if (status === "RECEIVED" || status === "CONFIRMED") return;

    const timer = setInterval(() => {
      void loadCheckout(activeCheckout.paymentId);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeCheckout?.paymentId, activeCheckout?.status, loadCheckout]);

  async function handleGeneratePayment(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || !tenantId) return;
    setError("");
    setSuccessMsg("");
    setSubmitting(true);

    try {
      const res = await fetch("/api/crm/operator/checkout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          planId: selectedPlanId,
          billingCycle,
          billingType,
          cpfCnpj,
          customerName,
          customerEmail,
          customerPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Não foi possível gerar o pagamento agora.");
        return;
      }

      const nextCheckout: LatestCheckoutState = {
        paymentId: data.payment.id,
        planId: selectedPlanId,
        planName: data.breakdown.planName,
        billingCycle,
        billingType,
        value: data.payment.value,
        setupFeeBrl: Number((data.breakdown.setupFeeCents / 100).toFixed(2)),
        recurringBrl: data.breakdown.recurringAmountBrl,
        status: data.payment.status || "PENDING",
        dueDate: data.payment.dueDate,
        invoiceUrl: data.payment.invoiceUrl,
        bankSlipUrl: data.payment.bankSlipUrl,
        pixEncodedImage: data.pixQrCode?.encodedImage || null,
        pixPayload: data.pixQrCode?.payload || null,
        pixExpirationDate: data.pixQrCode?.expirationDate || null,
      };
      setActiveCheckout(nextCheckout);

      if (billingType === "CREDIT_CARD" && data.payment.invoiceUrl) {
        window.open(data.payment.invoiceUrl, "_blank", "noopener,noreferrer");
      }
      void loadCheckout();
    } catch {
      setError("Falha de conexão ao iniciar pagamento. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyPix() {
    if (!activeCheckout?.pixPayload) return;
    try {
      await navigator.clipboard.writeText(activeCheckout.pixPayload);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {}
  }

  if (loading) {
    return (
      <div className="op-card" style={{ padding: "24px", borderRadius: "16px" }}>
        <p style={{ margin: 0, color: "var(--crm-muted)", fontSize: "14px" }}>
          Carregando planos e pagamento online...
        </p>
      </div>
    );
  }

  if (!payload || payload.plans.length === 0) return null;

  const selectedPlan = payload.plans.find((p) => p.id === selectedPlanId) || payload.plans[0];
  const breakdown = billingCycle === "annual" ? selectedPlan.annual : selectedPlan.monthly;
  const whatsappDigits = payload.commercialWhatsapp || "";
  const enterpriseWhatsappHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits.startsWith("55") ? whatsappDigits : `55${whatsappDigits}`}?text=${encodeURIComponent(
        `Olá! Quero contratar o plano Empresarial do Novaes CRM IA para minha empresa (${customerName || ""}).`
      )}`
    : "";

  return (
    <section
      id="asaas-checkout-section"
      className="op-card"
      style={{
        padding: "24px",
        borderRadius: "18px",
        border: highlightTrialPaywall ? "2px solid #7c3aed" : "1px solid var(--crm-border)",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
      }}
    >
      {/* Cabeçalho + Toggle Mensal / Anual */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "14px",
        }}
      >
        <div>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "11.5px",
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: "0.6px",
              color: "#6d28d9",
              background: "#f5f3ff",
              border: "1px solid #ddd6fe",
              padding: "4px 10px",
              borderRadius: "999px",
            }}
          >
            <ShieldCheck size={13} /> Pagamento Online Seguro · Liberação Automática
          </span>
          <h3 style={{ margin: "8px 0 4px", fontSize: "21px", fontWeight: 900, color: "var(--crm-ink)" }}>
            {highlightTrialPaywall
              ? "Ative seu plano definitivo — seus dados estão 100% salvos"
              : "Assinar ou Fazer Upgrade Online"}
          </h3>
          <p style={{ margin: 0, fontSize: "13.5px", color: "var(--crm-muted)" }}>
            Pague com PIX (liberação na hora) ou Cartão de Crédito.{" "}
            {payload.includeSetupFeeForTenant
              ? "A Taxa de Implantação é cobrada apenas 1 vez na primeira contratação."
              : "Sem taxa de implantação adicional para upgrades."}
          </p>
        </div>

        {/* Toggle Mensal vs Anual (-20%) */}
        <div
          role="group"
          aria-label="Ciclo de cobrança"
          style={{
            display: "inline-flex",
            background: "#f1f5f9",
            padding: "4px",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            gap: "4px",
          }}
        >
          <button
            type="button"
            onClick={() => setBillingCycle("monthly")}
            style={{
              padding: "8px 14px",
              borderRadius: "9px",
              border: "none",
              cursor: "pointer",
              fontWeight: 700,
              fontSize: "13px",
              background: billingCycle === "monthly" ? "#ffffff" : "transparent",
              color: billingCycle === "monthly" ? "#0f172a" : "#64748b",
              boxShadow: billingCycle === "monthly" ? "0 1px 4px rgba(15,23,42,0.08)" : "none",
            }}
          >
            Mensal
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("annual")}
            style={{
              padding: "8px 14px",
              borderRadius: "9px",
              border: "none",
              cursor: "pointer",
              fontWeight: 700,
              fontSize: "13px",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: billingCycle === "annual" ? "#6d28d9" : "transparent",
              color: billingCycle === "annual" ? "#ffffff" : "#64748b",
            }}
          >
            Anual{" "}
            <span
              style={{
                fontSize: "11px",
                padding: "1px 6px",
                borderRadius: "999px",
                background: billingCycle === "annual" ? "rgba(255,255,255,0.22)" : "#ede9fe",
                color: billingCycle === "annual" ? "#fff" : "#6d28d9",
                fontWeight: 800,
              }}
            >
              -20%
            </span>
          </button>
        </div>
      </div>

      {successMsg && (
        <div
          role="status"
          style={{
            padding: "14px 16px",
            borderRadius: "12px",
            background: "#ecfdf5",
            border: "1px solid #6ee7b7",
            color: "#065f46",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            fontWeight: 700,
            fontSize: "14px",
          }}
        >
          <CheckCircle2 size={20} color="#059669" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            padding: "12px 16px",
            borderRadius: "12px",
            background: "#fff1f2",
            border: "1px solid #fecdd3",
            color: "#be123c",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            fontWeight: 600,
            fontSize: "13.5px",
          }}
        >
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Cards dos 3 Planos Comerciais */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "14px",
        }}
      >
        {payload.plans.map((plan) => {
          const isSelected = plan.id === selectedPlan.id;
          const isCurrentPaid = !payload.currentPlan.isTrial && payload.currentPlan.planId === plan.id && !payload.currentPlan.isSuspended;
          const q = billingCycle === "annual" ? plan.annual : plan.monthly;
          return (
            <div
              key={plan.id}
              onClick={() => setSelectedPlanId(plan.id)}
              style={{
                padding: "18px",
                borderRadius: "14px",
                cursor: "pointer",
                border: isSelected
                  ? "2px solid #7c3aed"
                  : plan.isPopular
                    ? "1.5px solid #c4b5fd"
                    : "1px solid #e2e8f0",
                background: isSelected ? "#faf5ff" : "#ffffff",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                transition: "all 0.15s ease",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    padding: "3px 9px",
                    borderRadius: "999px",
                    background: plan.aiTierMeta.badgeBg,
                    color: plan.aiTierMeta.badgeColor,
                    border: `1px solid ${plan.aiTierMeta.badgeBorder}`,
                  }}
                >
                  {plan.aiTierMeta.label}
                </span>
                {plan.isPopular && (
                  <span
                    style={{
                      fontSize: "10.5px",
                      fontWeight: 800,
                      padding: "2px 8px",
                      borderRadius: "999px",
                      background: "linear-gradient(135deg, #7c3aed, #ec4899)",
                      color: "#fff",
                    }}
                  >
                    MAIS VENDIDO
                  </span>
                )}
              </div>

              <div>
                <h4 style={{ margin: 0, fontSize: "18px", fontWeight: 900, color: "#0f172a" }}>
                  {plan.name}
                </h4>
                <div style={{ display: "flex", alignItems: "baseline", gap: "4px", marginTop: "4px" }}>
                  <strong style={{ fontSize: "26px", fontWeight: 900, color: "#0f172a" }}>
                    R$ {q.monthlyPriceFormatted}
                  </strong>
                  <span style={{ fontSize: "12.5px", color: "#64748b" }}>/mês</span>
                </div>
                {billingCycle === "annual" && (
                  <span style={{ fontSize: "11.5px", color: "#6d28d9", fontWeight: 700, display: "block" }}>
                    Cobrança anual: R$ {q.recurringAmountFormatted} (economia de 20%)
                  </span>
                )}
                {q.includeSetupFee && (
                  <span style={{ fontSize: "11.5px", color: "#475569", display: "block", marginTop: "2px" }}>
                    + Taxa de implantação única: <strong>R$ {q.setupFeeFormatted}</strong>
                  </span>
                )}
              </div>

              <div style={{ fontSize: "12.5px", color: "#334155", display: "flex", flexDirection: "column", gap: "4px" }}>
                <span>• {plan.maxWhatsappConnections} WhatsApp(s) conectado(s)</span>
                <span>• Até {plan.maxOperators} operadores humanos</span>
                <span>• {plan.featuresCount} recursos liberados</span>
                <span>• IA Ilimitada (Uso Justo)</span>
              </div>

              <div style={{ marginTop: "auto", paddingTop: "8px", display: "flex", flexDirection: "column", gap: "6px" }}>
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setSelectedPlanId(plan.id);
                  }}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "10px",
                    border: isSelected ? "none" : "1px solid #cbd5e1",
                    background: isSelected
                      ? "linear-gradient(135deg, #7c3aed, #6d28d9)"
                      : "#f8fafc",
                    color: isSelected ? "#fff" : "#0f172a",
                    fontWeight: 800,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  {isCurrentPaid
                    ? "Plano Atual"
                    : isSelected
                      ? `✓ ${plan.name} selecionado`
                      : `Selecionar ${plan.name}`}
                </button>

                {plan.id === "crm-enterprise" && enterpriseWhatsappHref && (
                  <a
                    href={enterpriseWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(ev) => ev.stopPropagation()}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "9px",
                      border: "1px solid #a7f3d0",
                      background: "#ecfdf5",
                      color: "#065f46",
                      fontWeight: 700,
                      fontSize: "12px",
                      textDecoration: "none",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                      boxSizing: "border-box",
                    }}
                  >
                    <MessageCircle size={14} /> Falar com Especialista
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Formulário de Checkout Asaas OU Tela de PIX / Fatura Ativa */}
      {activeCheckout && (activeCheckout.status || "").toUpperCase() === "PENDING" ? (
        <div
          style={{
            padding: "20px",
            borderRadius: "14px",
            background: "#f8fafc",
            border: "1.5px solid #c4b5fd",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "20px",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 800, color: "#6d28d9", textTransform: "uppercase" }}>
              Cobrança Asaas Gerada · {activeCheckout.planName}
            </span>
            <h4 style={{ margin: 0, fontSize: "24px", fontWeight: 900, color: "#0f172a" }}>
              Total hoje: R$ {activeCheckout.value.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </h4>
            <p style={{ margin: 0, fontSize: "13px", color: "#475569", lineHeight: 1.5 }}>
              {activeCheckout.billingType === "PIX"
                ? "Escaneie o QR Code ou copie o código PIX abaixo. Assim que o pagamento for confirmado, seu plano será liberado automaticamente em segundos!"
                : "Finalize seu pagamento com segurança no ambiente oficial do Asaas. Assim que confirmado, seu plano será liberado automaticamente."}
            </p>

            {activeCheckout.pixPayload && (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
                <div
                  style={{
                    background: "#fff",
                    border: "1px solid #cbd5e1",
                    borderRadius: "10px",
                    padding: "10px",
                    fontSize: "11.5px",
                    fontFamily: "monospace",
                    color: "#334155",
                    wordBreak: "break-all",
                    maxHeight: "76px",
                    overflowY: "auto",
                  }}
                >
                  {activeCheckout.pixPayload}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPix()}
                  style={{
                    padding: "10px 14px",
                    borderRadius: "10px",
                    border: "none",
                    background: copiedPix ? "#059669" : "linear-gradient(135deg, #7c3aed, #6d28d9)",
                    color: "#fff",
                    fontWeight: 800,
                    fontSize: "13px",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                  }}
                >
                  {copiedPix ? <Check size={16} /> : <Copy size={16} />}
                  {copiedPix ? "Código PIX copiado!" : "Copiar Código PIX (Copia e Cola)"}
                </button>
              </div>
            )}

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "6px" }}>
              {activeCheckout.invoiceUrl && (
                <a
                  href={activeCheckout.invoiceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    padding: "9px 14px",
                    borderRadius: "10px",
                    background: "#0f172a",
                    color: "#fff",
                    textDecoration: "none",
                    fontWeight: 700,
                    fontSize: "13px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <ExternalLink size={15} /> Abrir Fatura Oficial Asaas
                </a>
              )}
              <button
                type="button"
                disabled={checkingPayment}
                onClick={() => {
                  setCheckingPayment(true);
                  void loadCheckout(activeCheckout.paymentId);
                }}
                style={{
                  padding: "9px 14px",
                  borderRadius: "10px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  color: "#0f172a",
                  fontWeight: 700,
                  fontSize: "13px",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <RefreshCw size={14} /> {checkingPayment ? "Verificando..." : "Já paguei · Verificar agora"}
              </button>
              <button
                type="button"
                onClick={() => setActiveCheckout(null)}
                style={{
                  padding: "9px 12px",
                  borderRadius: "10px",
                  border: "none",
                  background: "transparent",
                  color: "#64748b",
                  fontWeight: 600,
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Trocar plano / forma
              </button>
            </div>
          </div>

          {activeCheckout.pixEncodedImage && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "8px",
                background: "#fff",
                padding: "16px",
                borderRadius: "14px",
                border: "1px solid #e2e8f0",
              }}
            >
              <img
                src={`data:image/png;base64,${activeCheckout.pixEncodedImage}`}
                alt="QR Code PIX Asaas"
                style={{ width: "196px", height: "196px", objectFit: "contain" }}
              />
              <span style={{ fontSize: "11.5px", color: "#64748b", fontWeight: 600 }}>
                Escaneie com o app do seu banco
              </span>
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleGeneratePayment}
          style={{
            padding: "20px",
            borderRadius: "14px",
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          {/* Seletor de Forma de Pagamento */}
          <div>
            <span style={{ display: "block", fontSize: "12.5px", fontWeight: 800, color: "#0f172a", marginBottom: "8px" }}>
              Forma de Pagamento
            </span>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {[
                { id: "PIX" as const, label: "PIX (Aprovação na hora)", icon: <QrCode size={16} /> },
                { id: "CREDIT_CARD" as const, label: "Cartão de Crédito", icon: <CreditCard size={16} /> },
                { id: "BOLETO" as const, label: "Boleto Bancário", icon: <FileText size={16} /> },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBillingType(opt.id)}
                  style={{
                    flex: "1 1 170px",
                    padding: "10px 14px",
                    borderRadius: "10px",
                    border: billingType === opt.id ? "2px solid #7c3aed" : "1px solid #cbd5e1",
                    background: billingType === opt.id ? "#f5f3ff" : "#ffffff",
                    color: billingType === opt.id ? "#5b21b6" : "#334155",
                    fontWeight: 700,
                    fontSize: "13px",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                  }}
                >
                  {opt.icon} {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dados de Faturamento exigidos pelo Asaas */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
              CPF ou CNPJ (obrigatório)
              <input
                type="text"
                required
                placeholder="000.000.000-00 ou 00.000.000/0001-00"
                value={cpfCnpj}
                onChange={(e) => setCpfCnpj(formatCpfCnpjInput(e.target.value))}
                style={{
                  padding: "10px 12px",
                  borderRadius: "9px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  color: "#0f172a",
                  fontSize: "13.5px",
                }}
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
              Nome Completo ou Razão Social
              <input
                type="text"
                required
                placeholder="Nome para recibo"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                style={{
                  padding: "10px 12px",
                  borderRadius: "9px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  color: "#0f172a",
                  fontSize: "13.5px",
                }}
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
              E-mail para Fatura
              <input
                type="email"
                required
                placeholder="financeiro@suaempresa.com"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                style={{
                  padding: "10px 12px",
                  borderRadius: "9px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  color: "#0f172a",
                  fontSize: "13.5px",
                }}
              />
            </label>
          </div>

          {/* Resumo transparente do valor */}
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              padding: "14px 16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div style={{ fontSize: "13px", color: "#334155", display: "flex", flexDirection: "column", gap: "3px" }}>
              <div>
                <strong>Plano {breakdown.planName} ({billingCycle === "annual" ? "Anual -20%" : "Mensal"}):</strong>{" "}
                R$ {breakdown.recurringAmountFormatted}
              </div>
              {breakdown.includeSetupFee && (
                <div>
                  <strong>Taxa de Implantação (única, não repete):</strong> R$ {breakdown.setupFeeFormatted}
                </div>
              )}
              <div style={{ fontSize: "12px", color: "#64748b" }}>
                Próximas cobranças ({billingCycle === "annual" ? "anuais" : "mensais"}):{" "}
                <strong>R$ {breakdown.recurringAmountFormatted}</strong>
              </div>
            </div>

            <div style={{ textAlign: "right" }}>
              <span style={{ fontSize: "11.5px", color: "#64748b", display: "block" }}>Total a pagar hoje</span>
              <strong style={{ fontSize: "24px", fontWeight: 900, color: "#6d28d9" }}>
                R$ {breakdown.totalDueTodayFormatted}
              </strong>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !payload.asaasConfigured}
            style={{
              padding: "13px 20px",
              borderRadius: "12px",
              border: "none",
              background: payload.asaasConfigured
                ? "linear-gradient(135deg, #7c3aed, #ec4899)"
                : "#94a3b8",
              color: "#ffffff",
              fontWeight: 800,
              fontSize: "14.5px",
              cursor: submitting || !payload.asaasConfigured ? "not-allowed" : "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              boxShadow: payload.asaasConfigured ? "0 6px 20px rgba(124, 58, 237, 0.28)" : "none",
            }}
          >
            <Sparkles size={17} />
            {!payload.asaasConfigured
              ? "Integração Asaas em ativação..."
              : submitting
                ? "Gerando cobrança segura no Asaas..."
                : billingType === "PIX"
                  ? `Gerar QR Code PIX — R$ ${breakdown.totalDueTodayFormatted}`
                  : billingType === "CREDIT_CARD"
                    ? `Pagar com Cartão no Asaas — R$ ${breakdown.totalDueTodayFormatted}`
                    : `Gerar Boleto no Asaas — R$ ${breakdown.totalDueTodayFormatted}`}
          </button>
        </form>
      )}

      {/* Histórico de Faturas Asaas */}
      {payload.billing.invoices.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "var(--crm-ink)" }}>
            Cobranças &amp; Recibos Online (Asaas)
          </h4>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {payload.billing.invoices.slice(0, 8).map((inv) => {
              const badge = formatStatusLabel(inv.status);
              return (
                <div
                  key={inv.paymentId}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "11px",
                    border: "1px solid #e2e8f0",
                    background: "#ffffff",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px",
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <strong style={{ fontSize: "13.5px", color: "#0f172a" }}>
                      {inv.planName} ({inv.billingCycle === "annual" ? "Anual" : "Mensal"}) ·{" "}
                      R$ {inv.value.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </strong>
                    <span style={{ fontSize: "12px", color: "#64748b" }}>
                      {inv.billingType} · Vencimento {inv.dueDate}
                      {inv.setupFeeIncluded ? " · Inclui taxa de implantação única" : ""}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: "999px",
                        fontSize: "11.5px",
                        fontWeight: 800,
                        background: badge.bg,
                        color: badge.color,
                      }}
                    >
                      {badge.label}
                    </span>
                    {(inv.transactionReceiptUrl || inv.invoiceUrl) && (
                      <a
                        href={inv.transactionReceiptUrl || inv.invoiceUrl || "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: "5px 10px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          color: "#334155",
                          fontSize: "12px",
                          fontWeight: 700,
                          textDecoration: "none",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        <ExternalLink size={12} /> Ver fatura
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
