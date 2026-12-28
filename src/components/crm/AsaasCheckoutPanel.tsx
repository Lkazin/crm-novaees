"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  LockKeyhole,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  X,
} from "lucide-react";
import {
  buildNovaesSupportWhatsappUrl,
  NOVAESWEB_SUPPORT_WHATSAPP_DIGITS,
} from "@/lib/crm/support-contact";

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
  pixLocalExpiresAt?: string | null;
  createdAt?: string;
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
  if (s === "EXPIRED") {
    return { label: "Expirado", color: "#64748b", bg: "#f1f5f9" };
  }
  return { label: "Aguardando pagamento", color: "#b45309", bg: "#fef3c7" };
}

export function AsaasCheckoutPanel({
  tenantId,
  initialPlanId,
  highlightTrialPaywall = false,
  onActivated,
  mode = "all",
  onOpenFinanceTab,
}: {
  tenantId: string;
  initialPlanId?: string;
  highlightTrialPaywall?: boolean;
  onActivated?: () => void;
  mode?: "all" | "checkout" | "history";
  onOpenFinanceTab?: () => void;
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
  const [regeneratingPix, setRegeneratingPix] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const [pixQrWarning, setPixQrWarning] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [copiedPix, setCopiedPix] = useState(false);
  const [activeCheckout, setActiveCheckout] = useState<LatestCheckoutState | null>(null);
  const checkoutBoxRef = useRef<HTMLDivElement | null>(null);
  const [pixSecondsLeft, setPixSecondsLeft] = useState<number>(300);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [cancelSubOpen, setCancelSubOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelingSub, setCancelingSub] = useState(false);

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

  useEffect(() => {
    if (initialPlanId && payload?.plans.some((p) => p.id === initialPlanId)) {
      setSelectedPlanId(initialPlanId);
      setActiveCheckout(null);
    }
  }, [initialPlanId, payload?.plans]);

  // 5-minute hard countdown for PIX QR Code security
  useEffect(() => {
    if (!activeCheckout || activeCheckout.billingType !== "PIX") {
      setPixSecondsLeft(300);
      return;
    }
    const status = (activeCheckout.status || "").toUpperCase();
    if (status === "RECEIVED" || status === "CONFIRMED") return;

    const targetMs = activeCheckout.pixLocalExpiresAt
      ? Date.parse(activeCheckout.pixLocalExpiresAt)
      : activeCheckout.createdAt
        ? Date.parse(activeCheckout.createdAt) + 5 * 60 * 1000
        : Date.now() + 5 * 60 * 1000;

    let expiredTriggered = false;
    const tick = () => {
      const diffSec = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      setPixSecondsLeft(diffSec);
      if (diffSec === 0 && !expiredTriggered) {
        expiredTriggered = true;
        // Refresh checkout so backend marks expired PIX QR code and clears pending debt
        void loadCheckout();
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeCheckout, loadCheckout]);

  // Automatic status polling every 5s while waiting for a pending PIX / Credit Card payment
  useEffect(() => {
    if (!activeCheckout?.paymentId) return;
    const status = (activeCheckout.status || "").toUpperCase();
    if (status === "RECEIVED" || status === "CONFIRMED") return;
    if (activeCheckout.billingType === "PIX" && pixSecondsLeft <= 0) return;

    const timer = setInterval(() => {
      void loadCheckout(activeCheckout.paymentId);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeCheckout?.paymentId, activeCheckout?.status, activeCheckout?.billingType, pixSecondsLeft, loadCheckout]);

  async function handleGeneratePayment(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || !tenantId) return;
    if (!termsAccepted) {
      setError("Para sua segurança, confirme que leu e aceitou os Termos de Uso e Política de Privacidade (LGPD) antes de prosseguir.");
      return;
    }
    setError("");
    setSessionExpired(false);
    setPixQrWarning("");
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
          termsAccepted: true,
          marketingConsent,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          setSessionExpired(true);
          setError(data.message || "Sua sessão expirou por inatividade. Entre novamente para concluir seu pagamento com segurança.");
        } else {
          setError(data.message || "Não foi possível gerar o pagamento agora.");
        }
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
        pixLocalExpiresAt: data.pixLocalExpiresAt || (billingType === "PIX" ? new Date(Date.now() + 5 * 60 * 1000).toISOString() : null),
        createdAt: data.createdAt || new Date().toISOString(),
      };
      if (data.pixQrWarning) {
        setPixQrWarning(String(data.pixQrWarning));
      }
      setActiveCheckout(nextCheckout);
      setTimeout(() => {
        checkoutBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);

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

  async function handleRegeneratePixQrCode() {
    if (regeneratingPix || submitting || !tenantId || !activeCheckout) return;
    const effectiveCpf = (cpfCnpj || payload?.customerDefaults.cpfCnpj || "").trim();
    const effectiveName = (customerName || payload?.customerDefaults.name || "").trim();
    const effectiveEmail = (customerEmail || payload?.customerDefaults.email || "").trim();
    const effectivePhone = (customerPhone || payload?.customerDefaults.phone || "").trim();

    if (!effectiveCpf || !effectiveEmail) {
      setActiveCheckout(null);
      setError("Confirme seu CPF/CNPJ e e-mail abaixo para gerar um novo QR Code PIX.");
      return;
    }

    setRegeneratingPix(true);
    setError("");
    setSessionExpired(false);
    setPixQrWarning("");
    setCopiedPix(false);

    try {
      const res = await fetch("/api/crm/operator/checkout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          planId: activeCheckout.planId,
          billingCycle: activeCheckout.billingCycle,
          billingType: "PIX",
          cpfCnpj: effectiveCpf,
          customerName: effectiveName,
          customerEmail: effectiveEmail,
          customerPhone: effectivePhone,
          termsAccepted: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          setSessionExpired(true);
          setError(data.message || "Sua sessão expirou por inatividade. Entre novamente para gerar um novo QR Code PIX.");
        } else {
          setError(data.message || "Não foi possível atualizar o QR Code PIX agora. Tente novamente.");
        }
        return;
      }

      const freshExpiresAt =
        data.pixLocalExpiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const nextCheckout: LatestCheckoutState = {
        paymentId: data.payment.id,
        planId: activeCheckout.planId,
        planName: data.breakdown.planName,
        billingCycle: data.breakdown.billingCycle || activeCheckout.billingCycle,
        billingType: "PIX",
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
        pixLocalExpiresAt: freshExpiresAt,
        createdAt: data.createdAt || new Date().toISOString(),
      };
      if (data.pixQrWarning) {
        setPixQrWarning(String(data.pixQrWarning));
      }
      setPixSecondsLeft(300);
      setActiveCheckout(nextCheckout);
      void loadCheckout();
    } catch {
      setError("Falha de conexão ao atualizar o QR Code PIX. Tente novamente.");
    } finally {
      setRegeneratingPix(false);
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

  async function handleCancelRecurring() {
    if (cancelingSub || !tenantId) return;
    setCancelingSub(true);
    setError("");
    setSuccessMsg("");
    try {
      const res = await fetch("/api/crm/operator/checkout", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, reason: cancelReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || "Não foi possível cancelar a renovação automática agora.");
        return;
      }
      setCancelSubOpen(false);
      setCancelReason("");
      setSuccessMsg(data.message || "Renovação automática cancelada. Seu acesso segue normal até o vencimento já pago.");
      void loadCheckout();
    } catch {
      setError("Falha de conexão ao cancelar renovação.");
    } finally {
      setCancelingSub(false);
    }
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
  const whatsappDigits = payload.commercialWhatsapp || NOVAESWEB_SUPPORT_WHATSAPP_DIGITS;
  const enterpriseWhatsappHref = buildNovaesSupportWhatsappUrl(
    `Olá! Quero contratar o plano Empresarial do Novaes CRM IA para minha empresa (${customerName || ""}).`,
    whatsappDigits
  );

  const showCheckout = mode === "all" || mode === "checkout";
  const showHistory = mode === "all" || mode === "history";

  return (
    <section
      id={mode === "history" ? "asaas-financial-history-section" : "asaas-checkout-section"}
      className="op-card"
      style={{
        padding: "24px",
        borderRadius: "18px",
        border: showCheckout && highlightTrialPaywall ? "2px solid #7c3aed" : "1px solid var(--crm-border)",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
      }}
    >
      {showCheckout && (
        <>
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
          <h3 style={{ margin: "8px 0 4px", fontSize: "21px", fontWeight: 900, color: "#0f172a" }}>
            {highlightTrialPaywall
              ? "Ative seu plano definitivo — seus dados estão 100% salvos"
              : "Escolha seu Plano e Pague Online"}
          </h3>
          <p style={{ margin: 0, fontSize: "13.5px", color: "#1e293b", fontWeight: 500 }}>
            Pague com PIX (liberação na hora), Cartão de Crédito ou Boleto. Sem taxa de implantação — você paga somente o valor do plano escolhido.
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
                {plan.id === "crm-test-5" && (
                  <span
                    style={{
                      fontSize: "10.5px",
                      fontWeight: 800,
                      padding: "2px 8px",
                      borderRadius: "999px",
                      background: "#fef3c7",
                      color: "#b45309",
                      border: "1px solid #fcd34d",
                    }}
                  >
                    TESTE REAL R$ 5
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
                  <span style={{ fontSize: "13px", color: "#1e293b", fontWeight: 600 }}>
                    {plan.id === "crm-test-5" ? "/único" : "/mês"}
                  </span>
                </div>
                {plan.id === "crm-test-5" ? (
                  <span style={{ fontSize: "11.5px", color: "#b45309", fontWeight: 700, display: "block" }}>
                    Pagamento único de teste (sem cobrança recorrente)
                  </span>
                ) : billingCycle === "annual" ? (
                  <span style={{ fontSize: "11.5px", color: "#5b21b6", fontWeight: 700, display: "block" }}>
                    Cobrança anual: R$ {q.recurringAmountFormatted} (economia de 20%)
                  </span>
                ) : null}
              </div>

              <div style={{ fontSize: "13px", color: "#0f172a", fontWeight: 600, display: "flex", flexDirection: "column", gap: "4px" }}>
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
          ref={checkoutBoxRef}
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
            {activeCheckout.billingType === "PIX" && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  width: "fit-content",
                  padding: "5px 12px",
                  borderRadius: "999px",
                  fontSize: "12.5px",
                  fontWeight: 800,
                  fontVariantNumeric: "tabular-nums",
                  background: pixSecondsLeft <= 0 ? "#ffe4e6" : pixSecondsLeft <= 60 ? "#fef3c7" : "#ede9fe",
                  color: pixSecondsLeft <= 0 ? "#be123c" : pixSecondsLeft <= 60 ? "#b45309" : "#6d28d9",
                  border: `1px solid ${pixSecondsLeft <= 0 ? "#fda4af" : pixSecondsLeft <= 60 ? "#fcd34d" : "#c4b5fd"}`,
                }}
              >
                <Clock size={14} />
                {pixSecondsLeft > 0
                  ? `QR Code PIX expira em ${String(Math.floor(pixSecondsLeft / 60)).padStart(2, "0")}:${String(pixSecondsLeft % 60).padStart(2, "0")}`
                  : "Tempo limite de 5 minutos encerrado — gere um novo QR Code"}
              </span>
            )}
            <h4 style={{ margin: 0, fontSize: "24px", fontWeight: 900, color: "#0f172a" }}>
              Total hoje: R$ {activeCheckout.value.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </h4>
            <p style={{ margin: 0, fontSize: "13px", color: "#475569", lineHeight: 1.5 }}>
              {activeCheckout.billingType === "PIX"
                ? pixSecondsLeft > 0
                  ? "Escaneie o QR Code ou copie o código PIX em até 5 minutos. Assim que o pagamento for confirmado, seu plano será liberado automaticamente em segundos!"
                  : "Por segurança, este QR Code PIX expirou após 5 minutos e foi removido sem gerar pendência. Clique abaixo para gerar um novo QR Code atualizado."
                : "Finalize seu pagamento com segurança no ambiente oficial do Asaas. Assim que confirmado, seu plano será liberado automaticamente."}
            </p>

            {activeCheckout.pixPayload && pixSecondsLeft > 0 && (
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

            {activeCheckout.billingType === "PIX" && !activeCheckout.pixPayload && !activeCheckout.pixEncodedImage && pixSecondsLeft > 0 && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "#fffbeb",
                  border: "1px solid #fcd34d",
                  color: "#92400e",
                  fontSize: "12.5px",
                  fontWeight: 600,
                }}
              >
                A cobrança PIX foi gerada no Asaas, mas a imagem do QR Code não retornou instantaneamente
                {pixQrWarning ? ` (${pixQrWarning})` : ""}. Clique em{" "}
                <strong>Abrir Fatura Oficial Asaas</strong> abaixo para visualizar e pagar o PIX com segurança.
              </div>
            )}

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "6px" }}>
              {activeCheckout.billingType === "PIX" && pixSecondsLeft <= 0 ? (
                <>
                  <button
                    type="button"
                    disabled={regeneratingPix}
                    onClick={() => void handleRegeneratePixQrCode()}
                    style={{
                      padding: "10px 16px",
                      borderRadius: "10px",
                      border: "none",
                      background: "linear-gradient(135deg, #7c3aed, #ec4899)",
                      color: "#fff",
                      fontWeight: 800,
                      fontSize: "13px",
                      cursor: regeneratingPix ? "wait" : "pointer",
                      opacity: regeneratingPix ? 0.75 : 1,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <RefreshCw size={15} /> {regeneratingPix ? "Gerando novo QR Code..." : "Gerar Novo QR Code PIX"}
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
                </>
              ) : (
                <>
                  {activeCheckout.invoiceUrl && (
                    <a
                      href={activeCheckout.invoiceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        padding: "10px 16px",
                        borderRadius: "10px",
                        background:
                          activeCheckout.billingType === "CREDIT_CARD"
                            ? "linear-gradient(135deg, #7c3aed, #ec4899)"
                            : "#0f172a",
                        color: "#fff",
                        textDecoration: "none",
                        fontWeight: 800,
                        fontSize: "13px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <ExternalLink size={15} />{" "}
                      {activeCheckout.billingType === "CREDIT_CARD"
                        ? "Pagar com Cartão no Ambiente Seguro Asaas"
                        : "Abrir Fatura Oficial Asaas"}
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={checkingPayment || regeneratingPix}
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
                  {activeCheckout.billingType === "PIX" && (
                    <button
                      type="button"
                      disabled={regeneratingPix || checkingPayment}
                      onClick={() => void handleRegeneratePixQrCode()}
                      title="Cancela o QR Code atual, gera um novo PIX e reinicia a contagem de 5 minutos"
                      style={{
                        padding: "9px 14px",
                        borderRadius: "10px",
                        border: "1px solid #c4b5fd",
                        background: "#f5f3ff",
                        color: "#5b21b6",
                        fontWeight: 700,
                        fontSize: "13px",
                        cursor: regeneratingPix ? "wait" : "pointer",
                        opacity: regeneratingPix ? 0.75 : 1,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <QrCode size={14} /> {regeneratingPix ? "Atualizando QR Code..." : "Atualizar QR Code"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={regeneratingPix}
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
                </>
              )}
            </div>
          </div>

          {activeCheckout.pixEncodedImage && pixSecondsLeft > 0 && (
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
            <div style={{ fontSize: "13.5px", color: "#0f172a", display: "flex", flexDirection: "column", gap: "3px" }}>
              <div>
                <strong>
                  Plano {breakdown.planName}{" "}
                  {selectedPlan.id === "crm-test-5"
                    ? "(Teste Único)"
                    : `(${billingCycle === "annual" ? "Anual -20%" : "Mensal"})`}
                  :
                </strong>{" "}
                R$ {breakdown.recurringAmountFormatted}
              </div>
              <div style={{ fontSize: "12.5px", color: "#1e293b", fontWeight: 500 }}>
                {selectedPlan.id === "crm-test-5" ? (
                  <>
                    Cobrança única de teste no Asaas · <strong>Sem assinatura recorrente</strong> nos próximos meses
                  </>
                ) : (
                  <>
                    Sem taxa de implantação · Próximas cobranças ({billingCycle === "annual" ? "anuais" : "mensais"}):{" "}
                    <strong>R$ {breakdown.recurringAmountFormatted}</strong>
                  </>
                )}
              </div>
            </div>

            <div style={{ textAlign: "right" }}>
              <span style={{ fontSize: "12px", color: "#1e293b", fontWeight: 700, display: "block" }}>Total a pagar hoje</span>
              <strong style={{ fontSize: "24px", fontWeight: 900, color: "#5b21b6" }}>
                R$ {breakdown.totalDueTodayFormatted}
              </strong>
            </div>
          </div>

          {/* Aviso de Privacidade, Proteção de Dados e Termos Obrigatórios */}
          <div
            style={{
              background: "#f5f3ff",
              border: "1px solid #ddd6fe",
              borderRadius: "12px",
              padding: "14px 16px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "12.5px", color: "#334155", lineHeight: 1.5 }}>
              <LockKeyhole size={18} color="#6d28d9" style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <strong style={{ color: "#0f172a", display: "block", marginBottom: "2px" }}>
                  Privacidade &amp; Segurança dos Seus Dados (LGPD / PCI-DSS)
                </strong>
                A <strong>NovaesWeb nunca salva e ninguém consegue ver</strong> número do seu cartão de crédito, CVV ou senhas bancárias. Os dados informados acima (CPF/CNPJ, Nome e E-mail) são utilizados <strong>exclusivamente para emissão da cobrança e recibo oficial</strong> junto à instituição de pagamento regulamentada (Asaas). O QR Code PIX possui validade de segurança de <strong>5 minutos</strong>.
              </div>
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "10px",
                fontSize: "12.5px",
                color: "#0f172a",
                fontWeight: 600,
                cursor: "pointer",
                paddingTop: "6px",
                borderTop: "1px solid #e9d5ff",
              }}
            >
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                required
                style={{ width: "16px", height: "16px", marginTop: "2px", accentColor: "#7c3aed", flexShrink: 0 }}
              />
              <span>
                Li e aceito os{" "}
                <a href="/termos" target="_blank" rel="noopener noreferrer" style={{ color: "#5b21b6", fontWeight: 800, textDecoration: "underline" }}>
                  Termos de Uso
                </a>
                , a{" "}
                <a href="/privacidade" target="_blank" rel="noopener noreferrer" style={{ color: "#5b21b6", fontWeight: 800, textDecoration: "underline" }}>
                  Política de Privacidade (LGPD)
                </a>{" "}
                e as{" "}
                <a href="/cobranca" target="_blank" rel="noopener noreferrer" style={{ color: "#5b21b6", fontWeight: 800, textDecoration: "underline" }}>
                  Regras de Cobrança e Cancelamento
                </a>{" "}
                do Novaes CRM IA (obrigatório).{" "}
                <button
                  type="button"
                  onClick={() => setTermsModalOpen(true)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    color: "#6d28d9",
                    fontWeight: 700,
                    textDecoration: "underline",
                    cursor: "pointer",
                    fontSize: "12px",
                  }}
                >
                  (Ver resumo rápido)
                </button>
              </span>
            </label>

            <label
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "10px",
                fontSize: "12px",
                color: "#1e293b",
                fontWeight: 500,
                cursor: "pointer",
                paddingTop: "4px",
              }}
            >
              <input
                type="checkbox"
                checked={marketingConsent}
                onChange={(e) => setMarketingConsent(e.target.checked)}
                style={{ width: "15px", height: "15px", marginTop: "2px", accentColor: "#7c3aed", flexShrink: 0 }}
              />
              <span>
                Quero receber novidades, atualizações de recursos e ofertas da NovaesWeb no WhatsApp ou e-mail{" "}
                <strong>(opcional — você pode cancelar quando quiser)</strong>.
              </span>
            </label>
          </div>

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
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "10px",
                fontWeight: 700,
                fontSize: "13.5px",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <AlertCircle size={18} />
                <span>{error}</span>
              </span>
              {sessionExpired && (
                <a
                  href="/entrar"
                  style={{
                    padding: "7px 14px",
                    borderRadius: "9px",
                    background: "#be123c",
                    color: "#ffffff",
                    textDecoration: "none",
                    fontWeight: 800,
                    fontSize: "12.5px",
                  }}
                >
                  Entrar novamente
                </a>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !payload.asaasConfigured || !termsAccepted}
            style={{
              padding: "13px 20px",
              borderRadius: "12px",
              border: "none",
              background: payload.asaasConfigured && termsAccepted
                ? "linear-gradient(135deg, #7c3aed, #ec4899)"
                : "#94a3b8",
              color: "#ffffff",
              fontWeight: 800,
              fontSize: "14.5px",
              cursor: submitting || !payload.asaasConfigured || !termsAccepted ? "not-allowed" : "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              boxShadow: payload.asaasConfigured && termsAccepted ? "0 6px 20px rgba(124, 58, 237, 0.28)" : "none",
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
        </>
      )}

      {mode === "checkout" && onOpenFinanceTab && (payload.billing.invoices.length > 0 || payload.billing.asaasSubscriptionId) && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", paddingTop: "6px", borderTop: "1px solid #e2e8f0" }}>
          <span style={{ fontSize: "12.5px", color: "#334155", fontWeight: 500 }}>
            Faturas, recibos online, assinatura recorrente e histórico de recargas estão organizados em <strong>Financeiro &amp; Faturas</strong>.
          </span>
          <button
            type="button"
            onClick={onOpenFinanceTab}
            style={{
              padding: "7px 14px",
              borderRadius: "9px",
              border: "1px solid #c4b5fd",
              background: "#f5f3ff",
              color: "#5b21b6",
              fontWeight: 700,
              fontSize: "12.5px",
              cursor: "pointer",
            }}
          >
            Abrir Financeiro &amp; Faturas →
          </button>
        </div>
      )}

      {showHistory && (
        <>
          {mode === "history" && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
                  Cobranças, Recibos Online &amp; Assinatura (Asaas)
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#334155" }}>
                  Acompanhe suas faturas online, comprovantes oficiais e gerencie a renovação automática.
                </p>
              </div>
            </div>
          )}

          {mode === "history" && successMsg && (
            <div
              role="status"
              style={{
                padding: "12px 16px",
                borderRadius: "12px",
                background: "#ecfdf5",
                border: "1px solid #6ee7b7",
                color: "#065f46",
                fontWeight: 700,
                fontSize: "13.5px",
              }}
            >
              {successMsg}
            </div>
          )}

          {mode === "history" && error && (
            <div
              role="alert"
              style={{
                padding: "12px 16px",
                borderRadius: "12px",
                background: "#fff1f2",
                border: "1px solid #fecdd3",
                color: "#be123c",
                fontWeight: 600,
                fontSize: "13.5px",
              }}
            >
              {error}
            </div>
          )}

          {mode === "history" && !payload.billing.asaasSubscriptionId && payload.billing.invoices.length === 0 && (
            <p style={{ margin: 0, fontSize: "13px", color: "#475569" }}>
              Nenhuma cobrança online gerada ainda. Quando você contratar ou renovar seu plano na aba <strong>Meu Plano &amp; Recargas</strong>, seus recibos e assinatura aparecerão aqui.
            </p>
          )}

      {/* Status da Assinatura Recorrente Asaas + Cancelamento Self-Service */}
      {payload.billing.asaasSubscriptionId && (
        <div
          style={{
            padding: "14px 16px",
            borderRadius: "12px",
            background: payload.billing.subscriptionStatus === "CANCELED" ? "#f8fafc" : "#ecfdf5",
            border: `1px solid ${payload.billing.subscriptionStatus === "CANCELED" ? "#cbd5e1" : "#a7f3d0"}`,
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ fontSize: "13px", color: "#0f172a" }}>
              <strong>
                {payload.billing.subscriptionStatus === "CANCELED"
                  ? "⏸️ Renovação Automática Cancelada"
                  : "✅ Assinatura Recorrente Asaas Ativa"}
              </strong>
              <span style={{ display: "block", fontSize: "12px", color: "#475569", marginTop: "2px" }}>
                {payload.billing.subscriptionStatus === "CANCELED"
                  ? `Nenhuma nova cobrança automática será gerada. Acesso preservado até ${payload.currentPlan.dueDate || "o fim do ciclo"}.`
                  : `Próxima renovação automática em ${payload.currentPlan.dueDate || "30 dias"} (somente mensalidade do plano, sem taxa de implantação).`}
              </span>
            </div>
            {payload.billing.subscriptionStatus !== "CANCELED" && (
              <button
                type="button"
                onClick={() => setCancelSubOpen((v) => !v)}
                style={{
                  padding: "7px 12px",
                  borderRadius: "9px",
                  border: "1px solid #fecdd3",
                  background: "#fff1f2",
                  color: "#be123c",
                  fontWeight: 700,
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                {cancelSubOpen ? "Fechar" : "Cancelar Renovação Automática"}
              </button>
            )}
          </div>

          {cancelSubOpen && (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", paddingTop: "8px", borderTop: "1px solid #d1fae5" }}>
              <input
                type="text"
                placeholder="Motivo opcional do cancelamento (ajuda a melhorarmos o CRM)"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                style={{
                  padding: "9px 12px",
                  borderRadius: "9px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  color: "#0f172a",
                  fontSize: "13px",
                }}
              />
              <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => setCancelSubOpen(false)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    color: "#334155",
                    fontWeight: 600,
                    fontSize: "12px",
                    cursor: "pointer",
                  }}
                >
                  Manter Assinatura
                </button>
                <button
                  type="button"
                  disabled={cancelingSub}
                  onClick={() => void handleCancelRecurring()}
                  style={{
                    padding: "8px 14px",
                    borderRadius: "8px",
                    border: "none",
                    background: "#be123c",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: "12px",
                    cursor: cancelingSub ? "not-allowed" : "pointer",
                  }}
                >
                  {cancelingSub ? "Cancelando..." : "Confirmar Cancelamento"}
                </button>
              </div>
            </div>
          )}
        </div>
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
        </>
      )}
      {/* Modal de Termos de Uso, Privacidade (LGPD) e Segurança de Pagamento */}
      {termsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Termos de Uso e Política de Privacidade NovaesWeb"
          onClick={() => setTermsModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
            zIndex: 9999,
            display: "grid",
            placeItems: "center",
            padding: "16px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#ffffff",
              color: "#0f172a",
              borderRadius: "18px",
              maxWidth: "680px",
              width: "100%",
              maxHeight: "86vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.25)",
              overflow: "hidden",
            }}
          >
            <div style={{ padding: "18px 22px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: "17px", color: "#0f172a" }}>
                Termos de Uso, Privacidade (LGPD) &amp; Segurança de Pagamento
              </strong>
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
              >
                <X size={20} />
              </button>
            </div>
            <div style={{ padding: "20px 22px", overflowY: "auto", fontSize: "13.5px", color: "#334155", lineHeight: 1.65, display: "flex", flexDirection: "column", gap: "12px" }}>
              <p style={{ margin: 0 }}>
                <strong>1. Segurança Absoluta de Dados Financeiros e Cartão:</strong> A NovaesWeb <strong>não coleta, não armazena e não tem acesso</strong> aos dados do seu cartão de crédito (número, validade ou CVV) nem a senhas bancárias. Todo pagamento (PIX, Cartão de Crédito ou Boleto) é processado diretamente em ambiente criptografado da instituição de pagamento regulamentada <strong>Asaas</strong> (padrão internacional PCI-DSS). Nenhum administrador consegue visualizar dados do seu cartão.
              </p>
              <p style={{ margin: 0 }}>
                <strong>2. Finalidade Exclusiva dos Dados (LGPD — Lei nº 13.709/2018):</strong> Os dados cadastrais solicitados no checkout (Nome/Razão Social, CPF/CNPJ e E-mail) são utilizados estritamente para identificação fiscal da cobrança, emissão de comprovante oficial e liberação automática do seu plano. Nunca vendemos, compartilhamos ou utilizamos seus dados para outros fins.
              </p>
              <p style={{ margin: 0 }}>
                <strong>3. Teste Grátis de 7 Dias:</strong> A avaliação gratuita dura 7 dias corridos (sem exigir cartão de crédito). Ao término do prazo ou da cota de demonstração, os envios automáticos da IA são pausados sem cobrança surpresa, mantendo 100% do seu histórico e configurações salvos até a contratação de um plano.
              </p>
              <p style={{ margin: 0 }}>
                <strong>4. Mensalidade Transparente e Recorrência:</strong> Não cobramos taxa de implantação. Você paga exclusivamente o valor do plano escolhido (Mensal ou Anual com 20% de desconto), com renovação transparente no ciclo selecionado.
              </p>
              <p style={{ margin: 0 }}>
                <strong>5. Validade do QR Code PIX:</strong> Por segurança, cada QR Code PIX gerado tem tempo limite de <strong>5 minutos</strong>. Caso expire antes do pagamento, o QR Code é descartado sem gerar pendência e basta gerar um novo QR Code atualizado.
              </p>
              <p style={{ margin: 0 }}>
                <strong>6. Isolamento Multi-Empresa e Cancelamento:</strong> Seus contatos, conversas e base de conhecimento ficam isolados exclusivamente na sua empresa. Você pode solicitar troca de plano, cancelamento sem fidelidade ou exercer o direito de arrependimento em até 7 dias (art. 49 do CDC) pelo suporte oficial da NovaesWeb.
              </p>
            </div>
            <div style={{ padding: "14px 22px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button
                type="button"
                onClick={() => {
                  setTermsAccepted(true);
                  setTermsModalOpen(false);
                }}
                style={{
                  padding: "10px 18px",
                  borderRadius: "10px",
                  border: "none",
                  background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
                  color: "#fff",
                  fontWeight: 800,
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                Li e Aceito os Termos
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
