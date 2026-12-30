"use client";
import {
  COMMERCIAL_PLANS,
  AI_INTELLIGENCE_TIERS,
  AI_INTELLIGENCE_TIER_LIST,
  resolvePlanAiTier,
  resolvePlanSetupFee,
  isPlanFairUseUnlimited,
  type AiIntelligenceTier
} from "@/lib/crm/commercial-catalog";
import { useEffect, useState, useCallback, useMemo, useDeferredValue, useRef } from "react";
import dynamic from "next/dynamic";
import { CrmToastStack, useCrmToast, CrmConfirmModal, type CrmConfirmState, CrmEmptyState, CrmSectionSkeleton } from "@/components/crm/CrmUiKit";
import type { SystemHealthPayload } from "@/app/api/crm/admin/health/route";

const ProvidersWorkspace = dynamic(() => import("@/components/crm/ProvidersWorkspace"), {
  loading: () => <CrmSectionSkeleton variant="cards" rows={3} />,
});
import { MasterAdminSkeleton, ClientWorkspaceSkeleton } from "@/components/crm/CrmSkeleton";
import {
  computeFinanceMetrics, resolvePeriod,
  type PeriodPreset, type FinanceSubscriptionStatus, type FinanceExpense
} from "@/lib/crm/finance-metrics";
import { type OperationalExpense } from "@/app/api/crm/admin/finance/route";
import { PlansSection } from "@/components/crm/admin/PlansSection";
import { ReceiptsAndPaymentsSection, downloadHtmlFile, openPrintableHtml } from "@/components/crm/admin/ReceiptsAndPaymentsSection";
import { UrlsDirectorySection } from "@/components/crm/admin/UrlsDirectorySection";
import { MarketingUpdatesSection } from "@/components/crm/admin/MarketingUpdatesSection";
import { SiteIntegrationsSection } from "@/components/crm/admin/SiteIntegrationsSection";
import { WhatsappBroadcastSection } from "@/components/crm/WhatsappBroadcastSection";
import {
  summarizeClientPayments,
  formatBrl,
  formatBrDate,
  buildReceiptHtml,
  buildStatementHtml,
  buildReceiptWhatsappText,
  buildChargeWhatsappText,
  buildStatementWhatsappText,
} from "@/lib/crm/receipt-generator";
import { QuotaExplainer } from "@/components/crm/QuotaExplainer";

const ClientWorkspace = dynamic(() => import("@/components/crm/ClientWorkspace"), {
  loading: () => <ClientWorkspaceSkeleton embedded />,
});

type CrmTab = "whatsapp" | "conhecimento" | "artigos" | "simulador" | "horarios" | "atendimentos" | "funil" | "disparos" | "equipe" | "relatorios" | "contatos" | "plano" | "financeiro" | "seguranca";
type MasterSection = "customers" | "clients" | "site_integrations" | "plans" | "kpis" | "receipts" | "providers" | "crm" | "disparos" | "novidades" | "recharges" | "security" | "urls" | "users";
const MASTER_SECTIONS: Record<MasterSection, { title: string; description: string }> = {
  clients: { title: "Empresas & Clientes", description: "Gerencie empresas/lojas, clientes responsáveis e logins de acesso em um só lugar." },
  site_integrations: { title: "Integração de Lojas", description: "Prompts prontos passo a passo para conectar novos sites ao WhatsApp e fila de aprovação automática de Empresas de Site." },
  customers: { title: "Empresas & Clientes", description: "Cadastre, edite e consulte os dados comerciais dos clientes responsáveis." },
  users: { title: "Empresas & Clientes", description: "Crie e gerencie logins de acesso, senhas e permissões vinculados às empresas." },
  plans: { title: "Planos & Níveis de IA", description: "Planos estruturais (Essencial, Profissional e Empresarial), níveis de inteligência da IA, mensalidade e recursos." },
  kpis: { title: "Faturamento & Métricas", description: "Acompanhe receitas, mensalidades, despesas e indicadores das empresas." },
  receipts: { title: "Comprovantes & Pagamentos", description: "Clique em qualquer cliente para ver o que já pagou, o que falta pagar, baixar comprovantes ou enviar direto no WhatsApp." },
  providers: { title: "Provedores de IA", description: "Defina os modelos principal e reserva das lojas e acesse o roteador OmniRoute." },
  recharges: { title: "Central de Recargas & Chave PIX", description: "Aprove manualmente as recargas de mensagens após conferir o comprovante PIX e configure a chave de pagamento." },
  security: { title: "Segurança & Recuperação de Senha", description: "Gerencie o WhatsApp de recuperação de senha do administrador Master e dos clientes." },
  urls: { title: "Central de Links & URLs", description: "Todos os URLs da plataforma para acessar a área do cliente, site público, links exclusivos de cada empresa e painéis." },
  disparos: { title: "Disparos no WhatsApp", description: "Envie mensagens personalizadas em lotes seguros pelo WhatsApp do Painel Master para seus clientes." },
  novidades: { title: "Novidades & Atualizações", description: "Envie comunicados de novos recursos e ofertas por E-mail (Resend com descadastro LGPD em 1 clique) e WhatsApp somente para quem autorizou." },
  crm: { title: "CRM NovaesWeb", description: "Atendimento, WhatsApp e inteligência artificial da própria NovaesWeb." },
};
import {
  Building2, Settings, Coins, RefreshCw, ShieldCheck,
  BrainCircuit, AlertCircle, PlusCircle, CheckCircle2, Ban, RotateCcw,
  Calendar, CreditCard, KeyRound, UserCheck, UserPlus, Trash2, Smartphone,
  Search, DollarSign, Users, AlertTriangle, ShieldAlert, LogOut, ChevronRight,
  Zap, Sparkles, Check, Copy, Edit3, Eye, History, Layers, Sliders, Info,
  CheckSquare, Square, Crown, Bot, BarChart3, MessageCircle, BookOpen, Mail, Lock, EyeOff, LogIn, X,
  PanelLeftClose, PanelLeftOpen, Radio, Megaphone, Download, Activity, Menu, FileText, Link2, Send
} from "lucide-react";

const brl = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function FinCard({ label, value, hint, color = "#0f172a", unavailable, icon, trend }: {
  label: string; value: string | number; hint?: string; color?: string; unavailable?: boolean; icon?: React.ReactNode; trend?: string;
}) {
  const safeColor = color === "#fff" || color === "white" || color === "#ffffff" ? "#0f172a" : color;
  return (
    <div className="nw-metric-card" style={{ opacity: unavailable ? 0.65 : 1 }}>
      {icon && <div className="nw-metric-card-icon">{icon}</div>}
      <div>
        <span style={{ fontSize: "11px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.6px", fontWeight: 700 }}>
          {label}
        </span>
        <strong style={{ display: "block", fontSize: "26px", color: unavailable ? "#94a3b8" : safeColor, marginTop: "6px", fontWeight: 800, letterSpacing: "-0.5px" }}>
          {value}
        </strong>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginTop: "2px" }}>
        {hint && <small style={{ color: "#64748b", fontSize: "11.5px", lineHeight: 1.35 }}>{hint}</small>}
        {trend && (
          <span style={{ fontSize: "10.5px", fontWeight: 800, padding: "2px 7px", borderRadius: "999px", background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0", whiteSpace: "nowrap" }}>
            {trend}
          </span>
        )}
      </div>
    </div>
  );
}

type MasterCustomerItem = {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  document: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  hasLogin: boolean;
  loginUserId: string | null;
  linkedStores: Array<{
    tenantId: string;
    tenantName: string;
    status: string;
    planName: string;
    hasLogin: boolean;
  }>;
};

type UserGranularPermissions = {
  canManageAi: boolean;
  canManageWhatsapp: boolean;
  canManageTeam: boolean;
  canViewReports: boolean;
  canManageBilling: boolean;
};

type ClientUser = {
  id: string;
  email: string;
  name: string;
  whatsapp: string;
  status: "waiting_store" | "linked" | "blocked";
  isBlocked: boolean;
  accessRole?: "owner" | "admin" | "agent" | "viewer";
  permissions?: UserGranularPermissions;
  customerId?: string | null;
  createdAt: string;
  linkedTenants: Array<{
    tenantId: string;
    tenantName: string;
    status: string;
    role: string;
    planName: string;
  }>;
};

type Client = {
  id: string;
  name: string;
  slug?: string;
  status: string;
  email: string;
  userId: string | null;
  customerId?: string | null;
  hasLogin?: boolean;
  ownerName?: string;
  businessDetails?: {
    customerId?: string;
    ownerName?: string;
    ownerEmail?: string;
    niche?: string;
    businessWhatsapp?: string;
    document?: string;
    agentName?: string;
    interestedPlan?: string;
    signupSource?: string;
    privateAccessSlug?: string;
  };
  privateAccessSlug?: string;
  termsAcceptance?: {
    accepted?: boolean;
    acceptedAt?: string | null;
    version?: string;
    marketingConsent?: boolean;
    marketingConsentAt?: string | null;
  } | null;
  storeInfo?: string;
  created_at: string;
  instanceName?: string | null;
  whatsappStatus?: string;
  connectedWhatsappCount?: number;
  maxWhatsappConnections?: number;
  whatsappSlots?: Array<{ slot: number; instanceName: string; status: string; phone?: string; unlocked: boolean; pausedByDowngrade?: boolean }>;
  operatorsCount?: number;
  maxOperators?: number;
  isMasterOwnTenant?: boolean;
  isSiteOnly?: boolean;
  accountType?: "standard" | "site_only";
  siteCode?: string | null;
  siteIntegrationId?: string | null;
  plan: {
    planId?: string;
    name: string;
    price: string;
    dueDate: string;
    status: "paid" | "pending";
    autoBlock: boolean;
    isOverdue: boolean;
    quotaLimit?: number;
    quotaUsed?: number;
    maxOperators?: number;
    maxWhatsappConnections?: number;
    customQuotaOverride?: number | null;
    exceptionReason?: string | null;
    adminSuspensionReason?: string | null;
    adminInternalNote?: string | null;
    isTrial?: boolean;
    trialDaysLeft?: number;
    trialStatus?: "active" | "expiring_soon" | "expired" | "quota_exhausted" | "converted" | string;
    trialStartedAt?: string;
    trialExpiresAt?: string;
    contractedPlan?: {
      quotaLimit: number;
      price: string;
      version: number;
      contractedAt?: string;
    } | null;
    pendingPlanUpdate?: {
      quotaLimit: number;
      effectiveAt: string;
      planVersion: number;
    } | null;
  };
  paymentHistory?: Array<{
    id?: string;
    asaasPaymentId?: string;
    planName?: string;
    billingCycle?: string;
    billingCycleKey?: string;
    method?: string;
    amount?: string | number;
    dueDate?: string;
    paidAt?: string;
    status?: string;
    receiptUrl?: string | null;
  }>;
  signupSource?: string;
  asaasBilling?: {
    asaasCustomerId?: string;
    asaasSubscriptionId?: string;
    subscriptionStatus?: string;
    setupFeePaid?: boolean;
    invoices?: Array<{
      paymentId: string;
      planId: string;
      planName: string;
      billingCycle: string;
      billingType: string;
      value: number;
      setupFeeIncluded?: boolean;
      status: string;
      dueDate: string;
      paidAt?: string | null;
      invoiceUrl?: string | null;
      bankSlipUrl?: string | null;
      transactionReceiptUrl?: string | null;
      createdAt: string;
    }>;
  } | null;
};

type UpgradeRequestItem = {
  id: string;
  tenantId: string;
  storeName: string;
  tenantSlug?: string;
  currentPlanId: string;
  currentPlanName: string;
  targetPlanId: string;
  targetPlanName: string;
  reason?: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  resolvedAt?: string | null;
};

type FeatureId =
  | "ai_chat"
  | "human_handoff"
  | "simulator"
  | "business_hours_basic"
  | "quick_replies"
  | "basic_indicators"
  | "business_hours"
  | "commercial_tags"
  | "handoff_summary"
  | "sound_notifications"
  | "model_fallback"
  | "conversation_priority"
  | "satisfaction_survey"
  | "commercial_indicators"
  | "advanced_reports"
  | "satisfaction_analytics"
  | "operator_indicators"
  | "advanced_commercial_filters";

type PlanItem = {
  id: string;
  name: string;
  price: string;
  setupFee?: string;
  aiTier?: AiIntelligenceTier;
  fairUseUnlimited?: boolean;
  quotaLimit: number;
  description: string;
  features: string[];
  allowedFeatures?: FeatureId[];
  maxOperators?: number;
  maxWhatsAppConnections?: number;
  isPopular?: boolean;
  isActive?: boolean;
  isDraft?: boolean;
  hasDraft?: boolean;
  draftPlan?: Partial<Omit<PlanItem, "draftPlan">>;
  enrolledStores?: Array<{ id: string; name: string; customQuotaOverride?: number; exceptionReason?: string }>;
};

type AuditEntry = {
  id: string;
  timestamp: string;
  planId: string;
  planName: string;
  action: string;
  vigencia: string;
  actor: string;
  impactedCount: number;
  diffSummary?: string;
  changes?: Record<string, { from: unknown; to: unknown }>;
};

type PublishedPlan = Omit<PlanItem,"draftPlan"> & {
  featureBullets?: string[]; maxWhatsappConnections?: number;
  status?: "active" | "inactive"; draftPlan?: PublishedPlan;
};

function fromPublishedPlan(plan: PublishedPlan): PlanItem {
  const technicalIds = plan.allowedFeatures ?? plan.features.filter((id): id is FeatureId => TECHNICAL_FEATURES_LIST.some(feature => feature.id === id));
  return {
    ...plan,
    setupFee: resolvePlanSetupFee(plan),
    aiTier: resolvePlanAiTier(plan),
    fairUseUnlimited: isPlanFairUseUnlimited(plan),
    features: plan.featureBullets ?? plan.features.map(value => TECHNICAL_FEATURES_LIST.find(feature => feature.id === value)?.name ?? value),
    allowedFeatures: technicalIds,
    maxWhatsAppConnections: plan.maxWhatsappConnections ?? plan.maxWhatsAppConnections,
    isActive: plan.status ? plan.status === "active" : plan.isActive !== false,
    draftPlan: plan.draftPlan ? fromPublishedPlan(plan.draftPlan) : undefined
  };
}

function toPublishedPlan(plan: PlanItem) {
  return {
    id: plan.id, name: plan.name, price: plan.price,
    setupFee: typeof plan.setupFee === "string" ? plan.setupFee.trim() : resolvePlanSetupFee(plan),
    aiTier: plan.aiTier || resolvePlanAiTier(plan),
    fairUseUnlimited: typeof plan.fairUseUnlimited === "boolean" ? plan.fairUseUnlimited : isPlanFairUseUnlimited(plan),
    quotaLimit: plan.quotaLimit,
    description: plan.description, maxOperators: plan.maxOperators,
    maxWhatsappConnections: plan.maxWhatsAppConnections,
    features: [...new Set(["ai_chat","human_handoff",...(plan.allowedFeatures ?? [])])],
    featureBullets: plan.features, status: plan.isActive === false ? "inactive" : "active",
    isPopular: plan.isPopular
  };
}

const TECHNICAL_FEATURES_LIST: Array<{ id: FeatureId; name: string; category: string; description: string; isCore?: boolean }> = [
  { id: "ai_chat", isCore: true, name: "IA Personalizada 24h", category: "IA", description: "Respostas inteligentes automatizadas com IA no WhatsApp.", },
  { id: "human_handoff", isCore: true, name: "Atendimento Humano & Transferência", category: "Atendimento", description: "Operador humano assume o chat e pausa a IA naquela conversa.", },
  { id: "simulator", name: "Simulador da IA", category: "IA", description: "Ambiente para o lojista simular diálogos antes de ativar o WhatsApp.", },
  { id: "business_hours_basic", name: "Horários Básicos", category: "Gestão", description: "Configuração simples de abertura e fechamento.", },
  { id: "quick_replies", name: "Respostas Rápidas", category: "Atendimento", description: "Atalhos de mensagens prontas para agilizar o operador.", },
  { id: "basic_indicators", name: "Indicadores Básicos", category: "Gestão", description: "Visão essencial do volume de atendimentos e consumo.", },
  { id: "business_hours", name: "Horários Avançados e Intervalos", category: "Gestão", description: "Configuração por dia da semana, intervalos de almoço e mensagem fora do expediente." },
  { id: "commercial_tags", name: "Etiquetas Comerciais", category: "Atendimento", description: "Classificação por etapas: Novo Lead, Orçamento, Vendido, Perdido." },
  { id: "handoff_summary", name: "Resumos Inteligentes de Atendimento", category: "IA", description: "Síntese automática em 3 linhas gerada para o atendente humano." },
  { id: "sound_notifications", name: "Alertas Sonoros", category: "Atendimento", description: "Alerta em áudio quando cliente solicita atendente humano." },
  { id: "model_fallback", name: "Modelo Reserva de IA", category: "Segurança", description: "Rota reserva de IA quando configurada e disponível." },
  { id: "conversation_priority", name: "Prioridade dos Atendimentos", category: "Atendimento", description: "Classificação e ordenação de fila por urgência (Baixa, Normal, Alta, Urgente)." },
  { id: "satisfaction_survey", name: "Pesquisa de Satisfação", category: "Atendimento", description: "Coleta de nota 1 a 5 e comentário ao encerrar o atendimento." },
  { id: "commercial_indicators", name: "Indicadores Comerciais", category: "Gestão", description: "Métricas de funil comercial, etiquetas e conversão." },
  { id: "advanced_reports", name: "Relatórios Avançados", category: "Gestão", description: "Relatórios gerenciais detalhados de operação e tendências." },
  { id: "satisfaction_analytics", name: "Análise de Satisfação (CSAT)", category: "Gestão", description: "Distribuição de notas, média CSAT e comentários." },
  { id: "operator_indicators", name: "Indicadores por Atendente", category: "Gestão", description: "Produtividade individual e volume por operador da equipe." },
  { id: "advanced_commercial_filters", name: "Filtros e Análises Comerciais Avançadas", category: "Gestão", description: "Segmentação avançada por período, etiqueta, prioridade e atendente." }
];

const DEFAULT_PLANS: PlanItem[] = COMMERCIAL_PLANS.map(plan => fromPublishedPlan(plan));

export default function AdminCRM() {
  const [clients, setClients] = useState<Client[]>([]);
  const [upgradeRequests, setUpgradeRequests] = useState<UpgradeRequestItem[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("crm_master_sidebar_collapsed");
      if (saved === "true") setSidebarCollapsed(true);
    } catch {}
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem("crm_master_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  // Recharges & PIX Configuration states
  type AdminRecharge = {
    id: string;
    tenantId: string;
    tenantName: string;
    tenantEmail: string;
    packagesCount: number;
    messagesAdded: number;
    pricePaid: number;
    purchasedAt: string;
    status: "paid" | "pending" | "rejected";
    paymentMethod?: string;
    txId?: string;
    approvedAt?: string;
    approvedBy?: string;
    rejectionReason?: string;
    clientNotes?: string;
  };

  type PixConfig = {
    keyType: "cnpj" | "email" | "phone" | "random";
    pixKey: string;
    beneficiaryName: string;
    bankName?: string;
    city?: string;
    instructions?: string;
    updatedAt?: string;
  };

  const [adminRecharges, setAdminRecharges] = useState<AdminRecharge[]>([]);
  const [pixConfig, setPixConfig] = useState<PixConfig>({
    keyType: "cnpj",
    pixKey: "58.742.894/0001-40",
    beneficiaryName: "NovaesWeb Soluções Digitais",
    bankName: "Banco Inter / NuBank",
    city: "São Paulo - SP",
    instructions: "Após transferir o PIX, confirme sua recarga nesta tela para aprovação imediata pelo administrador Master."
  });
  const [rechargesLoading, setRechargesLoading] = useState(false);
  const [pixModalOpen, setPixModalOpen] = useState(false);
  const [savingPix, setSavingPix] = useState(false);
  const [rechargeFilter, setRechargeFilter] = useState<"all" | "pending" | "paid" | "rejected">("all");
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
  const [targetRechargeForReject, setTargetRechargeForReject] = useState<AdminRecharge | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState("");
  const [approvingRechargeId, setApprovingRechargeId] = useState<string | null>(null);
  const [rejectingRecharge, setRejectingRecharge] = useState(false);

  const fetchRecharges = useCallback(async () => {
    try {
      setRechargesLoading(true);
      const res = await fetch("/api/crm/admin/recharges");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.recharges)) setAdminRecharges(data.recharges);
        if (data.pixConfig) setPixConfig(data.pixConfig);
      }
    } catch {} finally {
      setRechargesLoading(false);
    }
  }, []);

  const handleApproveRecharge = async (tenantId: string, rechargeId: string) => {
    setApprovingRechargeId(rechargeId);
    try {
      const res = await fetch("/api/crm/admin/recharges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve_recharge", tenantId, rechargeId })
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(data.message || "Recarga aprovada com sucesso! Créditos liberados.");
        await fetchRecharges();
        await fetchClients();
      } else {
        setError(data.message || "Erro ao aprovar recarga.");
      }
    } catch {
      setError("Falha de comunicação ao aprovar recarga.");
    } finally {
      setApprovingRechargeId(null);
    }
  };

  const handleRejectRecharge = async () => {
    if (!targetRechargeForReject || rejectingRecharge) return;
    setRejectingRecharge(true);
    try {
      const res = await fetch("/api/crm/admin/recharges", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reject_recharge",
          tenantId: targetRechargeForReject.tenantId,
          rechargeId: targetRechargeForReject.id,
          reason: rejectionReasonInput
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setNotice(data.message || "Solicitação de recarga recusada.");
        setRejectionModalOpen(false);
        setTargetRechargeForReject(null);
        setRejectionReasonInput("");
        await fetchRecharges();
      } else {
        setError(data.message || "Erro ao recusar recarga.");
      }
    } catch {
      setError("Falha de comunicação ao recusar recarga.");
    } finally {
      setRejectingRecharge(false);
    }
  };

  const handleSavePixConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPix(true);
    try {
      const res = await fetch("/api/crm/admin/recharges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_pix_config", pixConfig })
      });
      const data = await res.json();
      if (res.ok) {
        setNotice("Chave PIX atualizada com sucesso!");
        setPixModalOpen(false);
        if (data.pixConfig) setPixConfig(data.pixConfig);
      } else {
        setError(data.message || "Erro ao atualizar chave PIX.");
      }
    } catch {
      setError("Falha de comunicação ao salvar chave PIX.");
    } finally {
      setSavingPix(false);
    }
  };

  // Security & WhatsApp Recovery State
  const [masterRecoveryPhone, setMasterRecoveryPhone] = useState("");
  const [masterRecoveryMasked, setMasterRecoveryMasked] = useState("");
  const [masterRecoveryVerified, setMasterRecoveryVerified] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [newMasterPhoneInput, setNewMasterPhoneInput] = useState("");
  const [masterChallengeId, setMasterChallengeId] = useState("");
  const [masterVerificationCode, setMasterVerificationCode] = useState("");
  const [masterSecurityStep, setMasterSecurityStep] = useState<1 | 2>(1);
  const [masterSecurityLoading, setMasterSecurityLoading] = useState(false);
  const [masterSecurityMsg, setMasterSecurityMsg] = useState("");
  const [masterSecurityErr, setMasterSecurityErr] = useState("");
  const [masterResendCooldown, setMasterResendCooldown] = useState(0);

  // Client Recovery WhatsApp Management (Master edits/tests any client's recovery WhatsApp)
  type ClientRecoveryItem = {
    userId: string;
    email: string;
    name: string;
    stores: string[];
    phone: string;
    maskedPhone: string;
    verified: boolean;
    updatedAt: string | null;
  };
  const [clientRecoveryList, setClientRecoveryList] = useState<ClientRecoveryItem[]>([]);
  const [loadingClientRecovery, setLoadingClientRecovery] = useState(false);
  const [clientRecoverySearch, setClientRecoverySearch] = useState("");
  const [editingClientRecoveryId, setEditingClientRecoveryId] = useState<string | null>(null);
  const [editingClientRecoveryPhone, setEditingClientRecoveryPhone] = useState("");
  const [savingClientRecoveryId, setSavingClientRecoveryId] = useState<string | null>(null);
  const [testingClientRecoveryId, setTestingClientRecoveryId] = useState<string | null>(null);

  useEffect(() => {
    if (masterResendCooldown <= 0) return;
    const t = setTimeout(() => setMasterResendCooldown(c => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [masterResendCooldown]);

  const fetchClientRecoveryList = useCallback(async () => {
    setLoadingClientRecovery(true);
    try {
      const res = await fetch("/api/crm/admin/security/client-recovery", { credentials: "same-origin", cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.clients)) setClientRecoveryList(data.clients);
      }
    } catch {}
    finally {
      setLoadingClientRecovery(false);
    }
  }, []);

  const handleSaveClientRecoveryPhone = async (userId: string) => {
    setSavingClientRecoveryId(userId);
    setMasterSecurityErr("");
    setMasterSecurityMsg("");
    try {
      const res = await fetch("/api/crm/admin/security/client-recovery", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, phone: editingClientRecoveryPhone.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao salvar número.");
      setClientRecoveryList(prev =>
        prev.map(item =>
          item.userId === userId
            ? { ...item, phone: data.phone, maskedPhone: data.maskedPhone, verified: data.verified }
            : item
        )
      );
      setEditingClientRecoveryId(null);
      setEditingClientRecoveryPhone("");
      setMasterSecurityMsg(data.message || "WhatsApp de recuperação do cliente atualizado com sucesso!");
    } catch (err) {
      setMasterSecurityErr(err instanceof Error ? err.message : "Erro ao salvar número do cliente.");
    } finally {
      setSavingClientRecoveryId(null);
    }
  };

  const handleTestClientRecoveryByMaster = async (item: ClientRecoveryItem) => {
    setTestingClientRecoveryId(item.userId);
    setMasterSecurityErr("");
    setMasterSecurityMsg("");
    try {
      const res = await fetch("/api/crm/admin/security/client-recovery", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: item.userId, email: item.email, phone: item.phone })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao enviar código de teste.");
      setMasterSecurityMsg(`✅ ${data.message || `Código de teste enviado para ${item.maskedPhone}!`}`);
    } catch (err) {
      setMasterSecurityErr(err instanceof Error ? err.message : "Erro ao testar envio de código.");
    } finally {
      setTestingClientRecoveryId(null);
    }
  };

  const fetchMasterRecoverySettings = useCallback(async () => {
    try {
      const res = await fetch("/api/crm/admin/security/recovery-phone", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        setMasterRecoveryPhone(data.phone || "");
        setMasterRecoveryMasked(data.maskedPhone || "");
        setMasterRecoveryVerified(data.verified === true);
      }
    } catch {}
  }, []);

  const handleRequestMasterPhoneChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (masterSecurityLoading) return;
    setMasterSecurityLoading(true);
    setMasterSecurityErr("");
    setMasterSecurityMsg("");
    try {
      const res = await fetch("/api/crm/admin/security/recovery-phone", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPhone: newMasterPhoneInput.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao enviar código.");
      setMasterChallengeId(data.challengeId);
      setMasterSecurityStep(2);
      setMasterResendCooldown(30);
      setMasterSecurityMsg(data.message || "Código enviado para o novo WhatsApp.");
    } catch (err) {
      setMasterSecurityErr(err instanceof Error ? err.message : "Erro ao solicitar código.");
    } finally {
      setMasterSecurityLoading(false);
    }
  };

  const handleResendMasterPhoneCode = async () => {
    if (masterSecurityLoading || masterResendCooldown > 0 || !newMasterPhoneInput.trim()) return;
    setMasterSecurityLoading(true);
    setMasterSecurityErr("");
    setMasterSecurityMsg("");
    try {
      const res = await fetch("/api/crm/admin/security/recovery-phone", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPhone: newMasterPhoneInput.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao reenviar código.");
      setMasterChallengeId(data.challengeId);
      setMasterResendCooldown(30);
      setMasterSecurityMsg(data.message || "Novo código enviado para o seu WhatsApp!");
    } catch (err) {
      setMasterSecurityErr(err instanceof Error ? err.message : "Erro ao reenviar código.");
    } finally {
      setMasterSecurityLoading(false);
    }
  };

  const handleConfirmMasterPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (masterSecurityLoading) return;
    setMasterSecurityLoading(true);
    setMasterSecurityErr("");
    setMasterSecurityMsg("");
    try {
      const res = await fetch("/api/crm/admin/security/verify-phone", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: masterChallengeId, code: masterVerificationCode.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Código incorreto.");
      setMasterRecoveryPhone(data.phone);
      setMasterRecoveryMasked(data.maskedPhone);
      setMasterRecoveryVerified(true);
      setMasterSecurityMsg(data.message || "WhatsApp verificado com sucesso!");
      setTimeout(() => {
        setSecurityModalOpen(false);
        setMasterSecurityStep(1);
        setMasterVerificationCode("");
        setNewMasterPhoneInput("");
      }, 1500);
    } catch (err) {
      setMasterSecurityErr(err instanceof Error ? err.message : "Erro ao validar código.");
    } finally {
      setMasterSecurityLoading(false);
    }
  };

  const handleTestMasterRecoveryOtp = async () => {
    setMasterSecurityLoading(true);
    setMasterSecurityErr("");
    setMasterSecurityMsg("");
    try {
      const res = await fetch("/api/crm/auth/whatsapp-recover/request", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "master" })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao enviar teste.");
      setMasterSecurityMsg(`✅ Código de teste disparado com sucesso para ${data.maskedPhone}!`);
    } catch (err) {
      setMasterSecurityErr(err instanceof Error ? err.message : "Erro ao disparar teste.");
    } finally {
      setMasterSecurityLoading(false);
    }
  };

  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [clientCountsMap, setClientCountsMap] = useState<Record<string, number>>({});
  const [enrolledStoresMap, setEnrolledStoresMap] = useState<Record<string, Array<{ id: string; name: string; customQuotaOverride?: number; exceptionReason?: string }>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { toasts, pushToast, dismissToast } = useCrmToast();
  const [confirmModal, setConfirmModal] = useState<CrmConfirmState | null>(null);
  const [systemHealth, setSystemHealth] = useState<SystemHealthPayload | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [runningTrialReminders, setRunningTrialReminders] = useState(false);
  const [sendingWhatsappKey, setSendingWhatsappKey] = useState<string | null>(null);
  const lastQualityFetchRef = useRef<number>(0);

  const handleSendFinanceWhatsappDirect = useCallback(
    async (params: { client: Client; message: string; label: string }) => {
      const phone = (params.client.businessDetails?.businessWhatsapp || "").replace(/\D/g, "");
      setSendingWhatsappKey(params.label);
      setError("");
      setNotice("");
      try {
        const res = await fetch("/api/crm/admin/finance/send-whatsapp", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId: params.client.id,
            phone,
            message: params.message,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data.fallbackWaUrl) {
            window.open(String(data.fallbackWaUrl), "_blank", "noopener,noreferrer");
            setNotice(`WhatsApp Web aberto para enviar para ${params.client.name} (envio automático indisponível no momento).`);
            return;
          }
          throw new Error(data.message || data.error || "Não foi possível enviar no WhatsApp.");
        }
        setNotice(`✅ Enviado diretamente no WhatsApp de ${params.client.name}!`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao enviar mensagem no WhatsApp.");
      } finally {
        setSendingWhatsappKey(null);
      }
    },
    []
  );

  const handleRunTrialReminders = async () => {
    setRunningTrialReminders(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/crm/admin/trial-reminders", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao executar lembretes de teste.");
      setNotice(
        `Lembretes verificados (${data.checked ?? 0} empresas em teste): ${data.day5Sent ?? 0} aviso(s) de Dia 5 e ${data.expiredSent ?? 0} aviso(s) de Teste Encerrado enviados.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao disparar lembretes de teste.");
    } finally {
      setRunningTrialReminders(false);
    }
  };

  // Sync notice & error changes to floating Toast feedback
  useEffect(() => {
    if (notice) pushToast("success", "Ação concluída", notice);
  }, [notice, pushToast]);

  useEffect(() => {
    if (error) pushToast("error", "Atenção", error, 6000);
  }, [error, pushToast]);

  const fetchSystemHealth = useCallback(async () => {
    setLoadingHealth(true);
    try {
      const res = await fetch("/api/crm/admin/health", { credentials: "same-origin", cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as SystemHealthPayload;
        setSystemHealth(data);
      }
    } catch {
      // keep previous health snapshot silently
    } finally {
      setLoadingHealth(false);
    }
  }, []);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [filterStatus, setFilterStatus] = useState<
    "all" | "site_signup" | "site_only" | "trial_active" | "trial_expired" | "paid_clients" | "active" | "overdue" | "suspended"
  >("all");
  const [filterPlan, setFilterPlan] = useState<string>("all");
  const [currentNav, setCurrentNav] = useState<MasterSection>("clients");
  const [crmActiveTab, setCrmActiveTab] = useState<CrmTab>("atendimentos");

  const navigateCrm = useCallback((tab: CrmTab) => {
    setCurrentNav("crm");
    setCrmActiveTab(tab);
    setMobileMenuOpen(false);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("crm_master_last_section", "crm");
        sessionStorage.setItem("crm_master_last_crm_tab", tab);
      } catch {}
      const url = new URL(window.location.href);
      url.searchParams.set("section", "crm");
      url.searchParams.set("tab", tab);
      window.history.pushState(null, "", url.toString());
    }
  }, []);

  const VALID_CRM_TABS = useMemo<Set<string>>(
    () => new Set(["atendimentos", "whatsapp", "conhecimento", "artigos", "contatos", "horarios", "equipe", "relatorios", "simulador"]),
    []
  );

  useEffect(() => {
    const syncSection = () => {
      const params = new URLSearchParams(window.location.search);
      let section = params.get("section");
      let tab = params.get("tab");
      if (!section) {
        try {
          section = sessionStorage.getItem("crm_master_last_section");
        } catch {}
      }
      if (!tab) {
        try {
          tab = sessionStorage.getItem("crm_master_last_crm_tab");
        } catch {}
      }
      const resolvedSection: MasterSection =
        section && Object.hasOwn(MASTER_SECTIONS, section) ? (section as MasterSection) : "clients";
      setCurrentNav(resolvedSection);
      if (tab && VALID_CRM_TABS.has(tab)) {
        setCrmActiveTab(tab as CrmTab);
      }
    };
    syncSection();
    window.addEventListener("popstate", syncSection);
    return () => window.removeEventListener("popstate", syncSection);
  }, [VALID_CRM_TABS]);

  function navigateSection(section: MasterSection) {
    setCurrentNav(section);
    setMobileMenuOpen(false);
    if (section === "security") {
      void fetchMasterRecoverySettings();
      void fetchClientRecoveryList();
    } else if (section === "kpis" || section === "receipts") {
      void fetchFinanceSettings();
    }
    try {
      sessionStorage.setItem("crm_master_last_section", section);
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.set("section", section);
    if (section !== "crm") url.searchParams.delete("tab");
    window.history.pushState(null, "", url);
  }

  // Master Authentication (secure session cookie)
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [inputKey, setInputKey] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);

  // Create client form state (initialized with official CRM Premium values)
  const [storeName, setStoreName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [planName, setPlanName] = useState("Essencial");
  const [planPrice, setPlanPrice] = useState("79,80");
  const [quotaLimit, setQuotaLimit] = useState(300);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "pending">("paid");
  const [autoBlock, setAutoBlock] = useState(true);
  const [creating, setCreating] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  // Etapa 1: Clientes Responsáveis (Cadastro Comercial sem Login/Senha)
  const [customers, setCustomers] = useState<MasterCustomerItem[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [customerFormOpen, setCustomerFormOpen] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [customerFullName, setCustomerFullName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerWhatsapp, setCustomerWhatsapp] = useState("");
  const [customerDocument, setCustomerDocument] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerFilterStatus, setCustomerFilterStatus] = useState<"all" | "with_store" | "no_store" | "multi_store">("all");
  const [customerSearchTerm, setCustomerSearchTerm] = useState("");

  // Store linking & additional business fields (Etapa 2: Criar Loja)
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [businessWhatsapp, setBusinessWhatsapp] = useState("");
  const [niche, setNiche] = useState("");
  const [clientDocument, setClientDocument] = useState("");
  const [agentName, setAgentName] = useState("");

  // User Management state (Etapa 3: Logins & Acessos)
  const [users, setUsers] = useState<ClientUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userFormOpen, setUserFormOpen] = useState(false);
  const [selectedLoginTenantId, setSelectedLoginTenantId] = useState<string>("");
  const [userAccessRole, setUserAccessRole] = useState<"owner" | "admin" | "agent" | "viewer">("owner");
  const [userPermissions, setUserPermissions] = useState<UserGranularPermissions>({
    canManageAi: true,
    canManageWhatsapp: true,
    canManageTeam: true,
    canViewReports: true,
    canManageBilling: true
  });
  const [linkStoreModalUser, setLinkStoreModalUser] = useState<ClientUser | null>(null);
  const [linkStoreTenantId, setLinkStoreTenantId] = useState<string>("");
  const [linkStoreRole, setLinkStoreRole] = useState<"owner" | "admin" | "agent" | "viewer">("owner");
  const [linkingStoreLoading, setLinkingStoreLoading] = useState(false);
  const [permModalUser, setPermModalUser] = useState<ClientUser | null>(null);
  const [permModalRole, setPermModalRole] = useState<"owner" | "admin" | "agent" | "viewer">("owner");
  const [permModalFlags, setPermModalFlags] = useState<UserGranularPermissions>({
    canManageAi: true,
    canManageWhatsapp: true,
    canManageTeam: true,
    canViewReports: true,
    canManageBilling: true
  });
  const [savingPermModal, setSavingPermModal] = useState(false);
  const [userFullName, setUserFullName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userWhatsapp, setUserWhatsapp] = useState("");
  const [userInitialPassword, setUserInitialPassword] = useState("");
  const [userConfirmPassword, setUserConfirmPassword] = useState("");
  const [userStatus, setUserStatus] = useState<"active" | "blocked">("active");
  const [creatingUser, setCreatingUser] = useState(false);
  const [showUserPassword, setShowUserPassword] = useState(false);
  const [userFilterStatus, setUserFilterStatus] = useState<"all" | "waiting_store" | "linked" | "blocked">("all");
  const [userSearchTerm, setUserSearchTerm] = useState("");
  const [whatsappModalData, setWhatsappModalData] = useState<{
    clientName: string;
    storeName: string;
    email: string;
    phone: string;
  } | null>(null);
  const [whatsappCopied, setWhatsappCopied] = useState(false);

  // Financeiro: filtros do dashboard (Faturamento & Métricas)
  const [finPeriod, setFinPeriod] = useState<PeriodPreset>("month");
  const [finFrom, setFinFrom] = useState("");
  const [finTo, setFinTo] = useState("");
  // Custo real de IA no periodo (BRL), usado na margem liquida.
  const [aiCosts, setAiCosts] = useState<Array<{ tenantId: string; costBrl: number; responses: number }> | undefined>(undefined);
  const [finPlan, setFinPlan] = useState("");
  const [finStatus, setFinStatus] = useState<FinanceSubscriptionStatus>("all");
  const [finTenant, setFinTenant] = useState("");
  const [finLoading, setFinLoading] = useState(false);
  const [finRefreshedAt, setFinRefreshedAt] = useState<Date | null>(null);
  const [operationalExpenses, setOperationalExpenses] = useState<OperationalExpense[]>([]);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [newExpDesc, setNewExpDesc] = useState("");
  const [newExpCat, setNewExpCat] = useState<OperationalExpense["category"]>("other");
  const [newExpAmount, setNewExpAmount] = useState("");
  const [newExpDueDate, setNewExpDueDate] = useState("");
  const [newExpPaid, setNewExpPaid] = useState(false);
  const [newExpSupplier, setNewExpSupplier] = useState("");
  const [savingExpense, setSavingExpense] = useState(false);

  // Ficha Financeira do Cliente (Modal)
  const [financeModalClient, setFinanceModalClient] = useState<Client | null>(null);
  const [summaryModalClient, setSummaryModalClient] = useState<Client | null>(null);
  const [copiedSummaryLink, setCopiedSummaryLink] = useState(false);
  const [extensionModalOpen, setExtensionModalOpen] = useState(false);
  const [extensionNewDueDate, setExtensionNewDueDate] = useState("");
  const [extensionReason, setExtensionReason] = useState("");
  const [extensionGraceDays, setExtensionGraceDays] = useState<number>(3);
  const [savingExtension, setSavingExtension] = useState(false);
  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [discountNewPrice, setDiscountNewPrice] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [savingDiscount, setSavingDiscount] = useState(false);

  // Administrative Suspension Modal state (with public reason + internal note)
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [clientToBlock, setClientToBlock] = useState<Client | null>(null);
  const [blockPublicReason, setBlockPublicReason] = useState("Conta suspensa administrativamente. Entre em contato com o suporte financeiro NovaesWeb.");
  const [blockInternalNote, setBlockInternalNote] = useState("");
  const [togglingBlock, setTogglingBlock] = useState(false);
  const [resolvingUpgradeId, setResolvingUpgradeId] = useState<string | null>(null);

  // Redesign Master: Busca Global, Status de Topbar e Filtros Rápidos
  const [globalSearchTerm, setGlobalSearchTerm] = useState("");
  const [billingFilter, setBillingFilter] = useState<"all" | "overdue" | "pending" | "paid">("all");

  const overdueCount = useMemo(() => {
    return clients.filter(c => !c.isMasterOwnTenant && c.plan?.isOverdue).length;
  }, [clients]);

  const pendingRechargesCount = useMemo(() => {
    return adminRecharges.filter(r => r.status === "pending").length;
  }, [adminRecharges]);

  const handleGlobalSearchChange = (val: string) => {
    setGlobalSearchTerm(val);
    setSearchTerm(val);
    setUserSearchTerm(val);
    setCustomerSearchTerm(val);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const searchInput = document.querySelector(".nw-quick-search-box input") as HTMLInputElement | null;
        if (searchInput) searchInput.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Change Plan Modal
  const [changePlanModalOpen, setChangePlanModalOpen] = useState(false);
  const [selectedClientForPlan, setSelectedClientForPlan] = useState<Client | null>(null);
  const [assignBillingCycle, setAssignBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [targetPlanToAssign, setTargetPlanToAssign] = useState<PlanItem>(
    () => DEFAULT_PLANS.find(p => p.id !== "crm-trial") || DEFAULT_PLANS[0]
  );
  const [assigningPlan, setAssigningPlan] = useState(false);
  const [customQuotaChecked, setCustomQuotaChecked] = useState(false);
  const [customQuotaValue, setCustomQuotaValue] = useState<number>(0);
  const [customQuotaReason, setCustomQuotaReason] = useState("");

  // Plan Edit / Create Modal state
  const [editPlanModalOpen, setEditPlanModalOpen] = useState(false);
  const [isCreatingNewPlan, setIsCreatingNewPlan] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanItem>({
    id: "",
    name: "",
    price: "199,00",
    quotaLimit: 1000,
    maxOperators: 1,
    maxWhatsAppConnections: 1,
    description: "",
    features: [],
    allowedFeatures: ["ai_chat", "human_handoff"],
    isPopular: false,
    isActive: true
  });
  const [editingFeaturesText, setEditingFeaturesText] = useState("");

  // Impact Confirmation Modal ("Salvar e Aplicar")
  const [impactModalOpen, setImpactModalOpen] = useState(false);
  const [planToApply, setPlanToApply] = useState<PlanItem | null>(null);
  const [originalPlan, setOriginalPlan] = useState<PlanItem | null>(null);
  const [vigencia, setVigencia] = useState<"immediate" | "new_clients" | "next_cycle">("immediate");
  const [applyingPlan, setApplyingPlan] = useState(false);

  // Duplicate Plan Modal
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [sourcePlanForDuplicate, setSourcePlanForDuplicate] = useState<PlanItem | null>(null);
  const [duplicateNewId, setDuplicateNewId] = useState("");
  const [duplicateNewName, setDuplicateNewName] = useState("");
  const [duplicating, setDuplicating] = useState(false);

  // Enrolled Stores Modal
  const [enrolledModalOpen, setEnrolledModalOpen] = useState(false);
  const [selectedPlanForStores, setSelectedPlanForStores] = useState<PlanItem | null>(null);

  // Audit History Modal
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Password reset modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetUserId, setResetUserId] = useState("");
  const [resetStoreName, setResetStoreName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  // Fetch Clients
  const fetchClients = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/crm/admin/clients", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setAuthenticated(false);
          setError("Digite a senha Master para acessar a Central de Administração.");
        } else {
          setError("Não foi possível carregar a lista de clientes.");
        }
        return;
      }
      setAuthenticated(true);
      const data = await res.json();
      setClients(data.clients || []);
      setUpgradeRequests(Array.isArray(data.upgradeRequests) ? data.upgradeRequests : []);
    } catch {
      setError("Falha de comunicação com o servidor.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch Plans
  const fetchPlans = useCallback(async () => {
    try {
      const res = await fetch("/api/crm/admin/plans", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.plans)) {
          setPlans(data.plans.map(fromPublishedPlan));
        }
        if (data.clientCounts) {
          setClientCountsMap(data.clientCounts);
        }
        if (data.enrolledStores) {
          setEnrolledStoresMap(data.enrolledStores);
        }
      }
    } catch {}
  }, []);

  // Fetch Commercial Customers (Etapa 1: Clientes)
  const fetchCustomers = useCallback(async () => {
    setLoadingCustomers(true);
    try {
      const res = await fetch("/api/crm/admin/customers", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (res.ok) {
        const data = await res.json();
        setCustomers(data.customers || []);
      }
    } catch {
      // quiet fail
    } finally {
      setLoadingCustomers(false);
    }
  }, []);

  // Fetch Client Users (Etapa 3: Logins & Acessos)
  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const res = await fetch("/api/crm/admin/users", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } catch {
      // quiet fail
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  // Check Master session on initial mount (resilient against transient reload/deploy 5xx glitches)
  const sessionCheckedRef = useRef(false);
  useEffect(() => {
    if (sessionCheckedRef.current) return;
    sessionCheckedRef.current = true;
    let active = true;

    async function checkMasterSession() {
      let confirmedUnauthorized = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch("/api/crm/auth/session?scope=master", {
            credentials: "same-origin",
            cache: "no-store"
          });
          if (res.ok) {
            const data = await res.json();
            if (data.authenticated && data.role === "master") {
              if (!active) return;
              setAuthenticated(true);
              void fetchCustomers();
              void fetchClients();
              void fetchPlans();
              void fetchUsers();
              void fetchRecharges();
              void fetchAiCosts();
              void fetchFinanceSettings();
              void fetchMasterRecoverySettings();
              void fetchClientRecoveryList();
              return;
            }
            // Server explicitly confirmed the session cookie is absent/invalid
            confirmedUnauthorized = true;
            break;
          }
          if (res.status === 401 || res.status === 403) {
            confirmedUnauthorized = true;
            break;
          }
        } catch {
          // Transient network error — retry before deciding
        }
        if (attempt < 2) {
          await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 800));
        }
      }

      if (!active) return;
      if (confirmedUnauthorized) {
        setAuthenticated(false);
        setLoading(false);
        if (typeof window !== "undefined") {
          window.location.replace("/novaescrmadm?error=unauthorized_admin");
        }
      } else {
        // Transient server/network hiccup (e.g. Railway deploy restart) — keep user on page instead of kicking to login
        setAuthenticated(true);
        setLoading(false);
        setError("Conexão temporariamente instável ao atualizar. Clique em Atualizar ou recarregue em alguns segundos.");
      }
    }
    void checkMasterSession();
    return () => { active = false; };
  }, [fetchCustomers, fetchClients, fetchPlans, fetchUsers, fetchMasterRecoverySettings, fetchClientRecoveryList]);

  // Master Login
  const handleMasterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidatePass = (adminPassword || inputKey).trim();
    if (!candidatePass) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/crm/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email: adminEmail.trim(),
          password: candidatePass,
          rememberMe
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || (data.error === "invalid_credentials" ? "E-mail ou senha Master incorretos. Verifique suas credenciais de administrador." : data.error) || "Senha incorreta ou acesso não autorizado.");
        return;
      }
      setAuthenticated(true);
      setAdminPassword("");
      setInputKey("");
      await fetchClients();
      await fetchPlans();
    } catch {
      setError("Falha de comunicação com o servidor.");
    } finally {
      setLoading(false);
    }
  };

  // Master Logout
  const handleMasterLogout = async () => {
    try {
      await fetch("/api/crm/auth/session", { method: "DELETE", credentials: "same-origin" });
    } catch {}
    setAuthenticated(false);
    setAdminPassword("");
    setInputKey("");
    if (typeof window !== "undefined") {
      window.location.href = "/novaescrmadm?logout=success";
    }
  };

  // Financeiro: indicadores calculados por fonte única (src/lib/crm/finance-metrics.ts)
  const finance = useMemo(() => {
    const { from, to } = resolvePeriod(finPeriod, new Date(), { from: finFrom, to: finTo });
    return computeFinanceMetrics({
      clients,
      recharges: adminRecharges,
      expenses: operationalExpenses as FinanceExpense[],
      planCatalog: plans.map(p => ({ id: p.id, name: p.name, price: p.price })),
      filters: { from, to, planId: finPlan || undefined, subscriptionStatus: finStatus, tenantId: finTenant || undefined },
      aiCosts
    });
  }, [clients, adminRecharges, operationalExpenses, plans, finPeriod, finFrom, finTo, finPlan, finStatus, finTenant, aiCosts]);

  const fetchAiCosts = useCallback(async () => {
    try {
      const res = await fetch("/api/crm/admin/ai-costs", { credentials: "same-origin", cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.costs)) setAiCosts(data.costs);
      }
    } catch {}
  }, []);

  const fetchFinanceSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/crm/admin/finance", { credentials: "same-origin", cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.expenses)) {
          setOperationalExpenses(data.expenses);
        }
      }
    } catch {}
  }, []);

  const refreshFinance = useCallback(async () => {
    setFinLoading(true);
    try {
      await Promise.all([fetchClients(), fetchPlans(), fetchRecharges(), fetchFinanceSettings()]);
      setFinRefreshedAt(new Date());
    } finally {
      setFinLoading(false);
    }
  }, [fetchClients, fetchPlans, fetchRecharges, fetchFinanceSettings]);

  // Client counts per plan
  const planDistribution = useMemo(() => {
    const counts: Record<string, number> = {};
    const knownPlanNames = new Set<string>();
    const hasServerCounts = Object.keys(clientCountsMap).length > 0;
    for (const p of plans) {
      knownPlanNames.add(p.name);
      counts[p.name] = clientCountsMap[p.id] ?? 0;
    }
    for (const c of clients) {
      const pName = c.plan.name || "CRM Start";
      if (!hasServerCounts || !knownPlanNames.has(pName)) {
        counts[pName] = (counts[pName] || 0) + 1;
      }
    }
    return counts;
  }, [plans, clients, clientCountsMap]);

  // Exportação CSV de Lojas e Clientes (Excel compatível com UTF-8 BOM)
  const handleExportClientsCSV = () => {
    const headers = [
      "ID",
      "Nome da Loja",
      "E-mail de Acesso",
      "Plano Atual",
      "Mensalidade (R$)",
      "Status da Loja",
      "Status Pagamento",
      "Data de Vencimento",
      "Bloqueado",
      "Mensagens IA Usadas",
      "Limite Mensagens IA",
      "WhatsApps Conectados",
      "Limite WhatsApps",
      "Operadores de Equipe"
    ];
    const rows = clients.map(c => [
      `"${c.id}"`,
      `"${c.name.replace(/"/g, '""')}"`,
      `"${(c.email || "").replace(/"/g, '""')}"`,
      `"${(c.plan?.name || "").replace(/"/g, '""')}"`,
      `"${c.plan?.price || "0,00"}"`,
      `"${c.status || "active"}"`,
      `"${c.plan?.status || "pending"}"`,
      `"${c.plan?.dueDate || ""}"`,
      c.status === "suspended" || (c.plan?.isOverdue && c.plan?.autoBlock) ? "Sim" : "Não",
      c.plan?.quotaUsed ?? 0,
      c.plan?.quotaLimit ?? 0,
      c.connectedWhatsappCount ?? 0,
      c.maxWhatsappConnections ?? 1,
      c.operatorsCount ?? 1
    ]);
    const csvContent = [headers.join(";"), ...rows.map(r => r.join(";"))].join("\r\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `clientes_novaesweb_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportação CSV de Histórico Financeiro e Recargas
  const handleExportRechargesCSV = () => {
    const headers = [
      "ID Recarga",
      "ID Loja",
      "Nome da Loja",
      "E-mail",
      "Mensagens Adicionadas",
      "Valor (R$)",
      "Status",
      "Data da Compra"
    ];
    const rows = adminRecharges.map(r => [
      `"${r.id}"`,
      `"${r.tenantId}"`,
      `"${(r.tenantName || "").replace(/"/g, '""')}"`,
      `"${(r.tenantEmail || "").replace(/"/g, '""')}"`,
      r.messagesAdded,
      `"${(r.pricePaid ?? 0).toFixed(2).replace(".", ",")}"`,
      `"${r.status === "paid" ? "Aprovado / Pago" : r.status === "pending" ? "Pendente Conferência" : "Rejeitado"}"`,
      `"${r.purchasedAt || ""}"`
    ]);
    const csvContent = [headers.join(";"), ...rows.map(r => r.join(";"))].join("\r\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `recargas_financeiro_novaesweb_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Real-time Infrastructure & AI Health polling
  useEffect(() => {
    if (!authenticated) return;
    void fetchSystemHealth();
    const timer = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void fetchSystemHealth();
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, [authenticated, fetchSystemHealth]);

  // Filtered clients (deferred search + status + plan filter)
  const filteredClients = useMemo(() => {
    const q = deferredSearchTerm.trim().toLowerCase();
    return clients.filter(c => {
      const matchesSearch = !q ||
                            c.name.toLowerCase().includes(q) ||
                            c.email.toLowerCase().includes(q) ||
                            (c.slug || "").toLowerCase().includes(q) ||
                            (c.plan?.name || "").toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (filterPlan !== "all") {
        const planNorm = (c.plan?.name || "").toLowerCase();
        if (!planNorm.includes(filterPlan.toLowerCase())) return false;
      }
      if (filterStatus === "site_signup") {
        return c.signupSource === "self_service_trial" || (c.businessDetails as Record<string, string> | undefined)?.signupSource === "self_service_trial";
      }
      if (filterStatus === "site_only") {
        return Boolean(c.isSiteOnly || c.accountType === "site_only" || c.plan?.planId === "site-integration-only");
      }
      if (filterStatus === "trial_active") {
        return Boolean(c.plan.isTrial) && c.plan.trialStatus !== "expired" && c.plan.trialStatus !== "quota_exhausted";
      }
      if (filterStatus === "trial_expired") {
        return Boolean(c.plan.isTrial) && (c.plan.trialStatus === "expired" || c.plan.trialStatus === "quota_exhausted");
      }
      if (filterStatus === "paid_clients") {
        if (c.isSiteOnly || c.accountType === "site_only" || c.plan?.planId === "site-integration-only") return false;
        const hasAsaasPaid = (c.asaasBilling?.invoices || []).some(inv => inv.status === "RECEIVED" || inv.status === "CONFIRMED");
        const hasManualPaid = (c.paymentHistory || []).length > 0;
        return (!c.plan.isTrial && c.plan.status === "paid" && !c.isMasterOwnTenant) || hasAsaasPaid || hasManualPaid;
      }
      if (filterStatus === "active") return c.status === "active" && !c.plan.isOverdue;
      if (filterStatus === "overdue") return c.plan.isOverdue;
      if (filterStatus === "suspended") return c.status === "suspended";
      return true;
    });
  }, [clients, deferredSearchTerm, filterStatus, filterPlan]);

  // Etapa 1: Filtered Commercial Customers & Handlers
  const deferredCustomerSearch = useDeferredValue(customerSearchTerm);
  const filteredCustomers = useMemo(() => {
    const q = deferredCustomerSearch.trim().toLowerCase();
    return customers.filter(c => {
      const matchSearch = !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.whatsapp || "").includes(deferredCustomerSearch) ||
        (c.document || "").toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (customerFilterStatus === "with_store") return c.linkedStores.length > 0;
      if (customerFilterStatus === "no_store") return c.linkedStores.length === 0;
      if (customerFilterStatus === "multi_store") return c.linkedStores.length > 1;
      return true;
    });
  }, [customers, deferredCustomerSearch, customerFilterStatus]);

  const handleResetCustomerForm = () => {
    setEditingCustomerId(null);
    setCustomerFullName("");
    setCustomerEmail("");
    setCustomerWhatsapp("");
    setCustomerDocument("");
    setCustomerNotes("");
    setCustomerFormOpen(false);
  };

  const handleOpenEditCustomer = (c: MasterCustomerItem) => {
    setEditingCustomerId(c.id);
    setCustomerFullName(c.name);
    setCustomerEmail(c.email);
    setCustomerWhatsapp(c.whatsapp);
    setCustomerDocument(c.document || "");
    setCustomerNotes(c.notes || "");
    setCustomerFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCustomer(true);
    setError("");
    setNotice("");
    try {
      const isEdit = Boolean(editingCustomerId);
      const res = await fetch("/api/crm/admin/customers", {
        method: isEdit ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: editingCustomerId || undefined,
          name: customerFullName,
          email: customerEmail,
          whatsapp: customerWhatsapp,
          document: customerDocument,
          notes: customerNotes
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || data.error || "Não foi possível salvar os dados do cliente.");
        return;
      }
      setNotice(
        isEdit
          ? `Cadastro comercial do cliente "${customerFullName}" atualizado com sucesso!`
          : `Cliente responsável "${customerFullName}" cadastrado com sucesso (sem criação de login/senha)! Agora você pode vinculá-lo em Empresas & Lojas.`
      );
      handleResetCustomerForm();
      await fetchCustomers();
    } catch {
      setError("Falha de comunicação ao salvar dados do cliente.");
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleDeleteCustomer = (c: MasterCustomerItem) => {
    if (c.linkedStores.length > 0) {
      setError(`O cliente "${c.name}" possui ${c.linkedStores.length} empresa(s) vinculada(s). Exclua a empresa antes de apagar o cadastro do cliente.`);
      return;
    }
    setConfirmModal({
      open: true,
      tone: "danger",
      title: "Excluir cliente responsável",
      description: `Deseja realmente apagar o cadastro comercial do cliente "${c.name}" (${c.email})?`,
      impactHint: "Esta ação remove o cadastro comercial permanentemente e não pode ser desfeita.",
      confirmLabel: "Excluir Cliente",
      onConfirm: async () => {
        setConfirmModal(prev => (prev ? { ...prev, busy: true } : null));
        try {
          const res = await fetch(`/api/crm/admin/customers?customerId=${encodeURIComponent(c.id)}`, {
            method: "DELETE",
            credentials: "same-origin"
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setError(data.message || data.error || "Não foi possível excluir o cliente.");
            return;
          }
          setNotice(`Cadastro comercial de "${c.name}" removido com sucesso.`);
          await fetchCustomers();
        } catch {
          setError("Falha ao remover cliente.");
        } finally {
          setConfirmModal(null);
        }
      }
    });
  };

  const handleStartStoreForCustomer = (customer: MasterCustomerItem) => {
    setSelectedCustomerId(customer.id);
    setSelectedUserId(customer.loginUserId || "");
    setEmail(customer.email);
    setBusinessWhatsapp(customer.whatsapp || "");
    setClientDocument(customer.document || "");
    if (!storeName) setStoreName(`Empresa ${customer.name.split(" ")[0]}`);
    navigateSection("clients");
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStartLoginForStore = (client: Client) => {
    setSelectedLoginTenantId(client.id);
    const matchedCustomer = customers.find(
      c => c.id === client.customerId || (client.email && c.email.toLowerCase() === client.email.toLowerCase())
    );
    setUserFullName(client.ownerName || matchedCustomer?.name || client.name);
    setUserEmail(
      client.email && client.email !== "—"
        ? client.email
        : client.businessDetails?.ownerEmail || matchedCustomer?.email || ""
    );
    setUserWhatsapp(client.businessDetails?.businessWhatsapp || matchedCustomer?.whatsapp || "");
    setUserAccessRole("owner");
    setUserPermissions({
      canManageAi: true,
      canManageWhatsapp: true,
      canManageTeam: true,
      canViewReports: true,
      canManageBilling: true
    });
    navigateSection("users");
    setUserFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const applyRolePresetPermissions = (role: "owner" | "admin" | "agent" | "viewer"): UserGranularPermissions => {
    if (role === "owner" || role === "admin") {
      return {
        canManageAi: true,
        canManageWhatsapp: true,
        canManageTeam: true,
        canViewReports: true,
        canManageBilling: role === "owner"
      };
    }
    if (role === "agent") {
      return {
        canManageAi: false,
        canManageWhatsapp: true,
        canManageTeam: false,
        canViewReports: false,
        canManageBilling: false
      };
    }
    return {
      canManageAi: false,
      canManageWhatsapp: false,
      canManageTeam: false,
      canViewReports: true,
      canManageBilling: false
    };
  };

  // User Filtering & Handlers (Etapa 3: Logins & Acessos)
  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const matchSearch =
        u.name.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
        u.email.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
        u.whatsapp.includes(userSearchTerm);

      if (!matchSearch) return false;
      if (userFilterStatus === "waiting_store") return u.status === "waiting_store";
      if (userFilterStatus === "linked") return u.status === "linked";
      if (userFilterStatus === "blocked") return u.status === "blocked";
      return true;
    });
  }, [users, userSearchTerm, userFilterStatus]);

  const handleGenerateStrongPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%";
    let pass = "";
    for (let i = 0; i < 10; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setUserInitialPassword(pass);
    setUserConfirmPassword(pass);
    setShowUserPassword(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const existingLoginByEmail = users.find(
      u => u.email.trim().toLowerCase() === userEmail.trim().toLowerCase()
    );

    // If user already exists and a target company is selected, link existing login to this company
    if (existingLoginByEmail && selectedLoginTenantId && !userInitialPassword) {
      setCreatingUser(true);
      setError("");
      setNotice("");
      try {
        const res = await fetch("/api/crm/admin/users", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            existingUserId: existingLoginByEmail.id,
            tenantId: selectedLoginTenantId,
            role: userAccessRole,
            permissions: userPermissions
          })
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.message || data.error || "Não foi possível vincular o login existente à empresa.");
          return;
        }
        setNotice(`Login existente de "${existingLoginByEmail.name}" vinculado com sucesso à empresa selecionada!`);
        setSelectedLoginTenantId("");
        setUserFormOpen(false);
        await Promise.all([fetchUsers(), fetchClients(), fetchCustomers()]);
      } catch {
        setError("Falha de comunicação ao vincular login.");
      } finally {
        setCreatingUser(false);
      }
      return;
    }

    if (userInitialPassword !== userConfirmPassword) {
      setError("As senhas informadas não coincidem. Digite novamente.");
      return;
    }
    if (userInitialPassword.length < 6) {
      setError("A senha deve ter no mínimo 6 caracteres.");
      return;
    }
    setCreatingUser(true);
    setError("");
    setNotice("");
    try {
      const targetClient = clients.find(c => c.id === selectedLoginTenantId);
      const res = await fetch("/api/crm/admin/users", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: userFullName,
          email: userEmail,
          whatsapp: userWhatsapp,
          password: userInitialPassword,
          status: userStatus,
          tenantId: selectedLoginTenantId || undefined,
          customerId: targetClient?.customerId || undefined,
          role: userAccessRole,
          permissions: userPermissions
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || data.error || "Não foi possível cadastrar o login do cliente.");
        return;
      }
      setNotice(
        selectedLoginTenantId
          ? `Login de "${userFullName}" criado e vinculado à empresa "${targetClient?.name || "selecionada"}" com permissões configuradas!`
          : `Login do cliente "${userFullName}" cadastrado com sucesso!`
      );
      setUserFullName("");
      setUserEmail("");
      setUserWhatsapp("");
      setUserInitialPassword("");
      setUserConfirmPassword("");
      setSelectedLoginTenantId("");
      setUserFormOpen(false);
      await Promise.all([fetchUsers(), fetchClients(), fetchCustomers()]);
    } catch {
      setError("Falha de comunicação ao cadastrar novo usuário.");
    } finally {
      setCreatingUser(false);
    }
  };

  const handleLinkStoreToExistingUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkStoreModalUser || !linkStoreTenantId) return;
    setLinkingStoreLoading(true);
    setError("");
    try {
      const res = await fetch("/api/crm/admin/users", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: linkStoreModalUser.id,
          action: "link_tenant",
          tenantId: linkStoreTenantId,
          role: linkStoreRole
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || data.error || "Falha ao vincular empresa ao login.");
        return;
      }
      const storeObj = clients.find(c => c.id === linkStoreTenantId);
      setNotice(`Empresa "${storeObj?.name || "selecionada"}" vinculada ao login de "${linkStoreModalUser.name}"!`);
      setLinkStoreModalUser(null);
      setLinkStoreTenantId("");
      await Promise.all([fetchUsers(), fetchClients(), fetchCustomers()]);
    } catch {
      setError("Falha ao vincular empresa.");
    } finally {
      setLinkingStoreLoading(false);
    }
  };

  const handleUnlinkStoreFromUser = (user: ClientUser, tenantId: string, tenantName: string) => {
    setConfirmModal({
      open: true,
      tone: "warning",
      title: "Desvincular empresa do login",
      description: `Deseja desvincular a empresa "${tenantName}" do login de "${user.name}"?`,
      impactHint: "O usuário perderá acesso imediato ao painel desta empresa até que seja vinculado novamente.",
      confirmLabel: "Desvincular Empresa",
      onConfirm: async () => {
        setConfirmModal(prev => (prev ? { ...prev, busy: true } : null));
        try {
          const res = await fetch("/api/crm/admin/users", {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: user.id,
              action: "unlink_tenant",
              tenantId
            })
          });
          if (!res.ok) {
            setError("Não foi possível desvincular a empresa.");
            return;
          }
          setNotice(`Empresa "${tenantName}" desvinculada de "${user.name}".`);
          await Promise.all([fetchUsers(), fetchClients(), fetchCustomers()]);
        } catch {
          setError("Falha ao desvincular empresa.");
        } finally {
          setConfirmModal(null);
        }
      }
    });
  };

  const handleSaveUserPermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permModalUser) return;
    setSavingPermModal(true);
    setError("");
    try {
      const res = await fetch("/api/crm/admin/users", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: permModalUser.id,
          action: "update_permissions",
          tenantId: permModalUser.linkedTenants[0]?.tenantId,
          role: permModalRole,
          permissions: permModalFlags
        })
      });
      if (!res.ok) {
        setError("Não foi possível salvar as permissões.");
        return;
      }
      setNotice(`Permissões de "${permModalUser.name}" atualizadas com sucesso!`);
      setPermModalUser(null);
      await fetchUsers();
    } catch {
      setError("Falha ao salvar permissões.");
    } finally {
      setSavingPermModal(false);
    }
  };

  const handleToggleBlockUser = (user: ClientUser) => {
    const nextBlocked = !user.isBlocked;
    setConfirmModal({
      open: true,
      tone: nextBlocked ? "danger" : "warning",
      title: nextBlocked ? "Suspender acesso do usuário" : "Reativar acesso do usuário",
      description: nextBlocked
        ? `Deseja realmente suspender o acesso de "${user.name}" (${user.email})?`
        : `Deseja reativar o acesso de "${user.name}" (${user.email})?`,
      impactHint: nextBlocked
        ? "O cliente será impedido de fazer login no painel até ser reativado."
        : "O login voltará a funcionar imediatamente para as empresas vinculadas.",
      confirmLabel: nextBlocked ? "Suspender Acesso" : "Reativar Acesso",
      onConfirm: async () => {
        setConfirmModal(prev => (prev ? { ...prev, busy: true } : null));
        try {
          const res = await fetch("/api/crm/admin/users", {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: user.id,
              action: "toggle_block",
              blocked: nextBlocked
            })
          });
          if (res.ok) {
            setNotice(nextBlocked ? `Acesso de ${user.name} bloqueado.` : `Acesso de ${user.name} reativado com sucesso!`);
            await fetchUsers();
          } else {
            setError("Não foi possível alterar o status do usuário.");
          }
        } catch {
          setError("Falha de comunicação ao atualizar status do usuário.");
        } finally {
          setConfirmModal(null);
        }
      }
    });
  };

  const handleStartStoreForUser = (user: ClientUser) => {
    setSelectedUserId(user.id);
    setStoreName(user.name);
    setCurrentNav("clients");
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Create Client Store (Etapa 2: Empresas & Lojas)
  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const isTrial = planName === "Grátis 7 dias" || planName === "Teste Grátis (7 Dias)" || planName.includes("Teste Grátis");
      const selectedPlanObj = plans.find(p => p.name === planName);
      const planId = isTrial ? "crm-trial" : (selectedPlanObj?.id || "crm-essential");
      const selectedCust = customers.find(c => c.id === selectedCustomerId);
      const effectiveUserId = selectedUserId || selectedCust?.loginUserId || undefined;
      const effectiveOwnerName =
        selectedCust?.name ||
        (selectedUserId ? users.find(u => u.id === selectedUserId)?.name : undefined);
      const effectiveEmail =
        selectedCust?.email ||
        (selectedUserId ? users.find(u => u.id === selectedUserId)?.email : email);

      const res = await fetch("/api/crm/admin/clients", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          customerId: selectedCustomerId || undefined,
          userId: effectiveUserId,
          email: effectiveEmail || undefined,
          password: effectiveUserId || selectedCustomerId ? undefined : password,
          ownerName: effectiveOwnerName,
          businessWhatsapp: businessWhatsapp || selectedCust?.whatsapp || "",
          niche,
          document: clientDocument || selectedCust?.document || "",
          agentName,
          isTrial,
          planId,
          planName: isTrial ? "Grátis 7 dias" : planName,
          planPrice: isTrial ? "0,00" : planPrice,
          dueDate,
          paymentStatus: isTrial ? "paid" : paymentStatus,
          autoBlock,
          quotaLimit: isTrial ? 50 : quotaLimit
        })
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        if (errJson.error === "trial_already_used") {
          setError(errJson.message || "Esta empresa ou e-mail já utilizou a avaliação gratuita de 7 dias anteriormente.");
        } else if (errJson.error === "backend_not_configured") {
          setError("O Supabase não está configurado no servidor. Adicione a variável CRM_SUPABASE_SERVICE_ROLE_KEY nas configurações de ambiente da hospedagem (ex: Vercel).");
        } else if (errJson.error === "tenant_create_failed") {
          setError("Falha ao criar o registro da loja no banco de dados do Supabase. Verifique as permissões da chave service_role.");
        } else if (errJson.error === "user_create_failed") {
          setError("Falha ao criar o usuário no Supabase Auth. Verifique se o e-mail já não está cadastrado.");
        } else {
          setError(errJson.message || errJson.error || "Não foi possível cadastrar a loja.");
        }
        return;
      }
      const createdPayload = await res.json().catch(() => ({}));
      setNotice(
        effectiveUserId
          ? `Empresa "${storeName}" cadastrada e já vinculada ao login existente de ${effectiveOwnerName || effectiveEmail}!`
          : `Empresa "${storeName}" e plano configurados com sucesso! Agora você pode criar o login e permissões na Etapa 3 (Logins & Acessos).`
      );
      setStoreName("");
      setEmail("");
      setPassword("");
      setSelectedUserId("");
      setSelectedCustomerId("");
      setBusinessWhatsapp("");
      setNiche("");
      setClientDocument("");
      setAgentName("");
      setFormOpen(false);
      await Promise.all([fetchClients(), fetchPlans(), fetchUsers(), fetchCustomers()]);
      if (createdPayload?.tenantId && !effectiveUserId) {
        setSelectedLoginTenantId(createdPayload.tenantId);
      }
    } catch {
      setError("Falha ao salvar nova loja.");
    } finally {
      setCreating(false);
    }
  };

  // Plan Management Handlers
  const handleOpenCreatePlan = () => {
    setIsCreatingNewPlan(true);
    const newId = `crm-custom-${Date.now().toString().slice(-4)}`;
    setEditingPlan({
      id: newId,
      name: "Novo Plano CRM",
      price: "199,00",
      setupFee: "297,00",
      aiTier: "vendedora",
      fairUseUnlimited: true,
      quotaLimit: 1000,
      maxOperators: 3,
      maxWhatsAppConnections: 2,
      description: "Plano comercial estrutural com IA Vendedora e implantação assistida.",
      allowedFeatures: ["ai_chat", "human_handoff", "simulator"],
      features: [
        "IA Vendedora 24h (Uso Justo)",
        "Até 2 WhatsApps conectados",
        "Até 3 operadores humanos",
        "Atendimento Humano & Transferência"
      ],
      isPopular: false,
      isActive: true
    });
    setEditingFeaturesText("IA Vendedora 24h (Uso Justo)\nAté 2 WhatsApps conectados\nAté 3 operadores humanos\nAtendimento Humano & Transferência");
    setEditPlanModalOpen(true);
  };

  const handleOpenEditPlan = (plan: PlanItem) => {
    setIsCreatingNewPlan(false);
    const target = (plan.hasDraft && plan.draftPlan) ? { ...plan, ...plan.draftPlan } : plan;
    setEditingPlan({
      ...target,
      setupFee: resolvePlanSetupFee(target),
      aiTier: resolvePlanAiTier(target),
      fairUseUnlimited: isPlanFairUseUnlimited(target),
      allowedFeatures: target.allowedFeatures || target.features.filter((id): id is FeatureId =>
        TECHNICAL_FEATURES_LIST.some(feature => feature.id === id))
    });
    setEditingFeaturesText((target.features || []).join("\n"));
    setEditPlanModalOpen(true);
  };

  const handleDiscardDraft = (planId: string) => {
    setConfirmModal({
      open: true,
      tone: "warning",
      title: "Descartar rascunho do plano",
      description: "Deseja descartar as alterações deste rascunho? O plano publicado voltará a ser o único exibido.",
      confirmLabel: "Descartar Rascunho",
      onConfirm: async () => {
        setConfirmModal(prev => (prev ? { ...prev, busy: true } : null));
        try {
          const res = await fetch("/api/crm/admin/plans", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ action: "discard_draft", planId })
          });
          if (!res.ok) throw new Error();
          setNotice("Rascunho descartado com sucesso.");
          await fetchPlans();
        } catch {
          setError("Falha ao descartar rascunho.");
        } finally {
          setConfirmModal(null);
        }
      }
    });
  };

  const handleToggleFeatureInEditor = (featId: FeatureId) => {
    if (featId === "ai_chat" || featId === "human_handoff") return;
    const current = editingPlan.allowedFeatures || [];
    if (current.includes(featId)) {
      setEditingPlan({ ...editingPlan, allowedFeatures: current.filter(id => id !== featId) });
    } else {
      setEditingPlan({ ...editingPlan, allowedFeatures: [...current, featId] });
    }
  };

  const handleSavePlanDraft = async () => {
    try {
      const lines = editingFeaturesText.split("\n").map(l => l.trim()).filter(Boolean);
      const planPayload = { ...editingPlan, features: lines };
      const res = await fetch("/api/crm/admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "save_draft", plan: toPublishedPlan(planPayload) })
      });
      if (!res.ok) throw new Error();
      setNotice(`Plano "${editingPlan.name}" salvo como rascunho com sucesso.`);
      setEditPlanModalOpen(false);
      await fetchPlans();
    } catch {
      setError("Falha ao salvar rascunho do plano.");
    }
  };

  const handleTriggerApplyPlan = () => {
    const lines = editingFeaturesText.split("\n").map(l => l.trim()).filter(Boolean);
    const planPayload = { ...editingPlan, features: lines };
    setPlanToApply(planPayload);
    const orig = plans.find(p => p.id === editingPlan.id) || null;
    setOriginalPlan(orig);
    setVigencia("immediate");
    setEditPlanModalOpen(false);
    setImpactModalOpen(true);
  };

  const handleConfirmApplyPlan = async () => {
    if (!planToApply) return;
    setApplyingPlan(true);
    setError("");
    try {
      const res = await fetch("/api/crm/admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "save_and_apply",
          plan: toPublishedPlan(planToApply),
          vigencia
        })
      });
      const data = await res.json();
      if (!res.ok && res.status !== 207) throw new Error(data.error || "Falha ao aplicar plano");

      if (data.failedTenants && data.failedTenants.length > 0) {
        setError(
          `Sincronização com falhas parciais: ${data.succeededTenants?.length || 0} loja(s) sincronizada(s), mas ${data.failedTenants.length} falharam: ${data.failedTenants.map((f: { tenantId: string; error: string }) => `${f.tenantId}: ${f.error}`).join("; ")}`
        );
      } else {
        const affectedCount = data.affectedTenants?.length || data.impactedCount || 0;
        setNotice(
          `Plano "${planToApply.name}" aplicado com sucesso! ${affectedCount} loja(s) vinculada(s) sincronizada(s) automaticamente conforme vigência (${vigencia}).`
        );
      }
      setImpactModalOpen(false);
      setPlanToApply(null);
      await fetchPlans();
      await fetchClients();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao aplicar plano.");
    } finally {
      setApplyingPlan(false);
    }
  };

  const handleOpenDuplicate = (plan: PlanItem) => {
    setSourcePlanForDuplicate(plan);
    setDuplicateNewId(`${plan.id}-copia`);
    setDuplicateNewName(`${plan.name} (Cópia)`);
    setDuplicateModalOpen(true);
  };

  const handleConfirmDuplicate = async () => {
    if (!sourcePlanForDuplicate || !duplicateNewId.trim()) return;
    setDuplicating(true);
    try {
      const res = await fetch("/api/crm/admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "duplicate",
          sourcePlanId: sourcePlanForDuplicate.id,
          newPlanId: duplicateNewId.trim(),
          newName: duplicateNewName.trim()
        })
      });
      if (!res.ok) throw new Error();
      setNotice(`Plano duplicado com sucesso: "${duplicateNewName}"`);
      setDuplicateModalOpen(false);
      await fetchPlans();
    } catch {
      setError("Falha ao duplicar plano.");
    } finally {
      setDuplicating(false);
    }
  };

  const handleTogglePlanStatus = async (plan: PlanItem) => {
    try {
      const nextStatus = !(plan.isActive !== false);
      const res = await fetch("/api/crm/admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "toggle_status",
          planId: plan.id,
          isActive: nextStatus
        })
      });
      if (!res.ok) throw new Error();
      setNotice(`Plano "${plan.name}" ${nextStatus ? "ativado" : "desativado"}.`);
      await fetchPlans();
    } catch {
      setError("Falha ao alterar status do plano.");
    }
  };

  const handleDeletePlan = async (plan: PlanItem) => {
    if (COMMERCIAL_PLANS.some(p => p.id === plan.id)) {
      setError("Os planos oficiais do sistema não podem ser excluídos.");
      return;
    }
    const enrolled = clientCountsMap[plan.id] ?? 0;
    setConfirmModal({
      open: true,
      tone: "danger",
      title: `Excluir plano "${plan.name}"`,
      description: enrolled > 0
        ? `Existem ${enrolled} loja(s) vinculada(s) ao plano "${plan.name}". Tem certeza que deseja excluir permanentemente este plano do catálogo?`
        : `Tem certeza que deseja excluir permanentemente o plano "${plan.name}" do catálogo?`,
      impactHint: "Esta ação não pode ser desfeita e remove o plano do catálogo comercial.",
      confirmLabel: "Excluir Plano",
      onConfirm: async () => {
        setConfirmModal(prev => (prev ? { ...prev, busy: true } : null));
        try {
          const res = await fetch("/api/crm/admin/plans", {
            method: "DELETE",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ planId: plan.id })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Falha ao excluir plano.");
          setNotice(`Plano "${plan.name}" excluído com sucesso do catálogo.`);
          await fetchPlans();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Falha ao excluir plano.");
        } finally {
          setConfirmModal(null);
        }
      }
    });
  };

  const handleViewEnrolledStores = (plan: PlanItem) => {
    setSelectedPlanForStores(plan);
    setEnrolledModalOpen(true);
  };

  const handleOpenAuditHistory = async () => {
    setHistoryModalOpen(true);
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/crm/admin/plans/history", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data.history || []);
      }
    } catch {
      setError("Falha ao carregar histórico de alterações.");
    } finally {
      setLoadingHistory(false);
    }
  };

  // Open Assign Plan Modal for a client
  const handleOpenAssignModal = (client: Client) => {
    setSelectedClientForPlan(client);
    const catalogSource = plans.length > 0 ? plans : DEFAULT_PLANS;
    const paidPlans = catalogSource.filter(p => p.id !== "crm-trial" && p.isActive !== false);
    const cur =
      paidPlans.find(p => p.id === client.plan.planId || p.name === client.plan.name) ||
      paidPlans.find(p => p.id === "crm-professional") ||
      paidPlans[0] ||
      DEFAULT_PLANS.find(p => p.id !== "crm-trial") ||
      DEFAULT_PLANS[0];
    setTargetPlanToAssign(cur);
    if (client.plan.customQuotaOverride) {
      setCustomQuotaChecked(true);
      setCustomQuotaValue(client.plan.customQuotaOverride);
      setCustomQuotaReason(client.plan.exceptionReason || "");
    } else {
      setCustomQuotaChecked(false);
      setCustomQuotaValue(cur.quotaLimit);
      setCustomQuotaReason("");
    }
    setAssignBillingCycle("monthly");
    setChangePlanModalOpen(true);
  };

  const handleAssignPlan = async () => {
    if (!selectedClientForPlan) return;
    setAssigningPlan(true);
    setError("");
    try {
      const res = await fetch("/api/crm/admin/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          tenantId: selectedClientForPlan.id,
          planId: targetPlanToAssign.id,
          planName: targetPlanToAssign.name,
          planPrice: targetPlanToAssign.price,
          billingCycle: assignBillingCycle,
          quotaLimit: targetPlanToAssign.quotaLimit,
          customQuotaOverride: customQuotaChecked ? Number(customQuotaValue) : null,
          exceptionReason: customQuotaChecked ? customQuotaReason.trim() : null
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setChangePlanModalOpen(false);
          setAuthenticated(false);
          setError("Sua sessão Master foi encerrada (ao entrar como cliente/operador no mesmo navegador, o cookie Master é desativado por segurança). Entre novamente na Central Master.");
          return;
        }
        throw new Error(data.message || data.error || "Falha ao atualizar plano da loja.");
      }
      setNotice(
        `Plano da loja "${selectedClientForPlan.name}" atualizado para ${targetPlanToAssign.name}${
          customQuotaChecked ? ` com exceção contratual (${customQuotaValue} msgs)` : ""
        }!`
      );
      setChangePlanModalOpen(false);
      await fetchClients();
      await fetchPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao atualizar plano da loja.");
    } finally {
      setAssigningPlan(false);
    }
  };

  const handleToggleBlock = (client: Client) => {
    setClientToBlock(client);
    setBlockPublicReason(
      client.plan.adminSuspensionReason ||
        "Conta suspensa administrativamente. Entre em contato com o suporte financeiro NovaesWeb."
    );
    setBlockInternalNote(client.plan.adminInternalNote || "");
    setBlockModalOpen(true);
  };

  const handleConfirmToggleBlock = async () => {
    if (!clientToBlock) return;
    const isSuspended = clientToBlock.status === "suspended";
    setTogglingBlock(true);
    setError("");
    try {
      const res = await fetch("/api/crm/admin/clients", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: clientToBlock.id,
          action: "toggle_block",
          suspend: !isSuspended,
          publicReason: !isSuspended ? blockPublicReason.trim() : undefined,
          internalNote: blockInternalNote.trim() || undefined
        })
      });
      if (!res.ok) throw new Error();
      setNotice(`Status da loja ${clientToBlock.name} atualizado para ${isSuspended ? "Ativo (Liberado)" : "Suspenso Administrativamente"}.`);
      setBlockModalOpen(false);
      setClientToBlock(null);
      await fetchClients();
    } catch {
      setError("Falha ao alterar status de bloqueio.");
    } finally {
      setTogglingBlock(false);
    }
  };

  const handleResolveUpgradeRequest = async (reqItem: UpgradeRequestItem, decision: "approved" | "rejected") => {
    setResolvingUpgradeId(reqItem.id);
    setError("");
    try {
      const res = await fetch("/api/crm/admin/clients", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: reqItem.tenantId,
          action: "resolve_upgrade_request",
          requestId: reqItem.id,
          decision
        })
      });
      if (!res.ok) throw new Error();
      setNotice(
        decision === "approved"
          ? `Upgrade aprovado! Loja "${reqItem.storeName}" migrada para ${reqItem.targetPlanName}.`
          : `Solicitação de upgrade de "${reqItem.storeName}" rejeitada.`
      );
      await fetchClients();
      await fetchPlans();
    } catch {
      setError("Falha ao processar solicitação de upgrade.");
    } finally {
      setResolvingUpgradeId(null);
    }
  };

  const handleSetPaymentStatus = async (client: Client, newStatus: "paid" | "pending") => {
    try {
      const res = await fetch("/api/crm/admin/clients", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: client.id,
          action: "set_payment_status",
          paymentStatus: newStatus
        })
      });
      if (!res.ok) throw new Error();
      setNotice(`Pagamento da loja ${client.name} marcado como ${newStatus === "paid" ? "PAGO (Liberado)" : "PENDENTE"}.`);
      await fetchClients();
    } catch {
      setError("Falha ao atualizar status de pagamento.");
    }
  };

  const handleDeleteClient = (client: Client) => {
    setConfirmModal({
      open: true,
      tone: "danger",
      title: `Excluir empresa "${client.name}"`,
      description: `Esta ação apagará PERMANENTEMENTE a loja "${client.name}", incluindo conversas, configurações, base de conhecimento, agentes de IA e instância WhatsApp.`,
      impactHint: "Ação irreversível. Todos os dados da empresa serão removidos.",
      requireTypedText: client.name,
      requireTypedLabel: `Digite o nome exato da loja ("${client.name}") para liberar a exclusão:`,
      checkboxLabel: "Apagar também o LOGIN do cliente responsável (caso ele não possua outras lojas vinculadas)",
      checkboxDefaultChecked: false,
      confirmLabel: "Excluir Empresa Permanentemente",
      onConfirm: async (deleteLogin) => {
        setConfirmModal(prev => (prev ? { ...prev, busy: true } : null));
        try {
          const res = await fetch(`/api/crm/admin/clients?tenantId=${encodeURIComponent(client.id)}&deleteLogin=${deleteLogin}`, {
            method: "DELETE",
            credentials: "same-origin"
          });
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            setError(errJson.message || "Falha ao apagar cliente.");
            return;
          }
          setNotice(`Loja "${client.name}" apagada permanentemente${deleteLogin ? " (login removido quando possível)" : ""}.`);
          await fetchClients();
          await fetchUsers();
        } catch {
          setError("Falha ao apagar cliente.");
        } finally {
          setConfirmModal(null);
        }
      }
    });
  };

  const handleDeleteUser = (user: ClientUser) => {
    setConfirmModal({
      open: true,
      tone: "danger",
      title: `Excluir login "${user.name}"`,
      description: `Deseja apagar PERMANENTEMENTE o login de "${user.name}" (${user.email})?`,
      impactHint: "Esta ação não pode ser desfeita. O usuário perderá todo o acesso imediatamente.",
      requireTypedText: user.email,
      requireTypedLabel: `Digite o e-mail exato ("${user.email}") para confirmar:`,
      confirmLabel: "Excluir Login",
      onConfirm: async () => {
        setConfirmModal(prev => (prev ? { ...prev, busy: true } : null));
        try {
          const res = await fetch(`/api/crm/admin/users?userId=${encodeURIComponent(user.id)}`, {
            method: "DELETE",
            credentials: "same-origin"
          });
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            setError(errJson.message || "Falha ao apagar o cliente.");
            return;
          }
          setNotice(`Cliente "${user.name}" apagado permanentemente.`);
          await fetchUsers();
        } catch {
          setError("Falha ao apagar o cliente.");
        } finally {
          setConfirmModal(null);
        }
      }
    });
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(resetUserId) || newPassword.length < 6) return;
    setResetting(true);
    try {
      const targetClient = clients.find(c => c.userId === resetUserId);
      const res = await fetch("/api/crm/admin/clients", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: targetClient?.id || resetUserId,
          action: "reset_password",
          userId: resetUserId,
          newPassword
        })
      });
      if (!res.ok) throw new Error();
      setNotice(`Senha da loja "${resetStoreName}" alterada com sucesso!`);
      setResetModalOpen(false);
      setNewPassword("");
    } catch {
      setError("Falha ao alterar senha.");
    } finally {
      setResetting(false);
    }
  };

  // Smooth Skeleton Loading while verifying session or redirecting unauthorized users
  if (loading || !authenticated) {
    return <MasterAdminSkeleton />;
  }

  return (
    <div className="nw-layout-shell nw-admin-light">
      {mobileMenuOpen && (
        <button
          type="button"
          className="nw-admin-mobile-backdrop"
          aria-label="Fechar menu lateral"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      {/* MENU LATERAL MINIMALISTA MASTER (SIDEBAR + DRAWER MOBILE) */}
      <aside className={`nw-sidebar ${sidebarCollapsed ? "collapsed" : ""} ${mobileMenuOpen ? "mobile-open" : ""}`}>
        <div className="nw-sidebar-brand" style={{display: "flex", alignItems: "center", justifyContent: sidebarCollapsed ? "center" : "space-between", gap: "10px"}}>
          <div style={{display: "flex", alignItems: "center", gap: "10px", minWidth: 0}}>
            <img
              src="/novaes-crm-logo.jpg"
              alt="Novaes CRM IA"
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "10px",
                objectFit: "cover",
                border: "1px solid #ddd6fe",
                boxShadow: "0 2px 8px rgba(124, 58, 237, 0.16)",
                flexShrink: 0
              }}
            />
            <div className="nw-sidebar-brand-text">
              <strong style={{display: "block", fontSize: "15px", color: "#0f172a", letterSpacing: "-0.3px", fontWeight: 800, whiteSpace: "nowrap"}}>
                Novaes <span style={{background: "linear-gradient(135deg, #7c3aed, #6d28d9)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent"}}>CRM IA</span>
              </strong>
              <small style={{display: "block", fontSize: "10px", color: "#7c3aed", fontWeight: 800, letterSpacing: "0.6px", textTransform: "uppercase"}}>
                Painel Master
              </small>
            </div>
          </div>
          <button
            type="button"
            className="nw-sidebar-toggle-btn"
            title={sidebarCollapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
          <button
            type="button"
            className="nw-mobile-sidebar-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fechar menu"
          >
            <X size={16} />
          </button>
        </div>

        {/* Navegação Master Minimalista */}
        <nav className="nw-sidebar-nav" aria-label="Menu do Master">
          {/* HUB 1: GESTÃO COMERCIAL */}
          <div className="nw-sidebar-group-header">
            <Building2 size={13} style={{ color: "#7c3aed" }}/>
            <span>Gestão Comercial</span>
          </div>

          <button
            type="button"
            className={`nw-nav-button ${["clients", "customers", "users"].includes(currentNav) ? "active" : ""}`}
            aria-current={["clients", "customers", "users"].includes(currentNav) ? "page" : undefined}
            title="Empresas, Clientes & Logins"
            onClick={() => navigateSection("clients")}
          >
            <Building2 size={17}/>
            <span>Empresas &amp; Clientes</span>
            {sidebarCollapsed ? (
              clients.length > 0 && <span className="nw-nav-badge-dot" title={`${clients.length} lojas`} />
            ) : (
              <span style={{marginLeft: "auto", background: "#f1f5f9", color: "#475569", border: "1px solid #e2e8f0", padding: "1px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: 700}}>
                {clients.length}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "kpis" ? "active" : ""}`}
            aria-current={currentNav === "kpis" ? "page" : undefined}
            title="Faturamento & Métricas"
            onClick={() => navigateSection("kpis")}
          >
            <DollarSign size={17}/>
            <span>Faturamento &amp; Métricas</span>
            {overdueCount > 0 && (
              sidebarCollapsed ? (
                <span className="nw-nav-badge-dot" style={{ background: "#ef4444" }} title={`${overdueCount} em atraso`} />
              ) : (
                <span style={{marginLeft: "auto", background: "#fef2f2", color: "#b91c1c", border: "1px solid #fecaca", padding: "1px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: 700}}>
                  {overdueCount} atraso{overdueCount > 1 ? "s" : ""}
                </span>
              )
            )}
          </button>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "receipts" ? "active" : ""}`}
            aria-current={currentNav === "receipts" ? "page" : undefined}
            title="Comprovantes & Pagamentos por Cliente"
            onClick={() => navigateSection("receipts")}
          >
            <FileText size={17}/>
            <span>Comprovantes &amp; Pagamentos</span>
            {!sidebarCollapsed && (() => {
              const totalComprovantes = clients
                .filter(c => !c.isMasterOwnTenant)
                .reduce((acc, c) => acc + summarizeClientPayments(c).paidItems.length, 0);
              return (
                <span style={{marginLeft: "auto", background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0", padding: "1px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: 700}}>
                  {totalComprovantes}
                </span>
              );
            })()}
          </button>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "plans" ? "active" : ""}`}
            aria-current={currentNav === "plans" ? "page" : undefined}
            title="Planos & Níveis de IA"
            onClick={() => navigateSection("plans")}
          >
            <CreditCard size={17}/>
            <span>Planos &amp; Níveis de IA</span>
            {!sidebarCollapsed && (
              <span style={{marginLeft: "auto", background: "#f5f3ff", color: "#6d28d9", border: "1px solid #ddd6fe", padding: "1px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: 700}}>
                {plans.length}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "recharges" ? "active" : ""}`}
            aria-current={currentNav === "recharges" ? "page" : undefined}
            title="Recargas & PIX"
            onClick={() => navigateSection("recharges")}
          >
            <Coins size={17}/>
            <span>Recargas &amp; PIX</span>
            {adminRecharges.filter(r => r.status === "pending").length > 0 ? (
              sidebarCollapsed ? (
                <span className="nw-nav-badge-dot" style={{ background: "#f59e0b" }} title={`${adminRecharges.filter(r => r.status === "pending").length} pendente(s)`} />
              ) : (
                <span style={{
                  marginLeft: "auto",
                  background: "#fffbeb",
                  color: "#b45309",
                  border: "1px solid #fde68a",
                  padding: "1px 8px",
                  borderRadius: "999px",
                  fontSize: "11px",
                  fontWeight: 700
                }}>
                  {adminRecharges.filter(r => r.status === "pending").length} pendente{adminRecharges.filter(r => r.status === "pending").length > 1 ? "s" : ""}
                </span>
              )
            ) : !sidebarCollapsed ? (
              <span style={{marginLeft: "auto", background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0", padding: "1px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: 700}}>
                {adminRecharges.filter(r => r.status === "paid").length}
              </span>
            ) : null}
          </button>

          {/* DIVISOR DE GRUPO */}
          <div style={{height: "1px", background: "#f1f5f9", margin: "8px 4px"}}/>

          {/* HUB 2: SISTEMA & IA */}
          <div className="nw-sidebar-group-header">
            <BrainCircuit size={13} style={{ color: "#7c3aed" }}/>
            <span>Sistema &amp; IA</span>
          </div>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "providers" ? "active" : ""}`}
            aria-current={currentNav === "providers" ? "page" : undefined}
            title="Provedores de IA & OmniRoute"
            onClick={() => navigateSection("providers")}
          >
            <BrainCircuit size={17}/>
            <span>Provedores de IA</span>
          </button>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "security" ? "active" : ""}`}
            aria-current={currentNav === "security" ? "page" : undefined}
            title="Segurança & Recuperação de Senha"
            onClick={() => navigateSection("security")}
          >
            <KeyRound size={17}/>
            <span>Recuperação de Senha</span>
            {masterRecoveryVerified ? (
              !sidebarCollapsed && <span style={{marginLeft: "auto", color: "#047857", background: "#ecfdf5", border: "1px solid #a7f3d0", padding: "1px 7px", borderRadius: "999px", fontSize: "10.5px", fontWeight: 700}}>Ativo</span>
            ) : (
              !sidebarCollapsed && <span style={{marginLeft: "auto", color: "#b45309", background: "#fffbeb", border: "1px solid #fde68a", padding: "1px 7px", borderRadius: "999px", fontSize: "10.5px", fontWeight: 700}}>Pendente</span>
            )}
          </button>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "urls" ? "active" : ""}`}
            aria-current={currentNav === "urls" ? "page" : undefined}
            title="Central de Links & URLs (Área do Cliente, Site Público e Painéis)"
            onClick={() => navigateSection("urls")}
          >
            <Link2 size={17}/>
            <span>Links &amp; URLs</span>
          </button>

          {/* DIVISOR DE GRUPO */}
          <div style={{height: "1px", background: "#f1f5f9", margin: "8px 4px"}}/>

          {/* HUB 3: CRM PRÓPRIO — OPERAÇÃO NOVAESWEB */}
          <div className="nw-sidebar-group-header">
            <Crown size={13} style={{ color: "#7c3aed" }}/>
            <span style={{ color: "#6d28d9" }}>Operação Própria</span>
          </div>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "disparos" ? "active" : ""}`}
            aria-current={currentNav === "disparos" ? "page" : undefined}
            title="Disparos no WhatsApp (Campanhas seguras para clientes)"
            onClick={() => navigateSection("disparos")}
          >
            <Send size={17}/>
            <span>Disparos WhatsApp</span>
          </button>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "site_integrations" ? "active" : ""}`}
            aria-current={currentNav === "site_integrations" ? "page" : undefined}
            title="Integração de Lojas (Prompts passo a passo e aprovação de sites)"
            onClick={() => navigateSection("site_integrations")}
          >
            <Layers size={17}/>
            <span>Integração de Lojas</span>
          </button>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "novidades" ? "active" : ""}`}
            aria-current={currentNav === "novidades" ? "page" : undefined}
            title="Novidades & Atualizações (E-mail Resend + WhatsApp somente para autorizados LGPD)"
            onClick={() => navigateSection("novidades")}
          >
            <Megaphone size={17}/>
            <span>Novidades &amp; E-mails</span>
          </button>

          <button
            type="button"
            className={`nw-nav-button ${currentNav === "crm" ? "active" : ""}`}
            aria-current={currentNav === "crm" ? "page" : undefined}
            title="CRM NovaesWeb (Atendimentos, WhatsApp e IA)"
            onClick={() => navigateCrm(crmActiveTab || "atendimentos")}
          >
            <MessageCircle size={17}/>
            <span>CRM NovaesWeb</span>
            {!sidebarCollapsed && (
              <span style={{ marginLeft: "auto", fontSize: "10.5px", color: "#047857", background: "#ecfdf5", border: "1px solid #a7f3d0", padding: "1px 7px", borderRadius: "999px", fontWeight: 700 }}>
                Ativo
              </span>
            )}
          </button>
        </nav>

        {/* Rodapé da Sidebar Master */}
        <div className="nw-sidebar-footer">
          <div style={{
            background: "#f5f3ff",
            border: "1px solid #ddd6fe",
            borderRadius: "12px",
            padding: "10px 12px",
            fontSize: "12px"
          }}>
            <div style={{display: "flex", alignItems: "center", gap: "7px", color: "#6d28d9", fontWeight: 700, marginBottom: "3px"}}>
              <ShieldCheck size={15}/> Central Master
            </div>
            <p style={{margin: 0, color: "#64748b", fontSize: "11px", lineHeight: "1.4"}}>
              Administração geral da plataforma.
            </p>
          </div>

          <button
            type="button"
            onClick={handleMasterLogout}
            title="Sair do Master"
            className="op-refresh"
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              padding: "9px 10px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            <LogOut size={15}/> {!sidebarCollapsed && <span>Sair do Master</span>}
          </button>
        </div>
      </aside>

      {/* ÁREA PRINCIPAL MASTER */}
      <main className="nw-main-content">
        {/* TOPBAR EXECUTIVA MASTER */}
        <header className="nw-topbar">
          <div className="nw-topbar-left">
            <button
              type="button"
              className="nw-mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
            >
              <Menu size={19} />
            </button>
            <div className="nw-breadcrumb">
              <span className="nw-breadcrumb-root">
                <ShieldCheck size={14} style={{ color: "#7c3aed" }} /> Master
              </span>
              <ChevronRight size={14} style={{ color: "#94a3b8" }} />
              <span className="nw-breadcrumb-current">{MASTER_SECTIONS[currentNav].title}</span>
            </div>
          </div>

          <div className="nw-topbar-center">
            <div className="nw-quick-search-box">
              <Search size={15} style={{ color: "#94a3b8" }} />
              <input
                type="text"
                placeholder="Pesquisar loja, cliente ou responsável... (Ctrl + K)"
                value={globalSearchTerm}
                onChange={e => handleGlobalSearchChange(e.target.value)}
              />
              <kbd className="nw-kbd">Ctrl K</kbd>
            </div>
          </div>

          <div className="nw-topbar-right">
            <button
              type="button"
              onClick={() => void fetchSystemHealth()}
              className={`nw-pill-badge ${
                !systemHealth || systemHealth.overall === "ok"
                  ? "cloud-online"
                  : systemHealth.overall === "warn"
                    ? "badge-warning"
                    : "badge-danger"
              }`}
              style={{ cursor: "pointer" }}
              title={
                systemHealth
                  ? `Banco: ${systemHealth.services.database.detail} | WhatsApp: ${systemHealth.services.whatsapp.detail} | IA: ${systemHealth.services.ai.detail}`
                  : "Verificando estado real dos serviços..."
              }
            >
              <span
                className={`nw-health-dot ${systemHealth ? systemHealth.overall : "ok"}`}
              />
              <span>
                {loadingHealth && !systemHealth
                  ? "Verificando..."
                  : !systemHealth || systemHealth.overall === "ok"
                    ? "Infraestrutura Online"
                    : systemHealth.overall === "warn"
                      ? "Atenção na Infra"
                      : "Serviço Offline"}
              </span>
            </button>

            {overdueCount > 0 && (
              <button
                type="button"
                className="nw-pill-badge badge-danger"
                onClick={() => navigateSection("kpis")}
                title={`${overdueCount} loja(s) com mensalidade em atraso`}
              >
                <AlertTriangle size={13} />
                <span>{overdueCount} em atraso</span>
              </button>
            )}

            {pendingRechargesCount > 0 && (
              <button
                type="button"
                className="nw-pill-badge badge-warning"
                onClick={() => navigateSection("recharges")}
                title={`${pendingRechargesCount} recarga(s) PIX pendente(s)`}
              >
                <Coins size={13} />
                <span>{pendingRechargesCount} PIX</span>
              </button>
            )}

            <div className="nw-admin-chip" title={adminEmail}>
              <div className="nw-admin-avatar">M</div>
              <span style={{ fontWeight: 600 }}>{adminEmail ? adminEmail.split("@")[0] : "Master"}</span>
            </div>
          </div>
        </header>

        {/* Top Header (oculto no CRM embutido para evitar cabeçalho duplo) */}
        {currentNav !== "crm" && (
          <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "16px"}}>
            <div>
              <h1 style={{fontSize: "26px", fontWeight: 800, margin: "0 0 5px", letterSpacing: "-0.5px", color: "#0f172a"}}>
                {MASTER_SECTIONS[currentNav].title}
              </h1>
              <p style={{color: "#64748b", margin: 0, fontSize: "14px"}}>
                {MASTER_SECTIONS[currentNav].description}
              </p>
            </div>
            <div style={{display: "flex", gap: "10px", flexWrap: "wrap"}}>
              {currentNav === "recharges" && (
                <>
                  <button
                    type="button"
                    onClick={() => setPixModalOpen(true)}
                    className="op-primary"
                    style={{padding: "10px 18px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "8px", fontWeight: 700}}
                  >
                    <Settings size={16}/> Configurar Chave PIX
                  </button>
                  <button
                    type="button"
                    onClick={handleExportRechargesCSV}
                    className="op-refresh"
                    style={{padding: "10px 16px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "8px", fontWeight: 700}}
                    title="Exportar histórico de recargas financeiras em CSV"
                  >
                    <Download size={16}/> Exportar CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => void fetchRecharges()}
                    className="op-refresh"
                    style={{padding: "10px 14px", borderRadius: "10px"}}
                    title="Atualizar solicitações"
                  >
                    <RefreshCw size={16}/>
                  </button>
                </>
              )}

              {currentNav === "plans" && (
                <>
                  <button
                    className="op-primary"
                    style={{display: "flex", alignItems: "center", gap: "8px", padding: "12px 18px", fontWeight: 700, borderRadius: "10px"}}
                    onClick={handleOpenCreatePlan}
                  >
                    <PlusCircle size={18}/> + Novo Plano
                  </button>
                  <button
                    className="op-refresh"
                    style={{display: "flex", alignItems: "center", gap: "8px", padding: "12px 16px"}}
                    onClick={handleOpenAuditHistory}
                  >
                    <History size={16}/> Histórico
                  </button>
                </>
              )}
              {currentNav === "customers" && (
                <button
                  className="op-primary"
                  style={{display: "flex", alignItems: "center", gap: "8px", padding: "12px 20px", fontWeight: 700, borderRadius: "10px"}}
                  onClick={() => {
                    if (customerFormOpen) {
                      handleResetCustomerForm();
                    } else {
                      setCustomerFormOpen(true);
                    }
                  }}
                >
                  <PlusCircle size={18}/> {customerFormOpen ? "Fechar Formulário" : "+ Cadastrar Cliente"}
                </button>
              )}
              {currentNav === "users" && (
                <button
                  className="op-primary"
                  style={{display: "flex", alignItems: "center", gap: "8px", padding: "12px 20px", fontWeight: 700, borderRadius: "10px", background: "linear-gradient(135deg, #a855f7, #7c3aed)"}}
                  onClick={() => setUserFormOpen(!userFormOpen)}
                >
                  <PlusCircle size={18}/> {userFormOpen ? "Fechar Formulário" : "+ Criar Login"}
                </button>
              )}
              {currentNav === "clients" && (
                <>
                  <button
                    className="op-primary"
                    style={{display: "flex", alignItems: "center", gap: "8px", padding: "12px 20px", fontWeight: 700, borderRadius: "10px"}}
                    onClick={() => setFormOpen(!formOpen)}
                  >
                    <PlusCircle size={18}/> {formOpen ? "Fechar Formulário" : "+ Criar Loja"}
                  </button>
                  <button
                    className="op-refresh"
                    style={{display: "flex", alignItems: "center", gap: "8px", padding: "12px 16px"}}
                    onClick={handleExportClientsCSV}
                    title="Exportar base completa de empresas em formato CSV (Excel)"
                  >
                    <Download size={16}/> Exportar CSV
                  </button>
                </>
              )}
              {currentNav === "kpis" && (
                <button
                  className="op-refresh"
                  style={{display: "flex", alignItems: "center", gap: "8px", padding: "12px 16px"}}
                  onClick={handleExportClientsCSV}
                  title="Exportar métricas de clientes em formato CSV (Excel)"
                >
                  <Download size={16}/> Exportar Métricas (CSV)
                </button>
              )}
              {["clients", "customers", "users", "plans", "kpis", "receipts", "urls"].includes(currentNav) && (
                <button className="op-refresh" onClick={() => { void fetchCustomers(); void fetchClients(); void fetchPlans(); void fetchUsers(); }} disabled={loading || loadingUsers || loadingCustomers}>
                  <RefreshCw size={16}/> Atualizar
                </button>
              )}
            </div>
          </div>
        )}

        {/* ABAS UNIFICADAS: EMPRESAS, CLIENTES RESPONSÁVEIS & LOGINS */}
        {["clients", "customers", "users"].includes(currentNav) && (
          <div
            role="tablist"
            aria-label="Gestão de Empresas e Clientes"
            style={{
              display: "inline-flex",
              flexWrap: "wrap",
              gap: "6px",
              padding: "5px",
              marginBottom: "20px",
              borderRadius: "12px",
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)"
            }}
          >
            {([
              { id: "clients" as const, label: "Empresas & Lojas", count: clients.length, icon: <Building2 size={15} /> },
              { id: "customers" as const, label: "Clientes Responsáveis", count: customers.length, icon: <Users size={15} /> },
              { id: "users" as const, label: "Logins & Acessos", count: users.length, icon: <UserCheck size={15} /> }
            ]).map(tab => {
              const active = currentNav === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => navigateSection(tab.id)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "8px 15px",
                    borderRadius: "9px",
                    border: active ? "1px solid #6d28d9" : "1px solid transparent",
                    background: active ? "linear-gradient(135deg, #7c3aed, #6d28d9)" : "transparent",
                    color: active ? "#ffffff" : "#475569",
                    fontSize: "13px",
                    fontWeight: active ? 700 : 600,
                    cursor: "pointer"
                  }}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  <span style={{
                    padding: "1px 7px",
                    borderRadius: "999px",
                    fontSize: "11px",
                    fontWeight: 700,
                    background: active ? "rgba(255,255,255,0.22)" : "#f1f5f9",
                    color: active ? "#ffffff" : "#64748b"
                  }}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {currentNav === "providers" && <ProvidersWorkspace />}
        {currentNav === "receipts" && (
          <ReceiptsAndPaymentsSection
            clients={clients}
            pixKey={pixConfig.pixKey}
            beneficiaryName={pixConfig.beneficiaryName}
            onOpenClientReceipts={(c) => setFinanceModalClient(c)}
            onSendWhatsappDirect={handleSendFinanceWhatsappDirect}
            sendingKey={sendingWhatsappKey}
          />
        )}
        {currentNav === "urls" && (
          <UrlsDirectorySection
            clients={clients}
            onNavigateSection={(sec) => {
              if (sec === "crm") navigateCrm(crmActiveTab || "atendimentos");
              else if (Object.hasOwn(MASTER_SECTIONS, sec)) navigateSection(sec as MasterSection);
            }}
            onSendWhatsappDirect={handleSendFinanceWhatsappDirect}
            sendingKey={sendingWhatsappKey}
          />
        )}
        {currentNav === "disparos" && (
          <WhatsappBroadcastSection
            mode="master"
            onNotice={(msg) => setNotice(msg)}
            onError={(msg) => setError(msg)}
          />
        )}
        {currentNav === "site_integrations" && (
          <SiteIntegrationsSection
            onNotice={(msg) => setNotice(msg)}
            onError={(msg) => setError(msg)}
            onTenantCreated={() => {
              void fetchClients();
            }}
          />
        )}
        {currentNav === "novidades" && (
          <MarketingUpdatesSection
            onNotice={(msg) => setNotice(msg)}
            onError={(msg) => setError(msg)}
            onOpenWhatsappBroadcast={() => navigateSection("disparos")}
          />
        )}
        {currentNav === "crm" && (
          <ClientWorkspace
            embedded
            initialTenant="novaesweb"
            activeTabOverride={crmActiveTab}
            onTabChange={navigateCrm}
          />
        )}

        {/* FILA DE SOLICITAÇÕES DE UPGRADE DOS CLIENTES */}
        {currentNav === "clients" && upgradeRequests.filter(r => r.status === "pending").length > 0 && (
          <div
            className="op-card"
            style={{
              marginBottom: "22px",
              padding: "18px 22px",
              border: "1px solid rgba(245, 158, 11, 0.5)",
              background: "#fffbeb"
            }}
          >
            <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px"}}>
              <Sparkles size={20} color="#b45309"/>
              <h3 style={{margin: 0, fontSize: "16px", fontWeight: 800, color: "#fef08a"}}>
                Solicitações de Upgrade Pendentes ({upgradeRequests.filter(r => r.status === "pending").length})
              </h3>
            </div>
            <div style={{display: "flex", flexDirection: "column", gap: "10px"}}>
              {upgradeRequests
                .filter(r => r.status === "pending")
                .map(reqItem => (
                  <div
                    key={reqItem.id}
                    style={{
                      padding: "12px 16px",
                      borderRadius: "10px",
                      background: "rgba(0,0,0,0.35)",
                      border: "1px solid rgba(245, 158, 11, 0.3)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "12px"
                    }}
                  >
                    <div>
                      <strong style={{color: "#0f172a", fontSize: "14px"}}>
                        {reqItem.storeName}
                      </strong>{" "}
                      {reqItem.reason?.includes("IMPLANTAÇÃO VIP") && (
                        <span style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          marginLeft: "6px",
                          marginRight: "6px",
                          padding: "2px 8px",
                          borderRadius: "6px",
                          background: "linear-gradient(135deg, #eab308, #ca8a04)",
                          color: "#000",
                          fontSize: "11px",
                          fontWeight: 900
                        }}>
                          ⭐ IMPLANTAÇÃO VIP (+R$ 197)
                        </span>
                      )}
                      <span style={{fontSize: "12px", color: "#475569"}}>
                        solicitou upgrade de <strong>{reqItem.currentPlanName}</strong> para{" "}
                        <strong style={{color: "#7c3aed"}}>{reqItem.targetPlanName}</strong>
                      </span>
                      {reqItem.reason && (
                        <small style={{display: "block", color: "#64748b", marginTop: "3px"}}>
                          Motivo/Recurso desejado: {reqItem.reason}
                        </small>
                      )}
                    </div>
                    <div style={{display: "flex", gap: "8px"}}>
                      <button
                        type="button"
                        className="op-primary"
                        disabled={resolvingUpgradeId === reqItem.id}
                        onClick={() => handleResolveUpgradeRequest(reqItem, "approved")}
                        style={{padding: "7px 14px", fontSize: "12px", background: "#00db8c", color: "#052e16", fontWeight: 800, borderRadius: "8px"}}
                      >
                        ✅ Aprovar &amp; Ativar {reqItem.targetPlanName}
                      </button>
                      <button
                        type="button"
                        className="op-refresh"
                        disabled={resolvingUpgradeId === reqItem.id}
                        onClick={() => handleResolveUpgradeRequest(reqItem, "rejected")}
                        style={{padding: "7px 12px", fontSize: "12px", color: "#f43f5e", borderRadius: "8px"}}
                      >
                        Recusar
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ===================== VIEW: PLANOS & FRANQUIAS ===================== */}
        {currentNav === "plans" && (
          <PlansSection
            plans={plans}
            clients={clients}
            clientCountsMap={clientCountsMap}
            planDistribution={planDistribution}
            onViewEnrolledStores={handleViewEnrolledStores}
            onOpenEditPlan={handleOpenEditPlan}
            onOpenDuplicate={handleOpenDuplicate}
            onTogglePlanStatus={handleTogglePlanStatus}
            onDeletePlan={handleDeletePlan}
            onDiscardDraft={handleDiscardDraft}
            onOpenAssignModal={handleOpenAssignModal}
          />
        )}

        {/* ===================== VIEW 1: CLIENTES RESPONSÁVEIS (ETAPA 1 — SEM SENHA/LOGIN) ===================== */}
        {currentNav === "customers" && (
          <section>
            {/* CARDS DE RESUMO DE CLIENTES */}
            <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px", marginBottom: "24px"}}>
              <div className="op-card" style={{padding: "18px"}}>
                <span style={{fontSize: "12px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px"}}>Total de Clientes</span>
                <strong style={{display: "block", fontSize: "28px", color: "#0f172a", marginTop: "4px"}}>{customers.length}</strong>
                <small style={{color: "#7c3aed", fontSize: "12px"}}>Titulares responsáveis cadastrados</small>
              </div>

              <div className="op-card" style={{padding: "18px"}}>
                <span style={{fontSize: "12px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px"}}>Aguardando Empresa</span>
                <strong style={{display: "block", fontSize: "28px", color: "#b45309", marginTop: "4px"}}>
                  {customers.filter(c => c.linkedStores.length === 0).length}
                </strong>
                <small style={{color: "#b45309", fontSize: "12px"}}>Prontos para criar loja na Etapa 2</small>
              </div>

              <div className="op-card" style={{padding: "18px"}}>
                <span style={{fontSize: "12px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px"}}>Com Empresa Ativa</span>
                <strong style={{display: "block", fontSize: "28px", color: "#059669", marginTop: "4px"}}>
                  {customers.filter(c => c.linkedStores.length > 0).length}
                </strong>
                <small style={{color: "#059669", fontSize: "12px"}}>Vinculados a 1 ou mais lojas</small>
              </div>

              <div className="op-card" style={{padding: "18px"}}>
                <span style={{fontSize: "12px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px"}}>Multi-Empresas</span>
                <strong style={{display: "block", fontSize: "28px", color: "#7c3aed", marginTop: "4px"}}>
                  {customers.filter(c => c.linkedStores.length > 1).length}
                </strong>
                <small style={{color: "#7c3aed", fontSize: "12px"}}>Responsáveis por múltiplas lojas</small>
              </div>
            </div>

            {/* FORMULÁRIO COMERCIAL DE CLIENTE RESPONSÁVEL (ETAPA 1 — SEM SENHA/LOGIN) */}
            {customerFormOpen && (
              <div className="op-card" style={{padding: "26px", marginBottom: "26px", border: "1px solid #7c3aed", boxShadow: "0 8px 30px rgba(124, 58, 237,0.15)"}}>
                <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px"}}>
                  <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                    <Users size={22} color="#7c3aed"/>
                    <h3 style={{margin: 0, fontSize: "20px", fontWeight: 800}}>
                      {editingCustomerId ? "Editar Cliente Responsável" : "1. Cadastrar Cliente Responsável (Dados Comerciais)"}
                    </h3>
                  </div>
                  <button type="button" className="op-refresh" onClick={handleResetCustomerForm} style={{padding: "4px 12px", fontSize: "12px"}}>
                    Cancelar
                  </button>
                </div>

                <p style={{fontSize: "13px", color: "#64748b", margin: "0 0 18px", lineHeight: "1.5"}}>
                  Cadastre apenas os dados comerciais do titular responsável (sem criar senha e sem exigir empresa neste momento). Depois, selecione este cliente em <strong>2. Empresas &amp; Lojas</strong>.
                </p>

                <form onSubmit={handleSaveCustomer} style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "18px"}}>
                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Nome Completo do Cliente *</label>
                    <input
                      type="text"
                      placeholder="Ex: Carlos Eduardo Silva"
                      value={customerFullName}
                      onChange={e => setCustomerFullName(e.target.value)}
                      required
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>E-mail Principal do Responsável *</label>
                    <input
                      type="email"
                      placeholder="carlos@empresa.com.br"
                      value={customerEmail}
                      onChange={e => setCustomerEmail(e.target.value)}
                      required
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>WhatsApp de Contato (com DDD)</label>
                    <input
                      type="tel"
                      placeholder="Ex: 51981964238"
                      value={customerWhatsapp}
                      onChange={e => setCustomerWhatsapp(e.target.value)}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>CPF ou CNPJ do Titular</label>
                    <input
                      type="text"
                      placeholder="000.000.000-00 ou 00.000.000/0000-00"
                      value={customerDocument}
                      onChange={e => setCustomerDocument(e.target.value)}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  <div style={{gridColumn: "1 / -1"}}>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Observações Comerciais (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ex: Sócio proprietário da rede de pizzarias, atendimento preferencial pelo WhatsApp"
                      value={customerNotes}
                      onChange={e => setCustomerNotes(e.target.value)}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  <div style={{gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: "12px"}}>
                    <button type="submit" className="op-primary" disabled={savingCustomer} style={{padding: "14px 28px", fontWeight: 700, borderRadius: "10px"}}>
                      {savingCustomer
                        ? "Salvando..."
                        : editingCustomerId
                          ? "Salvar Alterações do Cliente"
                          : "Salvar Cliente Responsável"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* BARRA DE BUSCA & FILTROS DE CLIENTES */}
            <div style={{display: "flex", gap: "14px", marginBottom: "20px", flexWrap: "wrap", alignItems: "center"}}>
              <div style={{position: "relative", flex: 1, minWidth: "260px"}}>
                <Search size={18} color="#8e87a2" style={{position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)"}}/>
                <input
                  type="text"
                  placeholder="Pesquisar cliente por nome, e-mail, WhatsApp ou CPF/CNPJ..."
                  value={customerSearchTerm}
                  onChange={e => setCustomerSearchTerm(e.target.value)}
                  style={{width: "100%", padding: "12px 14px 12px 42px", borderRadius: "10px", border: "1px solid #e2e8f0", background: "#f8fafc", color: "#0f172a", fontSize: "14px"}}
                />
              </div>

              <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                <button
                  type="button"
                  className={`op-filter-chip ${customerFilterStatus === "all" ? "active" : ""}`}
                  onClick={() => setCustomerFilterStatus("all")}
                >
                  Todos ({customers.length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${customerFilterStatus === "no_store" ? "active" : ""}`}
                  onClick={() => setCustomerFilterStatus("no_store")}
                >
                  Sem Empresa ({customers.filter(c => c.linkedStores.length === 0).length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${customerFilterStatus === "with_store" ? "active" : ""}`}
                  onClick={() => setCustomerFilterStatus("with_store")}
                >
                  Com Empresa ({customers.filter(c => c.linkedStores.length > 0).length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${customerFilterStatus === "multi_store" ? "active" : ""}`}
                  onClick={() => setCustomerFilterStatus("multi_store")}
                >
                  Multi-Empresas ({customers.filter(c => c.linkedStores.length > 1).length})
                </button>
              </div>
            </div>

            {/* LISTA DE CLIENTES RESPONSÁVEIS */}
            <div style={{display: "flex", flexDirection: "column", gap: "14px"}}>
              {loadingCustomers && customers.length === 0 ? (
                <CrmSectionSkeleton rows={4} />
              ) : filteredCustomers.length === 0 ? (
                <CrmEmptyState
                  icon={<Users size={26} />}
                  title={customerSearchTerm || customerFilterStatus !== "all" ? "Nenhum cliente corresponde aos filtros" : "Nenhum cliente responsável cadastrado"}
                  description={
                    customerSearchTerm || customerFilterStatus !== "all"
                      ? "Tente limpar a busca ou selecionar outro filtro para visualizar todos os clientes cadastrados."
                      : "Comece cadastrando o primeiro cliente responsável para depois vincular empresas e liberar o acesso ao CRM."
                  }
                  actionLabel={customerSearchTerm || customerFilterStatus !== "all" ? "Limpar filtros" : "Cadastrar Primeiro Cliente"}
                  onAction={() => {
                    if (customerSearchTerm || customerFilterStatus !== "all") {
                      setCustomerSearchTerm("");
                      setCustomerFilterStatus("all");
                    } else {
                      setCustomerFormOpen(true);
                    }
                  }}
                />
              ) : (
                filteredCustomers.map(cust => {
                  const hasStores = cust.linkedStores.length > 0;
                  return (
                    <div
                      key={cust.id}
                      className="op-card"
                      style={{
                        padding: "20px 24px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "18px",
                        borderLeft: hasStores ? "4px solid #00db8c" : "4px solid #fbbf24"
                      }}
                    >
                      <div style={{display: "flex", alignItems: "center", gap: "16px", minWidth: "260px"}}>
                        <div style={{
                          width: "48px", height: "48px", borderRadius: "12px",
                          background: hasStores ? "rgba(0,219,140,0.15)" : "rgba(124, 58, 237,0.15)",
                          display: "grid", placeItems: "center",
                          color: hasStores ? "#00db8c" : "#ec4899",
                          fontWeight: 800, fontSize: "18px"
                        }}>
                          {cust.name.slice(0, 2).toUpperCase()}
                        </div>

                        <div>
                          <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                            <strong style={{fontSize: "17px", color: "#0f172a"}}>{cust.name}</strong>
                            <span style={{
                              background: hasStores ? "rgba(0,219,140,0.2)" : "rgba(251,191,36,0.2)",
                              color: hasStores ? "#00db8c" : "#fbbf24",
                              padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700
                            }}>
                              {hasStores ? `${cust.linkedStores.length} EMPRESA(S)` : "AGUARDANDO EMPRESA"}
                            </span>
                            <span style={{
                              background: cust.hasLogin ? "rgba(168,85,247,0.2)" : "rgba(148,163,184,0.15)",
                              color: cust.hasLogin ? "#c084fc" : "#94a3b8",
                              padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700
                            }}>
                              {cust.hasLogin ? "🔑 LOGIN ATIVO" : "SEM LOGIN AINDA"}
                            </span>
                          </div>

                          <div style={{display: "flex", alignItems: "center", gap: "14px", marginTop: "4px", fontSize: "13px", color: "#475569", flexWrap: "wrap"}}>
                            <span>E-mail: <strong style={{color: "#0f172a"}}>{cust.email}</strong></span>
                            {cust.whatsapp && (
                              <span>• WhatsApp: <strong style={{color: "#059669"}}>{cust.whatsapp}</strong></span>
                            )}
                            {cust.document && (
                              <span>• CPF/CNPJ: <strong>{cust.document}</strong></span>
                            )}
                          </div>

                          {cust.notes && (
                            <div style={{marginTop: "4px", fontSize: "12px", color: "#64748b"}}>
                              Nota: {cust.notes}
                            </div>
                          )}

                          <div style={{marginTop: "8px", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap"}}>
                            <span style={{fontSize: "12px", color: "#64748b"}}>Empresas vinculadas:</span>
                            {cust.linkedStores.length === 0 ? (
                              <span style={{fontSize: "11.5px", color: "#b45309", background: "rgba(251,191,36,0.1)", padding: "2px 8px", borderRadius: "6px"}}>
                                Nenhuma empresa criada ainda
                              </span>
                            ) : (
                              cust.linkedStores.map(st => (
                                <span key={st.tenantId} style={{fontSize: "11.5px", color: "#a5b4fc", background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.3)", padding: "2px 8px", borderRadius: "6px", display: "inline-flex", alignItems: "center", gap: "4px"}}>
                                  <Building2 size={11}/> {st.tenantName} ({st.planName})
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                      </div>

                      <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                        <button
                          type="button"
                          className="op-primary"
                          onClick={() => handleStartStoreForCustomer(cust)}
                          style={{padding: "8px 14px", borderRadius: "8px", fontSize: "12px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px"}}
                        >
                          <Building2 size={14}/> {hasStores ? "+ Nova Empresa" : "Criar Empresa (Etapa 2)"}
                        </button>

                        <button
                          type="button"
                          className="op-refresh"
                          onClick={() => handleOpenEditCustomer(cust)}
                          style={{padding: "8px 12px", borderRadius: "8px", fontSize: "12px"}}
                        >
                          Editar
                        </button>

                        <button
                          type="button"
                          className="op-refresh"
                          onClick={() => handleDeleteCustomer(cust)}
                          style={{color: "#f43f5e", borderColor: "rgba(244,63,94,0.4)", padding: "8px 12px", borderRadius: "8px", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px"}}
                        >
                          <Trash2 size={14}/> Apagar
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* ===================== VIEW 3: LOGINS & ACESSOS (ETAPA 3 — SENHA, EMPRESA E PERMISSÕES) ===================== */}
        {currentNav === "users" && (
          <section>
            {/* CARDS DE RESUMO DE USUÁRIOS */}
            <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px", marginBottom: "24px"}}>
              <div className="op-card" style={{padding: "18px"}}>
                <span style={{fontSize: "12px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px"}}>Total de Logins</span>
                <strong style={{display: "block", fontSize: "28px", color: "#0f172a", marginTop: "4px"}}>{users.length}</strong>
                <small style={{color: "#7c3aed", fontSize: "12px"}}>Acessos autenticados no sistema</small>
              </div>

              <div className="op-card" style={{padding: "18px"}}>
                <span style={{fontSize: "12px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px"}}>Aguardando Loja</span>
                <strong style={{display: "block", fontSize: "28px", color: "#b45309", marginTop: "4px"}}>
                  {users.filter(u => u.status === "waiting_store").length}
                </strong>
                <small style={{color: "#b45309", fontSize: "12px"}}>Login sem empresa vinculada</small>
              </div>

              <div className="op-card" style={{padding: "18px"}}>
                <span style={{fontSize: "12px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px"}}>Lojas Vinculadas</span>
                <strong style={{display: "block", fontSize: "28px", color: "#059669", marginTop: "4px"}}>
                  {users.filter(u => u.status === "linked").length}
                </strong>
                <small style={{color: "#059669", fontSize: "12px"}}>Operando empresas ativas</small>
              </div>

              <div className="op-card" style={{padding: "18px"}}>
                <span style={{fontSize: "12px", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px"}}>Acessos Bloqueados</span>
                <strong style={{display: "block", fontSize: "28px", color: "#f43f5e", marginTop: "4px"}}>
                  {users.filter(u => u.status === "blocked").length}
                </strong>
                <small style={{color: "#f43f5e", fontSize: "12px"}}>Acesso suspenso pelo Master</small>
              </div>
            </div>

            {/* FORMULÁRIO DE CRIAR / VINCULAR LOGIN À EMPRESA (ETAPA 3) */}
            {userFormOpen && (
              <div className="op-card" style={{padding: "26px", marginBottom: "26px", border: "1px solid #a855f7", boxShadow: "0 8px 30px rgba(168,85,247,0.15)"}}>
                <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px"}}>
                  <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                    <UserPlus size={22} color="#7c3aed"/>
                    <h3 style={{margin: 0, fontSize: "20px", fontWeight: 800}}>3. Criar Login &amp; Vincular Acesso à Empresa</h3>
                  </div>
                  <button type="button" className="op-refresh" onClick={() => setUserFormOpen(false)} style={{padding: "4px 12px", fontSize: "12px"}}>
                    Cancelar
                  </button>
                </div>

                <p style={{fontSize: "13px", color: "#64748b", margin: "0 0 18px", lineHeight: "1.5"}}>
                  Selecione a empresa criada na Etapa 2, defina a senha de acesso do cliente e configure o perfil e as permissões de operação. Um mesmo cliente pode acessar múltiplas empresas com segurança.
                </p>

                <form onSubmit={handleCreateUser} style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "18px"}}>
                  {/* SELETOR DE EMPRESA / LOJA PARA VINCULAR O LOGIN */}
                  <div style={{gridColumn: "1 / -1", background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.3)", borderRadius: "10px", padding: "16px"}}>
                    <label style={{fontSize: "13px", fontWeight: 700, color: "#0f172a", display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px"}}>
                      <Building2 size={16} color="#7c3aed"/> Empresa / Loja para Vincular o Acesso
                    </label>
                    <select
                      value={selectedLoginTenantId}
                      onChange={e => {
                        const tid = e.target.value;
                        setSelectedLoginTenantId(tid);
                        const foundStore = clients.find(c => c.id === tid);
                        if (foundStore) {
                          const foundCust = customers.find(
                            cust => cust.id === foundStore.customerId || (foundStore.email && cust.email.toLowerCase() === foundStore.email.toLowerCase())
                          );
                          setUserFullName(foundStore.ownerName || foundCust?.name || foundStore.name);
                          if (foundStore.email && foundStore.email !== "—") {
                            setUserEmail(foundStore.email);
                          } else if (foundCust?.email) {
                            setUserEmail(foundCust.email);
                          }
                          setUserWhatsapp(foundStore.businessDetails?.businessWhatsapp || foundCust?.whatsapp || "");
                        }
                      }}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a", fontSize: "14px"}}
                    >
                      <option value="">-- Selecione a Empresa / Loja Criada --</option>
                      {clients.filter(c => !c.isMasterOwnTenant).map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {c.ownerName ? `Cliente: ${c.ownerName}` : c.email} ({c.plan.name}) {c.hasLogin === false ? "• [Aguardando Login 🔑]" : "• [Com Login]"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Nome Completo do Responsável *</label>
                    <input
                      type="text"
                      placeholder="Ex: Carlos Eduardo Silva"
                      value={userFullName}
                      onChange={e => setUserFullName(e.target.value)}
                      required
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>E-mail de Login do Cliente *</label>
                    <input
                      type="email"
                      placeholder="carlos@empresa.com.br"
                      value={userEmail}
                      onChange={e => setUserEmail(e.target.value)}
                      required
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>WhatsApp de Contato &amp; Recuperação (com DDD) *</label>
                    <input
                      type="tel"
                      placeholder="Ex: 51981964238"
                      value={userWhatsapp}
                      onChange={e => setUserWhatsapp(e.target.value)}
                      required
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                    <small style={{color: "#64748b", fontSize: "11px"}}>Usado para envio de códigos de recuperação e avisos de acesso.</small>
                  </div>

                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Papel / Nível de Acesso na Empresa</label>
                    <select
                      value={userAccessRole}
                      onChange={e => {
                        const r = e.target.value as "owner" | "admin" | "agent" | "viewer";
                        setUserAccessRole(r);
                        setUserPermissions(applyRolePresetPermissions(r));
                      }}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    >
                      <option value="owner">Titular / Proprietário (Acesso Total)</option>
                      <option value="admin">Administrador / Gerente</option>
                      <option value="agent">Operador de Atendimento</option>
                      <option value="viewer">Visualizador / Auditoria</option>
                    </select>
                  </div>

                  {/* PERMISSÕES GRANULARES DO ACESSO */}
                  <div style={{gridColumn: "1 / -1", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "14px 16px"}}>
                    <span style={{fontSize: "12px", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "10px"}}>
                      Permissões Liberadas neste Acesso
                    </span>
                    <div style={{display: "flex", flexWrap: "wrap", gap: "16px"}}>
                      <label style={{display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#334155", cursor: "pointer"}}>
                        <input
                          type="checkbox"
                          checked={userPermissions.canManageAi}
                          onChange={e => setUserPermissions({...userPermissions, canManageAi: e.target.checked})}
                        />
                        Treinar IA &amp; Base de Conhecimento
                      </label>
                      <label style={{display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#334155", cursor: "pointer"}}>
                        <input
                          type="checkbox"
                          checked={userPermissions.canManageWhatsapp}
                          onChange={e => setUserPermissions({...userPermissions, canManageWhatsapp: e.target.checked})}
                        />
                        Conectar WhatsApp &amp; Atender Chat
                      </label>
                      <label style={{display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#334155", cursor: "pointer"}}>
                        <input
                          type="checkbox"
                          checked={userPermissions.canManageTeam}
                          onChange={e => setUserPermissions({...userPermissions, canManageTeam: e.target.checked})}
                        />
                        Gerenciar Equipe &amp; Horários
                      </label>
                      <label style={{display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#334155", cursor: "pointer"}}>
                        <input
                          type="checkbox"
                          checked={userPermissions.canViewReports}
                          onChange={e => setUserPermissions({...userPermissions, canViewReports: e.target.checked})}
                        />
                        Relatórios &amp; Métricas
                      </label>
                      <label style={{display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#334155", cursor: "pointer"}}>
                        <input
                          type="checkbox"
                          checked={userPermissions.canManageBilling}
                          onChange={e => setUserPermissions({...userPermissions, canManageBilling: e.target.checked})}
                        />
                        Plano, Faturas &amp; Recargas PIX
                      </label>
                    </div>
                  </div>

                  <div style={{gridColumn: "1 / -1", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "18px", background: "rgba(168,85,247,0.06)", padding: "16px", borderRadius: "10px", border: "1px dashed rgba(168,85,247,0.3)"}}>
                    <div>
                      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px"}}>
                        <label style={{fontSize: "13px", color: "var(--muted)"}}>Senha Inicial *</label>
                        <button
                          type="button"
                          onClick={handleGenerateStrongPassword}
                          style={{background: "none", border: "none", color: "#7c3aed", fontSize: "12px", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: "4px"}}
                        >
                          <Sparkles size={13}/> 🎲 Gerar Senha Forte
                        </button>
                      </div>
                      <div style={{position: "relative"}}>
                        <input
                          type={showUserPassword ? "text" : "password"}
                          placeholder="Mínimo 6 dígitos"
                          value={userInitialPassword}
                          onChange={e => setUserInitialPassword(e.target.value)}
                          required={!users.some(u => u.email.trim().toLowerCase() === userEmail.trim().toLowerCase())}
                          minLength={6}
                          style={{width: "100%", padding: "12px 40px 12px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                        />
                        <button
                          type="button"
                          onClick={() => setShowUserPassword(!showUserPassword)}
                          style={{position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "#64748b", cursor: "pointer"}}
                        >
                          {showUserPassword ? <EyeOff size={16}/> : <Eye size={16}/>}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Confirmar Senha *</label>
                      <input
                        type={showUserPassword ? "text" : "password"}
                        placeholder="Repita a senha inicial"
                        value={userConfirmPassword}
                        onChange={e => setUserConfirmPassword(e.target.value)}
                        required={!users.some(u => u.email.trim().toLowerCase() === userEmail.trim().toLowerCase())}
                        minLength={6}
                        style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                      />
                    </div>
                  </div>

                  <div style={{gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "6px"}}>
                    <button type="submit" className="op-primary" disabled={creatingUser} style={{padding: "14px 28px", fontWeight: 700, borderRadius: "10px", background: "linear-gradient(135deg, #a855f7, #7c3aed)"}}>
                      {creatingUser ? "Ativando Login e Permissões..." : "Ativar Login & Permissões"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* BARRA DE FILTROS & BUSCA DE USUÁRIOS */}
            <div style={{display: "flex", gap: "14px", marginBottom: "20px", flexWrap: "wrap", alignItems: "center"}}>
              <div style={{position: "relative", flex: 1, minWidth: "260px"}}>
                <Search size={18} color="#8e87a2" style={{position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)"}}/>
                <input
                  type="text"
                  placeholder="Pesquisar por nome, e-mail ou WhatsApp..."
                  value={userSearchTerm}
                  onChange={e => setUserSearchTerm(e.target.value)}
                  style={{width: "100%", padding: "12px 14px 12px 42px", borderRadius: "10px", border: "1px solid #e2e8f0", background: "#f8fafc", color: "#0f172a", fontSize: "14px"}}
                />
              </div>

              <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                <button
                  type="button"
                  className={`op-filter-chip ${userFilterStatus === "all" ? "active" : ""}`}
                  onClick={() => setUserFilterStatus("all")}
                >
                  Todos ({users.length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${userFilterStatus === "waiting_store" ? "active" : ""}`}
                  onClick={() => setUserFilterStatus("waiting_store")}
                  style={{borderColor: userFilterStatus === "waiting_store" ? "#fbbf24" : undefined}}
                >
                  Aguardando Loja ({users.filter(u => u.status === "waiting_store").length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${userFilterStatus === "linked" ? "active" : ""}`}
                  onClick={() => setUserFilterStatus("linked")}
                  style={{borderColor: userFilterStatus === "linked" ? "#00db8c" : undefined}}
                >
                  Vinculados ({users.filter(u => u.status === "linked").length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${userFilterStatus === "blocked" ? "active" : ""}`}
                  onClick={() => setUserFilterStatus("blocked")}
                  style={{borderColor: userFilterStatus === "blocked" ? "#f43f5e" : undefined}}
                >
                  Bloqueados ({users.filter(u => u.status === "blocked").length})
                </button>
              </div>
            </div>

            {/* LISTA DE USUÁRIOS */}
            <div style={{display: "flex", flexDirection: "column", gap: "14px"}}>
              {loadingUsers && users.length === 0 ? (
                <CrmSectionSkeleton rows={4} />
              ) : filteredUsers.length === 0 ? (
                <CrmEmptyState
                  icon={<UserCheck size={26} />}
                  title={userSearchTerm || userFilterStatus !== "all" ? "Nenhum login encontrado" : "Nenhum acesso criado ainda"}
                  description={
                    userSearchTerm || userFilterStatus !== "all"
                      ? "Nenhum usuário corresponde à pesquisa ou filtro atual. Limpe os filtros para ver todos os logins."
                      : "Crie logins de acesso para que seus clientes consigam entrar no Painel do Cliente com e-mail e senha."
                  }
                  actionLabel={userSearchTerm || userFilterStatus !== "all" ? "Limpar filtros" : "Criar Primeiro Login"}
                  onAction={() => {
                    if (userSearchTerm || userFilterStatus !== "all") {
                      setUserSearchTerm("");
                      setUserFilterStatus("all");
                    } else {
                      setUserFormOpen(true);
                    }
                  }}
                />
              ) : (
                filteredUsers.map(user => {
                  const isBlocked = user.isBlocked || user.status === "blocked";
                  const isWaitingStore = user.status === "waiting_store";

                  return (
                    <div
                      key={user.id}
                      className="op-card"
                      style={{
                        padding: "20px 24px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "18px",
                        borderLeft: isBlocked ? "4px solid #f43f5e" : isWaitingStore ? "4px solid #fbbf24" : "4px solid #00db8c"
                      }}
                    >
                      <div style={{display: "flex", alignItems: "center", gap: "16px", minWidth: "260px"}}>
                        <div style={{
                          width: "48px", height: "48px", borderRadius: "12px",
                          background: isBlocked ? "rgba(239, 68, 68, 0.08)" : isWaitingStore ? "rgba(251,191,36,0.15)" : "rgba(0,219,140,0.15)",
                          display: "grid", placeItems: "center",
                          color: isBlocked ? "#f43f5e" : isWaitingStore ? "#fbbf24" : "#00db8c",
                          fontWeight: 800, fontSize: "18px"
                        }}>
                          {user.name.slice(0, 2).toUpperCase()}
                        </div>

                        <div>
                          <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                            <strong style={{fontSize: "17px", color: "#0f172a"}}>{user.name}</strong>
                            <span style={{
                              background: isBlocked ? "rgba(244,63,94,0.2)" : isWaitingStore ? "rgba(251,191,36,0.2)" : "rgba(0,219,140,0.2)",
                              color: isBlocked ? "#f43f5e" : isWaitingStore ? "#fbbf24" : "#00db8c",
                              padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700
                            }}>
                              {isBlocked ? "ACESSO BLOQUEADO" : isWaitingStore ? "AGUARDANDO VINCULAÇÃO" : "VINCULADO"}
                            </span>
                            {user.accessRole && (
                              <span style={{
                                background: "rgba(168,85,247,0.2)",
                                color: "#7c3aed",
                                padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700
                              }}>
                                Perfil: {user.accessRole.toUpperCase()}
                              </span>
                            )}
                          </div>

                          <div style={{display: "flex", alignItems: "center", gap: "14px", marginTop: "4px", fontSize: "13px", color: "#475569", flexWrap: "wrap"}}>
                            <span>E-mail: <strong style={{color: "#0f172a"}}>{user.email}</strong></span>
                            {user.whatsapp && (
                              <span>• WhatsApp: <strong style={{color: "#059669"}}>{user.whatsapp}</strong></span>
                            )}
                          </div>

                          {/* Lojas Vinculadas */}
                          <div style={{marginTop: "8px", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap"}}>
                            <span style={{fontSize: "12px", color: "#64748b"}}>Empresas ({user.linkedTenants.length}):</span>
                            {user.linkedTenants.length === 0 ? (
                              <span style={{fontSize: "11.5px", color: "#b45309", background: "rgba(251,191,36,0.1)", padding: "2px 8px", borderRadius: "6px"}}>
                                Nenhuma loja vinculada até o momento
                              </span>
                            ) : (
                              user.linkedTenants.map(t => (
                                <span key={t.tenantId} style={{fontSize: "11.5px", color: "#a5b4fc", background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.3)", padding: "2px 8px", borderRadius: "6px", display: "inline-flex", alignItems: "center", gap: "6px"}}>
                                  <Building2 size={11}/> {t.tenantName} ({t.planName})
                                  {user.linkedTenants.length > 1 && (
                                    <button
                                      type="button"
                                      title="Desvincular esta empresa deste login"
                                      onClick={() => handleUnlinkStoreFromUser(user, t.tenantId, t.tenantName)}
                                      style={{background: "none", border: "none", color: "#e11d48", cursor: "pointer", padding: 0, fontSize: "11px", fontWeight: 800}}
                                    >
                                      ×
                                    </button>
                                  )}
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Ações do Usuário */}
                      <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                        <button
                          type="button"
                          className="op-refresh"
                          onClick={() => {
                            setLinkStoreModalUser(user);
                            setLinkStoreTenantId("");
                            setLinkStoreRole("owner");
                          }}
                          style={{padding: "8px 12px", borderRadius: "8px", fontSize: "12px", fontWeight: 700, color: "#7c3aed", borderColor: "rgba(168,85,247,0.4)", display: "flex", alignItems: "center", gap: "6px"}}
                        >
                          <Building2 size={14}/> + Vincular Empresa
                        </button>

                        <button
                          type="button"
                          className="op-refresh"
                          onClick={() => {
                            setPermModalUser(user);
                            setPermModalRole(user.accessRole || "owner");
                            setPermModalFlags(
                              user.permissions || {
                                canManageAi: true,
                                canManageWhatsapp: true,
                                canManageTeam: true,
                                canViewReports: true,
                                canManageBilling: true
                              }
                            );
                          }}
                          style={{padding: "8px 12px", borderRadius: "8px", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px"}}
                        >
                          <ShieldCheck size={14}/> Permissões
                        </button>

                        <button
                          type="button"
                          className="op-refresh"
                          title="Enviar Mensagem de Acesso via WhatsApp"
                          onClick={() => {
                            setWhatsappModalData({
                              clientName: user.name,
                              storeName: user.linkedTenants[0]?.tenantName || "Sua Loja",
                              email: user.email,
                              phone: user.whatsapp
                            });
                          }}
                          style={{color: "#22c55e", borderColor: "rgba(34,197,94,0.4)", background: "rgba(34,197,94,0.1)", display: "flex", alignItems: "center", gap: "6px", padding: "8px 12px", borderRadius: "8px", fontSize: "12px"}}
                        >
                          <Smartphone size={14}/> Enviar Acesso
                        </button>

                        <button
                          type="button"
                          className="op-refresh"
                          onClick={() => handleToggleBlockUser(user)}
                          style={{color: isBlocked ? "#00db8c" : "#f43f5e", borderColor: isBlocked ? "rgba(0,219,140,0.4)" : "rgba(244,63,94,0.4)", padding: "8px 12px", borderRadius: "8px", fontSize: "12px"}}
                        >
                          {isBlocked ? "Reativar" : "Bloquear"}
                        </button>

                        <button
                          type="button"
                          className="op-refresh"
                          title="Apagar login permanentemente"
                          onClick={() => handleDeleteUser(user)}
                          style={{color: "#f43f5e", borderColor: "rgba(244,63,94,0.4)", padding: "8px 12px", borderRadius: "8px", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px"}}
                        >
                          <Trash2 size={14}/> Apagar
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* MODAL: VINCULAR EMPRESA ADICIONAL AO LOGIN */}
            {linkStoreModalUser && (
              <div className="nw-modal-backdrop" onClick={() => setLinkStoreModalUser(null)}>
                <div className="op-card nw-modal-card" style={{maxWidth: "480px", width: "100%", padding: "24px"}} onClick={e => e.stopPropagation()}>
                  <h3 style={{margin: "0 0 8px", fontSize: "18px", fontWeight: 800}}>
                    Vincular Empresa a {linkStoreModalUser.name}
                  </h3>
                  <p style={{margin: "0 0 16px", fontSize: "13px", color: "#64748b"}}>
                    Permite que este mesmo login acesse e gerencie mais de uma empresa no painel com alternador seguro de loja.
                  </p>
                  <form onSubmit={handleLinkStoreToExistingUser} style={{display: "flex", flexDirection: "column", gap: "14px"}}>
                    <div>
                      <label style={{fontSize: "12px", color: "#475569", display: "block", marginBottom: "4px"}}>Selecione a Empresa *</label>
                      <select
                        value={linkStoreTenantId}
                        onChange={e => setLinkStoreTenantId(e.target.value)}
                        required
                        style={{width: "100%", padding: "11px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                      >
                        <option value="">-- Escolha uma empresa --</option>
                        {clients
                          .filter(c => !c.isMasterOwnTenant && !linkStoreModalUser.linkedTenants.some(lt => lt.tenantId === c.id))
                          .map(c => (
                            <option key={c.id} value={c.id}>{c.name} ({c.plan.name})</option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label style={{fontSize: "12px", color: "#475569", display: "block", marginBottom: "4px"}}>Papel na Empresa</label>
                      <select
                        value={linkStoreRole}
                        onChange={e => setLinkStoreRole(e.target.value as "owner" | "admin" | "agent" | "viewer")}
                        style={{width: "100%", padding: "11px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                      >
                        <option value="owner">Titular / Proprietário</option>
                        <option value="admin">Administrador</option>
                        <option value="agent">Operador</option>
                        <option value="viewer">Visualizador</option>
                      </select>
                    </div>
                    <div style={{display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px"}}>
                      <button type="button" className="op-refresh" onClick={() => setLinkStoreModalUser(null)}>Cancelar</button>
                      <button type="submit" className="op-primary" disabled={linkingStoreLoading || !linkStoreTenantId}>
                        {linkingStoreLoading ? "Vinculando..." : "Confirmar Vínculo"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* MODAL: EDITAR PERMISSÕES DO LOGIN */}
            {permModalUser && (
              <div className="nw-modal-backdrop" onClick={() => setPermModalUser(null)}>
                <div className="op-card nw-modal-card" style={{maxWidth: "500px", width: "100%", padding: "24px"}} onClick={e => e.stopPropagation()}>
                  <h3 style={{margin: "0 0 8px", fontSize: "18px", fontWeight: 800}}>
                    Permissões de Acesso — {permModalUser.name}
                  </h3>
                  <form onSubmit={handleSaveUserPermissions} style={{display: "flex", flexDirection: "column", gap: "14px"}}>
                    <div>
                      <label style={{fontSize: "12px", color: "#475569", display: "block", marginBottom: "4px"}}>Papel / Nível</label>
                      <select
                        value={permModalRole}
                        onChange={e => {
                          const r = e.target.value as "owner" | "admin" | "agent" | "viewer";
                          setPermModalRole(r);
                          setPermModalFlags(applyRolePresetPermissions(r));
                        }}
                        style={{width: "100%", padding: "11px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                      >
                        <option value="owner">Titular / Proprietário</option>
                        <option value="admin">Administrador</option>
                        <option value="agent">Operador de Atendimento</option>
                        <option value="viewer">Visualizador</option>
                      </select>
                    </div>
                    <div style={{display: "flex", flexDirection: "column", gap: "10px", background: "#f8fafc", padding: "14px", borderRadius: "8px"}}>
                      <label style={{display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#334155"}}>
                        <input type="checkbox" checked={permModalFlags.canManageAi} onChange={e => setPermModalFlags({...permModalFlags, canManageAi: e.target.checked})}/>
                        Treinar IA &amp; Base de Conhecimento
                      </label>
                      <label style={{display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#334155"}}>
                        <input type="checkbox" checked={permModalFlags.canManageWhatsapp} onChange={e => setPermModalFlags({...permModalFlags, canManageWhatsapp: e.target.checked})}/>
                        Conectar WhatsApp &amp; Atender Conversas
                      </label>
                      <label style={{display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#334155"}}>
                        <input type="checkbox" checked={permModalFlags.canManageTeam} onChange={e => setPermModalFlags({...permModalFlags, canManageTeam: e.target.checked})}/>
                        Gerenciar Equipe &amp; Horários
                      </label>
                      <label style={{display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#334155"}}>
                        <input type="checkbox" checked={permModalFlags.canViewReports} onChange={e => setPermModalFlags({...permModalFlags, canViewReports: e.target.checked})}/>
                        Visualizar Relatórios &amp; CSAT
                      </label>
                      <label style={{display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#334155"}}>
                        <input type="checkbox" checked={permModalFlags.canManageBilling} onChange={e => setPermModalFlags({...permModalFlags, canManageBilling: e.target.checked})}/>
                        Gerenciar Assinatura, Planos &amp; Recargas PIX
                      </label>
                    </div>
                    <div style={{display: "flex", justifyContent: "flex-end", gap: "10px"}}>
                      <button type="button" className="op-refresh" onClick={() => setPermModalUser(null)}>Cancelar</button>
                      <button type="submit" className="op-primary" disabled={savingPermModal}>
                        {savingPermModal ? "Salvando..." : "Salvar Permissões"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ===================== VIEW: EMPRESAS & LOJAS ===================== */}
        {currentNav === "clients" && (
          <section>
            {/* FORMULÁRIO DE CADASTRO DE LOJA (ETAPA 2) */}
            {formOpen && (
              <div className="op-card" style={{padding: "26px", marginBottom: "26px", border: "1px solid #7c3aed", boxShadow: "0 8px 30px rgba(124, 58, 237,0.15)"}}>
                <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px"}}>
                  <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                    <PlusCircle size={22} color="#7c3aed"/>
                    <h3 style={{margin: 0, fontSize: "20px", fontWeight: 800}}>Cadastrar Nova Empresa / Loja</h3>
                  </div>
                  <button type="button" className="op-refresh" onClick={() => setFormOpen(false)} style={{padding: "4px 12px", fontSize: "12px"}}>
                    Cancelar
                  </button>
                </div>

                <form onSubmit={handleCreateClient} style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "18px"}}>
                  {/* SELETOR DE CLIENTE RESPONSÁVEL (BUSCA DA TABELA/CATÁLOGO DE CLIENTES — ETAPA 1) */}
                  <div style={{gridColumn: "1 / -1", background: "rgba(124, 58, 237,0.06)", border: "1px solid rgba(124, 58, 237,0.25)", borderRadius: "10px", padding: "16px"}}>
                    <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "6px"}}>
                      <label style={{fontSize: "13px", fontWeight: 700, color: "#0f172a", display: "flex", alignItems: "center", gap: "6px"}}>
                        <UserCheck size={16} color="#7c3aed"/> Selecionar Cliente Responsável (Cadastrado em 1. Clientes)
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          navigateSection("customers");
                          setCustomerFormOpen(true);
                        }}
                        style={{background: "none", border: "none", color: "#7c3aed", fontSize: "12px", fontWeight: 700, cursor: "pointer", textDecoration: "underline"}}
                      >
                        + Cadastrar Novo Cliente Primeiro (Etapa 1)
                      </button>
                    </div>

                    <select
                      value={selectedCustomerId}
                      onChange={e => {
                        const cid = e.target.value;
                        setSelectedCustomerId(cid);
                        const foundCust = customers.find(c => c.id === cid);
                        if (foundCust) {
                          setSelectedUserId(foundCust.loginUserId || "");
                          setEmail(foundCust.email);
                          if (foundCust.whatsapp) setBusinessWhatsapp(foundCust.whatsapp);
                          if (foundCust.document) setClientDocument(foundCust.document);
                          if (!storeName) setStoreName(`Empresa ${foundCust.name.split(" ")[0]}`);
                        } else {
                          setSelectedUserId("");
                        }
                      }}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a", fontSize: "14px"}}
                    >
                      <option value="">-- Selecione o Cliente Responsável na Lista --</option>
                      {customers.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {c.email} {c.whatsapp ? `(WhatsApp: ${c.whatsapp})` : ""} {c.linkedStores.length > 0 ? `• [${c.linkedStores.length} empresa(s)]` : "• [Aguardando Empresa ⭐]"}
                        </option>
                      ))}
                    </select>

                    {selectedCustomerId && (() => {
                      const selCust = customers.find(c => c.id === selectedCustomerId);
                      if (!selCust) return null;
                      return (
                        <div style={{marginTop: "10px", padding: "10px 14px", borderRadius: "8px", background: "rgba(0,219,140,0.1)", border: "1px solid rgba(0,219,140,0.3)", display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", color: "#b9f5dc"}}>
                          <CheckCircle2 size={16} color="#059669"/>
                          <span>
                            Cliente Responsável selecionado: <strong>{selCust.name}</strong> ({selCust.email}).{" "}
                            {selCust.hasLogin
                              ? "Este cliente já possui login ativo e esta nova empresa será adicionada ao mesmo acesso automaticamente."
                              : "Após criar a empresa e definir o plano, ative a senha e as permissões em 3. Logins & Acessos."}
                          </span>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Nome da Loja */}
                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Nome da Loja / Empresa *</label>
                    <input
                      type="text"
                      placeholder="Ex: Pizzaria Forno Nobre"
                      value={storeName}
                      onChange={e => setStoreName(e.target.value)}
                      required
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  {/* WhatsApp Comercial */}
                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>WhatsApp Comercial da Loja</label>
                    <input
                      type="tel"
                      placeholder="Ex: 51999998888"
                      value={businessWhatsapp}
                      onChange={e => setBusinessWhatsapp(e.target.value)}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  {/* Nicho / Segmento */}
                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Nicho / Segmento do Negócio</label>
                    <input
                      type="text"
                      placeholder="Ex: Pizzaria / Delivery, Clínica, Loja de Roupas"
                      value={niche}
                      onChange={e => setNiche(e.target.value)}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  {/* CPF / CNPJ */}
                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>CPF ou CNPJ</label>
                    <input
                      type="text"
                      placeholder="00.000.000/0000-00"
                      value={clientDocument}
                      onChange={e => setClientDocument(e.target.value)}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  {/* Nome da Assistente IA */}
                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Nome da Assistente IA (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ex: Sofia (padrão)"
                      value={agentName}
                      onChange={e => setAgentName(e.target.value)}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  {/* Fallback de E-mail & Senha apenas quando não seleciona cliente prévio da Etapa 1 */}
                  {!selectedUserId && !selectedCustomerId && (
                    <>
                      <div>
                        <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>E-mail do Responsável (Opcional se selecionar Cliente acima)</label>
                        <input
                          type="email"
                          placeholder="contato@empresa.com.br"
                          value={email}
                          onChange={e => setEmail(e.target.value)}
                          style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                        />
                      </div>

                      <div>
                        <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Senha Inicial (Opcional — recomendável criar na Etapa 3)</label>
                        <input
                          type="password"
                          placeholder="Deixe em branco para criar na Etapa 3 (Logins & Acessos)"
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          minLength={6}
                          style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                        />
                      </div>
                    </>
                  )}

                  {/* Plano Comercial */}
                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Plano Comercial</label>
                    <select
                      value={planName}
                      onChange={e => {
                        if (e.target.value === "crm-trial" || e.target.value === "Teste Grátis (7 Dias)") {
                          setPlanName("Grátis 7 dias");
                          setPlanPrice("0,00");
                          setQuotaLimit(50);
                          const trialExp = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
                          setDueDate(trialExp);
                          setPaymentStatus("paid");
                          return;
                        }
                        const sel = plans.find(p => p.name === e.target.value);
                        if (sel) {
                          setPlanName(sel.name);
                          setPlanPrice(sel.price);
                          setQuotaLimit(sel.quotaLimit);
                        }
                      }}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    >
                      <option value="Teste Grátis (7 Dias)">🎁 Teste Grátis (7 Dias — 50 respostas IA)</option>
                      {plans.filter(p => p.id !== "crm-trial" && p.isActive !== false).map(p => (
                        <option key={p.id} value={p.name}>
                          {p.name} — R$ {p.price}/mês ({p.quotaLimit.toLocaleString("pt-BR")} msgs)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Primeiro Vencimento</label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={e => setDueDate(e.target.value)}
                      required
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>

                  <div>
                    <label style={{fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px"}}>Status do Pagamento</label>
                    <select
                      value={paymentStatus}
                      onChange={e => setPaymentStatus(e.target.value as "paid" | "pending")}
                      style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    >
                      <option value="paid">PAGO (Acesso Liberado)</option>
                      <option value="pending">PENDENTE (Aguardando)</option>
                    </select>
                  </div>

                  <div style={{gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: "10px", padding: "10px 0"}}>
                    <input
                      type="checkbox"
                      id="autoBlock"
                      checked={autoBlock}
                      onChange={e => setAutoBlock(e.target.checked)}
                      style={{width: "18px", height: "18px", accentColor: "#ec4899"}}
                    />
                    <label htmlFor="autoBlock" style={{fontSize: "14px", color: "#334155", cursor: "pointer"}}>
                      <strong>Bloqueio Automático por Inadimplência:</strong> Suspender automaticamente as respostas da IA caso a mensalidade vença sem confirmação de pagamento.
                    </label>
                  </div>

                  <div style={{gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: "12px"}}>
                    <button type="submit" className="op-primary" disabled={creating} style={{padding: "14px 28px", fontWeight: 700, borderRadius: "10px"}}>
                      {creating ? "Criando e Vinculando..." : "Confirmar Criação da Loja"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* BARRA DE FILTROS & BUSCA */}
            <div style={{display: "flex", gap: "14px", marginBottom: "20px", flexWrap: "wrap", alignItems: "center"}}>
              <div style={{position: "relative", flex: 1, minWidth: "260px"}}>
                <Search size={18} color="#8e87a2" style={{position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)"}}/>
                <input
                  type="text"
                  placeholder="Pesquisar loja por nome ou e-mail..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  style={{width: "100%", padding: "12px 14px 12px 42px", borderRadius: "10px", border: "1px solid #e2e8f0", background: "#f8fafc", color: "#0f172a", fontSize: "14px"}}
                />
              </div>

              <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                <button
                  type="button"
                  className={`op-filter-chip ${filterStatus === "all" ? "active" : ""}`}
                  onClick={() => setFilterStatus("all")}
                >
                  Todos ({clients.length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${filterStatus === "site_signup" ? "active" : ""}`}
                  onClick={() => setFilterStatus("site_signup")}
                  style={{borderColor: filterStatus === "site_signup" ? "#7c3aed" : undefined}}
                >
                  🌐 Cadastros do Site ({clients.filter(c => c.signupSource === "self_service_trial" || (c.businessDetails as Record<string, string> | undefined)?.signupSource === "self_service_trial").length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${filterStatus === "site_only" ? "active" : ""}`}
                  onClick={() => setFilterStatus("site_only")}
                  style={{borderColor: filterStatus === "site_only" ? "#0284c7" : undefined}}
                >
                  🛍️ Empresas de Site ({clients.filter(c => Boolean(c.isSiteOnly || c.accountType === "site_only" || c.plan?.planId === "site-integration-only")).length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${filterStatus === "trial_active" ? "active" : ""}`}
                  onClick={() => setFilterStatus("trial_active")}
                  style={{borderColor: filterStatus === "trial_active" ? "#9333ea" : undefined}}
                >
                  Em Teste 7d ({clients.filter(c => Boolean(c.plan.isTrial) && c.plan.trialStatus !== "expired" && c.plan.trialStatus !== "quota_exhausted").length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${filterStatus === "trial_expired" ? "active" : ""}`}
                  onClick={() => setFilterStatus("trial_expired")}
                  style={{borderColor: filterStatus === "trial_expired" ? "#e11d48" : undefined}}
                >
                  Teste Expirado ({clients.filter(c => Boolean(c.plan.isTrial) && (c.plan.trialStatus === "expired" || c.plan.trialStatus === "quota_exhausted")).length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${filterStatus === "paid_clients" ? "active" : ""}`}
                  onClick={() => setFilterStatus("paid_clients")}
                  style={{borderColor: filterStatus === "paid_clients" ? "#059669" : undefined}}
                >
                  💳 Pagantes ({clients.filter(c => (!c.plan.isTrial && c.plan.status === "paid" && !c.isMasterOwnTenant) || (c.asaasBilling?.invoices || []).some(i => i.status === "RECEIVED" || i.status === "CONFIRMED") || (c.paymentHistory || []).length > 0).length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${filterStatus === "active" ? "active" : ""}`}
                  onClick={() => setFilterStatus("active")}
                >
                  Em Dia ({clients.filter(c => c.status === "active" && !c.plan.isOverdue).length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${filterStatus === "overdue" ? "active" : ""}`}
                  onClick={() => setFilterStatus("overdue")}
                  style={{borderColor: filterStatus === "overdue" ? "#f59e0b" : undefined}}
                >
                  Atrasados ({clients.filter(c => c.plan.isOverdue).length})
                </button>
                <button
                  type="button"
                  className={`op-filter-chip ${filterStatus === "suspended" ? "active" : ""}`}
                  onClick={() => setFilterStatus("suspended")}
                  style={{borderColor: filterStatus === "suspended" ? "#f43f5e" : undefined}}
                >
                  Bloqueados ({clients.filter(c => c.status === "suspended").length})
                </button>
                <select
                  aria-label="Filtrar empresas por plano"
                  value={filterPlan}
                  onChange={e => setFilterPlan(e.target.value)}
                  style={{
                    padding: "7px 12px",
                    borderRadius: "10px",
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    color: "#334155",
                    fontSize: "12.5px",
                    fontWeight: 600,
                    minHeight: "36px"
                  }}
                >
                  <option value="all">Todos os Planos</option>
                  {Array.from(new Set(clients.map(c => c.plan?.name).filter(Boolean))).map(pName => (
                    <option key={pName} value={pName}>{pName}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleRunTrialReminders}
                  disabled={runningTrialReminders}
                  title="Verifica todas as empresas em Teste Grátis 7d e envia avisos de Dia 5 e Teste Encerrado no WhatsApp"
                  style={{
                    padding: "7px 13px",
                    borderRadius: "10px",
                    background: "linear-gradient(135deg, rgba(124, 58, 237, 0.12), rgba(236, 64, 132, 0.12))",
                    border: "1px solid rgba(124, 58, 237, 0.35)",
                    color: "#6d28d9",
                    fontSize: "12.5px",
                    fontWeight: 700,
                    minHeight: "36px",
                    cursor: runningTrialReminders ? "wait" : "pointer",
                    opacity: runningTrialReminders ? 0.65 : 1
                  }}
                >
                  {runningTrialReminders ? "Verificando testes..." : "🔔 Disparar Lembretes Teste 7d"}
                </button>
              </div>
            </div>

            {/* LISTA DE LOJAS CADASTRADAS */}
            <div style={{display: "flex", flexDirection: "column", gap: "14px"}}>
              {loading && clients.length === 0 ? (
                <CrmSectionSkeleton rows={4} />
              ) : filteredClients.length === 0 ? (
                <CrmEmptyState
                  icon={<Building2 size={26} />}
                  title={searchTerm || filterStatus !== "all" || filterPlan !== "all" ? "Nenhuma empresa encontrada" : "Nenhuma empresa cadastrada"}
                  description={
                    searchTerm || filterStatus !== "all" || filterPlan !== "all"
                      ? "Nenhuma loja corresponde aos filtros de busca, status ou plano aplicados."
                      : "Crie a primeira empresa para ativar atendimento inteligente no WhatsApp e definir o plano comercial."
                  }
                  actionLabel={searchTerm || filterStatus !== "all" || filterPlan !== "all" ? "Limpar todos os filtros" : "Criar Nova Empresa"}
                  onAction={() => {
                    if (searchTerm || filterStatus !== "all" || filterPlan !== "all") {
                      setSearchTerm("");
                      setGlobalSearchTerm("");
                      setFilterStatus("all");
                      setFilterPlan("all");
                    } else {
                      setFormOpen(true);
                    }
                  }}
                />
              ) : (
                filteredClients.map(client => {
                  const isBlocked = client.status === "suspended";
                  const isOverdue = client.plan.isOverdue;
                  const hasException = Boolean(client.plan.customQuotaOverride);

                  return (
                    <div
                      key={client.id}
                      className="op-card"
                      style={{
                        padding: "20px 24px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "18px",
                        borderLeft: isBlocked ? "4px solid #f43f5e" : isOverdue ? "4px solid #f59e0b" : "4px solid #00db8c"
                      }}
                    >
                      <div style={{display: "flex", alignItems: "center", gap: "16px", minWidth: "260px"}}>
                        <div style={{
                          width: "48px", height: "48px", borderRadius: "12px",
                          background: isBlocked ? "rgba(239, 68, 68, 0.08)" : "rgba(124, 58, 237,0.15)",
                          display: "grid", placeItems: "center",
                          color: isBlocked ? "#f43f5e" : "#ec4899",
                          fontWeight: 800, fontSize: "18px"
                        }}>
                          {client.name.slice(0, 2).toUpperCase()}
                        </div>

                        <div>
                          <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                            <strong style={{fontSize: "17px", color: "#0f172a"}}>{client.name}</strong>
                            {(client.isSiteOnly || client.accountType === "site_only" || client.plan?.planId === "site-integration-only") && (
                              <span style={{
                                background: "#e0f2fe",
                                color: "#0369a1",
                                border: "1px solid #bae6fd",
                                padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 800
                              }}>
                                🛍️ EMPRESA DE SITE{client.siteCode ? ` (${client.siteCode})` : ""} • SEM PLANO
                              </span>
                            )}
                            {(client.signupSource === "self_service_trial" || (client.businessDetails as Record<string, string> | undefined)?.signupSource === "self_service_trial") && (
                              <span style={{
                                background: "#f5f3ff",
                                color: "#6d28d9",
                                border: "1px solid #ddd6fe",
                                padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 800
                              }}>
                                🌐 CADASTRO NO SITE
                              </span>
                            )}
                            {client.isMasterOwnTenant && (
                              <span style={{
                                background: "rgba(251, 191, 36, 0.2)",
                                color: "#b45309",
                                border: "1px solid rgba(251, 191, 36, 0.4)",
                                padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 800
                              }}>
                                👑 OPERAÇÃO PRÓPRIA MASTER
                              </span>
                            )}
                            <span style={{
                              background: isBlocked ? "rgba(244,63,94,0.2)" : isOverdue ? "rgba(245,158,11,0.2)" : "rgba(0,219,140,0.2)",
                              color: isBlocked ? "#f43f5e" : isOverdue ? "#f59e0b" : "#00db8c",
                              padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700
                            }}>
                              {isBlocked ? "SUSPENSO / BLOQUEADO" : isOverdue ? "PAGAMENTO PENDENTE" : "ATIVO"}
                            </span>
                            {!client.isMasterOwnTenant && !client.isSiteOnly && client.accountType !== "site_only" && client.plan?.planId !== "site-integration-only" && client.hasLogin === false && (
                              <span style={{
                                background: "rgba(168,85,247,0.2)",
                                color: "#7c3aed",
                                border: "1px solid rgba(168,85,247,0.4)",
                                padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700
                              }}>
                                🔑 AGUARDANDO LOGIN (ETAPA 3)
                              </span>
                            )}
                          </div>

                          <span style={{fontSize: "13px", color: "#475569", display: "block", marginTop: "3px"}}>
                            {client.ownerName ? <>Responsável: <strong style={{color: "#0f172a"}}>{client.ownerName}</strong> • </> : null}
                            E-mail: <strong style={{color: "#0f172a"}}>{client.email}</strong>
                            {client.businessDetails?.businessWhatsapp ? (
                              <> • WhatsApp: <strong style={{color: "#047857"}}>{client.businessDetails.businessWhatsapp}</strong></>
                            ) : null}
                          </span>

                          {(client.businessDetails?.niche || client.businessDetails?.interestedPlan || client.businessDetails?.document) && (
                            <div style={{display: "flex", alignItems: "center", gap: "8px", marginTop: "6px", flexWrap: "wrap"}}>
                              {client.businessDetails?.niche && (
                                <span style={{fontSize: "11.5px", fontWeight: 700, padding: "2px 8px", borderRadius: "6px", background: "#f1f5f9", color: "#334155", border: "1px solid #cbd5e1"}}>
                                  🏷️ Segmento: {client.businessDetails.niche}
                                </span>
                              )}
                              {client.businessDetails?.interestedPlan && (
                                <span style={{fontSize: "11.5px", fontWeight: 700, padding: "2px 8px", borderRadius: "6px", background: "#f5f3ff", color: "#6d28d9", border: "1px solid #ddd6fe"}}>
                                  📦 Interesse: {client.businessDetails.interestedPlan.replace(/^crm-/, "").toUpperCase()}
                                </span>
                              )}
                              {client.businessDetails?.document && (
                                <span style={{fontSize: "11.5px", fontWeight: 700, padding: "2px 8px", borderRadius: "6px", background: "#f8fafc", color: "#334155", border: "1px solid #e2e8f0"}}>
                                  🪪 Doc: {client.businessDetails.document}
                                </span>
                              )}
                            </div>
                          )}

                          <div style={{display: "flex", alignItems: "center", gap: "12px", marginTop: "6px", fontSize: "12px", color: "#b3a9c7", flexWrap: "wrap"}}>
                            <span style={{display: "flex", alignItems: "center", gap: "4px"}}>
                              <Smartphone size={13} color={client.whatsappStatus === "connected" ? "#00db8c" : "#8e87a2"}/>
                              WhatsApp: <strong>{client.connectedWhatsappCount ?? (client.whatsappStatus === "connected" ? 1 : 0)}/{client.maxWhatsappConnections ?? client.plan.maxWhatsappConnections ?? 1}</strong>
                            </span>
                            {(client.isSiteOnly || client.accountType === "site_only" || client.plan?.planId === "site-integration-only") ? (
                              <>
                                <span>•</span>
                                <span style={{color: "#0369a1", fontWeight: 700}}>
                                  Sem plano e sem cobrança • Somente avisos de pedido no WhatsApp (IA desligada)
                                </span>
                              </>
                            ) : (
                              <>
                                <span>•</span>
                                <span style={{display: "flex", alignItems: "center", gap: "4px"}}>
                                  <Users size={13} color="#7c3aed"/>
                                  Operadores: <strong>{client.operatorsCount ?? 1}/{client.maxOperators ?? client.plan.maxOperators ?? 1}</strong>
                                </span>
                                <span>•</span>
                                <span style={{display: "flex", alignItems: "center", gap: "4px"}}>
                                  <Bot size={13} color="#7c3aed"/>
                                  Consumo IA: <strong>{client.plan.quotaUsed ?? 0}/{client.plan.customQuotaOverride || client.plan.quotaLimit || 200}</strong>
                                </span>
                                <span>•</span>
                                <span style={{display: "flex", alignItems: "center", gap: "4px"}}>
                                  <Calendar size={13}/> Vence em: {client.plan.dueDate}
                                </span>
                              </>
                            )}
                          </div>

                          {isBlocked && (client.plan.adminSuspensionReason || client.plan.adminInternalNote) && (
                            <div style={{marginTop: "6px", display: "flex", flexDirection: "column", gap: "2px"}}>
                              {client.plan.adminSuspensionReason && (
                                <span style={{fontSize: "11.5px", color: "#e11d48"}}>
                                  🚫 <strong>Motivo público (exibido ao cliente):</strong> {client.plan.adminSuspensionReason}
                                </span>
                              )}
                              {client.plan.adminInternalNote && (
                                <span style={{fontSize: "11.5px", color: "#b45309"}}>
                                  🔒 <strong>Nota interna Master:</strong> {client.plan.adminInternalNote}
                                </span>
                              )}
                            </div>
                          )}

                          {hasException && (
                            <div style={{marginTop: "6px"}}>
                              <span style={{
                                background: "rgba(245, 158, 11, 0.15)",
                                color: "#f59e0b",
                                padding: "2px 8px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                fontWeight: 700
                              }}>
                                ⚠️ Exceção Contratual: {client.plan.customQuotaOverride} msgs ({client.plan.exceptionReason || "Personalizado"})
                              </span>
                            </div>
                          )}
                          {Boolean(client.plan.contractedPlan) && (
                            <div style={{marginTop: "6px"}}>
                              <span style={{
                                background: "rgba(59, 130, 246, 0.15)",
                                color: "#60a5fa",
                                border: "1px solid rgba(59, 130, 246, 0.3)",
                                padding: "2px 8px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                fontWeight: 700
                              }}>
                                🔒 Contrato Congelado (v{client.plan.contractedPlan?.version}: {client.plan.contractedPlan?.quotaLimit} msgs)
                              </span>
                            </div>
                          )}
                          {Boolean(client.plan.pendingPlanUpdate) && (
                            <div style={{marginTop: "6px"}}>
                              <span style={{
                                background: "rgba(168, 85, 247, 0.15)",
                                color: "#7c3aed",
                                border: "1px solid rgba(168, 85, 247, 0.3)",
                                padding: "2px 8px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                fontWeight: 700
                              }}>
                                ⏳ Transição Agendada: {client.plan.pendingPlanUpdate?.quotaLimit} msgs em {client.plan.pendingPlanUpdate?.effectiveAt}
                              </span>
                            </div>
                          )}
                          {Boolean(client.plan.isTrial) && (
                            <div style={{marginTop: "6px"}}>
                              {client.plan.trialStatus === "expired" ? (
                                <span style={{
                                  background: "rgba(239, 68, 68, 0.2)",
                                  color: "#dc2626",
                                  border: "1px solid rgba(239, 68, 68, 0.4)",
                                  padding: "3px 9px",
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  fontWeight: 800
                                }}>
                                  ⚠️ Teste Expirado (7 dias esgotados)
                                </span>
                              ) : client.plan.trialStatus === "quota_exhausted" ? (
                                <span style={{
                                  background: "rgba(245, 158, 11, 0.2)",
                                  color: "#b45309",
                                  border: "1px solid rgba(245, 158, 11, 0.4)",
                                  padding: "3px 9px",
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  fontWeight: 800
                                }}>
                                  🚫 Limite do Teste Atingido (100/100)
                                </span>
                              ) : (
                                <span style={{
                                  background: "rgba(168, 85, 247, 0.2)",
                                  color: "#7c3aed",
                                  border: "1px solid rgba(168, 85, 247, 0.4)",
                                  padding: "3px 9px",
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  fontWeight: 800
                                }}>
                                  🎁 Teste Grátis — {client.plan.trialDaysLeft ?? 7}d restantes
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Informações do Plano & Ações Rápidas */}
                      <div style={{display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap"}}>
                        <div style={{textAlign: "right", marginRight: "6px"}}>
                          <span style={{
                            display: "inline-block",
                            background: client.plan.isTrial ? "rgba(168, 85, 247, 0.15)" : "rgba(124, 58, 237, 0.15)",
                            color: client.plan.isTrial ? "#c084fc" : "#ec4899",
                            padding: "4px 10px",
                            borderRadius: "8px",
                            fontSize: "13px",
                            fontWeight: 700
                          }}>
                            {client.plan.name}
                          </span>
                          <strong style={{display: "block", fontSize: "16px", color: "#0f172a", marginTop: "2px"}}>
                            {client.plan.isTrial ? "Gratuito (7 dias)" : `R$ ${client.plan.price}/mês`}
                          </strong>
                          <small style={{color: "#64748b", fontSize: "11px"}}>
                            {client.plan.isTrial ? "50 respostas da IA de teste" : `${client.plan.customQuotaOverride || client.plan.quotaLimit || 200} mensagens IA`}
                          </small>
                        </div>

                        {/* Botões de Ação */}
                        <div style={{display: "flex", gap: "6px", flexWrap: "wrap"}}>
                          <button
                            type="button"
                            className="op-refresh"
                            title="Ver resumo completo de todos os dados informados no cadastro"
                            style={{
                              padding: "8px 12px",
                              borderRadius: "8px",
                              fontSize: "12px",
                              fontWeight: 700,
                              display: "flex",
                              alignItems: "center",
                              gap: "5px",
                              border: "1px solid #ddd6fe",
                              background: "#f5f3ff",
                              color: "#5b21b6",
                            }}
                            onClick={() => {
                              setCopiedSummaryLink(false);
                              setSummaryModalClient(client);
                            }}
                          >
                            <FileText size={14}/> Resumo do Cadastro
                          </button>
                          {!client.isMasterOwnTenant && client.hasLogin === false && (
                            <button
                              type="button"
                              className="op-primary"
                              title="Criar Login e Definir Senha & Permissões (Etapa 3)"
                              style={{
                                padding: "8px 12px",
                                background: "linear-gradient(135deg, #a855f7, #7c3aed)",
                                color: "white",
                                fontSize: "12px",
                                fontWeight: 800,
                                borderRadius: "8px",
                                display: "flex",
                                alignItems: "center",
                                gap: "6px"
                              }}
                              onClick={() => handleStartLoginForStore(client)}
                            >
                              <KeyRound size={14}/> Criar Login
                            </button>
                          )}
                          {client.plan.isTrial && (
                            <button
                              type="button"
                              className="op-primary"
                              title="Converter Teste em Plano Pago Definitivo"
                              style={{
                                padding: "8px 12px",
                                background: "var(--grad-primary)",
                                color: "white",
                                fontSize: "12px",
                                fontWeight: 800,
                                borderRadius: "8px",
                                boxShadow: "0 0 12px rgba(124, 58, 237, 0.35)"
                              }}
                              onClick={() => handleOpenAssignModal(client)}
                            >
                              ⭐ Converter p/ Pago
                            </button>
                          )}
                          {client.plan.status === "paid" ? (
                            <button
                              type="button"
                              className="op-refresh"
                              title="Marcar como Pagamento Pendente"
                              style={{padding: "8px 12px", color: "#f59e0b"}}
                              onClick={() => handleSetPaymentStatus(client, "pending")}
                            >
                              Pendente
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="op-primary"
                              title="Confirmar Pagamento Recebido"
                              style={{padding: "8px 12px", background: "#00db8c", color: "#000"}}
                              onClick={() => handleSetPaymentStatus(client, "paid")}
                            >
                              Marcar Pago
                            </button>
                          )}

                          <button
                            type="button"
                            className="op-refresh"
                            title="Ver Comprovantes, Faturas Asaas e Ficha Financeira"
                            style={{padding: "8px 12px", color: "#7c3aed", borderColor: "rgba(124, 58, 237,0.3)", display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 700, fontSize: "12px"}}
                            onClick={() => setFinanceModalClient(client)}
                          >
                            <DollarSign size={14}/> Comprovantes ({Math.max((client.asaasBilling?.invoices || []).length, (client.paymentHistory || []).length)})
                          </button>

                          <button
                            type="button"
                            className="op-refresh"
                            title="Alterar Plano da Loja"
                            style={{padding: "8px 12px"}}
                            onClick={() => handleOpenAssignModal(client)}
                          >
                            <CreditCard size={15}/>
                          </button>

                          <button
                            type="button"
                            className="op-refresh"
                            title={client.hasLogin && client.userId ? "Redefinir Senha do Cliente" : "Crie um login primeiro para definir senha"}
                            style={{padding: "8px 12px", opacity: client.hasLogin && client.userId ? 1 : 0.45}}
                            disabled={!client.hasLogin || !client.userId}
                            onClick={() => {
                              if (!client.userId) return;
                              setResetUserId(client.userId);
                              setResetStoreName(client.name);
                              setNewPassword("");
                              setResetModalOpen(true);
                            }}
                          >
                            <KeyRound size={15}/>
                          </button>

                          <button
                            type="button"
                            className="op-refresh"
                            title={isBlocked ? "Desbloquear Loja" : "Bloquear Loja"}
                            style={{padding: "8px 12px", color: isBlocked ? "#00db8c" : "#f43f5e"}}
                            onClick={() => handleToggleBlock(client)}
                          >
                            {isBlocked ? <RotateCcw size={15}/> : <Ban size={15}/>}
                          </button>

                          <button
                            type="button"
                            className="op-refresh"
                            title="Apagar Loja"
                            style={{padding: "8px 12px", color: "#f43f5e"}}
                            onClick={() => handleDeleteClient(client)}
                          >
                            <Trash2 size={15}/>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* ===================== VIEW: FATURAMENTO & KPIS ===================== */}
        {currentNav === "kpis" && (
          <section style={{display: "flex", flexDirection: "column", gap: "22px"}}>
            {/* Filtros */}
            <div className="op-card" style={{padding: "16px 18px", borderRadius: "14px", display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "flex-end"}}>
              {(() => {
                const sel: React.CSSProperties = {padding: "9px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a", fontSize: "13px"};
                const lab: React.CSSProperties = {fontSize: "11px", color: "#64748b", display: "block", marginBottom: "4px", fontWeight: 700, textTransform: "uppercase"};
                return (
                  <>
                    <div>
                      <label style={lab}>Período</label>
                      <select value={finPeriod} onChange={e => setFinPeriod(e.target.value as PeriodPreset)} style={sel}>
                        <option value="today">Hoje</option>
                        <option value="7d">Últimos 7 dias</option>
                        <option value="month">Mês atual</option>
                        <option value="prev_month">Mês anterior</option>
                        <option value="3m">Últimos 3 meses</option>
                        <option value="6m">Últimos 6 meses</option>
                        <option value="12m">Últimos 12 meses</option>
                        <option value="custom">Período personalizado</option>
                      </select>
                    </div>
                    {finPeriod === "custom" && (
                      <>
                        <div><label style={lab}>De</label><input type="date" value={finFrom} onChange={e => setFinFrom(e.target.value)} style={sel} /></div>
                        <div><label style={lab}>Até</label><input type="date" value={finTo} onChange={e => setFinTo(e.target.value)} style={sel} /></div>
                      </>
                    )}
                    <div>
                      <label style={lab}>Plano</label>
                      <select value={finPlan} onChange={e => setFinPlan(e.target.value)} style={sel}>
                        <option value="">Todos</option>
                        <option value="crm-trial">Teste Grátis</option>
                        {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={lab}>Situação</label>
                      <select value={finStatus} onChange={e => setFinStatus(e.target.value as FinanceSubscriptionStatus)} style={sel}>
                        <option value="all">Todas</option>
                        <option value="active">Ativas</option>
                        <option value="paying">Pagantes</option>
                        <option value="trial">Teste grátis</option>
                        <option value="overdue">Inadimplentes</option>
                        <option value="suspended">Suspensas</option>
                        <option value="canceled">Canceladas</option>
                      </select>
                    </div>
                    <div>
                      <label style={lab}>Empresa</label>
                      <select value={finTenant} onChange={e => setFinTenant(e.target.value)} style={{...sel, maxWidth: "200px"}}>
                        <option value="">Todas</option>
                        {clients.filter(c => !c.isMasterOwnTenant).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                  </>
                );
              })()}
              <div style={{marginLeft: "auto", display: "flex", alignItems: "center", gap: "12px"}}>
                <small style={{color: "#64748b", fontSize: "11px"}}>
                  Atualizado: {(finRefreshedAt ?? new Date(finance.generatedAt)).toLocaleString("pt-BR")}
                </small>
                <button type="button" className="op-refresh" onClick={refreshFinance} disabled={finLoading}
                  style={{padding: "9px 14px", borderRadius: "8px", display: "flex", alignItems: "center", gap: "6px", fontSize: "13px"}}>
                  <RefreshCw size={14} className={finLoading ? "animate-spin" : undefined} /> Atualizar
                </button>
              </div>
            </div>

            {loading && clients.length === 0 ? (
              <div className="op-card" style={{padding: "28px", textAlign: "center", color: "#64748b"}}>Carregando indicadores financeiros...</div>
            ) : finance.totals.companies === 0 && clients.filter(c => !c.isMasterOwnTenant).length === 0 ? (
              <div className="op-card" style={{padding: "28px", textAlign: "center", color: "#64748b"}}>
                Nenhuma empresa cadastrada ainda. Os indicadores aparecem assim que houver clientes reais.
              </div>
            ) : (
              <>
                {/* Alertas */}
                {(finance.alerts.overdueClients.length > 0 || finance.alerts.pendingRecharges > 0 || finance.alerts.duplicatePayments > 0 || finance.alerts.dueSoon.length > 0) && (
                  <div className="op-card" style={{padding: "14px 18px", borderRadius: "14px", border: "1px solid rgba(245,158,11,0.4)", background: "rgba(245,158,11,0.06)", display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px", color: "#b45309"}}>
                    <strong style={{color: "#0f172a"}}>⚠️ Alertas financeiros</strong>
                    {finance.alerts.overdueClients.length > 0 && <span>🔴 {finance.alerts.overdueClients.length} empresa(s) em atraso ({brl(finance.money.overdueAmount)}). Mais antiga: {finance.alerts.overdueClients[0].name}, {finance.alerts.overdueClients[0].daysOverdue} dia(s).</span>}
                    {finance.alerts.dueSoon.length > 0 && <span>🟡 {finance.alerts.dueSoon.length} cobrança(s) vencendo em 7 dias ({brl(finance.money.dueNext7Days)}).</span>}
                    {finance.alerts.pendingRecharges > 0 && <span>⏳ {finance.alerts.pendingRecharges} recarga(s) aguardando sua conferência.</span>}
                    {finance.alerts.duplicatePayments > 0 && <span>🧾 {finance.alerts.duplicatePayments} possível(is) pagamento(s) duplicado(s) no mesmo ciclo — revise o histórico.</span>}
                  </div>
                )}

                {/* Clientes */}
                <div>
                  <h3 style={{fontSize: "14px", fontWeight: 800, margin: "0 0 10px", color: "#475569", textTransform: "uppercase", letterSpacing: "0.6px"}}>Clientes</h3>
                  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "14px"}}>
                    <FinCard label="Empresas cadastradas" value={finance.totals.companies} hint="Exclui a loja própria da NovaesWeb" />
                    <FinCard label="Clientes ativos" value={finance.totals.active} color="#059669" hint="Não suspensos nem cancelados (inclui testes)" />
                    <FinCard label="Clientes pagantes" value={finance.totals.paying} color="#059669" hint="Ativos em plano pago, fora do teste" />
                    <FinCard label="Em teste grátis" value={finance.totals.trial} color="#7c3aed" hint="Não contam como pagantes" />
                    <FinCard label="Inadimplentes" value={finance.totals.overdue} color={finance.totals.overdue > 0 ? "#f43f5e" : "#fff"} hint="Cobrança vencida e não paga" />
                    <FinCard label="Suspensos" value={finance.totals.suspended} color={finance.totals.suspended > 0 ? "#f59e0b" : "#fff"} />
                    <FinCard label="Cancelados" value={finance.totals.canceled} />
                    <FinCard label="Novos no período" value={finance.totals.newInPeriod} />
                    <FinCard label="Renovaram no período" value={finance.totals.renewedInPeriod} hint="Pagamento confirmado após um anterior" />
                    <FinCard label="Pedidos de cancelamento" value="Indisponível" unavailable hint="Sistema ainda não registra esse pedido" />
                  </div>
                </div>

                {/* Financeiro */}
                <div>
                  <h3 style={{fontSize: "14px", fontWeight: 800, margin: "0 0 10px", color: "#475569", textTransform: "uppercase", letterSpacing: "0.6px"}}>Financeiro</h3>
                  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "14px"}}>
                    <FinCard label="Receita recebida (período)" value={brl(finance.money.receivedInPeriod)} color="#059669" hint="Somente pagamentos confirmados" />
                    <FinCard label="MRR contratado" value={brl(finance.money.mrr)} color="#7c3aed" hint="Mensalidade contratada dos pagantes — não é caixa" />
                    <FinCard label="Contas a receber" value={brl(finance.money.receivable)} hint="Cobranças em aberto de planos pagos" />
                    <FinCard label="Total em atraso" value={brl(finance.money.overdueAmount)} color={finance.money.overdueAmount > 0 ? "#f43f5e" : "#fff"} />
                    <FinCard label="Vencem em 7 dias" value={brl(finance.money.dueNext7Days)} hint={`${finance.money.dueNext7DaysCount} cobrança(s)`} />
                    <FinCard label="Novas assinaturas (receita)" value={brl(finance.money.newSubscriptionRevenue)} hint="1º pagamento confirmado da empresa" />
                    <FinCard label="Renovações (receita)" value={brl(finance.money.recurringRevenue)} hint="Pagamentos seguintes ao primeiro" />
                    <FinCard label="Upgrades (receita)" value="Indisponível" unavailable hint="Pagamentos ainda não são classificados como upgrade" />
                    <FinCard label="Adicionais/serviços extras" value="Indisponível" unavailable hint="Sem registro de serviços extras" />
                    <FinCard label="Recargas de IA (receita)" value={brl(finance.money.rechargeRevenue)} color="#059669" hint="Recargas aprovadas no período" />
                    <FinCard label="Ticket médio contratado" value={brl(finance.money.averageTicket)} hint="MRR ÷ clientes pagantes" />
                    <FinCard label="Despesas (período)" value={brl(finance.money.expenses)} color="#f43f5e" hint="Despesas pagas registradas" />
                    <FinCard label="Lucro operacional estimado" value={brl(finance.money.operatingProfit)} color={finance.money.operatingProfit !== null && finance.money.operatingProfit >= 0 ? "#00db8c" : "#f43f5e"} hint="Receita realizada − despesas" />
                    <FinCard label="Margem operacional" value={finance.money.operatingMargin !== null ? `${finance.money.operatingMargin.toFixed(1)}%` : "—"} color="#7c3aed" hint="Lucro ÷ receita realizada" />
                    <FinCard label="Custo de IA (período)" value={finance.money.aiCost !== null ? brl(finance.money.aiCost) : "—"} color="#38bdf8" hint={finance.money.aiCost !== null ? "Custo real de inferência medido" : "Aguardando medição — defina USD_BRL_RATE"} />
                    <FinCard label="Lucro líquido (real)" value={finance.money.netProfit !== null ? brl(finance.money.netProfit) : "—"} color={finance.money.netProfit !== null && finance.money.netProfit >= 0 ? "#00db8c" : "#f43f5e"} hint="Receita − despesas − custo de IA" />
                    <FinCard label="Margem líquida" value={finance.money.netMargin !== null ? `${finance.money.netMargin.toFixed(1)}%` : "—"} color="#22d3ee" hint="Lucro líquido ÷ receita realizada" />
                  </div>
                </div>

                {/* Previsão */}
                <div className="op-card" style={{padding: "20px", borderRadius: "14px"}}>
                  <h3 style={{fontSize: "16px", fontWeight: 800, margin: "0 0 4px", color: "#0f172a"}}>Previsão de cobranças</h3>
                  <small style={{color: "#64748b", fontSize: "12px"}}>Calculada pelos contratos e vencimentos reais. É uma previsão, não dinheiro garantido nem receita recebida.</small>
                  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "12px", marginTop: "12px"}}>
                    {([["Próximos 30 dias", finance.forecast.d30], ["Próximos 60 dias", finance.forecast.d60], ["Próximos 90 dias", finance.forecast.d90]] as const).map(([l, v]) => (
                      <div key={l} style={{padding: "12px 14px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0"}}>
                        <span style={{fontSize: "12px", color: "#64748b"}}>{l}</span>
                        <strong style={{display: "block", fontSize: "20px", color: "#c4b5fd"}}>{brl(v)}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Distribuição por plano */}
                <div className="op-card" style={{padding: "24px"}}>
                  <h3 style={{fontSize: "18px", fontWeight: 800, margin: "0 0 4px", color: "#0f172a"}}>Distribuição de Clientes por Plano</h3>
                  <small style={{color: "#64748b", fontSize: "12px"}}>A receita de cada plano soma os contratos reais das empresas (inclusive valores negociados), não o preço de tabela × quantidade.</small>
                  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px", marginTop: "14px"}}>
                    {finance.plans.map(p => (
                      <div key={p.planId} style={{padding: "16px", background: "#f8fafc", borderRadius: "12px", border: "1px solid #e2e8f0"}}>
                        <strong style={{fontSize: "16px", color: "#0f172a", display: "block"}}>{p.name}</strong>
                        <span style={{fontSize: "13px", color: "#7c3aed", fontWeight: 700}}>
                          {p.catalogPrice === null ? "Contrato individual" : `Tabela: R$ ${p.catalogPrice}/mês`}
                        </span>
                        <div style={{height: "6px", borderRadius: "4px", background: "#e2e8f0", margin: "10px 0 8px", overflow: "hidden"}}>
                          <div style={{width: `${Math.min(100, p.percent)}%`, height: "100%", background: "linear-gradient(90deg, #a855f7, #ec4899, #f43f5e)"}} />
                        </div>
                        {([
                          ["Empresas", `${p.companies} (${p.percent.toFixed(0)}%)`],
                          ["Ativas", p.active],
                          ["Pagantes", p.paying],
                          ["Suspensas", p.suspended],
                          ["Canceladas", p.canceled],
                          ["Novas no período", p.newInPeriod]
                        ] as const).map(([l, v]) => (
                          <div key={l} style={{marginTop: "3px", display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#64748b"}}>
                            <span>{l}:</span><strong style={{color: "#0f172a"}}>{v}</strong>
                          </div>
                        ))}
                        <div style={{marginTop: "6px", display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#64748b"}}>
                          <span>Receita recorrente:</span><strong style={{color: "#059669"}}>{brl(p.mrr)}</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Inadimplência e vencimentos */}
                {(finance.alerts.overdueClients.length > 0 || finance.alerts.dueSoon.length > 0) && (
                  <div className="op-card" style={{padding: "20px", borderRadius: "14px"}}>
                    <h3 style={{fontSize: "16px", fontWeight: 800, margin: "0 0 10px", color: "#0f172a"}}>Atrasos e próximos vencimentos</h3>
                    <div style={{display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px"}}>
                      {finance.alerts.overdueClients.map(o => {
                        const targetClient = clients.find(c => c.id === o.id);
                        return (
                          <div key={o.id} style={{display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: "8px", background: "rgba(244,63,94,0.08)", color: "#dc2626", flexWrap: "wrap", gap: "8px"}}>
                            <div>
                              <span>🔴 <strong>{o.name}</strong> — {o.daysOverdue} dia(s) em atraso</span>
                              <span style={{marginLeft: "10px", color: "#f43f5e", fontWeight: 700}}>{brl(o.amount)}</span>
                            </div>
                            <div style={{display: "flex", gap: "6px"}}>
                              {targetClient && (
                                <button
                                  type="button"
                                  className="op-refresh"
                                  onClick={() => setFinanceModalClient(targetClient)}
                                  style={{padding: "4px 8px", fontSize: "11px", borderRadius: "6px"}}
                                >
                                  Ver Ficha
                                </button>
                              )}
                              <button
                                type="button"
                                className="op-primary"
                                onClick={() => {
                                  const name = targetClient?.businessDetails?.ownerName || o.name;
                                  const phone = (targetClient?.businessDetails?.businessWhatsapp || "").replace(/\D/g, "");
                                  const msg = `Olá, ${name}! Identificamos uma pendência financeira referente à sua assinatura do NovaesWeb CRM AI. Podemos ajudar você a regularizar o pagamento?`;
                                  if (phone) window.open(`https://wa.me/55${phone}?text=${encodeURIComponent(msg)}`, "_blank");
                                  else alert("WhatsApp não cadastrado na ficha da empresa.");
                                }}
                                style={{padding: "4px 8px", fontSize: "11px", borderRadius: "6px", background: "#22c55e", color: "#0f172a"}}
                              >
                                Cobrar no WhatsApp
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {finance.alerts.dueSoon.map(o => (
                        <div key={o.tenantId} style={{display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: "8px", background: "rgba(245,158,11,0.08)", color: "#b45309", flexWrap: "wrap", gap: "8px"}}>
                          <span>🟡 {o.name} — vence em {o.dueDate.split("-").reverse().join("/")}</span><strong>{brl(o.amount)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Gestão de Despesas Operacionais */}
                <div className="op-card" style={{padding: "20px", borderRadius: "14px"}}>
                  <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px"}}>
                    <div>
                      <h3 style={{fontSize: "16px", fontWeight: 800, margin: 0, color: "#0f172a"}}>Despesas Operacionais NovaesWeb</h3>
                      <small style={{color: "#64748b", fontSize: "12px"}}>Custos de IA, servidores, infraestrutura e ferramentas para apuração do lucro real.</small>
                    </div>
                    <button
                      type="button"
                      className="op-primary"
                      onClick={() => setExpenseModalOpen(true)}
                      style={{padding: "8px 14px", borderRadius: "8px", fontSize: "12px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px"}}
                    >
                      <PlusCircle size={14}/> Nova Despesa
                    </button>
                  </div>

                  {operationalExpenses.length === 0 ? (
                    <div style={{padding: "16px", textAlign: "center", color: "#71717a", fontSize: "13px"}}>
                      Nenhuma despesa cadastrada ainda. Clique em &quot;Nova Despesa&quot; para registrar seus custos operacionais.
                    </div>
                  ) : (
                    <div style={{overflowX: "auto"}}>
                      <table style={{width: "100%", borderCollapse: "collapse", fontSize: "13px", color: "#475569"}}>
                        <thead>
                          <tr style={{borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#64748b", fontSize: "11px", textTransform: "uppercase"}}>
                            <th style={{padding: "8px 10px"}}>Descrição</th>
                            <th style={{padding: "8px 10px"}}>Categoria</th>
                            <th style={{padding: "8px 10px"}}>Valor</th>
                            <th style={{padding: "8px 10px"}}>Vencimento</th>
                            <th style={{padding: "8px 10px"}}>Status</th>
                            <th style={{padding: "8px 10px"}}>Ações</th>
                          </tr>
                        </thead>
                        <tbody>
                          {operationalExpenses.map(exp => (
                            <tr key={exp.id} style={{borderBottom: "1px solid #e2e8f0"}}>
                              <td style={{padding: "8px 10px", color: "#0f172a", fontWeight: 600}}>
                                {exp.description}
                                {exp.supplier && <span style={{display: "block", fontSize: "11px", color: "#64748b"}}>{exp.supplier}</span>}
                              </td>
                              <td style={{padding: "8px 10px", textTransform: "capitalize"}}>{exp.category}</td>
                              <td style={{padding: "8px 10px", color: "#f43f5e", fontWeight: 700}}>{brl(exp.amount)}</td>
                              <td style={{padding: "8px 10px"}}>{exp.dueDate.split("-").reverse().join("/")}</td>
                              <td style={{padding: "8px 10px"}}>
                                <span style={{
                                  padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700,
                                  background: exp.status === "paid" ? "rgba(0,219,140,0.15)" : "rgba(245,158,11,0.15)",
                                  color: exp.status === "paid" ? "#00db8c" : "#fcd34d"
                                }}>
                                  {exp.status === "paid" ? "Paga" : "Pendente"}
                                </span>
                              </td>
                              <td style={{padding: "8px 10px"}}>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextStatus = exp.status === "paid" ? "pending" : "paid";
                                    try {
                                      const res = await fetch("/api/crm/admin/finance", {
                                        method: "POST",
                                        credentials: "same-origin",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ action: "update_expense", id: exp.id, status: nextStatus })
                                      });
                                      if (!res.ok) {
                                        setError("Falha ao atualizar status da despesa.");
                                        return;
                                      }
                                      await fetchFinanceSettings();
                                    } catch {
                                      setError("Erro de comunicação ao atualizar despesa.");
                                    }
                                  }}
                                  style={{background: "none", border: "none", color: "#7c3aed", cursor: "pointer", fontSize: "12px", textDecoration: "underline", marginRight: "10px"}}
                                >
                                  {exp.status === "paid" ? "Marcar Pendente" : "Marcar Paga"}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!confirm(`Excluir a despesa "${exp.description}"?`)) return;
                                    try {
                                      const res = await fetch("/api/crm/admin/finance", {
                                        method: "POST",
                                        credentials: "same-origin",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ action: "delete_expense", id: exp.id })
                                      });
                                      if (!res.ok) {
                                        setError("Falha ao excluir despesa.");
                                        return;
                                      }
                                      await fetchFinanceSettings();
                                    } catch {
                                      setError("Erro de comunicação ao excluir despesa.");
                                    }
                                  }}
                                  style={{background: "none", border: "none", color: "#f43f5e", cursor: "pointer", fontSize: "12px"}}
                                >
                                  Excluir
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* CENTRAL GERAL DE COBRANÇAS DAS LOJAS */}
                <div className="op-card" style={{padding: "24px", borderRadius: "16px"}}>
                  <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px"}}>
                    <div>
                      <h3 style={{fontSize: "18px", fontWeight: 800, margin: 0, color: "#0f172a"}}>Central Geral de Cobranças das Lojas</h3>
                      <small style={{color: "#64748b", fontSize: "12px"}}>Controle consolidado das faturas e mensalidades de todos os lojistas do CRM.</small>
                    </div>
                    <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                      <button
                        type="button"
                        className="op-refresh"
                        onClick={() => {
                          const headers = ["Empresa", "Responsavel", "Plano", "Mensalidade (R$)", "Vencimento", "Situacao", "WhatsApp"];
                          const rows = clients.filter(c => !c.isMasterOwnTenant).map(c => [
                            `"${c.name.replace(/"/g, '""')}"`,
                            `"${(c.businessDetails?.ownerName || c.ownerName || "").replace(/"/g, '""')}"`,
                            `"${(c.plan.name || "").replace(/"/g, '""')}"`,
                            `"${c.plan.price || "0,00"}"`,
                            `"${c.plan.dueDate || ""}"`,
                            c.plan.status === "paid" ? "Paga / Em Dia" : (c.plan.isOverdue ? "Em Atraso" : "Pendente"),
                            `"${c.businessDetails?.businessWhatsapp || ""}"`
                          ]);
                          const csv = "\uFEFF" + [headers.join(";"), ...rows.map(r => r.join(";"))].join("\r\n");
                          const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                          const csvUrl = URL.createObjectURL(blob);
                          const link = document.createElement("a");
                          link.href = csvUrl;
                          link.download = `relatorio-cobrancas-${new Date().toISOString().slice(0, 10)}.csv`;
                          link.click();
                          URL.revokeObjectURL(csvUrl);
                        }}
                        style={{padding: "8px 12px", borderRadius: "8px", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px"}}
                      >
                        <Download size={14}/> Exportar CSV
                      </button>
                    </div>
                  </div>

                  {/* Chips de Filtro Rápido das Cobranças */}
                  {(() => {
                    const allNonMaster = clients.filter(c => !c.isMasterOwnTenant);
                    const overdueCountTotal = allNonMaster.filter(c => c.plan.isOverdue).length;
                    const pendingCountTotal = allNonMaster.filter(c => !c.plan.isOverdue && c.plan.status !== "paid" && !c.plan.isTrial).length;
                    const paidCountTotal = allNonMaster.filter(c => c.plan.status === "paid").length;
                    return (
                      <div className="nw-filter-chips" style={{ marginBottom: "18px" }}>
                        <button
                          type="button"
                          className={`nw-chip-btn ${billingFilter === "all" ? "active" : ""}`}
                          onClick={() => setBillingFilter("all")}
                        >
                          Todas as Lojas <span className="nw-chip-badge">{allNonMaster.length}</span>
                        </button>
                        <button
                          type="button"
                          className={`nw-chip-btn ${billingFilter === "overdue" ? "active" : ""}`}
                          onClick={() => setBillingFilter("overdue")}
                          style={billingFilter === "overdue" ? { borderColor: "#ef4444", background: "rgba(239,68,68,0.2)", color: "#dc2626" } : {}}
                        >
                          🔴 Em Atraso <span className="nw-chip-badge" style={{ background: "rgba(239,68,68,0.3)", color: "#dc2626" }}>{overdueCountTotal}</span>
                        </button>
                        <button
                          type="button"
                          className={`nw-chip-btn ${billingFilter === "pending" ? "active" : ""}`}
                          onClick={() => setBillingFilter("pending")}
                          style={billingFilter === "pending" ? { borderColor: "#f59e0b", background: "rgba(245,158,11,0.2)", color: "#fde68a" } : {}}
                        >
                          🟡 Pendentes <span className="nw-chip-badge" style={{ background: "rgba(245,158,11,0.3)", color: "#fde68a" }}>{pendingCountTotal}</span>
                        </button>
                        <button
                          type="button"
                          className={`nw-chip-btn ${billingFilter === "paid" ? "active" : ""}`}
                          onClick={() => setBillingFilter("paid")}
                          style={billingFilter === "paid" ? { borderColor: "#10b981", background: "rgba(16,185,129,0.2)", color: "#a7f3d0" } : {}}
                        >
                          🟢 Pagas <span className="nw-chip-badge" style={{ background: "rgba(16,185,129,0.3)", color: "#a7f3d0" }}>{paidCountTotal}</span>
                        </button>
                      </div>
                    );
                  })()}

                  <div style={{overflowX: "auto"}}>
                    <table style={{width: "100%", borderCollapse: "collapse", fontSize: "13px", color: "#475569"}}>
                      <thead>
                        <tr style={{borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#64748b", fontSize: "11px", textTransform: "uppercase"}}>
                          <th style={{padding: "10px"}}>Loja / Empresa</th>
                          <th style={{padding: "10px"}}>Responsável</th>
                          <th style={{padding: "10px"}}>Plano</th>
                          <th style={{padding: "10px"}}>Valor</th>
                          <th style={{padding: "10px"}}>Vencimento</th>
                          <th style={{padding: "10px"}}>Situação</th>
                          <th style={{padding: "10px"}}>Ações Rápidas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clients.filter(c => {
                          if (c.isMasterOwnTenant) return false;
                          if (billingFilter === "overdue") return c.plan.isOverdue;
                          if (billingFilter === "pending") return !c.plan.isOverdue && c.plan.status !== "paid" && !c.plan.isTrial;
                          if (billingFilter === "paid") return c.plan.status === "paid";
                          return true;
                        }).map(c => {
                          const isPaid = c.plan.status === "paid";
                          const isOverdue = c.plan.isOverdue;
                          return (
                            <tr
                              key={c.id}
                              onClick={() => setFinanceModalClient(c)}
                              style={{borderBottom: "1px solid #e2e8f0", cursor: "pointer"}}
                            >
                              <td style={{padding: "10px", color: "#0f172a", fontWeight: 700}}>
                                {c.name}
                                {c.businessDetails?.document && (
                                  <span style={{display: "block", fontSize: "11px", color: "#64748b", fontWeight: 400}}>
                                    {c.businessDetails.document}
                                  </span>
                                )}
                              </td>
                              <td style={{padding: "10px"}}>
                                {c.businessDetails?.ownerName || c.ownerName || c.email || "—"}
                              </td>
                              <td style={{padding: "10px"}}>
                                <span style={{color: "#7c3aed", fontWeight: 600}}>
                                  {c.plan.isTrial ? "Teste Grátis" : c.plan.name}
                                </span>
                              </td>
                              <td style={{padding: "10px", color: "#0f172a", fontWeight: 700}}>
                                {c.plan.isTrial ? "R$ 0,00" : `R$ ${c.plan.price}`}
                              </td>
                              <td style={{padding: "10px"}}>
                                {c.plan.dueDate ? c.plan.dueDate.split("-").reverse().join("/") : "—"}
                              </td>
                              <td style={{padding: "10px"}}>
                                <span style={{
                                  padding: "3px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700,
                                  background: c.plan.isTrial
                                    ? "rgba(168, 85, 247, 0.15)"
                                    : isPaid ? "rgba(0,219,140,0.15)" : isOverdue ? "rgba(239, 68, 68, 0.08)" : "rgba(245,158,11,0.15)",
                                  color: c.plan.isTrial
                                    ? "#a855f7"
                                    : isPaid ? "#00db8c" : isOverdue ? "#f43f5e" : "#fcd34d"
                                }}>
                                  {c.plan.isTrial ? "Teste" : isPaid ? "Paga" : isOverdue ? "Vencida" : "A Vencer"}
                                </span>
                              </td>
                              <td style={{padding: "10px"}} onClick={e => e.stopPropagation()}>
                                <div style={{display: "flex", gap: "6px"}}>
                                  <button
                                    type="button"
                                    onClick={() => setFinanceModalClient(c)}
                                    style={{
                                      padding: "5px 9px", borderRadius: "6px", fontSize: "11.5px", fontWeight: 700,
                                      background: "#f5f3ff", border: "1px solid #ddd6fe",
                                      color: "#6d28d9", cursor: "pointer"
                                    }}
                                  >
                                    🧾 Comprovantes
                                  </button>

                                  {!isPaid && !c.plan.isTrial && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await handleSetPaymentStatus(c, "paid");
                                      }}
                                      style={{
                                        padding: "4px 8px", borderRadius: "6px", fontSize: "11px",
                                        background: "rgba(0,219,140,0.15)", border: "1px solid rgba(0,219,140,0.3)",
                                        color: "#059669", cursor: "pointer", fontWeight: 700
                                      }}
                                    >
                                      Dar Baixa
                                    </button>
                                  )}

                                  {!isPaid && !c.plan.isTrial && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const name = c.businessDetails?.ownerName || c.name;
                                        const phone = (c.businessDetails?.businessWhatsapp || "").replace(/\D/g, "");
                                        const msg = `Olá, ${name}! Tudo bem?\nSua mensalidade da NovaesWeb CRM AI referente à empresa ${c.name} (R$ ${c.plan.price}) está com vencimento pendente.\nChave PIX: ${pixConfig.pixKey} (${pixConfig.beneficiaryName}).\nQualquer dúvida, estamos à disposição!`;
                                        if (phone) window.open(`https://wa.me/55${phone}?text=${encodeURIComponent(msg)}`, "_blank");
                                        else alert("WhatsApp comercial não informado para esta empresa.");
                                      }}
                                      style={{
                                        padding: "4px 8px", borderRadius: "6px", fontSize: "11px",
                                        background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.3)",
                                        color: "#22c55e", cursor: "pointer"
                                      }}
                                    >
                                      Cobrar
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        {/* ===================== VIEW: RECARGAS & PIX ===================== */}
        {currentNav === "recharges" && (
          <section style={{display: "flex", flexDirection: "column", gap: "24px"}}>
            {/* Regras da franquia, para conferencia do Master */}
            <QuotaExplainer audience="master"/>

            {/* Bento Cards Resumo */}
            <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px"}}>
              <div className="op-card" style={{
                padding: "20px",
                border: adminRecharges.filter(r => r.status === "pending").length > 0 ? "1px solid rgba(245, 158, 11, 0.4)" : "1px solid #e2e8f0",
                background: adminRecharges.filter(r => r.status === "pending").length > 0 ? "#fffbeb" : "#ffffff",
                borderRadius: "16px"
              }}>
                <div style={{display: "flex", justifyContent: "space-between", alignItems: "flex-start"}}>
                  <span style={{fontSize: "12px", color: "#475569", textTransform: "uppercase", letterSpacing: "0.5px", fontWeight: 700}}>
                    Recargas Pendentes
                  </span>
                  <div style={{width: "36px", height: "36px", borderRadius: "10px", background: "rgba(245, 158, 11, 0.15)", display: "grid", placeItems: "center"}}>
                    <Zap size={18} color="#f59e0b"/>
                  </div>
                </div>
                <strong style={{display: "block", fontSize: "34px", color: adminRecharges.filter(r => r.status === "pending").length > 0 ? "#fcd34d" : "#fff", marginTop: "8px", fontWeight: 900}}>
                  {adminRecharges.filter(r => r.status === "pending").length}
                </strong>
                <small style={{color: adminRecharges.filter(r => r.status === "pending").length > 0 ? "#fcd34d" : "#00db8c", fontSize: "12px", fontWeight: 600}}>
                  {adminRecharges.filter(r => r.status === "pending").length > 0 ? "⚠️ Requer sua conferência bancária" : "✅ Todas as solicitações processadas"}
                </small>
              </div>

              <div className="op-card" style={{padding: "20px", background: "#ffffff", borderRadius: "16px"}}>
                <div style={{display: "flex", justifyContent: "space-between", alignItems: "flex-start"}}>
                  <span style={{fontSize: "12px", color: "#475569", textTransform: "uppercase", letterSpacing: "0.5px", fontWeight: 700}}>
                    Receita com Recargas
                  </span>
                  <div style={{width: "36px", height: "36px", borderRadius: "10px", background: "rgba(0, 219, 140, 0.15)", display: "grid", placeItems: "center"}}>
                    <DollarSign size={18} color="#059669"/>
                  </div>
                </div>
                <strong style={{display: "block", fontSize: "34px", color: "#059669", marginTop: "8px", fontWeight: 900}}>
                  R$ {adminRecharges.filter(r => r.status === "paid").reduce((s, r) => s + (Number(r.pricePaid) || 0), 0).toFixed(2).replace(".", ",")}
                </strong>
                <small style={{color: "#64748b", fontSize: "12px"}}>Faturamento confirmado em créditos</small>
              </div>

              <div className="op-card" style={{padding: "20px", background: "#ffffff", borderRadius: "16px"}}>
                <div style={{display: "flex", justifyContent: "space-between", alignItems: "flex-start"}}>
                  <span style={{fontSize: "12px", color: "#475569", textTransform: "uppercase", letterSpacing: "0.5px", fontWeight: 700}}>
                    Créditos IA Liberados
                  </span>
                  <div style={{width: "36px", height: "36px", borderRadius: "10px", background: "rgba(124, 58, 237, 0.15)", display: "grid", placeItems: "center"}}>
                    <Bot size={18} color="#7c3aed"/>
                  </div>
                </div>
                <strong style={{display: "block", fontSize: "34px", color: "#0f172a", marginTop: "8px", fontWeight: 900}}>
                  {adminRecharges.filter(r => r.status === "paid").reduce((s, r) => s + (Number(r.messagesAdded) || 0), 0).toLocaleString("pt-BR")}
                </strong>
                <small style={{color: "#64748b", fontSize: "12px"}}>Mensagens extras de IA ativadas</small>
              </div>
            </div>

            {/* Painel da Chave PIX Ativa */}
            <div className="op-card" style={{
              padding: "20px 24px",
              background: "linear-gradient(135deg, rgba(124, 58, 237, 0.12), rgba(139, 92, 246, 0.1))",
              border: "1px solid rgba(124, 58, 237, 0.35)",
              borderRadius: "16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "16px"
            }}>
              <div>
                <span style={{fontSize: "11px", color: "#7c3aed", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px"}}>
                  Chave PIX Vigente da NovaesWeb (Visível para todos os lojistas)
                </span>
                <div style={{display: "flex", alignItems: "center", gap: "10px", marginTop: "4px"}}>
                  <strong style={{fontSize: "18px", color: "#0f172a"}}>{pixConfig.pixKey}</strong>
                  <span style={{fontSize: "11px", background: "#f1f5f9", padding: "2px 8px", borderRadius: "6px", color: "#d1c8e6", textTransform: "uppercase", fontWeight: 700}}>
                    {pixConfig.keyType}
                  </span>
                </div>
                <div style={{fontSize: "13px", color: "#475569", marginTop: "4px"}}>
                  <span>Favorecido: <strong>{pixConfig.beneficiaryName}</strong></span>
                  {pixConfig.bankName && <span style={{marginLeft: "12px"}}>Banco: <strong>{pixConfig.bankName}</strong></span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPixModalOpen(true)}
                className="op-primary"
                style={{padding: "10px 18px", borderRadius: "10px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px"}}
              >
                <Edit3 size={15}/> Alterar Chave PIX
              </button>
            </div>

            {/* Tabela de Solicitações */}
            <div className="op-card" style={{padding: "24px", borderRadius: "16px"}}>
              <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px", flexWrap: "wrap", gap: "12px"}}>
                <div>
                  <h3 style={{margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a"}}>
                    Fila de Solicitações de Recarga
                  </h3>
                  <span style={{fontSize: "12px", color: "#475569"}}>
                    Clique em &quot;Aprovar&quot; após conferir o recebimento do valor na sua conta bancária.
                  </span>
                </div>

                {/* Filtros */}
                <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                  {[
                    { id: "all", label: `Todas (${adminRecharges.length})` },
                    { id: "pending", label: `⏳ Pendentes (${adminRecharges.filter(r => r.status === "pending").length})`, highlight: adminRecharges.filter(r => r.status === "pending").length > 0 },
                    { id: "paid", label: `✅ Aprovadas (${adminRecharges.filter(r => r.status === "paid").length})` },
                    { id: "rejected", label: `❌ Recusadas (${adminRecharges.filter(r => r.status === "rejected").length})` }
                  ].map(f => {
                    const isSelected = rechargeFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setRechargeFilter(f.id as typeof rechargeFilter)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "8px",
                          border: isSelected ? "1px solid #7c3aed" : "1px solid #e2e8f0",
                          background: isSelected ? "var(--grad-primary)" : f.highlight ? "rgba(245, 158, 11, 0.15)" : "transparent",
                          color: isSelected ? "#fff" : f.highlight ? "#fcd34d" : "#c4bed6",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer"
                        }}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {adminRecharges.filter(r => rechargeFilter === "all" ? true : r.status === rechargeFilter).length === 0 ? (
                <div style={{textAlign: "center", padding: "40px 20px", color: "#64748b", fontSize: "14px", border: "1px dashed rgba(255, 255, 255, 0.08)", borderRadius: "12px"}}>
                  Nenhuma solicitação de recarga encontrada neste filtro.
                </div>
              ) : (
                <div className="op-table-wrapper" style={{overflowX: "auto"}}>
                  <table style={{width: "100%", borderCollapse: "collapse", fontSize: "13px", textAlign: "left"}}>
                    <thead>
                      <tr style={{borderBottom: "1px solid #e2e8f0", color: "#64748b"}}>
                        <th style={{padding: "12px 14px"}}>Data / Hora</th>
                        <th style={{padding: "12px 14px"}}>Loja / Solicitante</th>
                        <th style={{padding: "12px 14px"}}>Pacote</th>
                        <th style={{padding: "12px 14px"}}>Valor</th>
                        <th style={{padding: "12px 14px"}}>Identificação PIX</th>
                        <th style={{padding: "12px 14px"}}>Status</th>
                        <th style={{padding: "12px 14px", textAlign: "right"}}>Ações Financeiras</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminRecharges.filter(r => rechargeFilter === "all" ? true : r.status === rechargeFilter).map(rec => (
                        <tr key={rec.id} style={{borderBottom: "1px solid #e2e8f0", color: "#0f172a"}}>
                          <td style={{padding: "12px 14px", color: "#475569", whiteSpace: "nowrap"}}>
                            {rec.purchasedAt ? new Date(rec.purchasedAt).toLocaleString("pt-BR") : "—"}
                          </td>
                          <td style={{padding: "12px 14px"}}>
                            <strong style={{color: "#0f172a", display: "block"}}>{rec.tenantName}</strong>
                            <span style={{fontSize: "11px", color: "#64748b"}}>{rec.tenantEmail}</span>
                          </td>
                          <td style={{padding: "12px 14px", color: "#7c3aed", fontWeight: 700}}>
                            +{rec.messagesAdded} mensagens IA
                          </td>
                          <td style={{padding: "12px 14px", color: "#059669", fontWeight: 800}}>
                            R$ {Number(rec.pricePaid || 0).toFixed(2).replace(".", ",")}
                          </td>
                          <td style={{padding: "12px 14px", color: "#475569", maxWidth: "200px"}}>
                            {rec.clientNotes ? (
                              <span style={{background: "#f8fafc", padding: "4px 8px", borderRadius: "6px", display: "inline-block", fontSize: "12px"}}>
                                📝 {rec.clientNotes}
                              </span>
                            ) : (
                              <span style={{color: "#6b7280"}}>Nenhuma observação</span>
                            )}
                          </td>
                          <td style={{padding: "12px 14px"}}>
                            <span style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              fontSize: "11px",
                              fontWeight: 800,
                              background: rec.status === "paid" ? "rgba(0, 219, 140, 0.15)" : rec.status === "rejected" ? "rgba(239, 68, 68, 0.15)" : "rgba(245, 158, 11, 0.18)",
                              color: rec.status === "paid" ? "#00db8c" : rec.status === "rejected" ? "#fca5a5" : "#fcd34d",
                              border: `1px solid ${rec.status === "paid" ? "rgba(0, 219, 140, 0.35)" : rec.status === "rejected" ? "rgba(239, 68, 68, 0.35)" : "rgba(245, 158, 11, 0.4)"}`
                            }}>
                              {rec.status === "paid" ? "✅ Aprovado" : rec.status === "rejected" ? "❌ Recusado" : "⏳ Pendente"}
                            </span>
                          </td>
                          <td style={{padding: "12px 14px", textAlign: "right"}}>
                            {rec.status === "pending" ? (
                              <div style={{display: "inline-flex", gap: "8px", justifyContent: "flex-end"}}>
                                <button
                                  type="button"
                                  disabled={approvingRechargeId === rec.id}
                                  onClick={() => handleApproveRecharge(rec.tenantId, rec.id)}
                                  className="op-primary"
                                  style={{padding: "6px 12px", fontSize: "12px", borderRadius: "8px", fontWeight: 700, background: "#00db8c", color: "#000"}}
                                  title="Confirmar recebimento do PIX e creditar mensagens"
                                >
                                  {approvingRechargeId === rec.id ? "Aprovando..." : "✅ Aprovar e Creditar"}
                                </button>
                                <button
                                  type="button"
                                  disabled={approvingRechargeId === rec.id}
                                  onClick={() => {
                                    setTargetRechargeForReject(rec);
                                    setRejectionReasonInput("");
                                    setRejectionModalOpen(true);
                                  }}
                                  className="op-refresh"
                                  style={{padding: "6px 12px", fontSize: "12px", borderRadius: "8px", color: "#dc2626", borderColor: "#ef4444"}}
                                  title="Recusar solicitação"
                                >
                                  ❌ Recusar
                                </button>
                              </div>
                            ) : rec.status === "paid" ? (
                              <span style={{fontSize: "11px", color: "#059669"}}>
                                Aprovado em {rec.approvedAt ? new Date(rec.approvedAt).toLocaleDateString("pt-BR") : "—"}
                              </span>
                            ) : (
                              <span style={{fontSize: "11px", color: "#dc2626"}} title={rec.rejectionReason}>
                                Recusado: {rec.rejectionReason || "PIX não identificado"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ===================== SEÇÃO: SEGURANÇA & RECUPERAÇÃO DE SENHA ===================== */}
        {currentNav === "security" && (
          <section className="op-section animate-fade-in" style={{ display: "grid", gap: "24px" }}>
            {/* CARDS DE STATUS RÁPIDO */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px" }}>
              <div className="op-card" style={{ padding: "20px", borderRadius: "16px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(168, 85, 247, 0.15)", display: "grid", placeItems: "center" }}>
                    <Smartphone size={20} color="#7c3aed" />
                  </div>
                  <div>
                    <span style={{ fontSize: "11px", color: "#7c3aed", fontWeight: 800, textTransform: "uppercase" }}>WhatsApp Cadastrado</span>
                    <strong style={{ display: "block", fontSize: "18px", color: "#0f172a", marginTop: "2px" }}>
                      {masterRecoveryMasked || "Nenhum número cadastrado"}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="op-card" style={{ padding: "20px", borderRadius: "16px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: masterRecoveryVerified ? "rgba(16, 185, 129, 0.15)" : "rgba(245, 158, 11, 0.15)", display: "grid", placeItems: "center" }}>
                    {masterRecoveryVerified ? <ShieldCheck size={20} color="#059669" /> : <AlertTriangle size={20} color="#f59e0b" />}
                  </div>
                  <div>
                    <span style={{ fontSize: "11px", color: masterRecoveryVerified ? "#34d399" : "#f59e0b", fontWeight: 800, textTransform: "uppercase" }}>Status da Verificação</span>
                    <strong style={{ display: "block", fontSize: "18px", color: masterRecoveryVerified ? "#34d399" : "#f59e0b", marginTop: "2px" }}>
                      {masterRecoveryVerified ? "WhatsApp Verificado ✅" : "Pendente de Validação ⚠️"}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="op-card" style={{ padding: "20px", borderRadius: "16px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(124, 58, 237, 0.15)", display: "grid", placeItems: "center" }}>
                    <KeyRound size={20} color="#f472b6" />
                  </div>
                  <div>
                    <span style={{ fontSize: "11px", color: "#f472b6", fontWeight: 800, textTransform: "uppercase" }}>Proteção de Autenticação</span>
                    <strong style={{ display: "block", fontSize: "18px", color: "#0f172a", marginTop: "2px" }}>
                      Bloqueio em 5 tentativas
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* CARD PRINCIPAL */}
            <div className="op-card" style={{
              padding: "28px",
              borderRadius: "20px",
              background: "#ffffff",
              border: "1px solid rgba(168, 85, 247, 0.3)",
              boxShadow: "0 12px 36px rgba(0,0,0,0.4)"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", marginBottom: "20px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <KeyRound size={22} color="#7c3aed" />
                    <h3 style={{ margin: 0, fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
                      Recuperação de Senha do Administrador Master
                    </h3>
                  </div>
                  <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#475569", maxWidth: "680px", lineHeight: "1.5" }}>
                    Vincule o WhatsApp exclusivo do administrador autorizado para receber o código seguro de 6 dígitos em caso de bloqueio por tentativas incorretas ou redefinição autorizada.
                  </p>
                </div>

                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => {
                      setNewMasterPhoneInput("");
                      setMasterVerificationCode("");
                      setMasterSecurityStep(1);
                      setMasterSecurityErr("");
                      setMasterSecurityMsg("");
                      setSecurityModalOpen(true);
                    }}
                    className="op-primary"
                    style={{
                      padding: "10px 18px",
                      borderRadius: "10px",
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      background: "linear-gradient(135deg, #a855f7, #ec4899)"
                    }}
                  >
                    <Smartphone size={16} />
                    {masterRecoveryPhone ? "Alterar Número de WhatsApp" : "Cadastrar WhatsApp"}
                  </button>

                  {masterRecoveryVerified && (
                    <button
                      type="button"
                      disabled={masterSecurityLoading}
                      onClick={() => void handleTestMasterRecoveryOtp()}
                      className="op-refresh"
                      style={{
                        padding: "10px 18px",
                        borderRadius: "10px",
                        fontWeight: 700,
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        border: "1px solid #e2e8f0",
                        background: "#f8fafc",
                        color: "#0f172a"
                      }}
                    >
                      <RefreshCw size={15} className={masterSecurityLoading ? "animate-spin" : ""} />
                      {masterSecurityLoading ? "Enviando..." : "Testar Envio no WhatsApp"}
                    </button>
                  )}
                </div>
              </div>

              {/* MENSAGENS DE FEEDBACK */}
              {masterSecurityMsg && (
                <div style={{
                  padding: "12px 16px",
                  borderRadius: "10px",
                  background: "rgba(16, 185, 129, 0.15)",
                  border: "1px solid rgba(16, 185, 129, 0.4)",
                  color: "#059669",
                  fontSize: "13px",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "16px"
                }}>
                  <CheckCircle2 size={16} />
                  <span>{masterSecurityMsg}</span>
                </div>
              )}

              {masterSecurityErr && (
                <div style={{
                  padding: "12px 16px",
                  borderRadius: "10px",
                  background: "rgba(239, 68, 68, 0.08)",
                  border: "1px solid rgba(244, 63, 94, 0.4)",
                  color: "#dc2626",
                  fontSize: "13px",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "16px"
                }}>
                  <AlertTriangle size={16} />
                  <span>{masterSecurityErr}</span>
                </div>
              )}

              {/* QUADRO DE POLÍTICA DE SEGURANÇA */}
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                gap: "14px",
                padding: "18px",
                borderRadius: "14px",
                background: "#f8fafc",
                border: "1px solid #e2e8f0"
              }}>
                <div>
                  <strong style={{ fontSize: "13px", color: "#334155", display: "flex", alignItems: "center", gap: "6px" }}>
                    <ShieldCheck size={15} color="#7c3aed" /> Código Criptográfico de 6 Dígitos
                  </strong>
                  <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#94a3b8", lineHeight: "1.4" }}>
                    Gerado com entropia criptográfica e enviado instantaneamente via canal oficial da Evolution API.
                  </p>
                </div>
                <div>
                  <strong style={{ fontSize: "13px", color: "#334155", display: "flex", alignItems: "center", gap: "6px" }}>
                    <Lock size={15} color="#f472b6" /> Validade &amp; Uso Único
                  </strong>
                  <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#94a3b8", lineHeight: "1.4" }}>
                    Válido por 10 minutos, com limite máximo de 3 tentativas para evitar força bruta.
                  </p>
                </div>
                <div>
                  <strong style={{ fontSize: "13px", color: "#334155", display: "flex", alignItems: "center", gap: "6px" }}>
                    <Check size={15} color="#059669" /> Nova Senha Definitiva
                  </strong>
                  <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#94a3b8", lineHeight: "1.4" }}>
                    A nova senha é definitiva, permanente e nunca expira por tempo decorrido.
                  </p>
                </div>
              </div>
            </div>

            {/* CARD: WHATSAPP DE RECUPERAÇÃO DOS CLIENTES (EDIÇÃO PELO MASTER + CLIENTE) */}
            <div className="op-card" style={{
              padding: "26px",
              borderRadius: "20px",
              background: "#ffffff",
              border: "1px solid rgba(124, 58, 237, 0.28)",
              boxShadow: "0 12px 36px rgba(0,0,0,0.35)"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "14px", marginBottom: "18px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <Users size={20} color="#7c3aed" />
                    <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
                      WhatsApp de Recuperação dos Clientes
                    </h3>
                  </div>
                  <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#475569", maxWidth: "700px", lineHeight: "1.5" }}>
                    Cada cliente pode cadastrar e trocar seu WhatsApp na aba <strong>Segurança</strong> do painel dele, e você também pode editar ou testar o envio do código de 6 dígitos aqui.
                  </p>
                </div>
                <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                  <input
                    type="text"
                    value={clientRecoverySearch}
                    onChange={e => setClientRecoverySearch(e.target.value)}
                    placeholder="Buscar cliente, e-mail ou loja..."
                    style={{
                      padding: "9px 14px",
                      borderRadius: "10px",
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      color: "#0f172a",
                      fontSize: "13px",
                      minWidth: "220px"
                    }}
                  />
                  <button
                    type="button"
                    disabled={loadingClientRecovery}
                    onClick={() => void fetchClientRecoveryList()}
                    className="op-refresh"
                    style={{ padding: "9px 14px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "6px" }}
                  >
                    <RefreshCw size={14} className={loadingClientRecovery ? "animate-spin" : ""} />
                    <span>Atualizar</span>
                  </button>
                </div>
              </div>

              {loadingClientRecovery && clientRecoveryList.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#94a3b8", fontSize: "13px" }}>
                  Carregando contas dos clientes...
                </div>
              ) : clientRecoveryList.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#94a3b8", fontSize: "13px" }}>
                  Nenhum login de cliente cadastrado ainda.
                </div>
              ) : (
                <div style={{ display: "grid", gap: "10px" }}>
                  {clientRecoveryList
                    .filter(item => {
                      const q = clientRecoverySearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        item.name.toLowerCase().includes(q) ||
                        item.email.toLowerCase().includes(q) ||
                        item.stores.some(s => s.toLowerCase().includes(q)) ||
                        item.phone.includes(q.replace(/\D/g, ""))
                      );
                    })
                    .map(item => {
                      const isEditing = editingClientRecoveryId === item.userId;
                      return (
                        <div
                          key={item.userId}
                          style={{
                            padding: "14px 16px",
                            borderRadius: "12px",
                            background: "#f8fafc",
                            border: "1px solid #e2e8f0",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: "12px"
                          }}
                        >
                          <div style={{ minWidth: "220px", flex: "1 1 240px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                              <strong style={{ color: "#0f172a", fontSize: "14px" }}>{item.name}</strong>
                              <span style={{
                                fontSize: "11px",
                                fontWeight: 700,
                                padding: "2px 8px",
                                borderRadius: "999px",
                                background: item.verified ? "rgba(16, 185, 129, 0.16)" : "rgba(245, 158, 11, 0.16)",
                                color: item.verified ? "#34d399" : "#fbbf24"
                              }}>
                                {item.verified ? "Verificado ✅" : "Pendente ⚠️"}
                              </span>
                            </div>
                            <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "2px" }}>
                              {item.email}{item.stores.length > 0 ? ` · ${item.stores.join(", ")}` : ""}
                            </div>
                            {!isEditing && (
                              <div style={{ fontSize: "13px", color: item.phone ? "#e2e8f0" : "#64748b", marginTop: "4px", fontWeight: 600 }}>
                                📱 {item.phone ? `${item.maskedPhone} (${item.phone})` : "Nenhum WhatsApp cadastrado"}
                              </div>
                            )}
                          </div>

                          {isEditing ? (
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                              <input
                                type="tel"
                                value={editingClientRecoveryPhone}
                                onChange={e => setEditingClientRecoveryPhone(e.target.value)}
                                placeholder="(51) 99999-8888"
                                style={{
                                  padding: "8px 12px",
                                  borderRadius: "8px",
                                  background: "#f8fafc",
                                  border: "1px solid #a855f7",
                                  color: "#0f172a",
                                  fontSize: "13px",
                                  width: "180px"
                                }}
                              />
                              <button
                                type="button"
                                disabled={savingClientRecoveryId === item.userId}
                                onClick={() => void handleSaveClientRecoveryPhone(item.userId)}
                                className="op-primary"
                                style={{ padding: "8px 14px", borderRadius: "8px", fontSize: "12px", fontWeight: 700 }}
                              >
                                {savingClientRecoveryId === item.userId ? "Salvando..." : "Salvar"}
                              </button>
                              <button
                                type="button"
                                onClick={() => { setEditingClientRecoveryId(null); setEditingClientRecoveryPhone(""); }}
                                className="op-refresh"
                                style={{ padding: "8px 12px", borderRadius: "8px", fontSize: "12px" }}
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingClientRecoveryId(item.userId);
                                  setEditingClientRecoveryPhone(item.phone || "");
                                }}
                                className="op-refresh"
                                style={{ padding: "8px 14px", borderRadius: "8px", fontSize: "12px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}
                              >
                                <Edit3 size={14} />
                                <span>{item.phone ? "Editar Número" : "Cadastrar Número"}</span>
                              </button>
                              {item.phone && (
                                <button
                                  type="button"
                                  disabled={testingClientRecoveryId === item.userId}
                                  onClick={() => void handleTestClientRecoveryByMaster(item)}
                                  className="op-refresh"
                                  style={{ padding: "8px 14px", borderRadius: "8px", fontSize: "12px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px", borderColor: "rgba(16, 185, 129, 0.35)", color: "#059669" }}
                                >
                                  <RefreshCw size={13} className={testingClientRecoveryId === item.userId ? "animate-spin" : ""} />
                                  <span>{testingClientRecoveryId === item.userId ? "Enviando..." : "Testar Envio"}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ===================== MODAIS ===================== */}

        {/* MODAL CONFIGURAR CHAVE PIX */}
        {pixModalOpen && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 120, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "520px", padding: "28px", borderColor: "#ec4899", borderRadius: "20px", boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7)"}}>
              <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px"}}>
                <Coins size={22} color="#7c3aed"/>
                <h3 style={{margin: 0, fontSize: "20px", fontWeight: 800}}>Configurar Chave PIX Oficial</h3>
              </div>
              <p style={{margin: "0 0 16px", fontSize: "13px", color: "#475569"}}>
                Esta chave e dados de pagamento serão exibidos imediatamente para todos os lojistas que solicitarem recarga de créditos.
              </p>

              <form onSubmit={handleSavePixConfig} style={{display: "flex", flexDirection: "column", gap: "14px"}}>
                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Tipo de Chave PIX</label>
                  <select
                    value={pixConfig.keyType}
                    onChange={e => setPixConfig({ ...pixConfig, keyType: e.target.value as typeof pixConfig.keyType })}
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #ddd6fe", color: "#0f172a", fontSize: "13px"}}
                  >
                    <option value="cnpj">CNPJ</option>
                    <option value="email">E-mail</option>
                    <option value="phone">Telefone (Celular)</option>
                    <option value="random">Chave Aleatória (EVP)</option>
                  </select>
                </div>

                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Chave PIX</label>
                  <input
                    type="text"
                    required
                    value={pixConfig.pixKey}
                    onChange={e => setPixConfig({ ...pixConfig, pixKey: e.target.value })}
                    placeholder="Ex: 58.742.894/0001-40 ou financeiro@novaesweb.com.br"
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #ddd6fe", color: "#0f172a", fontSize: "13px"}}
                  />
                </div>

                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Nome do Favorecido / Beneficiário</label>
                  <input
                    type="text"
                    required
                    value={pixConfig.beneficiaryName}
                    onChange={e => setPixConfig({ ...pixConfig, beneficiaryName: e.target.value })}
                    placeholder="Ex: NovaesWeb Soluções Digitais Ltda"
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #ddd6fe", color: "#0f172a", fontSize: "13px"}}
                  />
                </div>

                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Banco / Instituição (Opcional)</label>
                  <input
                    type="text"
                    value={pixConfig.bankName || ""}
                    onChange={e => setPixConfig({ ...pixConfig, bankName: e.target.value })}
                    placeholder="Ex: Banco Inter / NuBank"
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #ddd6fe", color: "#0f172a", fontSize: "13px"}}
                  />
                </div>

                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Instruções para o Lojista</label>
                  <textarea
                    rows={3}
                    value={pixConfig.instructions || ""}
                    onChange={e => setPixConfig({ ...pixConfig, instructions: e.target.value })}
                    placeholder="Ex: Realize a transferência PIX e clique em 'Informar Pagamento'. Os créditos serão liberados em minutos."
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #ddd6fe", color: "#0f172a", fontSize: "13px"}}
                  />
                </div>

                <div style={{display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px"}}>
                  <button
                    type="button"
                    onClick={() => setPixModalOpen(false)}
                    className="op-refresh"
                    style={{padding: "8px 16px", borderRadius: "8px"}}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingPix}
                    className="op-primary"
                    style={{padding: "8px 20px", borderRadius: "8px", fontWeight: 800}}
                  >
                    {savingPix ? "Salvando..." : "Salvar Configurações de PIX"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL RECUSAR RECARGA */}
        {rejectionModalOpen && targetRechargeForReject && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 120, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "460px", padding: "26px", borderColor: "#f43f5e", borderRadius: "20px", boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7)"}}>
              <h3 style={{margin: "0 0 8px", fontSize: "18px", fontWeight: 800, color: "#0f172a"}}>
                Recusar Recarga — {targetRechargeForReject.tenantName}
              </h3>
              <p style={{margin: "0 0 16px", fontSize: "13px", color: "#475569"}}>
                Valor solicitado: <strong>R$ {Number(targetRechargeForReject.pricePaid).toFixed(2).replace(".", ",")}</strong> (+{targetRechargeForReject.messagesAdded} msgs).
              </p>

              <div>
                <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "6px"}}>
                  Motivo da Recusa (visível para o cliente no histórico):
                </label>
                <input
                  type="text"
                  value={rejectionReasonInput}
                  onChange={e => setRejectionReasonInput(e.target.value)}
                  placeholder="Ex: Comprovante não anexado / PIX não localizado"
                  style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #ddd6fe", color: "#0f172a", fontSize: "13px"}}
                />
              </div>

              <div style={{display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "18px"}}>
                <button
                  type="button"
                  onClick={() => {
                    setRejectionModalOpen(false);
                    setTargetRechargeForReject(null);
                  }}
                  className="op-refresh"
                  style={{padding: "8px 16px", borderRadius: "8px"}}
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={rejectingRecharge}
                  onClick={handleRejectRecharge}
                  className="op-primary"
                  style={{padding: "8px 18px", borderRadius: "8px", fontWeight: 800, background: "#ef4444"}}
                >
                  {rejectingRecharge ? "Recusando..." : "Confirmar Recusa"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 1: EDITAR / CRIAR PLANO */}
        {editPlanModalOpen && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 100, padding: "20px"
          }}>
            <div className="op-card" style={{
              width: "100%", maxWidth: "620px", maxHeight: "90vh", overflowY: "auto",
              padding: "28px", borderColor: "#ec4899"
            }}>
              <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px"}}>
                <Edit3 size={22} color="#7c3aed"/>
                <h3 style={{margin: 0, fontSize: "20px", fontWeight: 800}}>
                  {isCreatingNewPlan ? "Criar Novo Plano Comercial" : `Editar Plano: ${editingPlan.name}`}
                </h3>
              </div>

              <div style={{display: "flex", flexDirection: "column", gap: "14px"}}>
                <div style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px"}}>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>ID do Plano (Slug estável)</label>
                    <input
                      type="text"
                      disabled={!isCreatingNewPlan}
                      value={editingPlan.id}
                      onChange={e => setEditingPlan({ ...editingPlan, id: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") })}
                      style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: isCreatingNewPlan ? "#121222" : "#1a1628", color: "#0f172a", fontFamily: "monospace"}}
                    />
                  </div>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Nome Comercial</label>
                    <input
                      type="text"
                      value={editingPlan.name}
                      onChange={e => setEditingPlan({ ...editingPlan, name: e.target.value })}
                      style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                    />
                  </div>
                </div>

                <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "12px"}}>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px", fontWeight: 600}}>Mensalidade Fixa (R$)</label>
                    <input
                      type="text"
                      value={editingPlan.price}
                      onChange={e => setEditingPlan({ ...editingPlan, price: e.target.value })}
                      placeholder="Ex: 139,90"
                      style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#0f172a"}}
                    />
                  </div>
                  <div>
                    <label style={{fontSize: "12px", color: "#6d28d9", display: "block", marginBottom: "4px", fontWeight: 700}}>Taxa de Implantação (R$)</label>
                    <input
                      type="text"
                      value={editingPlan.setupFee ?? ""}
                      onChange={e => setEditingPlan({ ...editingPlan, setupFee: e.target.value })}
                      placeholder="Ex: 297,00 ou 0,00"
                      style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #c4b5fd", background: "#faf8ff", color: "#0f172a", fontWeight: 600}}
                    />
                  </div>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px", fontWeight: 600}}>Max WhatsApps (1-5)</label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={editingPlan.maxWhatsAppConnections || 1}
                      onChange={e => setEditingPlan({ ...editingPlan, maxWhatsAppConnections: Math.min(5, Math.max(1, Number(e.target.value))) })}
                      style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#0f172a"}}
                    />
                  </div>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px", fontWeight: 600}}>Max Operadores</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={editingPlan.maxOperators || 1}
                      onChange={e => setEditingPlan({ ...editingPlan, maxOperators: Math.max(1, Number(e.target.value)) })}
                      style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#0f172a"}}
                    />
                  </div>
                </div>

                {/* Nível de Inteligência da IA + Teto Técnico de Uso Justo */}
                <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", padding: "14px", borderRadius: "12px", background: "#f5f3ff", border: "1px solid #ddd6fe"}}>
                  <div>
                    <label style={{fontSize: "12px", color: "#5b21b6", display: "block", marginBottom: "4px", fontWeight: 700}}>
                      Nível de Inteligência da IA
                    </label>
                    <select
                      value={resolvePlanAiTier(editingPlan)}
                      onChange={e => setEditingPlan({ ...editingPlan, aiTier: e.target.value as AiIntelligenceTier })}
                      style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #c4b5fd", background: "#ffffff", color: "#0f172a", fontWeight: 600}}
                    >
                      {AI_INTELLIGENCE_TIER_LIST.map(tier => (
                        <option key={tier.id} value={tier.id}>
                          {tier.label} (Plano {tier.recommendedPlanName})
                        </option>
                      ))}
                    </select>
                    <small style={{display: "block", marginTop: "6px", fontSize: "11.5px", color: "#475569", lineHeight: 1.4}}>
                      {AI_INTELLIGENCE_TIERS[resolvePlanAiTier(editingPlan)].summary}
                    </small>
                  </div>
                  <div>
                    <label style={{fontSize: "12px", color: "#5b21b6", display: "block", marginBottom: "4px", fontWeight: 700}}>
                      Teto Técnico de Proteção (Msgs/mês)
                    </label>
                    <input
                      type="number"
                      value={editingPlan.quotaLimit}
                      onChange={e => setEditingPlan({ ...editingPlan, quotaLimit: Number(e.target.value) })}
                      style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #c4b5fd", background: "#ffffff", color: "#0f172a"}}
                    />
                    <label style={{display: "flex", alignItems: "center", gap: "7px", marginTop: "8px", fontSize: "12px", color: "#334155", cursor: "pointer"}}>
                      <input
                        type="checkbox"
                        checked={isPlanFairUseUnlimited(editingPlan)}
                        onChange={e => setEditingPlan({ ...editingPlan, fairUseUnlimited: e.target.checked })}
                        style={{width: "15px", height: "15px", accentColor: "#7c3aed"}}
                      />
                      <span>Exibir como <strong>IA Ilimitada (Uso Justo)</strong></span>
                    </label>
                  </div>
                </div>

                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Descrição Comercial</label>
                  <input
                    type="text"
                    value={editingPlan.description}
                    onChange={e => setEditingPlan({ ...editingPlan, description: e.target.value })}
                    style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#0f172a"}}
                  />
                </div>

                {/* Checklist dos 18 Recursos Técnicos */}
                <div style={{background: "#f8fafc", padding: "14px", borderRadius: "10px", border: "1px solid #e2e8f0"}}>
                  <strong style={{fontSize: "13px", color: "#0f172a", display: "block", marginBottom: "10px"}}>
                    Habilitar Recursos Técnicos para este Plano:
                  </strong>
                  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "10px"}}>
                    {TECHNICAL_FEATURES_LIST.map(feat => {
                      const isChecked = Boolean(feat.isCore) || (editingPlan.allowedFeatures || []).includes(feat.id);
                      return (
                        <div
                          key={feat.id}
                          role="checkbox"
                          aria-checked={isChecked || Boolean(feat.isCore)}
                          aria-disabled={Boolean(feat.isCore)}
                          tabIndex={feat.isCore ? -1 : 0}
                          onKeyDown={event => { if (event.key === " " || event.key === "Enter") { event.preventDefault(); handleToggleFeatureInEditor(feat.id); } }}
                          onClick={() => handleToggleFeatureInEditor(feat.id)}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "8px",
                            cursor: "pointer",
                            padding: "6px 8px",
                            borderRadius: "6px",
                            background: isChecked ? "#f5f3ff" : "transparent",
                            border: isChecked ? "1px solid #ddd6fe" : "1px solid transparent"
                          }}
                        >
                          {isChecked ? (
                            <CheckSquare size={16} color="#7c3aed" style={{marginTop: "2px", flexShrink: 0}}/>
                          ) : (
                            <Square size={16} color="#94a3b8" style={{marginTop: "2px", flexShrink: 0}}/>
                          )}
                          <div>
                            <span style={{fontSize: "12px", fontWeight: 700, color: isChecked ? "#0f172a" : "#64748b", display: "block"}}>
                              {feat.name}{feat.isCore ? " · Sempre incluído" : ""}
                            </span>
                            <small style={{fontSize: "11px", color: "#64748b", lineHeight: "1.2", display: "block"}}>
                              {feat.description}
                            </small>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>
                    Itens da Lista Comercial (1 benefício por linha)
                  </label>
                  <textarea
                    rows={4}
                    value={editingFeaturesText}
                    onChange={e => setEditingFeaturesText(e.target.value)}
                    style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a", fontSize: "13px"}}
                  />
                </div>

                <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
                  <input
                    type="checkbox"
                    id="isPopular"
                    checked={editingPlan.isPopular || false}
                    onChange={e => setEditingPlan({ ...editingPlan, isPopular: e.target.checked })}
                    style={{width: "16px", height: "16px", accentColor: "#ec4899"}}
                  />
                  <label htmlFor="isPopular" style={{fontSize: "13px", color: "#334155", cursor: "pointer"}}>
                    Destacar como <strong>MAIS VENDIDO</strong> no catálogo
                  </label>
                </div>
              </div>

              <div style={{display: "flex", gap: "10px", justifyContent: "space-between", marginTop: "24px"}}>
                <div style={{display: "flex", gap: "8px", alignItems: "center"}}>
                  <button
                    type="button"
                    className="op-refresh"
                    onClick={() => setEditPlanModalOpen(false)}
                  >
                    Cancelar
                  </button>
                  {!isCreatingNewPlan && !COMMERCIAL_PLANS.some(p => p.id === editingPlan.id) && (
                    <button
                      type="button"
                      style={{
                        padding: "8px 14px",
                        borderRadius: "8px",
                        background: "rgba(239, 68, 68, 0.08)",
                        border: "1px solid rgba(244, 63, 94, 0.4)",
                        color: "#f43f5e",
                        fontWeight: 700,
                        fontSize: "13px",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px"
                      }}
                      onClick={async () => {
                        setEditPlanModalOpen(false);
                        await handleDeletePlan(editingPlan);
                      }}
                    >
                      <Trash2 size={14} /> Excluir Plano
                    </button>
                  )}
                </div>
                <div style={{display: "flex", gap: "10px"}}>
                  <button
                    type="button"
                    className="op-refresh"
                    onClick={handleSavePlanDraft}
                  >
                    Salvar como Rascunho
                  </button>
                  <button
                    type="button"
                    className="op-primary"
                    onClick={handleTriggerApplyPlan}
                  >
                    Salvar e Aplicar...
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 2: CONFIRMAÇÃO DE IMPACTO E APLICAÇÃO EM LOTE */}
        {impactModalOpen && planToApply && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 110, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "560px", padding: "28px", borderColor: "#ec4899"}}>
              <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px"}}>
                <Zap size={22} color="#7c3aed"/>
                <h3 style={{margin: 0, fontSize: "20px", fontWeight: 800}}>Confirmar Aplicação e Sincronização</h3>
              </div>

              <p style={{fontSize: "13px", color: "#475569", marginTop: 0}}>
                Você está prestes a aplicar as novas definições do plano <strong>{planToApply.name}</strong>.
              </p>

              {/* Comparativo DE -> PARA */}
              <div style={{background: "#f8fafc", borderRadius: "10px", padding: "14px", marginBottom: "16px", border: "1px solid #3d344f"}}>
                <strong style={{fontSize: "13px", color: "#0f172a", display: "block", marginBottom: "8px"}}>
                  Resumo das Alterações (De ➔ Para):
                </strong>
                <div style={{display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px"}}>
                  <div style={{display: "flex", justifyContent: "space-between"}}>
                    <span style={{color: "#64748b"}}>Preço:</span>
                    <span>
                      <s style={{color: "#6b7280"}}>R$ {originalPlan?.price || "—"}</s> ➔ <strong style={{color: "#0f172a"}}>R$ {planToApply.price}</strong>
                    </span>
                  </div>
                  <div style={{display: "flex", justifyContent: "space-between"}}>
                    <span style={{color: "#64748b"}}>Franquia Mensal:</span>
                    <span>
                      <s style={{color: "#6b7280"}}>{originalPlan?.quotaLimit?.toLocaleString("pt-BR") || "—"} msgs</s> ➔ <strong style={{color: "#7c3aed"}}>{planToApply.quotaLimit.toLocaleString("pt-BR")} msgs</strong>
                    </span>
                  </div>
                  <div style={{display: "flex", justifyContent: "space-between"}}>
                    <span style={{color: "#64748b"}}>Recursos Habilitados:</span>
                    <span><strong style={{color: "#059669"}}>{(planToApply.allowedFeatures || []).length} ativos</strong></span>
                  </div>
                </div>
              </div>

              {/* Lojas Elegíveis Afetadas */}
              <div style={{background: "rgba(124, 58, 237,0.06)", borderRadius: "10px", padding: "14px", marginBottom: "16px", border: "1px solid rgba(124, 58, 237,0.2)"}}>
                <strong style={{fontSize: "13px", color: "#7c3aed", display: "block", marginBottom: "6px"}}>
                  Lojas Vinculadas Elegíveis ({enrolledStoresMap[planToApply.id]?.length || clientCountsMap[planToApply.id] || 0}):
                </strong>
                {(enrolledStoresMap[planToApply.id]?.length || 0) > 0 ? (
                  <div style={{maxHeight: "100px", overflowY: "auto", fontSize: "12px", color: "#475569", display: "flex", flexDirection: "column", gap: "4px"}}>
                    {enrolledStoresMap[planToApply.id].map(s => (
                      <div key={s.id} style={{display: "flex", justifyContent: "space-between"}}>
                        <span>• {s.name}</span>
                        {s.customQuotaOverride && (
                          <span style={{color: "#f59e0b", fontSize: "11px"}}>
                            (Mantém exceção: {s.customQuotaOverride} msgs)
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <span style={{fontSize: "12px", color: "#64748b"}}>
                    Nenhuma loja cadastrada vinculada a este plano no momento. Novos clientes receberão as regras vigentes automaticamente.
                  </span>
                )}
              </div>

              {/* Escolha de Vigência */}
              <div style={{marginBottom: "20px"}}>
                <label style={{fontSize: "13px", color: "#334155", fontWeight: 700, display: "block", marginBottom: "8px"}}>
                  Vigência da Aplicação:
                </label>
                <div style={{display: "flex", flexDirection: "column", gap: "8px"}}>
                  <label style={{display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#475569", cursor: "pointer"}}>
                    <input
                      type="radio"
                      name="vigencia"
                      value="immediate"
                      checked={vigencia === "immediate"}
                      onChange={() => setVigencia("immediate")}
                      style={{accentColor: "#ec4899"}}
                    />
                    <span><strong>Imediata:</strong> Sincronizar em todas as lojas vinculadas elegíveis agora mesmo.</span>
                  </label>

                  <label style={{display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#475569", cursor: "pointer"}}>
                    <input
                      type="radio"
                      name="vigencia"
                      value="new_clients"
                      checked={vigencia === "new_clients"}
                      onChange={() => setVigencia("new_clients")}
                      style={{accentColor: "#ec4899"}}
                    />
                    <span><strong>Apenas Novos Clientes:</strong> Manter lojas existentes como estão.</span>
                  </label>

                  <label style={{display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#475569", cursor: "pointer"}}>
                    <input
                      type="radio"
                      name="vigencia"
                      value="next_cycle"
                      checked={vigencia === "next_cycle"}
                      onChange={() => setVigencia("next_cycle")}
                      style={{accentColor: "#ec4899"}}
                    />
                    <span><strong>Na Próxima Renovação:</strong> Atualizar no próximo vencimento/ciclo.</span>
                  </label>
                </div>
              </div>

              <div style={{display: "flex", gap: "10px", justifyContent: "flex-end"}}>
                <button
                  type="button"
                  className="op-refresh"
                  onClick={() => setImpactModalOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="op-primary"
                  disabled={applyingPlan}
                  onClick={handleConfirmApplyPlan}
                >
                  {applyingPlan ? "Sincronizando..." : "Confirmar e Sincronizar em Lote"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 3: DUPLICAR PLANO */}
        {duplicateModalOpen && sourcePlanForDuplicate && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 110, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "440px", padding: "26px", borderColor: "#ec4899"}}>
              <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px"}}>
                <Copy size={20} color="#7c3aed"/>
                <h3 style={{margin: 0, fontSize: "18px", fontWeight: 800}}>Duplicar Plano Comercial</h3>
              </div>
              <p style={{fontSize: "13px", color: "#475569", marginTop: 0}}>
                Copiar a estrutura do plano <strong>{sourcePlanForDuplicate.name}</strong> para criar uma nova versão.
              </p>

              <div style={{display: "flex", flexDirection: "column", gap: "12px", marginBottom: "18px"}}>
                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Novo ID (slug único)</label>
                  <input
                    type="text"
                    value={duplicateNewId}
                    onChange={e => setDuplicateNewId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                    style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a", fontFamily: "monospace"}}
                  />
                </div>
                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Novo Nome Comercial</label>
                  <input
                    type="text"
                    value={duplicateNewName}
                    onChange={e => setDuplicateNewName(e.target.value)}
                    style={{width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                  />
                </div>
              </div>

              <div style={{display: "flex", gap: "10px", justifyContent: "flex-end"}}>
                <button
                  type="button"
                  className="op-refresh"
                  onClick={() => setDuplicateModalOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="op-primary"
                  disabled={duplicating || !duplicateNewId.trim()}
                  onClick={handleConfirmDuplicate}
                >
                  {duplicating ? "Copiando..." : "Criar Cópia"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 4: VER LOJAS VINCULADAS */}
        {enrolledModalOpen && selectedPlanForStores && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 110, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "520px", padding: "26px", borderColor: "#ec4899"}}>
              <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px"}}>
                <Building2 size={20} color="#7c3aed"/>
                <h3 style={{margin: 0, fontSize: "18px", fontWeight: 800}}>
                  Lojas Vinculadas ao {selectedPlanForStores.name}
                </h3>
              </div>

              <div style={{maxHeight: "340px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px", marginBottom: "18px"}}>
                {((enrolledStoresMap[selectedPlanForStores.id]) || []).length === 0 ? (
                  <p style={{fontSize: "13px", color: "#64748b", textAlign: "center", padding: "20px 0"}}>
                    Nenhuma loja cadastrada vinculada a este plano no momento.
                  </p>
                ) : (
                  enrolledStoresMap[selectedPlanForStores.id].map(st => (
                    <div
                      key={st.id}
                      style={{
                        padding: "10px 14px",
                        background: "#f8fafc",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center"
                      }}
                    >
                      <div>
                        <strong style={{color: "#0f172a", display: "block", fontSize: "14px"}}>{st.name}</strong>
                        {st.customQuotaOverride && (
                          <small style={{color: "#f59e0b", fontSize: "11px"}}>
                            ⚠️ Exceção: {st.customQuotaOverride} msgs ({st.exceptionReason || "Customizado"})
                          </small>
                        )}
                      </div>
                      <span style={{fontSize: "12px", color: "#64748b"}}>
                        {st.customQuotaOverride || selectedPlanForStores.quotaLimit} msgs/mês
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div style={{display: "flex", justifyContent: "flex-end"}}>
                <button
                  type="button"
                  className="op-primary"
                  onClick={() => setEnrolledModalOpen(false)}
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 5: HISTÓRICO DE AUDITORIA */}
        {historyModalOpen && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 110, padding: "20px"
          }}>
            <div className="op-card" style={{
              width: "100%", maxWidth: "660px", maxHeight: "85vh", overflowY: "auto",
              padding: "26px", borderColor: "#ec4899"
            }}>
              <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px"}}>
                <History size={22} color="#7c3aed"/>
                <h3 style={{margin: 0, fontSize: "20px", fontWeight: 800}}>Histórico de Alterações de Planos</h3>
              </div>

              {loadingHistory ? (
                <p style={{textAlign: "center", color: "#64748b", padding: "30px 0"}}>Carregando histórico...</p>
              ) : auditLogs.length === 0 ? (
                <p style={{textAlign: "center", color: "#64748b", padding: "30px 0"}}>Nenhuma alteração registrada ainda.</p>
              ) : (
                <div style={{display: "flex", flexDirection: "column", gap: "10px", marginBottom: "18px"}}>
                  {auditLogs.map(entry => (
                    <div
                      key={entry.id}
                      style={{
                        padding: "12px 16px",
                        background: "#f8fafc",
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0"
                      }}
                    >
                      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px"}}>
                        <strong style={{color: "#0f172a", fontSize: "14px"}}>{entry.planName || entry.planId}</strong>
                        <span style={{fontSize: "11px", color: "#64748b"}}>
                          {new Date(entry.timestamp).toLocaleString("pt-BR")}
                        </span>
                      </div>
                      <div style={{fontSize: "12px", color: "#7c3aed", fontWeight: 600}}>
                        Ação: {entry.action} {entry.vigencia ? `• Vigência: ${entry.vigencia}` : ""}
                        {entry.impactedCount ? ` • ${entry.impactedCount} loja(s) impactada(s)` : ""}
                      </div>
                      {entry.diffSummary && (
                        <p style={{margin: "4px 0 0", fontSize: "12px", color: "#475569"}}>{entry.diffSummary}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div style={{display: "flex", justifyContent: "flex-end"}}>
                <button
                  type="button"
                  className="op-primary"
                  onClick={() => setHistoryModalOpen(false)}
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 6: ALTERAR PLANO DA LOJA (COM SUPORTE A EXCEÇÃO CONTRATUAL) */}
        {changePlanModalOpen && selectedClientForPlan && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 100, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "480px", padding: "28px", borderColor: "#ec4899"}}>
              <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px"}}>
                <CreditCard size={22} color="#7c3aed"/>
                <h3 style={{margin: 0, fontSize: "18px"}}>Alterar Plano da Loja</h3>
              </div>
              <p style={{fontSize: "13px", color: "#475569", marginTop: 0}}>
                Selecione o novo plano comercial para a loja <strong>{selectedClientForPlan.name}</strong>:
              </p>

              <div style={{display: "flex", flexDirection: "column", gap: "10px", marginBottom: "16px"}}>
                {plans.filter(p => p.id !== "crm-trial" && p.isActive !== false).map(p => (
                  <div
                    key={p.id}
                    onClick={() => {
                      setTargetPlanToAssign(p);
                      if (!customQuotaChecked) setCustomQuotaValue(p.quotaLimit);
                    }}
                    style={{
                      padding: "12px 16px",
                      borderRadius: "10px",
                      border: "1px solid",
                      borderColor: targetPlanToAssign.id === p.id ? "#ec4899" : "#3d344f",
                      background: targetPlanToAssign.id === p.id ? "rgba(124, 58, 237, 0.15)" : "#161325",
                      cursor: "pointer",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center"
                    }}
                  >
                    <div>
                      <strong style={{color: "#0f172a", display: "block"}}>{p.name}</strong>
                      <small style={{color: "#64748b"}}>{p.quotaLimit.toLocaleString("pt-BR")} mensagens IA/mês</small>
                    </div>
                    <strong style={{color: "#7c3aed"}}>R$ {p.price}/mês</strong>
                  </div>
                ))}
              </div>

              {/* Exceção Contratual Individual */}
              <div style={{
                background: "#f8fafc",
                borderRadius: "10px",
                padding: "14px",
                marginBottom: "20px",
                border: "1px solid #3d344f"
              }}>
                <label style={{display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#0f172a", cursor: "pointer", fontWeight: 700}}>
                  <input
                    type="checkbox"
                    checked={customQuotaChecked}
                    onChange={e => {
                      setCustomQuotaChecked(e.target.checked);
                      if (e.target.checked && !customQuotaValue) {
                        setCustomQuotaValue(targetPlanToAssign.quotaLimit);
                      }
                    }}
                    style={{width: "16px", height: "16px", accentColor: "#ec4899"}}
                  />
                  <span>Exceção Contratual Individual</span>
                </label>
                <small style={{color: "#64748b", fontSize: "11px", display: "block", marginTop: "2px", marginBottom: "8px"}}>
                  Define uma franquia mensal exclusiva para esta loja. Não será sobrescrita por atualizações gerais do plano.
                </small>

                {customQuotaChecked && (
                  <div style={{display: "flex", flexDirection: "column", gap: "8px", marginTop: "10px"}}>
                    <div>
                      <label style={{fontSize: "11px", color: "#64748b", display: "block", marginBottom: "2px"}}>Franquia Customizada (Msgs/mês)</label>
                      <input
                        type="number"
                        value={customQuotaValue}
                        onChange={e => setCustomQuotaValue(Number(e.target.value))}
                        style={{width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                      />
                    </div>
                    <div>
                      <label style={{fontSize: "11px", color: "#64748b", display: "block", marginBottom: "2px"}}>Motivo da Exceção</label>
                      <input
                        type="text"
                        placeholder="Ex: Acordo anual VIP com franquia ampliada"
                        value={customQuotaReason}
                        onChange={e => setCustomQuotaReason(e.target.value)}
                        style={{width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div style={{display: "flex", gap: "10px", justifyContent: "flex-end"}}>
                <button
                  type="button"
                  className="op-refresh"
                  onClick={() => setChangePlanModalOpen(false)}
                >
                  Cancelar
                </button>
                <label style={{display:"grid",gap:8,color:"#d8d2eb"}}>Cobrança do contrato
<select value={assignBillingCycle} onChange={e=>setAssignBillingCycle(e.target.value as "monthly" | "annual")} style={{padding:10,background: "#f8fafc",color: "#0f172a",border:"1px solid #635579",borderRadius:8}}><option value="monthly">Mensal</option><option value="annual">Anual — pagamento único, desconto de 20%</option></select>
{assignBillingCycle === "annual" && <small>O contrato fica pendente até confirmar o pagamento. A confirmação libera 12 meses, com franquia mensal.</small>}
</label>
<button
                  type="button"
                  className="op-primary"
                  disabled={assigningPlan}
                  onClick={handleAssignPlan}
                >
                  {assigningPlan ? "Salvando..." : "Confirmar Alteração"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 7: REDEFINIR SENHA DO CLIENTE */}
        {resetModalOpen && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 100, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "420px", padding: "28px", borderColor: "#ec4899"}}>
              <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px"}}>
                <KeyRound size={22} color="#7c3aed"/>
                <h3 style={{margin: 0, fontSize: "18px"}}>Redefinir Senha do Cliente</h3>
              </div>
              <p style={{fontSize: "13px", color: "#475569", marginTop: 0}}>
                Defina uma nova senha para o acesso da loja <strong>{resetStoreName}</strong>.
              </p>
              <form onSubmit={handleResetPassword} style={{display: "flex", flexDirection: "column", gap: "14px"}}>
                <input
                  type="password"
                  placeholder="Nova senha (mínimo 6 caracteres)"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  minLength={6}
                  required
                  style={{width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a"}}
                />
                <div style={{display: "flex", gap: "10px", justifyContent: "flex-end"}}>
                  <button
                    type="button"
                    className="op-refresh"
                    onClick={() => setResetModalOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="op-primary"
                    disabled={resetting || newPassword.length < 6}
                  >
                    {resetting ? "Gravando..." : "Salvar Nova Senha"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* MODAL 8: SUSPENSÃO ADMINISTRATIVA / DESBLOQUEIO COM MOTIVO PÚBLICO E NOTA INTERNA */}
        {blockModalOpen && clientToBlock && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 120, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "480px", padding: "28px", borderColor: clientToBlock.status === "suspended" ? "#00db8c" : "#f43f5e"}}>
              <div style={{display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px"}}>
                {clientToBlock.status === "suspended" ? (
                  <RotateCcw size={22} color="#059669"/>
                ) : (
                  <Ban size={22} color="#f43f5e"/>
                )}
                <h3 style={{margin: 0, fontSize: "19px", fontWeight: 800}}>
                  {clientToBlock.status === "suspended"
                    ? `Desbloquear Loja: ${clientToBlock.name}`
                    : `Suspender Administrativamente: ${clientToBlock.name}`}
                </h3>
              </div>

              <p style={{fontSize: "13px", color: "#475569", marginTop: 0}}>
                {clientToBlock.status === "suspended"
                  ? "Ao confirmar o desbloqueio, os recursos do plano contratado e o atendimento da IA voltarão a operar imediatamente."
                  : "A suspensão administrativa pausa o atendimento automático da IA e exibe o motivo público no painel do cliente. O histórico e os dados permanecem 100% preservados."}
              </p>

              {clientToBlock.status !== "suspended" && (
                <div style={{display: "flex", flexDirection: "column", gap: "12px", marginBottom: "18px"}}>
                  <div>
                    <label style={{fontSize: "12px", color: "#e11d48", fontWeight: 700, display: "block", marginBottom: "4px"}}>
                      Motivo Público (exibido ao cliente no painel)
                    </label>
                    <input
                      type="text"
                      value={blockPublicReason}
                      onChange={e => setBlockPublicReason(e.target.value)}
                      placeholder="Ex: Mensalidade em aberto. Entre em contato com o financeiro NovaesWeb."
                      style={{width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid rgba(244, 63, 94, 0.45)", background: "#f8fafc", color: "#0f172a", fontSize: "13px"}}
                    />
                  </div>
                  <div>
                    <label style={{fontSize: "12px", color: "#b45309", fontWeight: 700, display: "block", marginBottom: "4px"}}>
                      Observação Interna Master (visível somente para a NovaesWeb)
                    </label>
                    <textarea
                      rows={3}
                      value={blockInternalNote}
                      onChange={e => setBlockInternalNote(e.target.value)}
                      placeholder="Ex: Aguardando compensação de boleto / combinado retorno na segunda-feira."
                      style={{width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a", fontSize: "13px"}}
                    />
                  </div>
                </div>
              )}

              <div style={{display: "flex", gap: "10px", justifyContent: "flex-end"}}>
                <button
                  type="button"
                  className="op-refresh"
                  onClick={() => {
                    setBlockModalOpen(false);
                    setClientToBlock(null);
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="op-primary"
                  disabled={togglingBlock}
                  onClick={handleConfirmToggleBlock}
                  style={{
                    background: clientToBlock.status === "suspended" ? "#00db8c" : "#f43f5e",
                    color: clientToBlock.status === "suspended" ? "#052e16" : "#fff",
                    fontWeight: 800
                  }}
                >
                  {togglingBlock
                    ? "Processando..."
                    : clientToBlock.status === "suspended"
                      ? "Confirmar Desbloqueio"
                      : "Confirmar Suspensão"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SLIDE-OVER DRAWER: RESUMO COMPLETO DO CADASTRO DA EMPRESA */}
        {summaryModalClient && (() => {
          const c = summaryModalClient;
          const bd = c.businessDetails || {};
          const rawPhone = (bd.businessWhatsapp || "").replace(/\D/g, "");
          const waHref = rawPhone.length >= 10
            ? `https://wa.me/${rawPhone.startsWith("55") ? rawPhone : `55${rawPhone}`}?text=${encodeURIComponent(`Olá ${c.ownerName || bd.ownerName || ""}! Aqui é o suporte da NovaesWeb falando sobre o cadastro da ${c.name} no Novaes CRM IA.`)}`
            : "";
          const slug = c.privateAccessSlug || bd.privateAccessSlug || "";
          const panelUrl = slug ? `https://crm.novaesweb.site/acesso-${slug}` : "https://crm.novaesweb.site/entrar";
          const isSiteSignup = c.signupSource === "self_service_trial" || bd.signupSource === "self_service_trial";
          const createdFmt = c.created_at
            ? new Date(c.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
            : "—";
          const trialExpFmt = c.plan?.trialExpiresAt
            ? new Date(c.plan.trialExpiresAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
            : "—";

          return (
            <div className="nw-drawer-overlay" onClick={() => setSummaryModalClient(null)}>
              <div className="nw-drawer-panel" onClick={e => e.stopPropagation()} style={{maxWidth: "580px"}}>
                <div className="nw-drawer-header">
                  <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                    <div style={{width: "42px", height: "42px", borderRadius: "12px", background: "#f5f3ff", border: "1px solid #ddd6fe", display: "grid", placeItems: "center"}}>
                      <FileText size={20} color="#7c3aed"/>
                    </div>
                    <div>
                      <h3 style={{margin: 0, fontSize: "19px", fontWeight: 800, color: "#0f172a"}}>
                        Resumo do Cadastro: {c.name}
                      </h3>
                      <span style={{fontSize: "12.5px", color: "#475569"}}>
                        {isSiteSignup ? "🌐 Cadastro feito pelo Site Público" : "👑 Cadastro criado pelo Painel Master"} · {createdFmt}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSummaryModalClient(null)}
                    style={{background: "#f1f5f9", border: "none", borderRadius: "8px", width: "32px", height: "32px", display: "grid", placeItems: "center", cursor: "pointer", color: "#334155"}}
                  >
                    <X size={18}/>
                  </button>
                </div>

                <div style={{padding: "20px 24px", display: "flex", flexDirection: "column", gap: "16px", overflowY: "auto"}}>
                  {/* Dados principais */}
                  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px"}}>
                    <div style={{padding: "12px 14px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0"}}>
                      <small style={{color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", display: "block"}}>Empresa / Loja</small>
                      <strong style={{color: "#0f172a", fontSize: "14px"}}>{c.name}</strong>
                    </div>
                    <div style={{padding: "12px 14px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0"}}>
                      <small style={{color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", display: "block"}}>Responsável</small>
                      <strong style={{color: "#0f172a", fontSize: "14px"}}>{c.ownerName || bd.ownerName || "Não informado"}</strong>
                    </div>
                    <div style={{padding: "12px 14px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0"}}>
                      <small style={{color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", display: "block"}}>E-mail de Acesso</small>
                      <strong style={{color: "#0f172a", fontSize: "13.5px", wordBreak: "break-all"}}>{c.email || bd.ownerEmail || "Não informado"}</strong>
                    </div>
                    <div style={{padding: "12px 14px", borderRadius: "12px", background: "#ecfdf5", border: "1px solid #a7f3d0"}}>
                      <small style={{color: "#047857", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", display: "block"}}>WhatsApp Informado</small>
                      <strong style={{color: "#065f46", fontSize: "14px"}}>{bd.businessWhatsapp || "Não informado"}</strong>
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{display: "inline-flex", alignItems: "center", gap: "5px", marginTop: "6px", fontSize: "12px", fontWeight: 800, color: "#047857", textDecoration: "underline"}}
                        >
                          <MessageCircle size={13}/> Chamar no WhatsApp
                        </a>
                      )}
                    </div>
                    <div style={{padding: "12px 14px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0"}}>
                      <small style={{color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", display: "block"}}>Segmento / Nicho</small>
                      <strong style={{color: "#0f172a", fontSize: "14px"}}>{bd.niche || "Não informado"}</strong>
                    </div>
                    <div style={{padding: "12px 14px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0"}}>
                      <small style={{color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", display: "block"}}>CPF / CNPJ</small>
                      <strong style={{color: "#0f172a", fontSize: "14px"}}>{bd.document || "Ainda não informado"}</strong>
                    </div>
                    <div style={{padding: "12px 14px", borderRadius: "12px", background: "#faf5ff", border: "1px solid #ddd6fe"}}>
                      <small style={{color: "#6d28d9", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", display: "block"}}>Plano Atual / Interesse</small>
                      <strong style={{color: "#0f172a", fontSize: "14px"}}>{c.plan?.name || "—"}</strong>
                      {bd.interestedPlan && (
                        <span style={{display: "block", fontSize: "12px", color: "#5b21b6", fontWeight: 700, marginTop: "2px"}}>
                          Escolhido no site: {bd.interestedPlan.replace(/^crm-/, "").toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div style={{padding: "12px 14px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0"}}>
                      <small style={{color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", display: "block"}}>Assistente IA &amp; Validade</small>
                      <strong style={{color: "#0f172a", fontSize: "13.5px"}}>{bd.agentName || `Assistente ${c.name}`}</strong>
                      <span style={{display: "block", fontSize: "11.5px", color: "#475569", marginTop: "2px"}}>
                        {c.plan?.isTrial ? `Teste expira em: ${trialExpFmt}` : `Vencimento: ${c.plan?.dueDate || "—"}`}
                      </span>
                    </div>
                  </div>

                  {/* Link exclusivo do painel */}
                  <div style={{padding: "14px", borderRadius: "12px", background: "#f5f3ff", border: "1px solid #ddd6fe", display: "flex", flexDirection: "column", gap: "8px"}}>
                    <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                      <strong style={{fontSize: "12.5px", color: "#5b21b6", display: "inline-flex", alignItems: "center", gap: "6px"}}>
                        <Link2 size={14}/> Link Exclusivo do Painel da Empresa
                      </strong>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof navigator !== "undefined" && navigator.clipboard) {
                            navigator.clipboard.writeText(panelUrl).then(() => {
                              setCopiedSummaryLink(true);
                              setTimeout(() => setCopiedSummaryLink(false), 2500);
                            }).catch(() => {});
                          }
                        }}
                        style={{
                          padding: "5px 10px",
                          borderRadius: "8px",
                          border: "none",
                          background: copiedSummaryLink ? "#059669" : "#6d28d9",
                          color: "#fff",
                          fontSize: "11.5px",
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                        }}
                      >
                        {copiedSummaryLink ? <Check size={13}/> : <Copy size={13}/>}
                        {copiedSummaryLink ? "Copiado!" : "Copiar Link"}
                      </button>
                    </div>
                    <code style={{fontSize: "12px", color: "#0f172a", background: "#ffffff", padding: "8px 10px", borderRadius: "8px", border: "1px solid #e2e8f0", wordBreak: "break-all"}}>
                      {panelUrl}
                    </code>
                  </div>

                  {/* Aceites LGPD & Marketing */}
                  <div style={{padding: "14px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "6px"}}>
                    <strong style={{fontSize: "13px", color: "#0f172a"}}>Aceites Legais &amp; Comunicações (LGPD)</strong>
                    <div style={{fontSize: "12.5px", color: "#334155"}}>
                      • Termos de Uso, Privacidade e Cobrança:{" "}
                      <strong>{c.termsAcceptance?.accepted ? `Aceito (${c.termsAcceptance.acceptedAt ? new Date(c.termsAcceptance.acceptedAt).toLocaleString("pt-BR") : "registrado"})` : "Sem registro explícito"}</strong>
                    </div>
                    <div style={{fontSize: "12.5px", color: "#334155"}}>
                      • Aceite opcional de novidades/marketing:{" "}
                      <strong style={{color: c.termsAcceptance?.marketingConsent ? "#047857" : "#64748b"}}>
                        {c.termsAcceptance?.marketingConsent ? "Sim, autorizou" : "Não optou"}
                      </strong>
                    </div>
                  </div>

                  {/* Explicação / Informações da Empresa */}
                  <div style={{padding: "14px", borderRadius: "12px", background: "#ffffff", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "6px"}}>
                    <strong style={{fontSize: "13px", color: "#0f172a"}}>Explicação / Informações da Empresa (Base da IA)</strong>
                    {c.storeInfo && c.storeInfo.trim() ? (
                      <pre style={{margin: 0, whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "12.5px", color: "#334155", lineHeight: 1.55, maxHeight: "220px", overflowY: "auto"}}>
                        {c.storeInfo}
                      </pre>
                    ) : (
                      <span style={{fontSize: "12.5px", color: "#64748b"}}>
                        O cliente ainda não preencheu a descrição completa da empresa na aba &quot;Minha IA&quot; do painel.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* SLIDE-OVER DRAWER: FICHA FINANCEIRA DO CLIENTE (REDESIGN) */}
        {financeModalClient && (
          <div className="nw-drawer-overlay" onClick={() => setFinanceModalClient(null)}>
            <div className="nw-drawer-panel" onClick={e => e.stopPropagation()}>
              <div className="nw-drawer-header">
                <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                  <div style={{width: "42px", height: "42px", borderRadius: "12px", background: "rgba(124, 58, 237,0.18)", border: "1px solid rgba(124, 58, 237,0.3)", display: "grid", placeItems: "center"}}>
                    <DollarSign size={22} color="#7c3aed"/>
                  </div>
                  <div>
                    <h3 style={{margin: 0, fontSize: "19px", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.3px"}}>
                      Ficha Financeira: {financeModalClient.name}
                    </h3>
                    <span style={{fontSize: "12px", color: "#a1a1aa"}}>
                      Responsável: {financeModalClient.businessDetails?.ownerName || financeModalClient.ownerName || "Não informado"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFinanceModalClient(null)}
                  className="nw-sidebar-toggle-btn"
                  title="Fechar painel"
                >
                  <X size={18}/>
                </button>
              </div>

              {(() => {
                const finSummary = summarizeClientPayments(financeModalClient);
                const clientSlug = financeModalClient.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cliente";
                const summarySendKey = `drawer_summary_${financeModalClient.id}`;
                return (
                  <>
                    <div className="nw-drawer-body">
                      {/* Bento Grid da Situação Atual: Plano + Já Pagou + Falta Pagar + Contato */}
                      <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "10px"}}>
                        <div style={{padding: "13px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0"}}>
                          <span style={{fontSize: "10.5px", color: "#64748b", textTransform: "uppercase", fontWeight: 700}}>Plano Atual</span>
                          <strong style={{display: "block", fontSize: "15.5px", color: "#0f172a", marginTop: "4px"}}>{financeModalClient.plan.name}</strong>
                          <small style={{color: "#7c3aed", fontWeight: 700}}>
                            {financeModalClient.plan.isTrial ? "Teste Grátis 7d" : `R$ ${financeModalClient.plan.price}/mês`}
                          </small>
                        </div>

                        <div style={{padding: "13px", borderRadius: "12px", background: "#ecfdf5", border: "1px solid #a7f3d0"}}>
                          <span style={{fontSize: "10.5px", color: "#047857", textTransform: "uppercase", fontWeight: 800}}>✅ Já Pagou</span>
                          <strong style={{display: "block", fontSize: "17px", color: "#059669", marginTop: "4px", fontWeight: 800}}>
                            {formatBrl(finSummary.totalPaid)}
                          </strong>
                          <small style={{color: "#047857"}}>
                            {finSummary.paidItems.length} comprovante{finSummary.paidItems.length === 1 ? "" : "s"}
                          </small>
                        </div>

                        <div style={{
                          padding: "13px", borderRadius: "12px",
                          background: finSummary.totalPending > 0 ? "#fef2f2" : "#f8fafc",
                          border: finSummary.totalPending > 0 ? "1px solid #fecaca" : "1px solid #e2e8f0"
                        }}>
                          <span style={{fontSize: "10.5px", color: finSummary.totalPending > 0 ? "#b91c1c" : "#64748b", textTransform: "uppercase", fontWeight: 800}}>
                            ⏳ Falta Pagar
                          </span>
                          <strong style={{display: "block", fontSize: "17px", color: finSummary.totalPending > 0 ? "#dc2626" : "#059669", marginTop: "4px", fontWeight: 800}}>
                            {formatBrl(finSummary.totalPending)}
                          </strong>
                          <small style={{color: "#64748b"}}>
                            Venc.: {formatBrDate(finSummary.nextDueDate)}
                          </small>
                        </div>

                        <div style={{padding: "13px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0"}}>
                          <span style={{fontSize: "10.5px", color: "#64748b", textTransform: "uppercase", fontWeight: 700}}>WhatsApp</span>
                          <strong style={{display: "block", fontSize: "13.5px", color: "#0f172a", marginTop: "4px"}}>
                            {financeModalClient.businessDetails?.businessWhatsapp || "Não informado"}
                          </strong>
                          <small style={{color: "#64748b"}}>{financeModalClient.businessDetails?.document || "Sem CNPJ/CPF"}</small>
                        </div>
                      </div>

                      {/* Ações Administrativas Rápidas */}
                      <div style={{background: "#f8fafc", padding: "14px 16px", borderRadius: "12px", border: "1px solid #e2e8f0"}}>
                        <span style={{fontSize: "11px", color: "#64748b", textTransform: "uppercase", fontWeight: 700, display: "block", marginBottom: "10px"}}>
                          Ações Administrativas Rápidas
                        </span>
                        <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                          {financeModalClient.plan.status === "paid" ? (
                            <button
                              type="button"
                              className="op-refresh"
                              onClick={async () => {
                                await handleSetPaymentStatus(financeModalClient, "pending");
                                setFinanceModalClient(null);
                              }}
                              style={{fontSize: "12px", padding: "8px 12px", color: "#f59e0b"}}
                            >
                              Marcar como Pendente
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="op-primary"
                              onClick={async () => {
                                await handleSetPaymentStatus(financeModalClient, "paid");
                                setFinanceModalClient(null);
                              }}
                              style={{fontSize: "12px", padding: "8px 14px", background: "#00db8c", color: "#000", fontWeight: 800}}
                            >
                              ✅ Confirmar Pagamento Recebido
                            </button>
                          )}

                          <button
                            type="button"
                            className="op-refresh"
                            onClick={() => {
                              setExtensionNewDueDate(financeModalClient.plan.dueDate || "");
                              setExtensionGraceDays(3);
                              setExtensionReason("Acordo comercial");
                              setExtensionModalOpen(true);
                            }}
                            style={{fontSize: "12px", padding: "8px 12px"}}
                          >
                            Conceder Prazo Adicional
                          </button>

                          <button
                            type="button"
                            className="op-refresh"
                            onClick={() => {
                              setDiscountNewPrice(financeModalClient.plan.price || "");
                              setDiscountReason("Desconto de fidelidade");
                              setDiscountModalOpen(true);
                            }}
                            style={{fontSize: "12px", padding: "8px 12px"}}
                          >
                            Aplicar Desconto
                          </button>
                        </div>
                      </div>

                      {/* SEÇÃO 1: O QUE FALTA PAGAR */}
                      <div>
                        <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "6px"}}>
                          <h4 style={{fontSize: "14px", fontWeight: 800, margin: 0, color: "#991b1b"}}>
                            ⏳ O que falta pagar ({finSummary.pendingItems.length})
                          </h4>
                          <span style={{fontSize: "12px", fontWeight: 800, color: finSummary.totalPending > 0 ? "#dc2626" : "#059669"}}>
                            {finSummary.totalPending > 0 ? formatBrl(finSummary.totalPending) : "Tudo em dia!"}
                          </span>
                        </div>

                        {finSummary.pendingItems.length === 0 ? (
                          <div style={{fontSize: "12.5px", color: "#047857", padding: "11px 14px", background: "#ecfdf5", borderRadius: "10px", border: "1px solid #a7f3d0", fontWeight: 600}}>
                            ✅ Nenhuma cobrança em aberto para esta empresa no momento.
                          </div>
                        ) : (
                          <div style={{display: "flex", flexDirection: "column", gap: "8px"}}>
                            {finSummary.pendingItems.map((item) => {
                              const sendId = `charge_${item.id}`;
                              const isSending = sendingWhatsappKey === sendId;
                              return (
                                <div
                                  key={item.id}
                                  style={{
                                    display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px",
                                    padding: "12px 14px", borderRadius: "11px",
                                    background: item.isOverdue ? "#fef2f2" : "#fffbeb",
                                    border: item.isOverdue ? "1px solid #fecaca" : "1px solid #fde68a",
                                    fontSize: "13px"
                                  }}
                                >
                                  <div style={{display: "flex", flexDirection: "column", gap: "3px"}}>
                                    <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                                      <strong style={{color: item.isOverdue ? "#b91c1c" : "#b45309", fontSize: "14.5px"}}>
                                        {formatBrl(item.amount)}
                                      </strong>
                                      <span style={{fontSize: "12px", fontWeight: 700, color: "#334155"}}>
                                        {item.planName} ({item.billingCycleLabel}) · {item.methodLabel}
                                      </span>
                                      <span style={{
                                        padding: "2px 8px", borderRadius: "999px", fontSize: "10.5px", fontWeight: 800,
                                        background: item.isOverdue ? "#fee2e2" : "#fef3c7",
                                        color: item.isOverdue ? "#b91c1c" : "#92400e"
                                      }}>
                                        {item.isOverdue ? "⚠️ Vencido" : "⏳ Em aberto"}
                                      </span>
                                    </div>
                                    <span style={{color: "#64748b", fontSize: "11.5px"}}>
                                      Vencimento: <strong>{formatBrDate(item.dueDate)}</strong>
                                      {item.asaasPaymentId ? ` · Ref. Asaas: ${item.asaasPaymentId}` : ""}
                                    </span>
                                  </div>

                                  <div style={{display: "flex", gap: "6px", flexWrap: "wrap"}}>
                                    {item.invoiceUrl && (
                                      <a
                                        href={item.invoiceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{
                                          padding: "6px 10px", borderRadius: "8px", background: "#ffffff", border: "1px solid #cbd5e1",
                                          color: "#334155", fontSize: "11.5px", fontWeight: 700, textDecoration: "none"
                                        }}
                                      >
                                        🧾 Ver Fatura
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const html = buildReceiptHtml({ client: financeModalClient, entry: item, beneficiaryName: pixConfig.beneficiaryName });
                                        downloadHtmlFile(`cobranca-${clientSlug}-${item.dueDate || "aberta"}.html`, html);
                                      }}
                                      style={{
                                        padding: "6px 10px", borderRadius: "8px", background: "#ffffff", border: "1px solid #cbd5e1",
                                        color: "#334155", fontSize: "11.5px", fontWeight: 700, cursor: "pointer"
                                      }}
                                    >
                                      ⬇️ Baixar
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSending}
                                      onClick={() => {
                                        const msg = buildChargeWhatsappText({
                                          client: financeModalClient,
                                          entry: item,
                                          pixKey: pixConfig.pixKey,
                                          beneficiaryName: pixConfig.beneficiaryName,
                                        });
                                        void handleSendFinanceWhatsappDirect({
                                          client: financeModalClient,
                                          message: msg,
                                          label: sendId,
                                        });
                                      }}
                                      style={{
                                        padding: "6px 11px", borderRadius: "8px", background: "#16a34a", border: "none",
                                        color: "#ffffff", fontSize: "11.5px", fontWeight: 800, cursor: isSending ? "wait" : "pointer",
                                        opacity: isSending ? 0.65 : 1
                                      }}
                                    >
                                      {isSending ? "Enviando..." : "📲 Enviar no WhatsApp"}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* SEÇÃO 2: O QUE ELE JÁ PAGOU (COMPROVANTES) */}
                      <div>
                        <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "6px"}}>
                          <h4 style={{fontSize: "14px", fontWeight: 800, margin: 0, color: "#065f46"}}>
                            ✅ O que já pagou — Comprovantes ({finSummary.paidItems.length})
                          </h4>
                          <span style={{fontSize: "11px", color: "#64748b"}}>
                            🔒 Sem dados de cartão (PCI-DSS / LGPD)
                          </span>
                        </div>

                        {finSummary.paidItems.length === 0 ? (
                          <p style={{fontSize: "12.5px", color: "#71717a", margin: 0, padding: "12px", background: "#f8fafc", borderRadius: "10px", border: "1px dashed #cbd5e1"}}>
                            Nenhum pagamento confirmado ainda para esta empresa.
                          </p>
                        ) : (
                          <div style={{display: "flex", flexDirection: "column", gap: "8px"}}>
                            {finSummary.paidItems.map((item) => {
                              const sendId = `receipt_${item.id}`;
                              const isSending = sendingWhatsappKey === sendId;
                              return (
                                <div
                                  key={item.id}
                                  style={{
                                    display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px",
                                    padding: "12px 14px", borderRadius: "11px", background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "13px"
                                  }}
                                >
                                  <div style={{display: "flex", flexDirection: "column", gap: "3px"}}>
                                    <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                                      <strong style={{color: "#059669", fontSize: "14.5px"}}>
                                        {formatBrl(item.amount)}
                                      </strong>
                                      <span style={{fontSize: "12px", fontWeight: 700, color: "#334155"}}>
                                        {item.planName} ({item.billingCycleLabel}) · {item.methodLabel}
                                      </span>
                                      <span style={{
                                        padding: "2px 8px", borderRadius: "999px", fontSize: "10.5px", fontWeight: 800,
                                        background: "#d1fae5", color: "#047857"
                                      }}>
                                        ✅ Pago
                                      </span>
                                    </div>
                                    <span style={{color: "#64748b", fontSize: "11.5px"}}>
                                      {item.asaasPaymentId ? `Ref. Asaas: ${item.asaasPaymentId} · ` : ""}
                                      Venc.: {formatBrDate(item.dueDate)}
                                      {item.paidAt ? ` · Pago em ${new Date(item.paidAt).toLocaleString("pt-BR")}` : ""}
                                      {item.setupFeeIncluded ? " · Inclui taxa de implantação única" : ""}
                                    </span>
                                  </div>

                                  <div style={{display: "flex", gap: "6px", flexWrap: "wrap"}}>
                                    {item.receiptUrl ? (
                                      <a
                                        href={item.receiptUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{
                                          padding: "6px 10px", borderRadius: "8px", background: "#6d28d9", color: "#fff",
                                          fontSize: "11.5px", fontWeight: 700, textDecoration: "none"
                                        }}
                                      >
                                        👁️ Recibo Asaas
                                      </a>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const html = buildReceiptHtml({ client: financeModalClient, entry: item, beneficiaryName: pixConfig.beneficiaryName });
                                          openPrintableHtml(html);
                                        }}
                                        style={{
                                          padding: "6px 10px", borderRadius: "8px", background: "#6d28d9", color: "#fff",
                                          fontSize: "11.5px", fontWeight: 700, border: "none", cursor: "pointer"
                                        }}
                                      >
                                        🖨️ Ver / PDF
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => {
                                        const html = buildReceiptHtml({ client: financeModalClient, entry: item, beneficiaryName: pixConfig.beneficiaryName });
                                        downloadHtmlFile(`comprovante-${clientSlug}-${item.asaasPaymentId || item.id}.html`, html);
                                      }}
                                      style={{
                                        padding: "6px 10px", borderRadius: "8px", background: "#ffffff", border: "1px solid #cbd5e1",
                                        color: "#334155", fontSize: "11.5px", fontWeight: 700, cursor: "pointer"
                                      }}
                                    >
                                      ⬇️ Baixar
                                    </button>

                                    <button
                                      type="button"
                                      disabled={isSending}
                                      onClick={() => {
                                        const msg = buildReceiptWhatsappText({
                                          client: financeModalClient,
                                          entry: item,
                                        });
                                        void handleSendFinanceWhatsappDirect({
                                          client: financeModalClient,
                                          message: msg,
                                          label: sendId,
                                        });
                                      }}
                                      style={{
                                        padding: "6px 11px", borderRadius: "8px", background: "#16a34a", border: "none",
                                        color: "#ffffff", fontSize: "11.5px", fontWeight: 800, cursor: isSending ? "wait" : "pointer",
                                        opacity: isSending ? 0.65 : 1
                                      }}
                                    >
                                      {isSending ? "Enviando..." : "📲 Enviar WhatsApp"}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="nw-drawer-footer" style={{flexWrap: "wrap", gap: "8px"}}>
                      <button
                        type="button"
                        className="op-refresh"
                        onClick={() => setFinanceModalClient(null)}
                        style={{padding: "9px 14px", fontSize: "12.5px"}}
                      >
                        Fechar
                      </button>

                      <button
                        type="button"
                        className="op-refresh"
                        onClick={() => {
                          const html = buildStatementHtml({
                            client: financeModalClient,
                            summary: finSummary,
                            beneficiaryName: pixConfig.beneficiaryName,
                          });
                          downloadHtmlFile(`extrato-completo-${clientSlug}-${new Date().toISOString().slice(0, 10)}.html`, html);
                        }}
                        style={{padding: "9px 14px", fontSize: "12.5px", display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: 700}}
                      >
                        <Download size={14}/> Baixar Extrato Completo
                      </button>

                      <button
                        type="button"
                        className="op-primary"
                        disabled={sendingWhatsappKey === summarySendKey}
                        onClick={() => {
                          const msg = buildStatementWhatsappText({
                            client: financeModalClient,
                            summary: finSummary,
                            pixKey: pixConfig.pixKey,
                            beneficiaryName: pixConfig.beneficiaryName,
                          });
                          void handleSendFinanceWhatsappDirect({
                            client: financeModalClient,
                            message: msg,
                            label: summarySendKey,
                          });
                        }}
                        style={{
                          padding: "9px 16px", fontSize: "12.5px", background: "#16a34a", color: "#ffffff",
                          fontWeight: 800, display: "inline-flex", alignItems: "center", gap: "7px", border: "none",
                          opacity: sendingWhatsappKey === summarySendKey ? 0.65 : 1
                        }}
                      >
                        <MessageCircle size={15}/>
                        {sendingWhatsappKey === summarySendKey ? "Enviando no WhatsApp..." : "Enviar Resumo no WhatsApp"}
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* MODAL CONCEDER PRAZO ADICIONAL */}
        {extensionModalOpen && financeModalClient && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 135, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "460px", padding: "24px", borderRadius: "16px"}}>
              <h3 style={{margin: "0 0 12px", fontSize: "16px", fontWeight: 800, color: "#0f172a"}}>
                Conceder Prazo Adicional: {financeModalClient.name}
              </h3>
              <p style={{fontSize: "12px", color: "#64748b", marginBottom: "16px"}}>
                Altere a data de vencimento ou defina dias de carência sem suspender o atendimento do cliente. A operação será registrada na auditoria.
              </p>
              <div style={{display: "flex", flexDirection: "column", gap: "12px"}}>
                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Nova Data de Vencimento</label>
                  <input
                    type="date"
                    value={extensionNewDueDate}
                    onChange={e => setExtensionNewDueDate(e.target.value)}
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                  />
                </div>
                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Dias de Carência (Grace Period)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={extensionGraceDays}
                    onChange={e => setExtensionGraceDays(Number(e.target.value))}
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                  />
                </div>
                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Motivo da Concessão</label>
                  <input
                    type="text"
                    value={extensionReason}
                    onChange={e => setExtensionReason(e.target.value)}
                    placeholder="Ex: Cliente solicitou 5 dias a mais para faturar"
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                  />
                </div>
              </div>

              <div style={{display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "20px"}}>
                <button
                  type="button"
                  className="op-refresh"
                  onClick={() => setExtensionModalOpen(false)}
                  style={{padding: "8px 14px", borderRadius: "8px"}}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingExtension}
                  className="op-primary"
                  onClick={async () => {
                    setSavingExtension(true);
                    try {
                      const res = await fetch("/api/crm/admin/clients", {
                        method: "PATCH",
                        credentials: "same-origin",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          tenantId: financeModalClient.id,
                          action: "extend_due_date",
                          newDueDate: extensionNewDueDate,
                          graceDays: extensionGraceDays,
                          reason: extensionReason
                        })
                      });
                      if (res.ok) {
                        setNotice(`Prazo adicional concedido para ${financeModalClient.name}!`);
                        setExtensionModalOpen(false);
                        setFinanceModalClient(null);
                        await fetchClients();
                      } else {
                        setError("Falha ao conceder prazo adicional.");
                      }
                    } catch {
                      setError("Erro de comunicação ao conceder prazo adicional.");
                    } finally {
                      setSavingExtension(false);
                    }
                  }}
                  style={{padding: "8px 16px", borderRadius: "8px", fontWeight: 700}}
                >
                  {savingExtension ? "Salvando..." : "Confirmar Prazo"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL APLICAR DESCONTO */}
        {discountModalOpen && financeModalClient && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 135, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "440px", padding: "24px", borderRadius: "16px"}}>
              <h3 style={{margin: "0 0 12px", fontSize: "16px", fontWeight: 800, color: "#0f172a"}}>
                Aplicar Desconto: {financeModalClient.name}
              </h3>
              <p style={{fontSize: "12px", color: "#64748b", marginBottom: "16px"}}>
                Altere o valor da mensalidade contratada do cliente. A alteração afeta o MRR real e é auditada.
              </p>
              <div style={{display: "flex", flexDirection: "column", gap: "12px"}}>
                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Novo Valor da Mensalidade (R$)</label>
                  <input
                    type="text"
                    value={discountNewPrice}
                    onChange={e => setDiscountNewPrice(e.target.value)}
                    placeholder="Ex: 119,90"
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                  />
                </div>
                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Justificativa do Desconto</label>
                  <input
                    type="text"
                    value={discountReason}
                    onChange={e => setDiscountReason(e.target.value)}
                    placeholder="Ex: Parceria anual, cupom promocional"
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                  />
                </div>
              </div>

              <div style={{display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "20px"}}>
                <button
                  type="button"
                  className="op-refresh"
                  onClick={() => setDiscountModalOpen(false)}
                  style={{padding: "8px 14px", borderRadius: "8px"}}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingDiscount || !discountNewPrice}
                  className="op-primary"
                  onClick={async () => {
                    setSavingDiscount(true);
                    try {
                      const res = await fetch("/api/crm/admin/clients", {
                        method: "PATCH",
                        credentials: "same-origin",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          tenantId: financeModalClient.id,
                          action: "apply_discount",
                          discountPrice: discountNewPrice,
                          reason: discountReason
                        })
                      });
                      if (res.ok) {
                        setNotice(`Desconto aplicado para ${financeModalClient.name}!`);
                        setDiscountModalOpen(false);
                        setFinanceModalClient(null);
                        await fetchClients();
                      } else {
                        setError("Falha ao aplicar desconto.");
                      }
                    } catch {
                      setError("Erro de comunicação ao aplicar desconto.");
                    } finally {
                      setSavingDiscount(false);
                    }
                  }}
                  style={{padding: "8px 16px", borderRadius: "8px", fontWeight: 700}}
                >
                  {savingDiscount ? "Salvando..." : "Aplicar Desconto"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL NOVA DESPESA OPERACIONAL */}
        {expenseModalOpen && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 130, padding: "20px"
          }}>
            <div className="op-card" style={{width: "100%", maxWidth: "480px", padding: "26px", borderRadius: "18px"}}>
              <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px"}}>
                <h3 style={{margin: 0, fontSize: "16px", fontWeight: 800, color: "#0f172a"}}>
                  Cadastrar Despesa Operacional
                </h3>
                <button type="button" onClick={() => setExpenseModalOpen(false)} style={{background: "none", border: "none", color: "#64748b", cursor: "pointer"}}>
                  <X size={18}/>
                </button>
              </div>

              <div style={{display: "flex", flexDirection: "column", gap: "12px"}}>
                <div>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Descrição da Despesa</label>
                  <input
                    type="text"
                    value={newExpDesc}
                    onChange={e => setNewExpDesc(e.target.value)}
                    placeholder="Ex: API OpenAI / Anthropic, Servidor VPS, etc."
                    style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                  />
                </div>

                <div style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px"}}>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Categoria</label>
                    <select
                      value={newExpCat}
                      onChange={e => setNewExpCat(e.target.value as OperationalExpense["category"])}
                      style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                    >
                      <option value="ai">Provedores de IA</option>
                      <option value="servers">Servidores / VPS</option>
                      <option value="database">Banco de Dados</option>
                      <option value="whatsapp">Serviços WhatsApp</option>
                      <option value="apis">APIs Externas</option>
                      <option value="domains">Domínios</option>
                      <option value="marketing">Marketing</option>
                      <option value="taxes">Impostos</option>
                      <option value="tools">Ferramentas</option>
                      <option value="other">Outros</option>
                    </select>
                  </div>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Valor (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newExpAmount}
                      onChange={e => setNewExpAmount(e.target.value)}
                      placeholder="Ex: 250.00"
                      style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                    />
                  </div>
                </div>

                <div style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px"}}>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Vencimento</label>
                    <input
                      type="date"
                      value={newExpDueDate}
                      onChange={e => setNewExpDueDate(e.target.value)}
                      style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                    />
                  </div>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "4px"}}>Fornecedor (Opcional)</label>
                    <input
                      type="text"
                      value={newExpSupplier}
                      onChange={e => setNewExpSupplier(e.target.value)}
                      placeholder="Ex: Hetzner, Vercel"
                      style={{width: "100%", padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#0f172a"}}
                    />
                  </div>
                </div>

                <div style={{display: "flex", alignItems: "center", gap: "8px", marginTop: "4px"}}>
                  <input
                    type="checkbox"
                    id="exp_paid"
                    checked={newExpPaid}
                    onChange={e => setNewExpPaid(e.target.checked)}
                  />
                  <label htmlFor="exp_paid" style={{fontSize: "12px", color: "#475569", cursor: "pointer"}}>
                    Despesa já está paga
                  </label>
                </div>
              </div>

              <div style={{display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "20px"}}>
                <button
                  type="button"
                  className="op-refresh"
                  onClick={() => setExpenseModalOpen(false)}
                  style={{padding: "8px 14px", borderRadius: "8px"}}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingExpense || !newExpDesc || !newExpAmount}
                  className="op-primary"
                  onClick={async () => {
                    setSavingExpense(true);
                    try {
                      const res = await fetch("/api/crm/admin/finance", {
                        method: "POST",
                        credentials: "same-origin",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "add_expense",
                          description: newExpDesc,
                          category: newExpCat,
                          amount: Number(newExpAmount),
                          dueDate: newExpDueDate || new Date().toISOString().slice(0, 10),
                          status: newExpPaid ? "paid" : "pending",
                          supplier: newExpSupplier
                        })
                      });
                      if (res.ok) {
                        setNotice("Despesa cadastrada com sucesso!");
                        setExpenseModalOpen(false);
                        setNewExpDesc("");
                        setNewExpAmount("");
                        setNewExpSupplier("");
                        await fetchFinanceSettings();
                      } else {
                        setError("Falha ao salvar despesa.");
                      }
                    } catch {
                      setError("Erro de comunicação ao salvar despesa.");
                    } finally {
                      setSavingExpense(false);
                    }
                  }}
                  style={{padding: "8px 16px", borderRadius: "8px", fontWeight: 700}}
                >
                  {savingExpense ? "Salvando..." : "Salvar Despesa"}
                </button>
              </div>
            </div>
          </div>
        )}
        {securityModalOpen && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            display: "grid", placeItems: "center", zIndex: 120, padding: "20px"
          }}>
            <div className="op-card" style={{
              width: "100%", maxWidth: "480px", padding: "28px",
              borderColor: "#ec4899", borderRadius: "20px",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7)"
            }}>
              <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px"}}>
                <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                  <div style={{width: "36px", height: "36px", borderRadius: "10px", background: "rgba(124, 58, 237,0.15)", display: "grid", placeItems: "center"}}>
                    <KeyRound size={20} color="#7c3aed"/>
                  </div>
                  <div>
                    <h3 style={{margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a"}}>
                      {masterSecurityStep === 1 ? "WhatsApp de Recuperação Master" : "Confirmar Código de Segurança"}
                    </h3>
                    <span style={{fontSize: "12px", color: "#475569"}}>
                      {masterSecurityStep === 1 ? "Passo 1 de 2: Informe o número" : "Passo 2 de 2: Validação por OTP"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSecurityModalOpen(false)}
                  style={{background: "none", border: "none", color: "#94a3b8", cursor: "pointer", padding: "4px"}}
                >
                  <X size={20} />
                </button>
              </div>

              {masterSecurityMsg && (
                <div style={{
                  padding: "10px 14px", borderRadius: "8px",
                  background: "rgba(16, 185, 129, 0.15)", border: "1px solid rgba(16, 185, 129, 0.4)",
                  color: "#059669", fontSize: "12px", marginBottom: "14px"
                }}>
                  {masterSecurityMsg}
                </div>
              )}

              {masterSecurityErr && (
                <div style={{
                  padding: "10px 14px", borderRadius: "8px",
                  background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(244, 63, 94, 0.4)",
                  color: "#dc2626", fontSize: "12px", marginBottom: "14px"
                }}>
                  {masterSecurityErr}
                </div>
              )}

              {masterSecurityStep === 1 ? (
                <form onSubmit={handleRequestMasterPhoneChange} style={{display: "flex", flexDirection: "column", gap: "14px"}}>
                  <p style={{margin: 0, fontSize: "13px", color: "#475569", lineHeight: "1.5"}}>
                    Digite o número de WhatsApp com DDD para vincular à conta Master. Um código de 6 dígitos será enviado instantaneamente para comprovar a posse do aparelho.
                  </p>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "6px", fontWeight: 700}}>
                      Número de WhatsApp (com DDD)
                    </label>
                    <input
                      type="tel"
                      required
                      value={newMasterPhoneInput}
                      onChange={e => setNewMasterPhoneInput(e.target.value)}
                      placeholder="(51) 99118-9293"
                      style={{
                        width: "100%", padding: "12px", borderRadius: "10px",
                        background: "#f8fafc", border: "1px solid #ddd6fe",
                        color: "#0f172a", fontSize: "15px", letterSpacing: "0.5px"
                      }}
                    />
                  </div>

                  <div style={{display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "8px"}}>
                    <button
                      type="button"
                      className="op-refresh"
                      onClick={() => setSecurityModalOpen(false)}
                      style={{padding: "10px 16px", borderRadius: "10px"}}
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={masterSecurityLoading || !newMasterPhoneInput.trim()}
                      className="op-primary"
                      style={{
                        padding: "10px 20px", borderRadius: "10px", fontWeight: 800,
                        background: "linear-gradient(135deg, #a855f7, #ec4899)",
                        color: "#fff", display: "flex", alignItems: "center", gap: "8px"
                      }}
                    >
                      {masterSecurityLoading ? (
                        <>
                          <RefreshCw size={15} className="animate-spin" />
                          <span>Enviando código...</span>
                        </>
                      ) : (
                        <>
                          <span>Receber Código no WhatsApp</span>
                          <ChevronRight size={16} />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleConfirmMasterPhoneCode} style={{display: "flex", flexDirection: "column", gap: "14px"}}>
                  <p style={{margin: 0, fontSize: "13px", color: "#475569", lineHeight: "1.5"}}>
                    Insira o código de 6 dígitos que enviamos no WhatsApp <strong>{newMasterPhoneInput}</strong> para concluir a vinculação.
                  </p>
                  <div>
                    <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "6px", fontWeight: 700}}>
                      Código de 6 dígitos
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      required
                      autoFocus
                      value={masterVerificationCode}
                      onChange={e => setMasterVerificationCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="123456"
                      style={{
                        width: "100%", padding: "14px", borderRadius: "10px",
                        background: "#f8fafc", border: "1px solid #7c3aed",
                        color: "#0f172a", fontSize: "24px", letterSpacing: "8px",
                        textAlign: "center", fontWeight: 800
                      }}
                    />
                  </div>

                  <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", marginTop: "8px"}}>
                    <div style={{display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap"}}>
                      <button
                        type="button"
                        disabled={masterSecurityLoading || masterResendCooldown > 0}
                        onClick={() => void handleResendMasterPhoneCode()}
                        style={{background: "none", border: "none", color: masterResendCooldown > 0 ? "#64748b" : "#ec4899", fontSize: "12px", fontWeight: 700, cursor: masterResendCooldown > 0 ? "not-allowed" : "pointer", textDecoration: "underline"}}
                      >
                        {masterResendCooldown > 0 ? `Reenviar (${masterResendCooldown}s)` : "Enviar novamente"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMasterSecurityStep(1);
                          setMasterVerificationCode("");
                        }}
                        style={{background: "none", border: "none", color: "#7c3aed", fontSize: "12px", cursor: "pointer", textDecoration: "underline"}}
                      >
                        Trocar número
                      </button>
                    </div>

                    <div style={{display: "flex", gap: "10px"}}>
                      <button
                        type="button"
                        className="op-refresh"
                        onClick={() => setSecurityModalOpen(false)}
                        style={{padding: "10px 16px", borderRadius: "10px"}}
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={masterSecurityLoading || masterVerificationCode.length < 6}
                        className="op-primary"
                        style={{
                          padding: "10px 20px", borderRadius: "10px", fontWeight: 800,
                          background: "linear-gradient(135deg, #10b981, #059669)",
                          color: "#fff", display: "flex", alignItems: "center", gap: "8px"
                        }}
                      >
                        {masterSecurityLoading ? (
                          <>
                            <RefreshCw size={15} className="animate-spin" />
                            <span>Validando...</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck size={16} />
                            <span>Confirmar e Ativar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* MODAL ENVIAR ACESSO VIA WHATSAPP */}
        {whatsappModalData && (() => {
          const clientName = whatsappModalData.clientName;
          const storeName = whatsappModalData.storeName || "Sua Loja";
          const email = whatsappModalData.email;
          const rawPhone = whatsappModalData.phone || "";
          const cleanPhone = rawPhone.replace(/\D/g, "");
          const formattedPhone = (cleanPhone.length === 10 || cleanPhone.length === 11) ? `55${cleanPhone}` : cleanPhone;
          const messageText = `Olá, ${clientName}! Seu acesso ao CRM AI da ${storeName} foi configurado com sucesso.\n\n🌐 Painel de Acesso: https://crm.novaesweb.com.br/login\n📧 Seu E-mail: ${email}\n🔑 Senha: Se você ainda não definiu sua senha ou deseja redefini-la com segurança, utilize a opção "Esqueci minha senha" na tela de login.\n\nQualquer dúvida, estamos à disposição para te apoiar!`;
          const waUrl = formattedPhone ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(messageText)}` : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

          return (
            <div style={{
              position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
              display: "grid", placeItems: "center", zIndex: 130, padding: "20px"
            }}>
              <div className="op-card" style={{
                width: "100%", maxWidth: "560px", padding: "28px",
                borderColor: "#22c55e", borderRadius: "20px",
                boxShadow: "0 25px 60px rgba(0, 0, 0, 0.75)"
              }}>
                <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px"}}>
                  <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                    <div style={{width: "38px", height: "38px", borderRadius: "10px", background: "rgba(34,197,94,0.15)", display: "grid", placeItems: "center"}}>
                      <Smartphone size={20} color="#22c55e"/>
                    </div>
                    <div>
                      <h3 style={{margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a"}}>
                        Enviar Acesso por WhatsApp
                      </h3>
                      <span style={{fontSize: "12px", color: "#a1a1aa"}}>
                        Compartilhe as instruções de login de forma segura e sem expor senhas.
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setWhatsappModalData(null); setWhatsappCopied(false); }}
                    style={{background: "none", border: "none", color: "#94a3b8", cursor: "pointer", padding: "4px"}}
                  >
                    <X size={20} />
                  </button>
                </div>

                <div style={{
                  padding: "12px 14px", borderRadius: "10px", background: "#f8fafc",
                  border: "1px solid #e2e8f0", marginBottom: "16px", display: "grid",
                  gridTemplateColumns: "1fr 1fr", gap: "10px", fontSize: "12px"
                }}>
                  <div>
                    <span style={{color: "#64748b", display: "block"}}>Cliente</span>
                    <strong style={{color: "#0f172a"}}>{clientName}</strong>
                  </div>
                  <div>
                    <span style={{color: "#64748b", display: "block"}}>Loja / Empresa</span>
                    <strong style={{color: "#22c55e"}}>{storeName}</strong>
                  </div>
                  <div>
                    <span style={{color: "#64748b", display: "block"}}>E-mail de Login</span>
                    <span style={{color: "#475569"}}>{email}</span>
                  </div>
                  <div>
                    <span style={{color: "#64748b", display: "block"}}>WhatsApp Destino</span>
                    <span style={{color: rawPhone ? "#fff" : "#f59e0b", fontWeight: rawPhone ? 600 : 400}}>
                      {rawPhone || "Não informado no cadastro"}
                    </span>
                  </div>
                </div>

                <div style={{marginBottom: "16px"}}>
                  <label style={{fontSize: "12px", color: "#64748b", display: "block", marginBottom: "6px", fontWeight: 700}}>
                    Mensagem Pré-formatada
                  </label>
                  <textarea
                    readOnly
                    value={messageText}
                    rows={7}
                    style={{
                      width: "100%", padding: "12px", borderRadius: "10px",
                      background: "#f8fafc", border: "1px solid #e2e8f0",
                      color: "#e4e4e7", fontSize: "13px", lineHeight: "1.5",
                      resize: "none", fontFamily: "monospace"
                    }}
                  />
                  <span style={{fontSize: "11px", color: "#71717a", marginTop: "4px", display: "block"}}>
                    🔒 <strong>Segurança:</strong> A senha nunca é enviada em texto puro. O cliente é instruído a usar o fluxo oficial de login ou recuperação.
                  </span>
                </div>

                <div style={{display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap"}}>
                  <button
                    type="button"
                    className="op-refresh"
                    onClick={() => { setWhatsappModalData(null); setWhatsappCopied(false); }}
                    style={{padding: "10px 16px", borderRadius: "10px"}}
                  >
                    Fechar
                  </button>

                  <button
                    type="button"
                    className="op-refresh"
                    onClick={() => {
                      navigator.clipboard.writeText(messageText);
                      setWhatsappCopied(true);
                      setTimeout(() => setWhatsappCopied(false), 2500);
                    }}
                    style={{
                      padding: "10px 16px", borderRadius: "10px",
                      color: whatsappCopied ? "#22c55e" : "#c4bed6",
                      borderColor: whatsappCopied ? "#22c55e" : "#4a3c68",
                      display: "flex", alignItems: "center", gap: "6px"
                    }}
                  >
                    {whatsappCopied ? <Check size={16} color="#22c55e" /> : <Copy size={16} />}
                    <span>{whatsappCopied ? "Copiado com Sucesso!" : "Copiar Texto"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.open(waUrl, "_blank")}
                    className="op-primary"
                    style={{
                      padding: "10px 20px", borderRadius: "10px", fontWeight: 800,
                      background: "linear-gradient(135deg, #22c55e, #16a34a)",
                      color: "#fff", display: "flex", alignItems: "center", gap: "8px"
                    }}
                  >
                    <Smartphone size={16} />
                    <span>Abrir no WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </main>
      <CrmToastStack toasts={toasts} onDismiss={dismissToast} />
      <CrmConfirmModal state={confirmModal} onClose={() => setConfirmModal(null)} />
    </div>
  );
}
