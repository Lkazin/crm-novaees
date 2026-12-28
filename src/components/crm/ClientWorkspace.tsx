"use client";
import ContactsSection from "./ContactsSection";
import { ClientWorkspaceSkeleton } from "@/components/crm/CrmSkeleton";
import { CrmToastStack, useCrmToast, CrmEmptyState } from "@/components/crm/CrmUiKit";
import { QuotaExplainer } from "@/components/crm/QuotaExplainer";
import { AsaasCheckoutPanel } from "@/components/crm/AsaasCheckoutPanel";
import { TrialCountdownBadge } from "@/components/crm/TrialCountdownBadge";
import { PrivateUrlBanner, ClientAccessUrlsCard } from "@/components/crm/PrivateUrlBanner";
import { SalesFunnelBoard } from "@/components/crm/SalesFunnelBoard";
import { WhatsappBroadcastSection } from "@/components/crm/WhatsappBroadcastSection";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import styles from "./ClientWorkspace.module.css";
import KnowledgeWorkspace from "./KnowledgeWorkspace";
import SetupJourney, { type SetupStep, type SetupStepId } from "./SetupJourney";
import OnboardingInterviewerModal from "./OnboardingInterviewerModal";
import { DangerZoneSection } from "./DangerZoneSection";
import { ClientSidebar } from './ClientSidebar';
import WorkspaceNavigation, { type WorkspaceNavItem } from "./WorkspaceNavigation";
import { KNOWLEDGE_BODY_MAX_LENGTH } from "@/lib/crm/knowledge-limits";
import { DEFAULT_AUTOCLOSE_MESSAGE } from "@/lib/crm/settings-types";
import type { AutoCloseSettings } from "@/lib/crm/settings-types";
import {
  AI_INTELLIGENCE_TIERS,
  resolvePlanAiTier,
  resolvePlanSetupFee,
  isPlanFairUseUnlimited,
  type AiIntelligenceTier
} from "@/lib/crm/commercial-catalog";
import {
  Building2, CheckCircle2, CircleAlert, Inbox, LockKeyhole, LogOut,
  Mail, MessageSquare, RefreshCw, Search, ShieldCheck, Users, UserPlus,
  Smartphone, QrCode, BookOpen, Bot, Sparkles, HelpCircle, ShieldAlert, Save, Trash2, Ban,
  Calendar, CreditCard, Crown, ChevronRight, ChevronLeft, LayoutGrid, HelpCircle as InfoIcon, Play, Clock, Zap, Send,
  Trash, Bell, Volume2, VolumeX, Tag, Filter, Check, Copy, MessageCircle, ArrowRight, ArrowLeft, Wand2, BarChart3, Star, Plus, Power, CheckCircle,
  KeyRound, Lock, AlertTriangle, X, Paperclip, FileAudio, FileText,
  CheckCheck, Reply, Pin, PinOff, StickyNote, ZoomIn, ZoomOut, Download, ChevronUp, ChevronDown, TrendingUp
} from "lucide-react";
import {
  WhatsappFiveSlotsGrid,
  CommercialPlansComparison,
  HowAttendanceWorksPanel,
  featureAvailable, FeatureUnavailable, commercialPlanId,
  QuickRepliesSection,
  TeamOperatorsSection,
  ReportsAndIndicatorsSection,
  FeatureGovernanceMatrix,
  UpgradeRequestModal,
  ConsumptionAlertBanner,
  RechargeMessagesModal,
  RechargeHistoryTable,
  type CommercialPlanItem,
  type WhatsappSlotItem,
  type QuickReplyItem,
  type TeamOperatorItem,
  type FeatureStateItem,
  type ReportsPayload
} from "@/components/crm/ClientPlanModules";

type SavedSetup = {
  tenantId: string; agentLabel: string; instructions: string; storeInfo: string; enabled: boolean;
  operatingHours: unknown; agentSaved: boolean; knowledgeSaved: boolean; hoursSaved: boolean;
};
function setupHoursSignature(value: unknown): string {
  if (!value || typeof value !== "object") return "unconfirmed";
  const hours = value as Record<string,unknown>;
  const schedule = hours.schedule && typeof hours.schedule === "object" ? hours.schedule as Record<string,Record<string,unknown>> : {};
  return JSON.stringify([hours.enabled,hours.timezone,hours.openTime,hours.closeTime,hours.days,hours.sendClosedMessage,hours.closedMessage,
    ["seg","ter","qua","qui","sex","sab","dom"].map(day=>{const item=schedule[day]??{};return [day,item.enabled,item.openTime,item.closeTime,Boolean(item.hasBreak),item.breakStart,item.breakEnd,item.intervals??[]];})]);
}
function setupSignature(value: SavedSetup): string {
  return JSON.stringify([value.tenantId,value.agentLabel,value.instructions,value.storeInfo,value.enabled,setupHoursSignature(value.operatingHours)]);
}

type Tenant = { id: string; name: string; status: string };
type Contact = { id: string; phone: string; display_name: string | null; created_at: string; avatar_url?: string | null };
type Conversation = {
  id: string;
  contact_id: string;
  channel_id?: string | null;
  status: string;
  mode: string;
  last_message_at: string | null;
  assigned_to: string | null;
  priority?: "low" | "normal" | "high" | "urgent";
  priorityRank?: number;
  tag?: string | null;
  channelSlot?: number;
  satisfaction?: { rating: number; comment: string; createdAt: string } | null;
};
type Message = { id: string; conversation_id: string; direction: string; sender_type: string; body: string; created_at: string; delivery_status?: string | null; external_id?: string | null };
type InternalNote = { id: string; conversation_id: string; author_id?: string | null; body: string; created_at: string };
type EscalationItem = { category: string; reason: string; text?: string; timestamp?: string };
type TagItem = { id: string; name: string; color: string };
type ContactTagItem = { contact_id: string; tag_id: string };

type Data = {
  tenants: Tenant[];
  selectedTenant: string | null;
  isSuspended?: boolean;
  suspensionReason?: string;
  publicSuspensionReason?: string;
  plan?: {
    planId?: string;
    name: string;
    price: string;
    setupFee?: string;
    aiTier?: AiIntelligenceTier;
    fairUseUnlimited?: boolean;
    dueDate: string;
    status: string;
    autoBlock: boolean;
    quotaLimit?: number;
    quotaUsed?: number;
    maxOperators?: number;
    maxWhatsappConnections?: number;
    allowedFeatures?: string[];
    featureStates?: Record<string, FeatureStateItem>;
    publicSuspensionReason?: string;
    isTrial?: boolean;
    trialDaysLeft?: number;
    trialStartedAt?: string;
    trialExpiresAt?: string;
    trialStatus?: "active" | "expiring_soon" | "expired" | "quota_exhausted" | "converted";
    rechargeCreditsBalance?: number;
    rechargesHistory?: Array<{
      id: string;
      packagesCount: number;
      messagesAdded: number;
      pricePaid: number;
      purchasedAt: string;
      status: string;
      paymentMethod?: string;
      txId?: string;
    }>;
    paymentHistory?: Array<{
      id?: string;
      billingCycleKey?: string;
      planName?: string;
      amount?: string | number;
      dueDate?: string;
      paidAt?: string;
      status?: string;
    }>;
    pixConfig?: {
      keyType: string;
      pixKey: string;
      beneficiaryName: string;
      bankName: string;
    };
  };
  commercialPlans?: CommercialPlanItem[];
  allowedFeatures?: string[];
  featureStates?: Record<string, FeatureStateItem>;
  contacts: Contact[];
  conversations: Conversation[];
  messages: Message[];
  internalNotes?: InternalNote[];
  escalations?: Record<string, EscalationItem>;
  tags?: TagItem[];
  contactTags?: ContactTagItem[];
  viewer?: { email: string; role: string; allowedTabs?: string[] | null };
  note?: string;
};

type Tab = "whatsapp" | "conhecimento" | "artigos" | "simulador" | "horarios" | "atendimentos" | "funil" | "disparos" | "equipe" | "relatorios" | "contatos" | "plano" | "financeiro" | "seguranca";

function dateTime(s: string | null) {
  if (!s) return "—";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function dateDayKey(s: string | null): string {
  if (!s) return "";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDateDividerLabel(s: string | null): string {
  if (!s) return "";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const todayKey = dateDayKey(now.toISOString());
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yesterdayKey = dateDayKey(yest.toISOString());
  const key = dateDayKey(s);
  if (key === todayKey) return "Hoje";
  if (key === yesterdayKey) return "Ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={i} style={{ background: "#fde047", color: "#111827", borderRadius: "3px", padding: "0 2px" }}>
        {part}
      </mark>
    ) : (
      part
    )
  );
}

const INDUSTRY_PRESETS = [
  {
    label: "🍕 Pizzaria & Lanchonete",
    agentName: "Bia - Atendente Bella Pizza",
    instructions: "Você é a atendente virtual da Bella Pizza no WhatsApp. Atenda com simpatia e agilidade, use emojis leves, ajude o cliente a escolher a pizza ou lanche, confirme o tamanho e sabor, pergunte se deseja adicionar bebidas e solicite o endereço completo de entrega. Seja objetiva, cordial e prestativa.",
    storeInfo: `🍕 CARDÁPIO DE PIZZAS:
- Pizza Calabresa (Grande 8 fatias): R$ 49,90 | (Média 6 fatias): R$ 39,90
- Pizza 4 Queijos (Grande): R$ 54,90 | (Média): R$ 44,90
- Pizza Frango com Catupiry (Grande): R$ 52,90 | (Média): R$ 42,90
- Pizza Bacon Especial (Grande): R$ 56,90 | (Média): R$ 45,90
- Borda Recheada (Catupiry ou Cheddar): R$ 8,00

🥤 BEBIDAS:
- Coca-Cola 2 Litros: R$ 13,00
- Guaraná Antarctica 2L: R$ 11,00
- Cerveja Heineken Long Neck: R$ 9,50
- Água Mineral 500ml: R$ 4,50

🕒 HORÁRIO DE ATENDIMENTO:
- Terça a Domingo, das 18h00 às 23h30 (Segunda fechado)

🛵 ENTREGA & TAXAS:
- Centro: R$ 5,00 | Bairros vizinhos: R$ 8,00
- Tempo estimado: 40 a 55 minutos

💳 FORMAS DE PAGAMENTO:
- Pix (Chave: pix@bellapizza.com), Cartão na entrega ou Dinheiro`
  },
  {
    label: "👗 Loja de Roupas & Varejo",
    agentName: "Carol - Consultora de Moda",
    instructions: "Você é a consultora de vendas virtual da Loja Elegance no WhatsApp. Seja alegre, atenciosa e estilosa. Ajude as clientes a encontrar peças do seu tamanho, tire dúvidas sobre tecidos, caimento e prazo de envio. Incentive o envio de fotos do catálogo e feche a venda com carinho.",
    storeInfo: `✨ COLEÇÃO ATUAL:
- Vestido Midi Floral: R$ 149,90 (Tamanhos P, M, G)
- Calça Jeans Wide Leg: R$ 139,90 (Tamanhos 36 ao 44)
- Cropped Canelado Básico: R$ 49,90 (Cores: Preto, Branco, Fúcsia)
- Blazer Alfaiataria: R$ 229,90 (Tamanhos P, M, G)

📦 ENVIOS E RETIRADA:
- Enviamos para todo o Brasil via Correios (PAC e Sedex)
- Frete Grátis acima de R$ 250,00
- Retirada na loja física em até 2 horas úteis

🕒 HORÁRIO:
- Segunda a Sexta: 09h00 às 19h00 | Sábado: 09h00 às 17h00

💳 FORMAS DE PAGAMENTO:
- Pix com 5% de desconto ou Cartão em até 6x sem juros`
  },
  {
    label: "💼 Serviços & Agência",
    agentName: "Alex - Consultor de Projetos",
    instructions: "Você é o especialista de atendimento da Agência NovaesWeb. Entenda a necessidade do cliente (site, tráfego, automação, IA), tire dúvidas sobre metodologia e prazos, apresente os diferenciais da agência e convide para agendar uma demonstração ou orçamento personalizado.",
    storeInfo: `🚀 NOSSOS SERVIÇOS:
- Criação de Sites e Landing Pages de Alta Conversão (Entrega em 7 a 15 dias)
- Atendimento com IA e WhatsApp Automatizado (NovaesWeb CRM AI)
- Gestão de Tráfego Pago (Google Ads & Meta Ads)
- Automação de Processos e Chatbots

📋 COMO FUNCIONA O PROCESSO:
1. Diagnóstico gratuito das necessidades da sua empresa
2. Proposta comercial detalhada com cronograma e investimento
3. Execução ágil com alinhamentos semanais

🕒 HORÁRIO COMERCIAL:
- Segunda a Sexta: 08h30 às 18h30

💳 FORMAS DE PAGAMENTO:
- Pix, Boleto Bancário ou Cartão Corporativo parcelado`
  },
  {
    label: "🩺 Clínica & Consultório",
    agentName: "Juliana - Recepção & Agendamentos",
    instructions: "Você é a assistente virtual da Clínica Saúde & Bem-Estar no WhatsApp. Seja muito acolhedora, educada e cuidadosa. Tire dúvidas sobre as especialidades atendidas, informe os dias de consulta, orientações pré-exame e ajude o paciente a agendar o melhor horário.",
    storeInfo: `🏥 ESPECIALIDADES E CONSULTAS:
- Clínica Geral: R$ 180,00
- Dermatologia: R$ 250,00
- Nutrição Clínica & Esportiva: R$ 200,00
- Psicologia: R$ 170,00 por sessão

📋 CONVÊNIOS E PLANOS ACEITOS:
- Atendemos particular com emissão de recibo para reembolso
- Convênios parceiros: Unimed, Bradesco Saúde, Amil e SulAmérica

🕒 HORÁRIO DE ATENDIMENTO:
- Segunda a Sexta: 08h00 às 20h00 | Sábado: 08h00 às 13h00

📍 LOCALIZAÇÃO:
- Av. Central, 1000 - Cj. 52 - Centro Empresarial
- Estacionamento conveniado no local`
  }
];

type ClientWorkspaceProps = {
  embedded?: boolean;
  initialTenant?: string;
  activeTabOverride?: Tab;
  onTabChange?: (tab: Tab) => void;
};

export default function ClientWorkspace({
  embedded = false,
  initialTenant = "",
  activeTabOverride,
  onTabChange
}: ClientWorkspaceProps) {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [tenant, setTenant] = useState("");
  const [activeTab, setActiveTabState] = useState<Tab>(activeTabOverride || (embedded ? "atendimentos" : "whatsapp"));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Tablet (901-1024px): sidebar compacta. Celular/desktop: expandida (celular usa painel suspenso).
  useEffect(() => {
    let band = -1;
    const apply = () => {
      const w = window.innerWidth;
      const next = w <= 900 ? 0 : w <= 1024 ? 1 : 2;
      if (next === band) return;
      band = next;
      setSidebarCollapsed(next === 1);
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, []);

  const setActiveTab = useCallback((nextTab: Tab) => {
    setActiveTabState(nextTab);
    onTabChange?.(nextTab);
  }, [onTabChange]);

  const viewerAllowedTabs = data?.viewer?.allowedTabs ?? null;
  const [selected, setSelected] = useState("");
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "ai" | "human" | "urgent">("all");
  const [newContactOpen, setNewContactOpen] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactNotice, setContactNotice] = useState("");
  const [handoffNotice, setHandoffNotice] = useState("");
  const [claiming, setClaiming] = useState(false);

  // Suspension state
  const [isSuspended, setIsSuspended] = useState(false);
  const [suspensionReason, setSuspensionReason] = useState("");

  // Security & WhatsApp Recovery State (Client Workspace)
  const [clientRecoveryPhone, setClientRecoveryPhone] = useState("");
  const [clientRecoveryMasked, setClientRecoveryMasked] = useState("");
  const [clientRecoveryVerified, setClientRecoveryVerified] = useState(false);
  const [clientSecurityModalOpen, setClientSecurityModalOpen] = useState(false);
  const [newClientPhoneInput, setNewClientPhoneInput] = useState("");
  const [clientChallengeId, setClientChallengeId] = useState("");
  const [clientVerificationCode, setClientVerificationCode] = useState("");
  const [clientSecurityStep, setClientSecurityStep] = useState<1 | 2>(1);
  const [clientSecurityLoading, setClientSecurityLoading] = useState(false);
  const [clientSecurityMsg, setClientSecurityMsg] = useState("");
  const [clientSecurityErr, setClientSecurityErr] = useState("");
  const [clientResendCooldown, setClientResendCooldown] = useState(0);

  useEffect(() => {
    if (clientResendCooldown <= 0) return;
    const t = setTimeout(() => setClientResendCooldown(c => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [clientResendCooldown]);

  const fetchClientRecoverySettings = useCallback(async () => {
    try {
      const res = await fetch("/api/crm/operator/security/recovery-phone", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        setClientRecoveryPhone(data.phone || "");
        setClientRecoveryMasked(data.maskedPhone || "");
        setClientRecoveryVerified(data.verified === true);
      }
    } catch {}
  }, []);

  const handleRequestClientPhoneChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clientSecurityLoading) return;
    setClientSecurityLoading(true);
    setClientSecurityErr("");
    setClientSecurityMsg("");
    try {
      const res = await fetch("/api/crm/operator/security/recovery-phone", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPhone: newClientPhoneInput.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao enviar código.");
      setClientChallengeId(data.challengeId);
      setClientSecurityStep(2);
      setClientResendCooldown(30);
      setClientSecurityMsg(data.message || "Código enviado para o seu novo WhatsApp.");
    } catch (err) {
      setClientSecurityErr(err instanceof Error ? err.message : "Erro ao solicitar código.");
    } finally {
      setClientSecurityLoading(false);
    }
  };

  const handleResendClientPhoneCode = async () => {
    if (clientSecurityLoading || clientResendCooldown > 0 || !newClientPhoneInput.trim()) return;
    setClientSecurityLoading(true);
    setClientSecurityErr("");
    setClientSecurityMsg("");
    try {
      const res = await fetch("/api/crm/operator/security/recovery-phone", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPhone: newClientPhoneInput.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao reenviar código.");
      setClientChallengeId(data.challengeId);
      setClientResendCooldown(30);
      setClientSecurityMsg(data.message || "Novo código enviado para o seu WhatsApp!");
    } catch (err) {
      setClientSecurityErr(err instanceof Error ? err.message : "Erro ao reenviar código.");
    } finally {
      setClientSecurityLoading(false);
    }
  };

  const handleConfirmClientPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clientSecurityLoading) return;
    setClientSecurityLoading(true);
    setClientSecurityErr("");
    setClientSecurityMsg("");
    try {
      const res = await fetch("/api/crm/operator/security/verify-phone", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: clientChallengeId, code: clientVerificationCode.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Código incorreto.");
      setClientRecoveryPhone(data.phone);
      setClientRecoveryMasked(data.maskedPhone);
      setClientRecoveryVerified(true);
      setClientSecurityMsg(data.message || "WhatsApp verificado com sucesso!");
      setTimeout(() => {
        setClientSecurityModalOpen(false);
        setClientSecurityStep(1);
        setClientVerificationCode("");
        setNewClientPhoneInput("");
      }, 1500);
    } catch (err) {
      setClientSecurityErr(err instanceof Error ? err.message : "Erro ao validar código.");
    } finally {
      setClientSecurityLoading(false);
    }
  };

  const handleTestClientRecoveryOtp = async () => {
    setClientSecurityLoading(true);
    setClientSecurityErr("");
    setClientSecurityMsg("");
    try {
      const res = await fetch("/api/crm/auth/whatsapp-recover/request", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "client" })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao enviar teste.");
      setClientSecurityMsg(`✅ Código de teste disparado com sucesso para ${data.maskedPhone}!`);
    } catch (err) {
      setClientSecurityErr(err instanceof Error ? err.message : "Erro ao disparar teste.");
    } finally {
      setClientSecurityLoading(false);
    }
  };

  const setupFieldId = useId();
  const [savedSetup, setSavedSetup] = useState<SavedSetup | null>(null);
  const [simulatedSetupSignature, setSimulatedSetupSignature] = useState<string | null>(null);
  const [reviewedSetupSignature, setReviewedSetupSignature] = useState<string | null>(null);

  // AI Configuration state (Store Owner inputs what the AI says)
  const [agentLabel, setAgentLabel] = useState("Assistente Virtual");
  const [instructions, setInstructions] = useState("");
  const [storeInfo, setStoreInfo] = useState("");
  const [aiEnabled, setAiEnabled] = useState(true);
  const [savingAi, setSavingAi] = useState(false);
  const [aiNotice, setAiNotice] = useState("");

  // Keep track of unsaved local AI edits and prevent background fetch from wiping out user typing
  const isAiDirtyRef = useRef(false);
  const loadedTenantAiRef = useRef("");
  const prevDataRef = useRef<Data | null>(null);

  // Operating Hours state
  type DayScheduleCfg = {
    enabled: boolean;
    openTime: string;
    closeTime: string;
    hasBreak?: boolean;
    breakStart?: string;
    breakEnd?: string;
    intervals?: Array<{ start: string; end: string }>;
  };
  const DEFAULT_DAY_SCHEDULE: Record<string, DayScheduleCfg> = {
    seg: { enabled: false, openTime: "08:00", closeTime: "18:00", hasBreak: false, breakStart: "12:00", breakEnd: "13:00" },
    ter: { enabled: true, openTime: "18:00", closeTime: "23:30", hasBreak: false, breakStart: "12:00", breakEnd: "13:00" },
    qua: { enabled: true, openTime: "18:00", closeTime: "23:30", hasBreak: false, breakStart: "12:00", breakEnd: "13:00" },
    qui: { enabled: true, openTime: "18:00", closeTime: "23:30", hasBreak: false, breakStart: "12:00", breakEnd: "13:00" },
    sex: { enabled: true, openTime: "18:00", closeTime: "23:30", hasBreak: false, breakStart: "12:00", breakEnd: "13:00" },
    sab: { enabled: true, openTime: "18:00", closeTime: "23:30", hasBreak: false, breakStart: "12:00", breakEnd: "13:00" },
    dom: { enabled: true, openTime: "18:00", closeTime: "23:30", hasBreak: false, breakStart: "12:00", breakEnd: "13:00" },
  };
  const [operatingHours, setOperatingHours] = useState<{
    enabled: boolean;
    timezone: string;
    openTime: string;
    closeTime: string;
    days: string[];
    sendClosedMessage: boolean;
    closedMessage: string;
    schedule: Record<string, DayScheduleCfg>;
  }>({
    enabled: false,
    timezone: "America/Sao_Paulo",
    openTime: "18:00",
    closeTime: "23:30",
    days: ["ter", "qua", "qui", "sex", "sab", "dom"],
    sendClosedMessage: true,
    closedMessage: "Olá! Nosso horário de atendimento é de segunda a sexta, das 08h30 às 18h30. Deixe sua mensagem e responderemos assim que abrirmos! 😊",
    schedule: DEFAULT_DAY_SCHEDULE
  });
  const isHoursDirtyRef = useRef(false);
  const [hoursNotice, setHoursNotice] = useState("");
  const [hoursError, setHoursError] = useState("");
  const [savingHours, setSavingHours] = useState(false);

  // Finalização Automática por Inatividade
  const [autoClose, setAutoClose] = useState<AutoCloseSettings>({
    enabled: false,
    timeoutMinutes: 30,
    message: DEFAULT_AUTOCLOSE_MESSAGE,
    includeWaitingClient: true
  });
  const [savingAutoClose, setSavingAutoClose] = useState(false);
  const [autoCloseNotice, setAutoCloseNotice] = useState("");
  const [runningAutoCloseNow, setRunningAutoCloseNow] = useState(false);
  const isAutoCloseDirtyRef = useRef(false);

  // Quota state
  const [quotaData, setQuotaData] = useState<{
    quotaLimit: number;
    quotaUsed: number;
    rechargeCreditsBalance?: number;
  }>({
    quotaLimit: 0,
    quotaUsed: 0,
    rechargeCreditsBalance: 0
  });

  // Simulator state
  const [simMessages, setSimMessages] = useState<Array<{
    role: "user" | "assistant";
    content: string;
    time: string;
    latency?: number;
    isEscalation?: boolean;
    escalationReason?: string;
    escalationCategory?: string;
  }>>([
    {
      role: "assistant",
      content: "Olá! Sou a assistente de IA configurada para o atendimento do seu negócio. Faça uma pergunta sobre nossos serviços ou horários para testar como converso com seus clientes!",
      time: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    }
  ]);
  const [simInput, setSimInput] = useState("");
  const [simLoading, setSimLoading] = useState(false);

  // WhatsApp QR Code state
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [deletingQr, setDeletingQr] = useState(false);
  const [qrState, setQrState] = useState<"disconnected" | "connecting" | "open">("disconnected");
  const [qrNotice, setQrNotice] = useState("");
  const [qrError, setQrError] = useState(false);
  const [qrScanned, setQrScanned] = useState(false);
  const [qrValidating, setQrValidating] = useState(false);
  const [connectedPhone, setConnectedPhone] = useState<string | null>(null);
  const [connectedProfile, setConnectedProfile] = useState<string | null>(null);
  const [qrExpiresIn, setQrExpiresIn] = useState<number>(0);
  const [readTimestamps, setReadTimestamps] = useState<Record<string, number>>({});
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    open: boolean;
    type: "message" | "conversation";
    id: string;
    title: string;
    description: string;
  } | null>(null);
  const [isDeletingChat, setIsDeletingChat] = useState(false);

  // Human Messaging & Media Upload state
  const { toasts: clientToasts, pushToast: pushClientToast, dismissToast: dismissClientToast } = useCrmToast();
  const [humanInput, setHumanInput] = useState("");
  const [sendingHumanMsg, setSendingHumanMsg] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<{
    mediatype: "image" | "audio" | "document";
    mimetype: string;
    fileName: string;
    sizeBytes: number;
    base64: string;
    previewUrl: string;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);
  const [aiSavedAt, setAiSavedAt] = useState<string | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    externalId?: string | null;
    body: string;
    direction: string;
    senderLabel: string;
  } | null>(null);
  const [composerMode, setComposerMode] = useState<"whatsapp" | "note">("whatsapp");
  const [savingNote, setSavingNote] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [chatSearchIdx, setChatSearchIdx] = useState(0);
  const [pinnedConvs, setPinnedConvs] = useState<Record<string, boolean>>({});
  const [manualUnreadConvs, setManualUnreadConvs] = useState<Record<string, boolean>>({});
  const [lightboxImage, setLightboxImage] = useState<{ url: string; alt?: string } | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState(1);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const consecutiveCloseRef = useRef(0);

  // Persist pinned & manually-unread conversations per tenant in localStorage
  useEffect(() => {
    if (!tenant || typeof window === "undefined") return;
    try {
      const rawPinned = window.localStorage.getItem(`crm_pinned_convs_${tenant}`);
      setPinnedConvs(rawPinned ? JSON.parse(rawPinned) : {});
      const rawUnread = window.localStorage.getItem(`crm_manual_unread_${tenant}`);
      setManualUnreadConvs(rawUnread ? JSON.parse(rawUnread) : {});
    } catch {
      setPinnedConvs({});
      setManualUnreadConvs({});
    }
  }, [tenant]);

  // Close image lightbox on Escape
  useEffect(() => {
    if (!lightboxImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxImage(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxImage]);

  // Funnel & Tags filtering state
  const [funnelFilter, setFunnelFilter] = useState<"all" | "novo" | "ai" | "waiting_human" | "human" | "waiting_client" | "closed">("all");
  const [funnelWrap, setFunnelWrap] = useState(false);
  const funnelBarRef = useRef<HTMLDivElement>(null);
  const [isDraggingFunnel, setIsDraggingFunnel] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragScrollLeft, setDragScrollLeft] = useState(0);

  const scrollFunnel = useCallback((offset: number) => {
    if (funnelBarRef.current) {
      funnelBarRef.current.scrollBy({ left: offset, behavior: "smooth" });
    }
  }, []);

  const handleFunnelMouseDown = (e: React.MouseEvent) => {
    if (!funnelBarRef.current || funnelWrap) return;
    setIsDraggingFunnel(true);
    setDragStartX(e.pageX - funnelBarRef.current.offsetLeft);
    setDragScrollLeft(funnelBarRef.current.scrollLeft);
  };

  const handleFunnelMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingFunnel || !funnelBarRef.current || funnelWrap) return;
    e.preventDefault();
    const x = e.pageX - funnelBarRef.current.offsetLeft;
    const walk = (x - dragStartX) * 1.5;
    funnelBarRef.current.scrollLeft = dragScrollLeft - walk;
  };

  const handleFunnelMouseUpOrLeave = () => {
    setIsDraggingFunnel(false);
  };

  const [tagFilter, setTagFilter] = useState<string>("all");

  // Notifications & Sound state
  const [soundEnabled, setSoundEnabled] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("nw_sound_enabled");
      if (saved !== null) return saved === "true";
    }
    return true;
  });
  const [bellOpen, setBellOpen] = useState(false);

  // Plan Allowed Features & 4-State Governance
  const [allowedFeatures, setAllowedFeatures] = useState<string[]>([]);
  const [featureStates, setFeatureStates] = useState<Record<string, FeatureStateItem>>({});
  function canUseFeature(id: string) { return allowedFeatures.includes(id) && featureAvailable(featureStates,id,isSuspended); }
  function featureMessage(id: string) { return featureStates[id]?.reason || "Não foi possível confirmar a permissão deste recurso."; }
  function requestFeatureAccess(id: string, targetPlan: string, reason: string) {
    if (!isSuspended && featureStates[id]?.state === "locked_by_plan") openUpgradeRequest(targetPlan,reason);
    else alert(featureMessage(id));
  }


  useEffect(() => { if (!featureAvailable(featureStates,"sound_notifications",isSuspended)) setSoundEnabled(false); },[featureStates,isSuspended]);

  // 5 WhatsApp Slots state (Etapa 5)
  const [whatsappSlots, setWhatsappSlots] = useState<WhatsappSlotItem[]>([]);
  const [slotLabels, setSlotLabels] = useState<Record<number, string>>({});

  // Salvar nome personalizado de departamento (Vendas, Suporte, Pedidos etc.)
  const handleSetSlotLabel = useCallback(async (slot: number, label: string) => {
    setSlotLabels(prev => ({ ...prev, [slot]: label }));
    try {
      if (typeof window !== "undefined" && tenant) {
        localStorage.setItem(`nw_slot_labels_${tenant}`, JSON.stringify({ ...slotLabels, [slot]: label }));
      }
      await fetch("/api/crm/operator/features", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, action: "set_slot_label", slot, label })
      });
    } catch {}
  }, [tenant, slotLabels]);
  const [selectedWhatsappSlot, setSelectedWhatsappSlot] = useState<number>(1);

  // Status de conexão real do WhatsApp da loja
  const hasConnectedWhatsapp = useMemo(() => {
    return whatsappSlots.some(s => s.status === "connected" && s.unlocked) || qrState === "open";
  }, [whatsappSlots, qrState]);

  // As abas dependem apenas da permissao do operador, nunca do status da conexao:
  // com o WhatsApp desconectado o historico precisa continuar consultavel.
  const canAccessTab = useCallback(
    (tab: Tab) => {
      return !Array.isArray(viewerAllowedTabs) || viewerAllowedTabs.includes(tab);
    },
    [viewerAllowedTabs],
  );

  const effectiveAllowedTabs = useMemo(() => {
    return viewerAllowedTabs;
  }, [viewerAllowedTabs]);

  useEffect(() => {
    if (!Array.isArray(viewerAllowedTabs) || viewerAllowedTabs.length === 0) return;
    if (!viewerAllowedTabs.includes(activeTab)) {
      const allowedList = viewerAllowedTabs;
      const preferred = (hasConnectedWhatsapp && allowedList.includes("atendimentos")
        ? "atendimentos"
        : allowedList.includes("whatsapp")
          ? "whatsapp"
          : allowedList[0] || "whatsapp") as Tab;
      setActiveTab(preferred);
    }
  }, [viewerAllowedTabs, activeTab, setActiveTab, hasConnectedWhatsapp]);

  useEffect(() => {
    const currentSlot = whatsappSlots.find(s=>s.slot===selectedWhatsappSlot);
    if (currentSlot && !currentSlot.unlocked) {
      setSelectedWhatsappSlot(whatsappSlots.find(s=>s.unlocked)?.slot ?? 1);
      setQrCode(null); setQrState("disconnected");
    }
  }, [whatsappSlots,selectedWhatsappSlot]);

  // Quick Replies, Team Operators & Reports state (Etapa 7)
  const [quickReplies, setQuickReplies] = useState<QuickReplyItem[]>([]);
  const [teamOperators, setTeamOperators] = useState<TeamOperatorItem[]>([]);
  const [reportsData, setReportsData] = useState<ReportsPayload | null>(null);
  const [loadingReports, setLoadingReports] = useState(false);

  // Priority, Satisfaction & Upgrade Request Modal state
  const [priorityFilter, setPriorityFilter] = useState<"all" | "urgent" | "high" | "normal" | "low">("all");
  const [upgradeModal, setUpgradeModal] = useState<{ open: boolean; targetPlan: string; reason: string }>({
    open: false,
    targetPlan: "Profissional",
    reason: ""
  });
  const [rechargeModalOpen, setRechargeModalOpen] = useState(false);
  const [localRechargeBalance, setLocalRechargeBalance] = useState<number | null>(null);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [surveyRating, setSurveyRating] = useState(5);
  const [surveyComment, setSurveyComment] = useState("");
  const [savingSurvey, setSavingSurvey] = useState(false);
  const [newTagOpen, setNewTagOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("purple");  // Guided Setup Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [templateLoadedMsg, setTemplateLoadedMsg] = useState("");
  const [miniSimQuestion, setMiniSimQuestion] = useState("");
  const [miniSimLoading, setMiniSimLoading] = useState(false);
  const [miniSimHistory, setMiniSimHistory] = useState<Array<{ role: "user" | "assistant"; text: string }>>([]);
  const [reengageOpen, setReengageOpen] = useState(false);
  const [reengageDays, setReengageDays] = useState("30");
  const [reengageCoupon, setReengageCoupon] = useState("VOLTEI10");
  const [reengageMessage, setReengageMessage] = useState(
    "Oi {nome}! Tudo bem? Sentimos sua falta aqui na {loja}! 🍕 Preparamos um cupom exclusivo de 10% de desconto para você usar hoje: {cupom}. Quer dar uma olhadinha no cardápio de hoje?"
  );
  const [reengageLoading, setReengageLoading] = useState(false);
  const [reengageNotice, setReengageNotice] = useState("");
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardData, setWizardData] = useState({
    storeName: "",
    productsPrices: "",
    hoursDelivery: "",
    address: "",
    faqs: "",
    humanHandoffRules: "",
    tone: "amigavel"
  });

  // AI Conversation Summary state
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [conversationSummary, setConversationSummary] = useState<string | null>(null);
  const [summaryCopied, setSummaryCopied] = useState(false);

  // Live Chat View Mode (List vs Visual Kanban)
  const [chatViewMode, setChatViewMode] = useState<"list" | "kanban">("list");

  // Global Broadcast Banner state (Master announcement)
  const [broadcastBanner, setBroadcastBanner] = useState<{ active: boolean; title?: string; message?: string; type?: "info" | "warning" | "success" | "alert" } | null>(null);
  const [dismissedBroadcast, setDismissedBroadcast] = useState(false);

  useEffect(() => {
    fetch("/api/crm/admin/broadcast")
      .then(r => r.json())
      .then(res => {
        if (res?.ok && res.broadcast?.active) {
          setBroadcastBanner(res.broadcast);
        }
      })
      .catch(() => {});
  }, []);

  const handleSummarizeConversation = useCallback(async (conversationId: string) => {
    if (!tenant || !conversationId) return;
    setSummaryLoading(true);
    setSummaryOpen(true);
    try {
      const res = await fetch("/api/crm/operator/summary", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, conversationId })
      });
      if (res.ok) {
        const json = await res.json();
        setConversationSummary(json.summary || "Resumo não disponível para esta conversa.");
      } else {
        setConversationSummary("Não foi possível gerar o resumo da conversa no momento.");
      }
    } catch {
      setConversationSummary("Falha de conexão ao gerar resumo.");
    } finally {
      setSummaryLoading(false);
    }
  }, [tenant]);

  const currentTenantObj = useMemo(() => data?.tenants?.find(t => t.id === tenant) ?? null, [data, tenant]);
  const enrichedWhatsappSlots = useMemo(() => {
    return whatsappSlots.map(s => ({
      ...s,
      customName: slotLabels[s.slot] || s.customName
    }));
  }, [whatsappSlots, slotLabels]);

  const instanceName = useMemo(() => {
    const slotItem = whatsappSlots.find(s => s.slot === selectedWhatsappSlot);
    if (slotItem?.instanceName) return slotItem.instanceName;
    if (!currentTenantObj) return "novaesweb-ia-teste";
    const slug = currentTenantObj.name.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 24);
    const base = slug.startsWith("novaesweb") ? "novaesweb-ia-teste" : `loja_${slug}`;
    return selectedWhatsappSlot <= 1 ? base : `${base}_${selectedWhatsappSlot}`;
  }, [currentTenantObj, whatsappSlots, selectedWhatsappSlot]);

  const fetchReports = useCallback(async (tenantId: string) => {
    if (!tenantId) return;
    setLoadingReports(true);
    try {
      const res = await fetch(`/api/crm/operator/features?tenant=${encodeURIComponent(tenantId)}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.quickReplies)) setQuickReplies(json.quickReplies);
        if (Array.isArray(json.teamOperators)) setTeamOperators(json.teamOperators);
        if (json.featureStates) setFeatureStates(json.featureStates);
        setReportsData(json.reports ?? null);
        if (json.slotLabels && typeof json.slotLabels === "object") {
          setSlotLabels(json.slotLabels);
        }
      }
    } catch {} finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    if (activeTabOverride && activeTabOverride !== activeTab) {
      setActiveTabState(activeTabOverride);
      if (activeTabOverride === "relatorios" && tenant) {
        void fetchReports(tenant);
      }
    }
  }, [activeTabOverride, activeTab, tenant, fetchReports]);

  // If user arrived from "Assinar direto agora" on the public site (?checkout=<planId>), jump straight to Meu Plano & Asaas Checkout
  const directCheckoutHandledRef = useRef(false);
  useEffect(() => {
    if (embedded || directCheckoutHandledRef.current || !authenticated) return;
    if (typeof window === "undefined") return;
    const checkoutParam = new URLSearchParams(window.location.search).get("checkout");
    if (checkoutParam) {
      directCheckoutHandledRef.current = true;
      setActiveTabState("plano");
      setTimeout(() => {
        document.getElementById("asaas-checkout-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 450);
    }
  }, [embedded, authenticated]);

  const fetchAiSettings = useCallback(async (tenantId: string, force = false) => {
    if (!tenantId) return;
    try {
      const res = await fetch(`/api/crm/operator/ai-settings?tenant=${encodeURIComponent(tenantId)}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setSavedSetup({
          tenantId, agentLabel: json.agentLabel ?? "Assistente Virtual", instructions: json.instructions ?? "",
          storeInfo: json.storeInfo ?? "", enabled: json.enabled !== false, operatingHours: json.operatingHours,
          agentSaved: json.setupEvidence?.agentSaved === true,
          knowledgeSaved: json.setupEvidence?.knowledgeSaved === true,
          hoursSaved: json.setupEvidence?.hoursSaved === true
        });
        if (force || !isAiDirtyRef.current) {
          setAgentLabel(json.agentLabel ?? "Assistente Virtual");
          setInstructions(json.instructions ?? "");
          setStoreInfo(json.storeInfo ?? "");
          setAiEnabled(json.enabled !== false);
          isAiDirtyRef.current = false;
        }
        if (json.operatingHours && (force || !isHoursDirtyRef.current)) {
          const rawH = json.operatingHours;
          const openDef = rawH.openTime || "18:00";
          const closeDef = rawH.closeTime || "23:30";
          const daysArr: string[] = Array.isArray(rawH.days) ? rawH.days : ["ter", "qua", "qui", "sex", "sab", "dom"];
          const nextSchedule: Record<string, DayScheduleCfg> = {};
          for (const d of ["seg", "ter", "qua", "qui", "sex", "sab", "dom"]) {
            const ds = rawH.schedule?.[d];
            nextSchedule[d] = {
              enabled: ds && typeof ds.enabled === "boolean" ? ds.enabled : daysArr.includes(d),
              openTime: ds?.openTime || openDef,
              closeTime: ds?.closeTime || closeDef,
              hasBreak: Boolean(ds?.hasBreak),
              breakStart: ds?.breakStart || "12:00",
              breakEnd: ds?.breakEnd || "13:00",
              intervals: Array.isArray(ds?.intervals) ? ds.intervals : [],
            };
          }
          setOperatingHours(prev => ({
            ...prev,
            ...rawH,
            timezone: rawH.timezone || "America/Sao_Paulo",
            sendClosedMessage: rawH.sendClosedMessage !== false,
            schedule: nextSchedule,
            days: Object.entries(nextSchedule).filter(([, v]) => v.enabled).map(([k]) => k),
          }));
          isHoursDirtyRef.current = false;
        }
        if (json.autoCloseSettings && (force || !isAutoCloseDirtyRef.current)) {
          setAutoClose({
            enabled: Boolean(json.autoCloseSettings.enabled),
            timeoutMinutes: json.autoCloseSettings.timeoutMinutes || 30,
            message: json.autoCloseSettings.message || DEFAULT_AUTOCLOSE_MESSAGE,
            includeWaitingClient: json.autoCloseSettings.includeWaitingClient !== false
          });
          isAutoCloseDirtyRef.current = false;
        }
        if (json.plan) {
          setQuotaData({
            quotaLimit: json.plan.quotaLimit ?? 0,
            quotaUsed: json.plan.quotaUsed ?? 0,
            rechargeCreditsBalance: json.plan.rechargeCreditsBalance ?? 0
          });
        }
        if (Array.isArray(json.allowedFeatures)) {
          setAllowedFeatures(json.allowedFeatures);
        }
        if (json.featureStates) {
          setFeatureStates(json.featureStates);
        }
        if (Array.isArray(json.whatsappSlots)) {
          setWhatsappSlots(json.whatsappSlots);
        }
        if (Array.isArray(json.quickReplies)) {
          setQuickReplies(json.quickReplies);
        }
        if (Array.isArray(json.teamOperators)) {
          setTeamOperators(json.teamOperators);
        }
      }
      void fetchReports(tenantId);
    } catch {}
  }, [fetchReports]);

  // Audio high-intensity alert notification via Web Audio API (reuses single AudioContext)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playNotificationSound = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      // Triangle wave generates richer harmonics and cuts through ambient noise
      osc.type = "triangle";
      gain.gain.setValueAtTime(0.85, now);

      // Cycle 1: alternating high-frequency alarm tones (A5 -> D6 -> E6 -> D6)
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1175, now + 0.15);
      osc.frequency.setValueAtTime(1318, now + 0.30);
      osc.frequency.setValueAtTime(1175, now + 0.45);

      // Brief gap between cycles
      gain.gain.setValueAtTime(0.02, now + 0.60);
      gain.gain.setValueAtTime(0.85, now + 0.68);

      // Cycle 2: urgent chime
      osc.frequency.setValueAtTime(880, now + 0.68);
      osc.frequency.setValueAtTime(1175, now + 0.82);
      osc.frequency.setValueAtTime(1318, now + 0.98);

      // Gentle fade-out
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.30);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.35);
    } catch (e) {
      console.warn("[audio-notification-warn]", e);
    }
  }, []);

  const [urgentHandoffAlert, setUrgentHandoffAlert] = useState<{ id: string; conversationId: string; reason?: string } | null>(null);
  const prevHandoffCountRef = useRef(0);
  const fetchDataRef = useRef<(tenantId: string, silent?: boolean) => Promise<void>>(async () => {});

  const fetchData = useCallback(async (tenantId: string, silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const url = "/api/crm/operator/data" + (tenantId ? "?tenant=" + encodeURIComponent(tenantId) : "");
      const response = await fetch(url, { cache: "no-store", credentials: "same-origin" });
      if (response.status === 401) {
        setAuthenticated(false);
        setData(null);
        setError("Sessão expirada. Entre novamente.");
        return;
      }
      if (!response.ok) {
        if (response.status === 403) throw Error("Empresa não autorizada.");
        if (response.status === 503) throw Error("Serviço de dados temporariamente indisponível. Clique em tentar novamente.");
        throw Error("Falha ao consultar dados da empresa.");
      }
      const json = await response.json() as Data;

      // Check if new urgent handoffs or new inbound customer messages arrived
      if (silent && soundEnabled && !isSuspended) {
        const prevUrgent = prevDataRef.current?.conversations?.filter(c => c.status === "urgent" || c.status === "waiting_human").length || 0;
        const newUrgent = json.conversations?.filter(c => c.status === "urgent" || c.status === "waiting_human").length || 0;
        if (newUrgent > prevUrgent) {
          playNotificationSound();
        } else {
          const prevMsgCount = prevDataRef.current?.messages?.length || 0;
          const newMsgCount = json.messages?.length || 0;
          if (newMsgCount > prevMsgCount) {
            const hasNewInbound = json.messages?.slice(prevMsgCount).some(m => m.direction === "inbound");
            if (hasNewInbound) {
              playNotificationSound();
            }
          }
        }
      }

      prevDataRef.current = json;
      setData(json);
      const jsonSlots = (json as unknown as { whatsappSlots?: WhatsappSlotItem[] }).whatsappSlots;
      if (Array.isArray(jsonSlots) && jsonSlots.length > 0) {
        setWhatsappSlots(jsonSlots);
      }
      if (Array.isArray(json.viewer?.allowedTabs) && json.viewer.allowedTabs.length > 0 && !json.viewer.allowedTabs.includes(activeTab)) {
        const allowed = json.viewer.allowedTabs;
        const preferred = (hasConnectedWhatsapp && allowed.includes("atendimentos") ? "atendimentos" : allowed.includes("whatsapp") ? "whatsapp" : allowed[0] || "whatsapp") as Tab;
        setActiveTab(preferred);
      }
      setIsSuspended(json.isSuspended === true);
      setSuspensionReason(json.suspensionReason || "");

      if (Array.isArray(json.allowedFeatures)) {
        setAllowedFeatures(json.allowedFeatures);
      }
      if (json.featureStates) {
        setFeatureStates(json.featureStates);
      }
      if (json.plan) {
        setQuotaData({
          quotaLimit: json.plan.quotaLimit ?? 0,
          quotaUsed: json.plan.quotaUsed ?? 0,
          rechargeCreditsBalance: json.plan.rechargeCreditsBalance ?? 0
        });
      }

      const activeTenant = json.selectedTenant || "";
      setTenant(activeTenant);
      if (activeTenant && loadedTenantAiRef.current !== activeTenant) {
        loadedTenantAiRef.current = activeTenant;
        void fetchAiSettings(activeTenant, true);
      }
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : "Falha ao carregar atendimentos.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [fetchAiSettings, soundEnabled, playNotificationSound, isSuspended, activeTab, hasConnectedWhatsapp, setActiveTab]);

  useEffect(() => {
    fetchDataRef.current = fetchData;
  }, [fetchData]);

  // Pulse polling every 12s when tab is visible (skipped on "atendimentos" where pollChat already refreshes every 3.5s)
  useEffect(() => {
    if (!authenticated || !tenant || activeTab === "atendimentos") return;
    let controller: AbortController | null = null;
    const pollPulse = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (controller) controller.abort();
      controller = new AbortController();
      try {
        const res = await fetch(`/api/crm/operator/pulse?tenantId=${encodeURIComponent(tenant)}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal
        });
        if (res.ok) {
          const pulse = await res.json();
          const count = Number(pulse.waitingCount) || 0;
          if (count > prevHandoffCountRef.current) {
            if (soundEnabled) {
              playNotificationSound();
            }
            if (pulse.latestHandoff) {
              setUrgentHandoffAlert({
                ...pulse.latestHandoff,
                conversationId: pulse.latestHandoff.conversationId ?? pulse.latestHandoff.conversation_id ?? "",
              });
            }
            if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
              try {
                new Notification("🚨 NovaesWeb CRM - Atendimento Humano Solicitado!", {
                  body: "Um cliente precisa da sua atenção imediata no chat.",
                  icon: "/favicon.ico"
                });
              } catch {}
            }
            void fetchDataRef.current(tenant, true);
          }
          prevHandoffCountRef.current = count;
        }
      } catch {}
    };
    const pulseInterval = setInterval(() => void pollPulse(), 12000);
    const onVisChange = () => {
      if (document.visibilityState === "visible") void pollPulse();
    };
    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      clearInterval(pulseInterval);
      document.removeEventListener("visibilitychange", onVisChange);
      if (controller) controller.abort();
    };
  }, [authenticated, tenant, activeTab, playNotificationSound, soundEnabled]);

  // Polling automático e suave da aba de Atendimentos ao Vivo (a cada 3.5s) para conversa fluir em tempo real sem F5
  useEffect(() => {
    if (!authenticated || !tenant || activeTab !== "atendimentos") return;
    let timer: NodeJS.Timeout | null = null;
    let isCancelled = false;

    const pollChat = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (isCancelled) return;
      await fetchDataRef.current(tenant, true);
    };

    timer = setInterval(() => void pollChat(), 3500);

    return () => {
      isCancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [authenticated, tenant, activeTab]);

  // Request browser desktop notification permission on user interaction
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission().catch(() => {});
    }
  }, []);

  // Periodic background check for auto-close of inactive conversations
  useEffect(() => {
    if (!authenticated || !tenant || !autoClose.enabled) return;
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void fetch("/api/crm/operator/auto-close", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenantId: tenant })
        }).catch(() => {});
      }
    }, 45000);
    return () => clearInterval(interval);
  }, [authenticated, tenant, autoClose.enabled]);

  // Check connection state for this tenant & active slot
  const checkStatus = useCallback(async () => {
    if (!instanceName) return;
    try {
      const res = await fetch(`/api/crm/whatsapp/status?instance=${encodeURIComponent(instanceName)}&tenantId=${encodeURIComponent(tenant)}&slot=${selectedWhatsappSlot}`, { cache: "no-store" });
      if (res.ok) {
        const s = await res.json();
        if (Array.isArray(s.whatsappSlots)) {
          setWhatsappSlots(s.whatsappSlots);
        }
        if (s.connected || s.state === "open") {
          setQrState("open");
          setQrCode(null);
          setQrScanned(true);
          setQrValidating(false);
          setQrError(false);
          setQrExpiresIn(0);
          if (s.phoneNumber) setConnectedPhone(s.phoneNumber);
          if (s.profileName) setConnectedProfile(s.profileName);
        } else {
          if (s.qrScanned) setQrScanned(true);
          setConnectedPhone(null);
          setConnectedProfile(null);
          setQrState(prev => (prev === "open" ? "disconnected" : prev));
        }
      }
    } catch {}
  }, [instanceName, tenant, selectedWhatsappSlot]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/crm/auth/session?scope=${embedded ? "master" : "client"}`, { cache: "no-store", credentials: "same-origin" });
        const result = await res.json() as { authenticated: boolean; role?: string };
        if (!active) return;
        if (!result.authenticated || result.role !== (embedded ? "master" : "client")) {
          setAuthenticated(false);
          if (!embedded && typeof window !== "undefined") {
            window.location.replace("/?error=unauthorized_client");
          }
          setError("Sua sessão expirou. Entre novamente.");
          return;
        }
        setAuthenticated(true);
        const requestedTenant = initialTenant || new URLSearchParams(window.location.search).get("tenant") || "";
        void fetchData(requestedTenant);
        if (!embedded) void fetchClientRecoverySettings();
      } catch {
        if (active) setError("Não foi possível verificar a sessão.");
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (authenticated && instanceName) {
      void checkStatus();
    }
  }, [authenticated, instanceName, checkStatus]);



  async function signOut() {
    try {
      await fetch("/api/crm/auth/session", { method: "DELETE", credentials: "same-origin" });
    } catch {}
    setAuthenticated(false);
    setData(null);
    setTenant("");
    setQrCode(null);
    setQrState("disconnected");
    if (typeof window !== "undefined") {
      window.location.replace("/?logout=success");
    }
  }

  async function changeTenant(nextTenant: string) {
    setTenant(nextTenant);
    setSelected("");
    setSelectedWhatsappSlot(1);
    setQrCode(null);
    loadedTenantAiRef.current = nextTenant;
    isAiDirtyRef.current = false;
    void fetchAiSettings(nextTenant, true);
    await fetchData(nextTenant);
  }

  // Connect WhatsApp: generate QR Code for selected slot (1..5)
  async function handleConnectWhatsApp() {
    const selectedSlot = whatsappSlots.find(s=>s.slot === selectedWhatsappSlot);
    if (!instanceName || !canUseFeature("ai_chat") || !selectedSlot?.unlocked || selectedSlot.slot > (data?.plan?.maxWhatsappConnections ?? 0)) {
      setQrNotice("Este espaço não está liberado para conexão.");
      return;
    }
    setQrLoading(true);
    setQrError(false);
    setQrScanned(false);
    setQrValidating(false);
    setQrNotice(`Etapa 1: Preparando conexão do Espaço #${selectedWhatsappSlot} (${instanceName})...`);
    try {
      const res = await fetch("/api/crm/whatsapp/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instance: instanceName,
          instanceName: instanceName,
          slot: selectedWhatsappSlot,
          tenantId: tenant,
          tenantName: currentTenantObj?.name
        })
      });
      const data = await res.json();
      if (!res.ok) {
        const errorMsg = data.message || data.error || "Falha ao conectar com o WhatsApp.";
        setQrNotice(errorMsg);
        setQrError(true);
        setQrState("disconnected");
        return;
      }
      if (typeof data.instanceName === "string" && data.instanceName && data.instanceName !== instanceName) {
        // O servidor corrigiu o nome da instancia: guarda o nome certo para o polling de status.
        setWhatsappSlots(prev => prev.map(s => s.slot === selectedWhatsappSlot ? { ...s, instanceName: data.instanceName } : s));
      }
      if (data.connected || data.state === "open") {
        setQrState("open");
        setQrCode(null);
        setQrScanned(true);
        setQrValidating(false);
        setQrError(false);
        setQrExpiresIn(0);
        setQrNotice("WhatsApp conectado e confirmado pela Evolution API!");
        void checkStatus();
        if (tenant) void fetchData(tenant, true);
      } else if (data.qrcode) {
        const formatted = data.qrcode.startsWith("data:") ? data.qrcode : `data:image/png;base64,${data.qrcode}`;
        setQrCode(formatted);
        setQrState("connecting");
        setQrError(false);
        setQrExpiresIn(60);
        setQrNotice(data.message || "QR Code gerado! Escaneie com seu WhatsApp em Aparelhos Conectados.");
      } else {
        setQrState("connecting");
        setQrError(false);
        setQrExpiresIn(60);
        setQrNotice(data.message || "Aguardando geração do QR Code. O código aparecerá em instantes...");
      }
    } catch {
      setQrError(true);
      setQrNotice("Falha de conexão com a central de WhatsApp. Verifique sua rede e tente novamente.");
    } finally {
      setQrLoading(false);
    }
  }

  // Delete instance / Disconnect WhatsApp
  async function handleDeleteInstance() {
    if (!instanceName) return;
    if (!window.confirm(`Deseja realmente apagar a instância "${instanceName}" (Espaço #${selectedWhatsappSlot}) e desconectar o WhatsApp da loja "${currentTenantObj?.name || ""}"? O QR Code será cancelado e o número desconectado.`)) return;
    setDeletingQr(true);
    setQrNotice("Apagando instância e desconectando WhatsApp...");
    try {
      const res = await fetch(`/api/crm/whatsapp/connect?instance=${encodeURIComponent(instanceName)}&tenantId=${encodeURIComponent(tenant)}&slot=${selectedWhatsappSlot}`, {
        method: "DELETE"
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setQrCode(null);
        setQrState("disconnected");
        setQrScanned(false);
        setQrValidating(false);
        setQrError(false);
        setConnectedPhone(null);
        setConnectedProfile(null);
        setQrExpiresIn(0);
        setSelected("");
        setMobileChatOpen(false);
        setWhatsappSlots(prev => prev.map(s => s.slot === selectedWhatsappSlot ? { ...s, status: "disconnected", phoneNumber: undefined, profileName: undefined } : s));
        setActiveTab("whatsapp");
        setQrNotice(data.message || "Instância apagada com sucesso! O WhatsApp foi desconectado.");
        void checkStatus();
        if (tenant) void fetchData(tenant, true);
      } else {
        setQrError(true);
        setQrNotice(data.message || data.error || "Falha ao apagar instância.");
      }
    } catch {
      setQrError(true);
      setQrNotice("Falha de conexão ao apagar instância.");
    } finally {
      setDeletingQr(false);
    }
  }

  // Countdown for QR Code expiration (60s)
  useEffect(() => {
    if (qrState !== "connecting" || !qrCode || qrExpiresIn <= 0) return;
    const timer = setInterval(() => {
      setQrExpiresIn(prev => {
        if (prev <= 1) {
          setQrNotice("O QR Code expirou por segurança. Clique em 'Renovar QR Code' para gerar um novo código.");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [qrState, qrCode, qrExpiresIn]);

  // Poll status while connecting or on WhatsApp tab (only when visible, with AbortController)
  useEffect(() => {
    if (!authenticated || !instanceName) return;
    const pollMs = qrState === "connecting" ? 2000 : 8000;
    let controller: AbortController | null = null;
    const pollStatus = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (qrState !== "connecting" && activeTab !== "whatsapp") return;
      if (controller) controller.abort();
      controller = new AbortController();
      try {
        const res = await fetch(
          `/api/crm/whatsapp/status?instance=${encodeURIComponent(instanceName)}&tenantId=${encodeURIComponent(tenant)}&slot=${selectedWhatsappSlot}`,
          { cache: "no-store", signal: controller.signal }
        );
        if (res.ok) {
          const s = await res.json();
          if (Array.isArray(s.whatsappSlots)) {
            setWhatsappSlots(s.whatsappSlots);
          }
          if (s.qrScanned) {
            setQrScanned(true);
          }
          if (s.connected || s.state === "open") {
            consecutiveCloseRef.current = 0;
            setQrScanned(true);
            setQrValidating(true);
            setQrState("open");
            setQrCode(null);
            setQrError(false);
            setQrExpiresIn(0);
            setQrValidating(false);
            if (s.phoneNumber) setConnectedPhone(s.phoneNumber);
            if (s.profileName) setConnectedProfile(s.profileName);
            if (qrState === "connecting") {
              setQrNotice("WhatsApp Conectado com Sucesso! Conexão confirmada pela Evolution API e pronta para uso.");
              if (tenant) void fetchData(tenant, true);
            }
          } else if (s.qrcode && !s.connected && s.state !== "open") {
            consecutiveCloseRef.current = 0;
            const formatted = s.qrcode.startsWith("data:") ? s.qrcode : `data:image/png;base64,${s.qrcode}`;
            setQrCode(prev => {
              if (prev !== formatted) {
                setQrExpiresIn(60);
                return formatted;
              }
              return prev;
            });
            setQrState("connecting");
            setQrError(false);
          } else if (qrState === "open" && s.state === "close") {
            // Require 2 consecutive close detections to eliminate momentary false alarm flickers
            consecutiveCloseRef.current += 1;
            if (consecutiveCloseRef.current >= 2) {
              setQrState("disconnected");
              setQrScanned(false);
              setConnectedPhone(null);
              setConnectedProfile(null);
              setQrNotice("O WhatsApp foi desconectado. Gere um novo QR Code para reconectar.");
            }
          }
        }
      } catch {}
    };
    const interval = setInterval(() => void pollStatus(), pollMs);
    return () => {
      clearInterval(interval);
      if (controller) controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated, qrState, activeTab, instanceName, tenant, selectedWhatsappSlot]);

  const handleSaveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    if (storeInfo.length > KNOWLEDGE_BODY_MAX_LENGTH) {
      setAiNotice(`A base de conhecimento ultrapassa ${KNOWLEDGE_BODY_MAX_LENGTH.toLocaleString("pt-BR")} caracteres. Revise o texto antes de salvar; o conteúdo existente foi preservado.`);
      return;
    }
    setSavingAi(true);
    setAiNotice("");
    try {
      const finalLabel = agentLabel.trim() || "Assistente Virtual";
      const res = await fetch("/api/crm/operator/ai-settings", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant,
          agentLabel: finalLabel,
          instructions,
          storeInfo,
          enabled: aiEnabled
        })
      });
      if (!res.ok) throw new Error();
      setAgentLabel(finalLabel);
      isAiDirtyRef.current = false;
      setAiSavedAt(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
      await fetchAiSettings(tenant, true);
      const okMsg = "Configurações da IA salvas e ativas! Teste as respostas no simulador abaixo.";
      setAiNotice(okMsg);
      pushClientToast("success", "Configurações da IA salvas", okMsg);
    } catch {
      const errMsg = "Falha ao salvar configurações da IA. Tente novamente.";
      setAiNotice(errMsg);
      pushClientToast("error", "Erro ao salvar IA", errMsg);
    } finally {
      setSavingAi(false);
    }
  };

  const handleSaveOperatingHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    setSavingHours(true);
    setHoursNotice("");
    setHoursError("");
    try {
      const activeDays = Object.entries(operatingHours.schedule || {})
        .filter(([, cfg]) => cfg.enabled)
        .map(([day]) => day);

      const payloadHours = {
        ...operatingHours,
        days: activeDays,
      };

      const res = await fetch("/api/crm/operator/ai-settings", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant,
          operatingHours: payloadHours
        })
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const msg = errJson.message || errJson.error || "Falha ao salvar horários de atendimento no banco de dados.";
        setHoursError(msg);
        pushClientToast("error", "Erro ao salvar horários", msg);
        return;
      }
      isHoursDirtyRef.current = false;
      setOperatingHours(payloadHours);
      await fetchAiSettings(tenant);
      const okMsg = "Horários de atendimento salvos com sucesso! A IA respeitará rigorosamente esta configuração.";
      setHoursNotice(okMsg);
      pushClientToast("success", "Horários salvos", okMsg);
      setTimeout(() => setHoursNotice(""), 8000);
    } catch {
      setHoursError("Falha de comunicação ao salvar horários de atendimento.");
      pushClientToast("error", "Falha de comunicação", "Não foi possível salvar os horários agora.");
    } finally {
      setSavingHours(false);
    }
  };

  const handleSaveAutoClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    setSavingAutoClose(true);
    setAutoCloseNotice("");
    try {
      const res = await fetch("/api/crm/operator/ai-settings", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant,
          autoCloseSettings: autoClose
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao salvar automação.");
      isAutoCloseDirtyRef.current = false;
      setAutoCloseNotice("Configuração de encerramento por inatividade salva com sucesso!");
      setTimeout(() => setAutoCloseNotice(""), 6000);
      void fetch("/api/crm/operator/auto-close", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant })
      }).catch(() => {});
    } catch (err) {
      setAutoCloseNotice("⚠️ " + (err instanceof Error ? err.message : "Erro ao salvar automação."));
    } finally {
      setSavingAutoClose(false);
    }
  };

  const handleTriggerAutoCloseNow = async () => {
    if (!tenant || runningAutoCloseNow) return;
    setRunningAutoCloseNow(true);
    setAutoCloseNotice("Verificando conversas inativas...");
    try {
      const res = await fetch("/api/crm/operator/auto-close", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.result) {
        const count = data.result.closedCount ?? 0;
        if (count > 0) {
          setAutoCloseNotice(`✅ Sucesso! ${count} conversa(s) inativa(s) finalizada(s) e mensagem de despedida enviada no WhatsApp.`);
          await fetchData(tenant, true);
        } else {
          setAutoCloseNotice("ℹ️ Nenhuma conversa atingiu o tempo limite de inatividade neste momento.");
        }
      } else {
        setAutoCloseNotice("⚠️ " + (data.error || "Falha ao verificar inatividade."));
      }
      setTimeout(() => setAutoCloseNotice(""), 7000);
    } catch {
      setAutoCloseNotice("⚠️ Falha de rede ao conectar com o serviço.");
    } finally {
      setRunningAutoCloseNow(false);
    }
  };

  const handleSendSimulator = async (textToSend?: string) => {
    const prompt = (textToSend || simInput).trim();
    if (!prompt || !tenant || simLoading) return;
    setReviewedSetupSignature(null);
    setSimulatedSetupSignature(null);
    const testedSignature = savedSetup?.tenantId === tenant &&
      savedSetup.instructions === instructions && savedSetup.storeInfo === storeInfo && savedSetup.agentLabel === agentLabel && savedSetup.enabled === aiEnabled &&
      !isHoursDirtyRef.current ? setupSignature(savedSetup) : null;
    setSimInput("");
    const userMsg = {
      role: "user" as const,
      content: prompt,
      time: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    };
    const priorHistory = simMessages.map(m => ({ role: m.role, content: m.content }));
    const nextHistory = [...simMessages, userMsg];
    setSimMessages(nextHistory);
    setSimLoading(true);

    try {
      const res = await fetch("/api/crm/operator/simulator", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant,
          message: prompt,
          history: priorHistory
        })
      });
      const data = await res.json();
      const replyContent = data.answer || data.reply;
      if (res.ok && typeof replyContent === "string" && replyContent.trim()) {
        if (testedSignature) setSimulatedSetupSignature(testedSignature);
        setSimMessages(prev => [
          ...prev,
          {
            role: "assistant",
            content: replyContent,
            time: data.timestamp || new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
            latency: data.latencyMs,
            isEscalation: data.isEscalation,
            escalationReason: data.escalationReason,
            escalationCategory: data.escalationCategory
          }
        ]);
      } else {
        const errorMsg = data.message || data.error || "Não foi possível simular a resposta no momento. Confira se você preencheu o cardápio e regras da loja na aba 'Minha IA'.";
        setSimMessages(prev => [
          ...prev,
          {
            role: "assistant",
            content: typeof errorMsg === "string" ? errorMsg : "Erro ao consultar o simulador de IA.",
            time: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
          }
        ]);
      }
    } catch (err) {
      setSimMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: "Falha na comunicação com o simulador: " + (err instanceof Error ? err.message : "conexão interrompida"),
          time: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
        }
      ]);
    } finally {
      setSimLoading(false);
    }
  };

  const applyPreset = (preset: typeof INDUSTRY_PRESETS[0]) => {
    isAiDirtyRef.current = true;
    setAgentLabel(preset.agentName);
    setInstructions(preset.instructions);
    setStoreInfo(preset.storeInfo);
    setAiNotice(`Modelo "${preset.label}" aplicado! Ajuste os preços e horários conforme sua loja e clique em Salvar.`);
  };

  async function registerContact(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setContactNotice("");
    try {
      const res = await fetch("/api/crm/operator/contacts", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, name: contactName, phone: contactPhone })
      });
      const json = await res.json() as { created: boolean; error?: string };
      if (!res.ok) throw Error(json.error === "phone_invalid" ? "Telefone inválido (use DDD + número)." : "Falha ao registrar contato.");
      setContactName("");
      setContactPhone("");
      setNewContactOpen(false);
      setContactNotice("Contato registrado com sucesso!");
      await fetchData(tenant);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao salvar contato.");
    } finally {
      setLoading(false);
    }
  }

  // Resolve Urgency status
  async function resolveUrgency(conversationId: string) {
    try {
      const res = await fetch("/api/crm/operator/handoff", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, conversationId, action: "resolve_urgency" })
      });
      if (!res.ok) throw new Error("Falha ao resolver urgência.");
      setHandoffNotice("Status de urgência resolvido! O atendimento permanece com você ou pode ser devolvido para a IA quando desejar.");
      await fetchData(tenant);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Erro ao resolver urgência.");
    }
  }

  function clearPendingMedia() {
    if (pendingMedia?.previewUrl) {
      URL.revokeObjectURL(pendingMedia.previewUrl);
    }
    setPendingMedia(null);
    setUploadProgress(null);
    if (mediaFileInputRef.current) {
      mediaFileInputRef.current.value = "";
    }
  }

  function handleSelectMediaFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      pushClientToast("warning", "Arquivo muito grande", "Escolha uma imagem, áudio ou documento de até 6 MB.");
      e.target.value = "";
      return;
    }
    const mediatype: "image" | "audio" | "document" = file.type.startsWith("image/")
      ? "image"
      : file.type.startsWith("audio/")
        ? "audio"
        : "document";
    const previewUrl = URL.createObjectURL(file);
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = typeof reader.result === "string" ? reader.result : "";
      if (!base64) {
        URL.revokeObjectURL(previewUrl);
        pushClientToast("error", "Erro ao ler arquivo", "Não foi possível preparar a prévia do arquivo.");
        return;
      }
      if (pendingMedia?.previewUrl) URL.revokeObjectURL(pendingMedia.previewUrl);
      setPendingMedia({
        mediatype,
        mimetype: file.type || "application/octet-stream",
        fileName: file.name,
        sizeBytes: file.size,
        base64,
        previewUrl
      });
    };
    reader.onerror = () => {
      URL.revokeObjectURL(previewUrl);
      pushClientToast("error", "Erro ao ler arquivo", "Tente selecionar o arquivo novamente.");
    };
    reader.readAsDataURL(file);
  }

  function togglePinConversation(conversationId: string) {
    if (!tenant) return;
    setPinnedConvs(prev => {
      const next = { ...prev };
      const willPin = !next[conversationId];
      if (willPin) next[conversationId] = true;
      else delete next[conversationId];
      try {
        window.localStorage.setItem(`crm_pinned_convs_${tenant}`, JSON.stringify(next));
      } catch {}
      pushClientToast("info", willPin ? "Conversa fixada no topo" : "Conversa desafixada", willPin ? "Este contato permanecerá no topo da sua fila." : "Ordem normal restaurada.");
      return next;
    });
  }

  function markConversationAsUnread(conversationId: string) {
    if (!tenant) return;
    setManualUnreadConvs(prev => {
      const next = { ...prev, [conversationId]: true };
      try {
        window.localStorage.setItem(`crm_manual_unread_${tenant}`, JSON.stringify(next));
      } catch {}
      return next;
    });
    pushClientToast("info", "Marcada como não lida", "A conversa ficará destacada na fila até você abri-la novamente.");
  }

  function clearManualUnread(conversationId: string) {
    if (!tenant || !manualUnreadConvs[conversationId]) return;
    setManualUnreadConvs(prev => {
      if (!prev[conversationId]) return prev;
      const next = { ...prev };
      delete next[conversationId];
      try {
        window.localStorage.setItem(`crm_manual_unread_${tenant}`, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  async function handleSaveInternalNote() {
    const text = humanInput.trim();
    if (!text || !tenant || !current || savingNote) return;
    setSavingNote(true);
    try {
      const res = await fetch("/api/crm/operator/notes", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, conversationId: current.id, body: text })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || "Não foi possível salvar a nota interna.");
      setHumanInput("");
      if (json.note) {
        setData(prev => prev ? {
          ...prev,
          internalNotes: [...(prev.internalNotes ?? []), json.note as InternalNote]
        } : prev);
      }
      pushClientToast("success", "Nota interna salva", "Visível apenas para sua equipe (invisível para o cliente).");
    } catch (e) {
      pushClientToast("error", "Erro na nota interna", e instanceof Error ? e.message : "Tente novamente.");
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteInternalNote(noteId: string) {
    if (!tenant) return;
    try {
      const res = await fetch(`/api/crm/operator/notes?tenant=${encodeURIComponent(tenant)}&noteId=${encodeURIComponent(noteId)}`, {
        method: "DELETE",
        credentials: "same-origin"
      });
      if (!res.ok) throw new Error("Não foi possível excluir a nota.");
      setData(prev => prev ? {
        ...prev,
        internalNotes: (prev.internalNotes ?? []).filter(n => n.id !== noteId)
      } : prev);
      pushClientToast("success", "Nota interna removida", "A observação foi apagada.");
    } catch (e) {
      pushClientToast("error", "Erro ao excluir nota", e instanceof Error ? e.message : "Tente novamente.");
    }
  }

  // Send real human message, quoted reply, media, or private internal note
  async function handleSendHumanMessage() {
    if (composerMode === "note") {
      await handleSaveInternalNote();
      return;
    }
    const text = humanInput.trim();
    if ((!text && !pendingMedia) || !tenant || !current || sendingHumanMsg) return;
    setSendingHumanMsg(true);
    try {
      const payload: Record<string, unknown> = {
        tenantId: tenant,
        conversationId: current.id,
        message: text
      };
      if (replyingTo) {
        payload.replyTo = {
          externalId: replyingTo.externalId || "",
          body: replyingTo.body,
          direction: replyingTo.direction,
          senderLabel: replyingTo.senderLabel
        };
      }
      if (pendingMedia) {
        payload.media = {
          mediatype: pendingMedia.mediatype,
          mimetype: pendingMedia.mimetype,
          fileName: pendingMedia.fileName,
          base64: pendingMedia.base64
        };
      }

      if (pendingMedia) {
        setUploadProgress(5);
        const result = await new Promise<{ ok: boolean; json: Record<string, string> }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/crm/operator/send");
          xhr.withCredentials = true;
          xhr.setRequestHeader("Content-Type", "application/json");
          xhr.upload.onprogress = evt => {
            if (evt.lengthComputable && evt.total > 0) {
              const pct = Math.min(95, Math.round((evt.loaded / evt.total) * 100));
              setUploadProgress(pct);
            }
          };
          xhr.onload = () => {
            setUploadProgress(100);
            try {
              const parsed = JSON.parse(xhr.responseText || "{}");
              resolve({ ok: xhr.status >= 200 && xhr.status < 300, json: parsed });
            } catch {
              resolve({ ok: xhr.status >= 200 && xhr.status < 300, json: {} });
            }
          };
          xhr.onerror = () => reject(new Error("Falha de rede durante o envio da mídia."));
          xhr.send(JSON.stringify(payload));
        });
        if (!result.ok) {
          throw new Error(result.json.message || result.json.details || result.json.error || "Falha ao enviar mídia.");
        }
        clearPendingMedia();
        setHumanInput("");
        setReplyingTo(null);
        pushClientToast("success", "Mídia enviada no WhatsApp", "O arquivo foi entregue na conversa.");
      } else {
        const res = await fetch("/api/crm/operator/send", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || json.details || json.error || "Falha ao enviar mensagem.");
        setHumanInput("");
        setReplyingTo(null);
      }
      await fetchData(tenant, true);
    } catch (e) {
      pushClientToast("error", "Falha no envio", e instanceof Error ? e.message : "Erro ao enviar mensagem pelo WhatsApp.");
    } finally {
      setSendingHumanMsg(false);
      setUploadProgress(null);
    }
  }

  // Set Funnel Status
  async function handleSetFunnelStatus(conversationId: string, status: string) {
    try {
      const res = await fetch("/api/crm/operator/handoff", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, conversationId, action: "set_status", status })
      });
      if (!res.ok) throw new Error("Falha ao atualizar etapa do funil.");
      pushClientToast("success", "Etapa atualizada", "O status da conversa foi alterado com sucesso.");
      await fetchData(tenant, true);
    } catch (e) {
      pushClientToast("error", "Erro ao atualizar etapa", e instanceof Error ? e.message : "Tente novamente.");
    }
  }

  const [checkoutTargetPlan, setCheckoutTargetPlan] = useState<string | undefined>(undefined);

  function openUpgradeRequest(targetPlan = "Profissional", reason = "") {
    const normalizedId = commercialPlanId(targetPlan);
    if (!embedded) {
      setCheckoutTargetPlan(normalizedId);
      setActiveTab("plano");
      setTimeout(() => {
        document.getElementById("asaas-checkout-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
      return;
    }
    setUpgradeModal({ open: true, targetPlan: normalizedId, reason });
  }

  async function handleSubmitUpgradeRequest(targetPlanId: string, note: string) {
    try {
      const res = await fetch("/api/crm/operator/features", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, action: "request_upgrade", targetPlanId: commercialPlanId(targetPlanId), note })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, message: json.message || "Falha ao registrar solicitação." };
      return { ok: true, message: json.message };
    } catch {
      return { ok: false, message: "Erro de comunicação ao solicitar upgrade." };
    }
  }

  async function handleSaveQuickReply(shortcut: string, title: string, body: string) {
    try {
      const res = await fetch("/api/crm/operator/features", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, action: "save_quick_reply", shortcut, title, body })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json.quickReplies)) {
        setQuickReplies(json.quickReplies);
      } else {
        pushClientToast("error", "Erro ao salvar", json.message || "Não foi possível salvar a resposta rápida.");
      }
    } catch {
      pushClientToast("error", "Falha de conexão", "Não foi possível salvar a resposta rápida.");
    }
  }

  async function handleDeleteQuickReply(id: string) {
    try {
      const res = await fetch("/api/crm/operator/features", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, action: "delete_quick_reply", replyId: id })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json.quickReplies)) {
        setQuickReplies(json.quickReplies);
      } else {
        pushClientToast("error", "Erro ao remover", json.message || "Não foi possível remover a resposta rápida.");
      }
    } catch {
      pushClientToast("error", "Falha de conexão", "Não foi possível remover a resposta rápida.");
    }
  }

  function handleDeleteMessage(messageId: string) {
    setDeleteConfirmModal({
      open: true,
      type: "message",
      id: messageId,
      title: "Apagar Mensagem",
      description: "Tem certeza que deseja apagar esta mensagem do histórico de atendimento?"
    });
  }

  function handleDeleteConversation(conversationId: string) {
    setDeleteConfirmModal({
      open: true,
      type: "conversation",
      id: conversationId,
      title: "Excluir Conversa Completa",
      description: "Deseja realmente apagar esta conversa e todo o histórico de mensagens? Esta ação é definitiva e não pode ser desfeita."
    });
  }

  async function executeConfirmDelete() {
    if (!deleteConfirmModal || isDeletingChat) return;
    setIsDeletingChat(true);
    const { type, id } = deleteConfirmModal;
    try {
      const param = type === "message" ? `messageId=${encodeURIComponent(id)}` : `conversationId=${encodeURIComponent(id)}`;
      const res = await fetch(`/api/crm/operator/chat/delete?tenant=${encodeURIComponent(tenant)}&${param}`, {
        method: "DELETE",
        credentials: "same-origin"
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        if (type === "message") {
          setData(prev => prev ? {
            ...prev,
            messages: prev.messages.filter(m => m.id !== id)
          } : prev);
          pushClientToast(
            "success",
            "Mensagem apagada",
            json.whatsappSynced
              ? "A mensagem foi removida do CRM e apagada no WhatsApp."
              : "A mensagem foi removida do histórico do CRM."
          );
        } else {
          setData(prev => prev ? {
            ...prev,
            conversations: prev.conversations.filter(c => c.id !== id),
            messages: prev.messages.filter(m => m.conversation_id !== id)
          } : prev);
          if (selected === id) {
            setSelected("");
          }
          pushClientToast(
            "success",
            "Conversa excluída",
            json.whatsappSynced
              ? "Conversa apagada no CRM e sincronizada no WhatsApp (mensagens revogadas e chat arquivado)."
              : "Toda a conversa e o histórico foram apagados do CRM."
          );
        }
        setDeleteConfirmModal(null);
      } else {
        pushClientToast("error", "Erro ao excluir", json.message || "Não foi possível concluir a exclusão.");
      }
    } catch {
      pushClientToast("error", "Falha de conexão", "Erro ao conectar com o servidor para apagar.");
    } finally {
      setIsDeletingChat(false);
    }
  }

  async function handleSetConversationPriority(conversationId: string, priority: "low" | "normal" | "high" | "urgent") {
    if (!canUseFeature("conversation_priority")) {
      requestFeatureAccess("conversation_priority", "crm-professional", "Classificar prioridade de atendimento");
      return;
    }
    try {
      const res = await fetch("/api/crm/operator/features", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, action: "set_priority", conversationId, priority })
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        alert(json.message || "Falha ao alterar prioridade.");
        return;
      }
      await fetchData(tenant, true);
    } catch {
      alert("Erro ao atualizar prioridade da conversa.");
    }
  }

  async function handleSubmitSatisfactionSurvey(e: React.FormEvent) {
    e.preventDefault();
    if (!current || !tenant) return;
    if (!canUseFeature("satisfaction_survey")) {
      requestFeatureAccess("satisfaction_survey", "crm-professional", "Ativar Pesquisa de Satisfação (1 a 5 estrelas)");
      return;
    }
    setSavingSurvey(true);
    try {
      const res = await fetch("/api/crm/operator/features", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant,
          action: "submit_satisfaction",
          conversationId: current.id,
          contactId: current.contact_id,
          rating: surveyRating,
          comment: surveyComment
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json.message || "Não foi possível registrar a avaliação.");
        return;
      }
      setSurveyOpen(false);
      setSurveyComment("");
      await fetchData(tenant, true);
      void fetchReports(tenant);
    } catch {
      pushClientToast("error", "Falha de conexão", "Não foi possível registrar a avaliação.");
    } finally {
      setSavingSurvey(false);
    }
  }

  async function handleCreateCustomTag(e: React.FormEvent) {
    e.preventDefault();
    if (!newTagName.trim() || !tenant) return;
    if (!canUseFeature("commercial_tags")) {
      requestFeatureAccess("commercial_tags", "crm-professional", "Criar e gerenciar Etiquetas Comerciais");
      return;
    }
    try {
      const res = await fetch("/api/crm/operator/tags", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, action: "create", name: newTagName.trim(), color: newTagColor })
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        alert(json.message || "Erro ao criar etiqueta.");
        return;
      }
      setNewTagName("");
      setNewTagOpen(false);
      await fetchData(tenant, true);
    } catch {
      alert("Erro ao criar etiqueta comercial.");
    }
  }

  async function handleAddOperator(
    name: string,
    email: string,
    role: string,
    password?: string,
    allowedTabs?: string[] | null,
    department?: string,
    departmentLabel?: string
  ) {
    try {
      const res = await fetch("/api/crm/operator/features", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant,
          action: "add_operator",
          name,
          email,
          role,
          password,
          allowedTabs,
          department,
          departmentLabel,
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, message: json.message || "Falha ao adicionar operador." };
      if (Array.isArray(json.teamOperators)) setTeamOperators(json.teamOperators);
      void fetchReports(tenant);
      return { ok: true };
    } catch {
      return { ok: false, message: "Erro ao adicionar operador." };
    }
  }

  async function handleUpdateOperatorRole(
    operatorId: string,
    role: string,
    allowedTabs?: string[] | null,
    name?: string,
    department?: string,
    departmentLabel?: string
  ) {
    try {
      const res = await fetch("/api/crm/operator/features", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant,
          action: "update_operator",
          operatorId,
          role,
          allowedTabs,
          name,
          department,
          departmentLabel,
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, message: json.message || "Falha ao atualizar dados do atendente." };
      if (Array.isArray(json.teamOperators)) setTeamOperators(json.teamOperators);
      return { ok: true, message: "Nome, setor e permissões atualizados com sucesso!" };
    } catch {
      return { ok: false, message: "Erro de conexão ao atualizar operador." };
    }
  }

  async function handleRevokeOperator(operatorId: string) {
    if (!window.confirm("Deseja realmente revogar o acesso deste operador ao CRM da loja?")) return;
    try {
      const res = await fetch("/api/crm/operator/features", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant, action: "revoke_operator", operatorId })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json.teamOperators)) {
        setTeamOperators(json.teamOperators);
        void fetchReports(tenant);
      } else {
        pushClientToast("error", "Erro ao revogar acesso", json.message || "Não foi possível revogar o operador.");
      }
    } catch {
      pushClientToast("error", "Falha de conexão", "Erro de rede ao revogar acesso do operador.");
    }
  }

  // Set Commercial Tag on Contact
  async function handleSetCommercialTag(contactId: string, tagId: string) {
    if (!canUseFeature("commercial_tags")) {
      openUpgradeRequest("Profissional", "Utilizar Etiquetas Comerciais nas conversas");
      return;
    }
    try {
      if (!tagId) {
        const existing = data?.contactTags?.find(ct => ct.contact_id === contactId);
        if (existing) {
          const res = await fetch("/api/crm/operator/tags", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tenantId: tenant, contactId, tagId: existing.tag_id, action: "remove" })
          });
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            alert(errJson.message || "Erro ao atualizar etiqueta comercial.");
            return;
          }
        }
      } else {
        const res = await fetch("/api/crm/operator/tags", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenantId: tenant, contactId, tagId, action: "set" })
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          alert(errJson.message || "Erro ao atualizar etiqueta comercial.");
          return;
        }
      }
      await fetchData(tenant, true);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Erro ao atualizar etiqueta comercial.");
    }
  }  // Handler to dispatch inactive customers campaign
  const handleExecuteReengagement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    setReengageLoading(true);
    setReengageNotice("");
    try {
      const res = await fetch("/api/crm/operator/reengage", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant,
          days: reengageDays === "all" ? 0 : parseInt(reengageDays, 10),
          couponCode: reengageCoupon,
          messageTemplate: reengageMessage
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setReengageNotice(data.message || "Campanha disparada com sucesso!");
      } else {
        setReengageNotice("⚠️ " + (data.message || data.error || "Falha ao disparar campanha."));
      }
    } catch {
      setReengageNotice("⚠️ Erro de comunicação com o servidor.");
    } finally {
      setReengageLoading(false);
    }
  };

  // Generate AI Store Knowledge from Wizard
  const handleSelectNicheTemplate = (nicheKey: string) => {
    const templates: Record<string, { storeName?: string; productsPrices: string; hoursDelivery: string; address: string; faqs: string; humanHandoffRules: string; tone: string; name: string }> = {
      delivery: {
        name: "Delivery / Restaurante / Pizzaria",
        productsPrices: "Cardápio Principal:\n- Pizza Grande (8 fatias): R$ 49,90 (Calabresa, Muçarela, Frango c/ Catupiry, Quatro Queijos)\n- Pizza Doce: R$ 39,90 (Chocolate, Romeu e Julieta)\n- Refrigerante 2L: R$ 12,00\n- Borda recheada grátis de Terça a Quinta!",
        hoursDelivery: "Terça a Domingo das 18h às 23h30. Tempo de entrega: 35 a 50 minutos. Taxa fixa: R$ 7,00.",
        address: "Rua das Flores, 120 - Centro. Fazemos entregas em toda a cidade e retirada no balcão.",
        faqs: "P: Quais formas de pagamento?\nR: PIX, Cartão de Crédito/Débito e Dinheiro na entrega.\n\nP: Qual o tempo de entrega?\nR: De 35 a 50 minutos em média.",
        humanHandoffRules: "Se o cliente quiser cancelar um pedido já em preparo ou relatar algum problema na entrega, transfira para atendente humano.",
        tone: "amigavel"
      },
      clinica: {
        name: "Clínica / Consultório / Saúde",
        productsPrices: "Serviços e Consultas:\n- Consulta Clínica Geral: R$ 150,00\n- Avaliação Odontológica / Check-up: Gratuita na primeira visita\n- Limpeza e Profilaxia: R$ 120,00\n- Exames laboratoriais de rotina.",
        hoursDelivery: "Segunda a Sexta das 08h às 18h e Sábados das 08h às 12h. Atendimento com hora marcada.",
        address: "Av. Principal, 1500 - Sala 42. Estacionamento conveniado no local.",
        faqs: "P: Atendem convênio médico?\nR: Atendemos particular com recibo para reembolso e os principais convênios.\n\nP: Como agendar?\nR: Basta nos informar seu nome, melhor dia e período (manhã ou tarde).",
        humanHandoffRules: "Em casos de urgência médica, dor aguda ou agendamento de cirurgias, transfira para atendente humano imediatamente.",
        tone: "formal"
      },
      servicos: {
        name: "Prestação de Serviços / Assistência",
        productsPrices: "Nossos Serviços:\n- Orçamento no local: Sem taxa de deslocamento para nossa região\n- Manutenção preventiva e corretiva com garantia de 90 dias\n- Pacotes mensais para empresas e residências.",
        hoursDelivery: "Segunda a Sexta das 08h às 18h. Plantão de emergência via WhatsApp.",
        address: "Atendemos a domicílio em toda a região metropolitana.",
        faqs: "P: Vocês dão garantia?\nR: Sim, todos os nossos serviços têm garantia de 90 dias com nota fiscal.\n\nP: Como funciona o orçamento?\nR: Você pode nos enviar uma foto ou descrição do problema por aqui mesmo.",
        humanHandoffRules: "Quando o cliente solicitar proposta formal para empresa ou fechar contrato, passe para um atendente responsável.",
        tone: "amigavel"
      },
      varejo: {
        name: "Loja / Varejo / Moda & Acessórios",
        productsPrices: "Coleção Atual:\n- Peças e Acessórios a partir de R$ 39,90\n- Parcelamento em até 6x sem juros no cartão\n- 5% de desconto no PIX.",
        hoursDelivery: "Segunda a Sábado das 09h às 19h. Enviamos para todo o Brasil e entregas no mesmo dia na cidade.",
        address: "Rua do Comércio, 450 - Centro. Enviamos também pelo WhatsApp!",
        faqs: "P: Qual o prazo de troca?\nR: Você tem até 30 dias para trocar qualquer peça sem custo.\n\nP: Como comprar?\nR: Basta me dizer qual produto você gostou que te envio o link de pagamento ou chave PIX.",
        humanHandoffRules: "Se o cliente quiser falar sobre trocas ou parcerias, transfira para a equipe.",
        tone: "amigavel"
      }
    };

    const sel = templates[nicheKey];
    if (sel) {
      setWizardData({
        storeName: currentTenantObj?.name || sel.storeName || "",
        productsPrices: sel.productsPrices,
        hoursDelivery: sel.hoursDelivery,
        address: sel.address,
        faqs: sel.faqs,
        humanHandoffRules: sel.humanHandoffRules,
        tone: sel.tone
      });
      setTemplateLoadedMsg(`✨ Modelo de "${sel.name}" aplicado! Você pode editar qualquer texto livremente abaixo.`);
      setTimeout(() => setTemplateLoadedMsg(""), 6000);
    }
  };

  const handleRunMiniSimulator = async (e?: React.FormEvent, overrideQuestion?: string) => {
    if (e) e.preventDefault();
    const rawQ = typeof overrideQuestion === "string" ? overrideQuestion : miniSimQuestion;
    if (!rawQ.trim() || miniSimLoading) return;
    const q = rawQ.trim();
    setMiniSimQuestion("");
    setMiniSimLoading(true);
    setMiniSimHistory(prev => [...prev, { role: "user", text: q }]);
    try {
      const draftInstructions = instructions || "";
      const draftStoreInfo = storeInfo.trim()
        ? storeInfo.trim()
        : `Empresa: ${currentTenantObj?.name || ""}
Preços e Produtos: ${wizardData.productsPrices || ""}
Horários: ${wizardData.hoursDelivery || ""}
Endereço: ${wizardData.address || ""}
Perguntas Frequentes: ${wizardData.faqs || ""}`;
      const res = await fetch("/api/crm/operator/simulator", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant,
          message: q,
          question: q,
          context: {
            storeName: currentTenantObj?.name,
            agentLabel: agentLabel.trim() || "Assistente Virtual",
            instructions: draftInstructions,
            storeInfo: draftStoreInfo,
            history: miniSimHistory.map(m => ({ role: m.role, content: m.text }))
          }
        })
      });
      const data = await res.json();
      const replyText = data.reply || data.answer;
      if (res.ok && replyText) {
        setMiniSimHistory(prev => [...prev, { role: "assistant", text: replyText }]);
      } else {
        setMiniSimHistory(prev => [...prev, { role: "assistant", text: data.message || data.error || "Não foi possível gerar resposta no simulador." }]);
      }
    } catch {
      setMiniSimHistory(prev => [...prev, { role: "assistant", text: "Erro ao conectar com o simulador de IA." }]);
    } finally {
      setMiniSimLoading(false);
    }
  };

  function handleGenerateFromWizard() {
    const sName = wizardData.storeName.trim() || currentTenantObj?.name || "Nossa Loja";
    const toneDescription = wizardData.tone === "formal"
      ? "Mantenha uma postura formal, educada, elegante e muito profissional."
      : wizardData.tone === "direto"
      ? "Seja muito objetivo, rápido, direto ao ponto e eficiente, sem enrolação."
      : "Seja muito amigável, acolhedor, empático e prestativo, usando emojis leves com bom senso.";

    const customPrompt = `Você é o assistente virtual oficial da loja "${sName}" no WhatsApp.
${toneDescription}
Responda em mensagens curtas e objetivas (1 a 3 frases).
Nunca invente preços, promoções ou informações que não constam nas regras oficiais da loja.
${wizardData.humanHandoffRules ? `\nQuando transferir para atendimento humano:\n${wizardData.humanHandoffRules}\n` : ""}`;

    const storeInfoCompiled = `### SOBRE O NEGÓCIO
Loja: ${sName}
${wizardData.address.trim() ? `Endereço / Localização: ${wizardData.address.trim()}` : ""}

### PRODUTOS, SERVIÇOS & VALORES
${wizardData.productsPrices.trim() || "Consulte os preços e opções diretamente com nossa equipe."}

### HORÁRIOS, REGRAS DE ENTREGA & PAGAMENTO
${wizardData.hoursDelivery.trim() || "Horário de atendimento comercial padrão."}

### DÚVIDAS FREQUENTES (FAQ)
${wizardData.faqs.trim() || "Tire dúvidas rápidas diretamente por aqui."}`;

    isAiDirtyRef.current = true;
    setAgentLabel(`Assistente Virtual - ${sName}`);
    setInstructions(customPrompt);
    setStoreInfo(storeInfoCompiled);
    setWizardOpen(false);
    setAiNotice("✨ Rascunho profissional gerado pelo Assistente! Revise os campos abaixo e clique em 'Salvar Configurações da Minha IA'.");
  }

  // Toggle Human Handoff (Take over or Return to AI)
  async function toggleConversationMode(conversationId: string, targetMode: "ai" | "human") {
    if (targetMode === "ai") {
      const ok = window.confirm("Deseja realmente devolver este atendimento para a Inteligência Artificial? A IA voltará a responder automaticamente as novas mensagens deste cliente.");
      if (!ok) return;
    }
    setClaiming(true);
    setHandoffNotice("");
    try {
      let res: Response | null = null;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          res = await fetch("/api/crm/operator/handoff", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tenantId: tenant, conversationId, mode: targetMode })
          });
          if (res && res.ok) break;
        } catch (fetchErr) {
          lastErr = fetchErr;
          if (attempt === 0) await new Promise(r => setTimeout(r, 300));
        }
      }

      if (!res || !res.ok) {
        const json = res ? await res.json().catch(() => ({})) : {};
        throw Error(json.message || json.error || (lastErr instanceof Error ? lastErr.message : "Falha ao alterar modo de atendimento."));
      }

      const json = await res.json() as { claimed?: boolean; mode?: string; summary?: string; error?: string };
      setUrgentHandoffAlert(null);
      setData(prev => {
        if (!prev || !prev.conversations) return prev;
        return {
          ...prev,
          conversations: prev.conversations.map(conv => {
            if (conv.id === conversationId) {
              return {
                ...conv,
                mode: targetMode,
                status: "open",
                assigned_to: targetMode === "human" ? conv.assigned_to : null
              };
            }
            return conv;
          }),
          escalations: Object.fromEntries(Object.entries(prev.escalations || {}).filter(([id]) => id !== conversationId))
        };
      });
      if (targetMode === "human") {
        setHandoffNotice(json.summary || "Atendimento assumido pelo atendente humano! A IA pausou as respostas nesta conversa.");
      } else {
        setHandoffNotice("Conversa devolvida para a NovaesWeb IA! Ela continuará atendendo automaticamente.");
      }
      await fetchData(tenant);
    } catch (e) {
      setHandoffNotice(e instanceof Error ? e.message : "Falha na transição de atendimento.");
    } finally {
      setClaiming(false);
    }
  }

  const contacts = useMemo(() => data?.contacts ?? [], [data]);
  const conversations = useMemo(() => data?.conversations ?? [], [data]);
  const messages = data?.messages ?? [];
  const byContact = useMemo(() => new Map(contacts.map(c => [c.id, c])), [contacts]);

  // Helper to determine effective operational funnel stage
  const getEffectiveStage = useCallback((c: Conversation): "novo" | "ai" | "waiting_human" | "human" | "waiting_client" | "closed" => {
    if (c.status === "closed") return "closed";
    if (c.status === "urgent" || c.status === "waiting_human") return "waiting_human";
    if (c.status === "waiting_client") return "waiting_client";
    if (c.status === "human" || c.mode === "human") return "human";
    if (c.status === "novo") return "novo";
    return "ai";
  }, []);

  // Tag maps
  const contactTagMap = useMemo(() => {
    const map = new Map<string, string>();
    if (data?.contactTags) {
      for (const ct of data.contactTags) {
        map.set(ct.contact_id, ct.tag_id);
      }
    }
    return map;
  }, [data?.contactTags]);

  const tagMap = useMemo(() => {
    const map = new Map<string, TagItem>();
    if (data?.tags) {
      for (const t of data.tags) {
        map.set(t.id, t);
      }
    }
    return map;
  }, [data?.tags]);

  // Counts per funnel stage
  const funnelCounts = useMemo(() => {
    const counts = { all: conversations.length, novo: 0, ai: 0, waiting_human: 0, human: 0, waiting_client: 0, closed: 0 };
    for (const c of conversations) {
      const stage = getEffectiveStage(c);
      counts[stage] = (counts[stage] || 0) + 1;
    }
    return counts;
  }, [conversations, getEffectiveStage]);

  const urgentCount = funnelCounts.waiting_human;

  // Map of messages grouped by conversation, sorted newest first
  const messagesByConversation = useMemo(() => {
    const map = new Map<string, Message[]>();
    for (const m of messages) {
      let arr = map.get(m.conversation_id);
      if (!arr) {
        arr = [];
        map.set(m.conversation_id, arr);
      }
      arr.push(m);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    }
    return map;
  }, [messages]);

  // Filtered and dynamically sorted conversations (urgent first, newest message on top like WhatsApp Web)
  const filtered = useMemo(() => {
    const list = conversations.filter(c => {
      const contact = byContact.get(c.contact_id);
      const matchesSearch = (contact?.phone + " " + (contact?.display_name ?? "")).toLowerCase().includes(search.toLowerCase());

      const stage = getEffectiveStage(c);
      const matchesFunnel = funnelFilter === "all" || stage === funnelFilter;

      const contactTagId = contact ? contactTagMap.get(contact.id) : undefined;
      const matchesTag = tagFilter === "all" || contactTagId === tagFilter;

      const prio = c.priority || (stage === "waiting_human" ? "urgent" : "normal");
      const matchesPriority = priorityFilter === "all" || prio === priorityFilter;

      return matchesSearch && matchesFunnel && matchesTag && matchesPriority;
    });

    return list.sort((a, b) => {
      const aPinned = Boolean(pinnedConvs[a.id]);
      const bPinned = Boolean(pinnedConvs[b.id]);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      const aStage = getEffectiveStage(a);
      const bStage = getEffectiveStage(b);
      const aUrgent = aStage === "waiting_human" || a.status === "urgent";
      const bUrgent = bStage === "waiting_human" || b.status === "urgent";
      if (aUrgent && !bUrgent) return -1;
      if (!aUrgent && bUrgent) return 1;

      const aMsgs = messagesByConversation.get(a.id);
      const bMsgs = messagesByConversation.get(b.id);
      const aLatest = aMsgs?.[0]?.created_at ? Date.parse(aMsgs[0].created_at) : (a.last_message_at ? Date.parse(a.last_message_at) : 0);
      const bLatest = bMsgs?.[0]?.created_at ? Date.parse(bMsgs[0].created_at) : (b.last_message_at ? Date.parse(b.last_message_at) : 0);
      return bLatest - aLatest;
    });
  }, [conversations, byContact, search, funnelFilter, tagFilter, priorityFilter, contactTagMap, getEffectiveStage, messagesByConversation, pinnedConvs]);

  // List of pending human requests for the Bell Notification Dropdown
  const pendingHumanList = useMemo(() => {
    return conversations.filter(c => c.status === "urgent" || c.status === "waiting_human");
  }, [conversations]);

  const current = filtered.find(c => c.id === selected) ?? filtered[0] ?? null;
  const thread = useMemo(() => {
    if (!current) return [];
    const list = messagesByConversation.get(current.id) ?? [];
    return [...list].reverse();
  }, [current, messagesByConversation]);

  const currentNotes = useMemo(() => {
    if (!current) return [];
    return (data?.internalNotes ?? [])
      .filter(n => n.conversation_id === current.id)
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  }, [current, data?.internalNotes]);

  const timelineItems = useMemo(() => {
    const items: Array<
      | { kind: "message"; id: string; created_at: string; msg: Message }
      | { kind: "note"; id: string; created_at: string; note: InternalNote }
    > = [
      ...thread.map(msg => ({ kind: "message" as const, id: msg.id, created_at: msg.created_at, msg })),
      ...currentNotes.map(note => ({ kind: "note" as const, id: note.id, created_at: note.created_at, note }))
    ];
    items.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    return items;
  }, [thread, currentNotes]);

  const chatSearchMatches = useMemo(() => {
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q) return [] as string[];
    return timelineItems
      .filter(it => (it.kind === "message" ? it.msg.body : it.note.body).toLowerCase().includes(q))
      .map(it => it.id);
  }, [timelineItems, chatSearchQuery]);

  // Reset reply & search when changing active conversation
  useEffect(() => {
    setReplyingTo(null);
    setChatSearchOpen(false);
    setChatSearchQuery("");
    setChatSearchIdx(0);
  }, [current?.id]);

  // Jump to active in-chat search match
  useEffect(() => {
    if (!chatSearchOpen || chatSearchMatches.length === 0) return;
    const safeIdx = Math.min(chatSearchIdx, chatSearchMatches.length - 1);
    const targetId = chatSearchMatches[safeIdx];
    const el = document.getElementById(`chat-item-${targetId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [chatSearchOpen, chatSearchMatches, chatSearchIdx]);

  // Auto-scroll para a última mensagem e limpeza inteligente de mensagens não lidas
  useEffect(() => {
    if (activeTab === "atendimentos" && current && !chatSearchOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        setReadTimestamps(prev => ({ ...prev, [current.id]: Date.now() }));
      }
    }
  }, [current?.id, timelineItems.length, activeTab, chatSearchOpen]);

  // Quota percentage
  const quotaPercent = quotaData.quotaLimit > 0 ? Math.min(100, Math.round((quotaData.quotaUsed / quotaData.quotaLimit) * 100)) : 0;

  const tabFeatures: Partial<Record<Tab,string>> = {whatsapp:"ai_chat",conhecimento:"ai_chat",artigos:"ai_chat",simulador:"simulator",horarios:"business_hours_basic",atendimentos:"human_handoff",funil:"human_handoff",contatos:"human_handoff",equipe:"human_handoff",relatorios:"basic_indicators"};
  const activeFeatureState = tabFeatures[activeTab] ? featureStates[tabFeatures[activeTab]!] : undefined;
  const activeFeatureBlocked = activeTab !== "plano" && activeTab !== "financeiro" && activeTab !== "seguranca" && activeTab !== "disparos" && (isSuspended || !activeFeatureState || activeFeatureState.state !== "allowed");
  const savedForTenant = savedSetup?.tenantId === tenant ? savedSetup : null;
  const setupConnected = whatsappSlots.some(slot => slot.status === "connected" && slot.unlocked);
  const setupTested = Boolean(savedForTenant && simulatedSetupSignature === setupSignature(savedForTenant));
  const hasUnsavedSetupChanges = Boolean(savedForTenant && (
    instructions !== savedForTenant.instructions || storeInfo !== savedForTenant.storeInfo || agentLabel !== savedForTenant.agentLabel ||
    aiEnabled !== savedForTenant.enabled || setupHoursSignature(operatingHours) !== setupHoursSignature(savedForTenant.operatingHours)
  ));
  const setupSteps: SetupStep[] = [
    {id:"whatsapp",title:"Conectar WhatsApp",featureId:"ai_chat",confirmed:setupConnected,description:"Escolha um espaço liberado pelo seu plano e leia o QR Code no WhatsApp da empresa.",evidence:setupConnected?"Conexão confirmada pelo sistema.":"Nenhuma conexão liberada foi confirmada. Gere o QR Code e acompanhe o status.",action:"Abrir conexão"},
    {id:"business",title:"Informações da empresa",featureId:"ai_chat",confirmed:Boolean(savedForTenant?.knowledgeSaved),description:"Organize produtos, serviços, preços, endereço e perguntas frequentes. Use somente informações reais do seu negócio.",evidence:savedForTenant?.knowledgeSaved?"Existe uma base publicada e salva. Revise a exatidão dos dados.":"Base de conhecimento salva ainda não confirmada.",action:"Organizar informações"},
    {id:"instructions",title:"Comportamento da IA",featureId:"ai_chat",confirmed:Boolean(savedForTenant?.agentSaved),description:"Defina o tom de voz, como responder e quando encaminhar o atendimento para sua equipe.",evidence:savedForTenant?.agentSaved?"Instruções salvas no sistema. Teste como a IA interpreta as regras.":"Instruções salvas ainda não confirmadas. Um rascunho não conclui esta etapa.",action:"Editar instruções"},
    {id:"hours",title:"Horários",featureId:"business_hours_basic",confirmed:Boolean(savedForTenant?.hoursSaved),description:"Revise os dias, o expediente e a mensagem de ausência. As pausas avançadas seguem seu plano.",evidence:savedForTenant?.hoursSaved?"Configuração de horários gravada. Confira se corresponde ao expediente da empresa.":"Horários salvos ainda não confirmados. Os valores iniciais não comprovam sua configuração.",action:"Revisar horários"},
    {id:"test",title:"Testar respostas",featureId:"simulator",confirmed:setupTested,description:"Faça perguntas reais no simulador. Ele usa as informações salvas sem enviar mensagens ao WhatsApp.",evidence:setupTested?"O simulador retornou uma resposta para a configuração salva nesta sessão. Revise a qualidade da resposta.":"Teste ainda não confirmado para a configuração atual. Erros de simulação não concluem esta etapa.",action:"Abrir simulador"},
    {id:"review",title:"Revisar ativação",featureId:"ai_chat",confirmed:Boolean(savedForTenant && reviewedSetupSignature === setupSignature(savedForTenant) && !hasUnsavedSetupChanges),description:"Confira a conexão, os dados salvos, os testes e a opção de respostas automáticas. A ativação exige sua revisão.",evidence:savedForTenant && reviewedSetupSignature === setupSignature(savedForTenant) && !hasUnsavedSetupChanges ? "Você confirmou a revisão desta configuração nesta sessão. Nenhum envio real foi realizado pelo guia." : "Revisão manual necessária. Este guia não ativa o atendimento e não comprova um envio real pelo WhatsApp.",action:"Revisar configuração"}
  ];
  const canConfirmSetupReview = setupSteps.slice(0,5).every(step=>step.confirmed && featureStates[step.featureId]?.state === "allowed") && !hasUnsavedSetupChanges && !isSuspended && canUseFeature("ai_chat");
  function confirmSetupReview() {
    if (canConfirmSetupReview && savedForTenant) setReviewedSetupSignature(setupSignature(savedForTenant));
  }
  function openSetupStep(step: SetupStepId) {
    const tabs: Record<SetupStepId,Tab> = {whatsapp:"whatsapp",business:"conhecimento",instructions:"conhecimento",hours:"horarios",test:"simulador",review:"conhecimento"};
    setActiveTab(tabs[step]);
    window.setTimeout(()=>{
      const element = document.getElementById(`${setupFieldId}-${step}`);
      element?.scrollIntoView({behavior:"smooth",block:"center"});
      if (element instanceof HTMLTextAreaElement || step === "review") element?.focus({preventScroll:true});
    },80);
  }
  const Content = embedded ? "section" : "main";
  const WorkspaceHeading = embedded ? "h2" : "h1";
  const workspaceSections: Array<{ id: Tab; label: string }> = [
    { id: "atendimentos", label: "Atendimentos" },
    { id: "funil", label: "Funil de vendas" },
    { id: "disparos", label: "Disparos WhatsApp" },
    { id: "whatsapp", label: "WhatsApp" },
    { id: "conhecimento", label: "IA e conhecimento" },
    { id: "artigos", label: "Base de conhecimento" },
    { id: "simulador", label: "Simulador" },
    { id: "horarios", label: "Horários" },
    { id: "equipe", label: "Equipe" },
    { id: "relatorios", label: "Relatórios" },
    { id: "contatos", label: "Contatos" },
    { id: "plano", label: "Plano" },
    { id: "financeiro", label: "Financeiro" },
    { id: "seguranca", label: "Segurança" }
  ];

  const navigationIcons = {whatsapp:Smartphone,conhecimento:Bot,artigos:BookOpen,simulador:Play,horarios:Clock,atendimentos:Inbox,funil:TrendingUp,disparos:Send,equipe:UserPlus,relatorios:BarChart3,contatos:Users,plano:CreditCard,financeiro:FileText,seguranca:KeyRound};
  const clientLabels:Record<Tab,string> = {whatsapp:"Conectar WhatsApp",conhecimento:"Minha IA (Cérebro da Loja)",artigos:"Base de Conhecimento",simulador:"Chat de Teste (Simulador)",horarios:"Horários de Atendimento",atendimentos:"Atendimentos ao Vivo",funil:"Funil de Vendas",disparos:"Disparos no WhatsApp",equipe:"Equipe & Operadores",relatorios:"Indicadores & Relatórios",contatos:"Contatos da Loja",plano:"Meu Plano & Recursos",financeiro:"Financeiro & Faturas",seguranca:"Recuperação de Senha"};
  const navigationOrder:Tab[] = (embedded ? workspaceSections.map(section=>section.id) : ["whatsapp","conhecimento","artigos","simulador","atendimentos","horarios","funil","disparos","contatos","equipe","relatorios","plano","financeiro","seguranca"] as Tab[]).filter(canAccessTab);
  const navigationItems:WorkspaceNavItem<Tab>[] = navigationOrder.map(id=>({
    id,label:embedded ? workspaceSections.find(section=>section.id===id)!.label : clientLabels[id],
    group:["whatsapp","conhecimento","simulador","atendimentos","horarios"].includes(id)?"Atendimento e IA":["plano","financeiro","seguranca"].includes(id)?"Conta e segurança":"Gestão da empresa",
    icon:navigationIcons[id],keywords:id==="conhecimento"?"instruções comportamento treinamento informações empresa base":id==="seguranca"?"senha acesso recuperação":id==="relatorios"?"indicadores métricas desempenho":undefined,
    badge:embedded?undefined:id==="whatsapp"&&qrState==="open"?{text:"Online",tone:"success"}:id==="atendimentos"&&pendingHumanList.length>0?{text:String(pendingHumanList.length),tone:"attention"}:id==="plano"?{text:data?.plan?.isTrial?"Teste":data?.plan?.name?.replace("CRM ","")||"Plano",tone:"neutral"}:undefined
  }));
  function selectWorkspaceSection(id:Tab) {
    if (!canAccessTab(id)) return;
    if (id === "artigos" && !embedded) {
      const base = window.location.pathname.startsWith("/acesso-")
        ? window.location.pathname.split("/").slice(0, 2).join("/")
        : "/cliente";
      window.location.assign(`${base}/knowledge`);
      return;
    }
    setActiveTab(id);
    if(id === "relatorios" && tenant) void fetchReports(tenant);
    if(id === "seguranca") void fetchClientRecoverySettings();
  }

  return (
    <div className={`${styles.clientSurface} ${styles.clientLight} ${embedded ? styles.workspace : "nw-layout-shell"}`}>
      {checking || (loading && !data) ? (
        <ClientWorkspaceSkeleton embedded={embedded} />
      ) : !authenticated && embedded ? (
        <section className="op-card" role="alert" style={{padding: "24px"}}>
          {error || "Não foi possível acessar o CRM NovaesWeb. Entre novamente no painel Master."}
        </section>
      ) : !authenticated ? (
        <section className="op-card op-centered" style={{margin: "120px auto", maxWidth: "420px", textAlign: "center"}}>
          <RefreshCw size={36} className="spin" style={{margin: "0 auto 14px", color: "var(--crm-accent)"}}/>
          <h1 style={{fontSize: "20px"}}>Redirecionando para o portal de acesso...</h1>
          <p style={{fontSize: "13px", color: "var(--crm-muted)", marginTop: "8px"}}>
            Acesso unificado e seguro NovaesWeb.
          </p>
        </section>
      ) : (
        <>
          {/* O Master já fornece a navegação e a sessão globais. */}
          {!embedded && (
            <ClientSidebar
              isCollapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed(prev => !prev)}
              activeTab={activeTab}
              onSelectTab={selectWorkspaceSection}
              onSignOut={() => void signOut()}
              data={data}
              tenant={tenant}
              onChangeTenant={t => void changeTenant(t)}
              quotaData={quotaData}
              quotaPercent={quotaPercent}
              whatsappSlots={whatsappSlots}
              teamOperators={teamOperators}
              clientRecoveryVerified={clientRecoveryVerified}
              allowedTabs={effectiveAllowedTabs}
            />
          )}

          {embedded && <WorkspaceNavigation embedded items={navigationItems} active={activeTab} onSelect={selectWorkspaceSection} />}
          {/* CONTEÚDO PRINCIPAL (MAIN CONTENT) */}
          <Content className={embedded ? `${styles.content} nw-light-canvas` : "nw-main-content nw-light-canvas"}>
            {/* Topbar com Nome da Loja e Status em Tempo Real */}
            <div className={styles.workspaceTopbar} style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "20px",
              padding: "18px 24px",
              borderRadius: "16px",
              flexWrap: "wrap",
              gap: "16px",
              position: "relative"
            }}>
              <div style={{display: "flex", alignItems: "center", gap: "16px"}}>
                
                <div>
                  <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                    <WorkspaceHeading style={{fontSize: embedded ? "20px" : "24px", fontWeight: 800, margin: 0, letterSpacing: "-0.5px", color: "var(--crm-ink)"}}>
                      {currentTenantObj ? currentTenantObj.name : embedded ? "CRM NovaesWeb" : "Painel da Loja"}
                    </WorkspaceHeading>
                    <span style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "2px 8px",
                      borderRadius: "12px",
                      fontSize: "11px",
                      fontWeight: 700,
                      background: "rgba(16, 185, 129, 0.15)",
                      color: "var(--crm-success)",
                      border: "1px solid rgba(16, 185, 129, 0.3)"
                    }}>
                      <CheckCircle2 size={12} /> Loja Ativa
                    </span>
                    {!embedded && data && data.tenants.length > 1 && (
                      <select
                        aria-label="Alternar empresa ativa"
                        value={tenant}
                        onChange={e => void changeTenant(e.target.value)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: "10px",
                          fontSize: "12px",
                          fontWeight: 700,
                          background: "rgba(139, 92, 246, 0.16)",
                          color: "var(--crm-ink-2)",
                          border: "1px solid rgba(139, 92, 246, 0.38)",
                          cursor: "pointer"
                        }}
                      >
                        {data.tenants.map(t => (
                          <option key={t.id} value={t.id} style={{ background: "var(--crm-card)", color: "var(--crm-ink)" }}>
                            🏢 {t.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {data?.plan?.isTrial && (
                      <span style={{
                        padding: "2px 8px",
                        borderRadius: "12px",
                        fontSize: "11px",
                        fontWeight: 800,
                        background: "var(--grad-primary)",
                        color: "#fff",
                        boxShadow: "0 0 10px rgba(236, 72, 153, 0.35)"
                      }}>
                        🎁 TESTE GRÁTIS (7 DIAS)
                      </span>
                    )}
                  </div>
                  <p style={{color: "var(--crm-muted)", margin: "4px 0 0", fontSize: "13px", fontWeight: 500}}>
                    Atendimento inteligente com <strong style={{color: "var(--crm-ink)"}}>NovaesWeb IA</strong> · Totalmente personalizado para sua loja
                  </p>
                </div>
              </div>

              <div style={{display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", position: "relative"}}>
                {/* Botão de Som de Notificação */}
                <button
                  type="button"
                  onClick={() => {
                    if (!canUseFeature("sound_notifications")) {
                      requestFeatureAccess("sound_notifications", "crm-professional", "Ativar notificações sonoras");
                      return;
                    }
                    const next = !soundEnabled;
                    setSoundEnabled(next);
                    try { localStorage.setItem("nw_sound_enabled", String(next)); } catch {}
                    if (next) playNotificationSound();
                  }}
                  className="op-refresh"
                  title={
                    !canUseFeature("sound_notifications")
                      ? "Notificações sonoras (Recurso Profissional)"
                      : soundEnabled ? "Som de notificação ativado (clique para silenciar)" : "Som de notificação silenciado (clique para ativar)"
                  }
                  style={{
                    padding: "8px 12px",
                    background: soundEnabled ? "rgba(236,72,153,0.18)" : "var(--crm-border)",
                    borderColor: soundEnabled ? "#ec4899" : "var(--crm-border)",
                    color: soundEnabled ? "#ec4899" : "#aba8bf",
                    opacity: !canUseFeature("sound_notifications") ? 0.6 : 1,
                    borderRadius: "10px",
                    cursor: "pointer"
                  }}
                >
                  {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                </button>

                {/* Sino de Notificações com Badge e Dropdown */}
                <div style={{position: "relative"}}>
                  <button
                    type="button"
                    onClick={() => setBellOpen(v => !v)}
                    className="op-refresh"
                    style={{
                      position: "relative",
                      padding: "8px 12px",
                      background: pendingHumanList.length > 0 ? "rgba(239, 68, 68, 0.2)" : "var(--crm-border)",
                      borderColor: pendingHumanList.length > 0 ? "#ef4444" : "var(--crm-border)",
                      color: pendingHumanList.length > 0 ? "#fca5a5" : "#aba8bf",
                      borderRadius: "10px",
                      cursor: "pointer"
                    }}
                    title="Notificações de atendimento humano pendente"
                  >
                    <Bell size={16} />
                    {pendingHumanList.length > 0 && (
                      <span style={{
                        position: "absolute",
                        top: "-5px",
                        right: "-5px",
                        background: "#ef4444",
                        color: "#fff",
                        borderRadius: "10px",
                        padding: "1px 6px",
                        fontSize: "10px",
                        fontWeight: 800,
                        boxShadow: "0 0 8px rgba(239, 68, 68, 0.8)"
                      }}>
                        {pendingHumanList.length}
                      </span>
                    )}
                  </button>

                  {/* Dropdown de Notificações Inteligentes */}
                  {bellOpen && (
                    <div style={{
                      position: "absolute",
                      right: 0,
                      top: "42px",
                      width: "350px",
                      maxWidth: "calc(100vw - 24px)",
                      background: "var(--crm-card)",
                      border: "1px solid var(--crm-border)",
                      borderRadius: "14px",
                      boxShadow: "0 10px 30px rgba(0,0,0,0.6)",
                      zIndex: 100,
                      padding: "14px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px"
                    }}>
                      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--crm-border)", paddingBottom: "8px"}}>
                        <strong style={{fontSize: "13px", color: "var(--crm-ink)", display: "flex", alignItems: "center", gap: "6px"}}>
                          <Bell size={14} color="var(--crm-accent)"/> Clientes Aguardando Humano ({pendingHumanList.length})
                        </strong>
                        <button type="button" onClick={() => setBellOpen(false)} style={{background: "none", border: "none", color: "var(--crm-muted)", cursor: "pointer", fontSize: "14px"}}>✕</button>
                      </div>

                      <div style={{maxHeight: "260px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "6px"}}>
                        {pendingHumanList.length === 0 ? (
                          <div style={{padding: "16px", textAlign: "center", fontSize: "12px", color: "var(--crm-muted)"}}>
                            Nenhum cliente aguardando atendimento humano no momento.
                          </div>
                        ) : (
                          pendingHumanList.map(c => {
                            const contact = byContact.get(c.contact_id);
                            const escalation = data?.escalations?.[c.id];
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  setSelected(c.id);
                                  setActiveTab("atendimentos");
                                  setBellOpen(false);
                                }}
                                style={{
                                  textAlign: "left",
                                  padding: "10px 12px",
                                  borderRadius: "8px",
                                  background: "rgba(239, 68, 68, 0.1)",
                                  border: "1px solid rgba(239, 68, 68, 0.3)",
                                  cursor: "pointer",
                                  color: "var(--crm-ink)",
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "3px"
                                }}
                              >
                                <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                                  <strong style={{fontSize: "13px", color: "var(--crm-danger)"}}>
                                    {contact?.display_name || contact?.phone || "Cliente"}
                                  </strong>
                                  <small style={{fontSize: "10px", color: "var(--crm-muted)"}}>{dateTime(c.last_message_at)}</small>
                                </div>
                                <span style={{fontSize: "11px", color: "var(--crm-ink-2)"}}>
                                  {escalation?.reason ? `🚨 Motivo: ${escalation.reason}` : "🚨 Solicitou atendente humano"}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Badge de Status do WhatsApp com Beacon Pulsante */}
                <div
                  onClick={() => setActiveTab("whatsapp")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "7px 14px",
                    borderRadius: "20px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                    background: qrState === "open" ? "rgba(0, 219, 140, 0.15)" : "rgba(244, 63, 94, 0.15)",
                    color: qrState === "open" ? "#00db8c" : "#f43f5e",
                    border: `1px solid ${qrState === "open" ? "rgba(0, 219, 140, 0.45)" : "rgba(244, 63, 94, 0.45)"}`,
                    boxShadow: qrState === "open" ? "0 0 14px rgba(0, 219, 140, 0.25)" : "0 0 14px rgba(244, 63, 94, 0.25)",
                    transition: "all 0.2s"
                  }}
                  title="Clique para gerenciar conexões do WhatsApp"
                >
                  <span className={qrState === "open" ? "pulse-online" : "pulse-offline"} style={{
                    width: "9px",
                    height: "9px",
                    borderRadius: "50%",
                    background: qrState === "open" ? "#00db8c" : "#f43f5e",
                    display: "inline-block"
                  }}/>
                  <span>{qrState === "open" ? "WhatsApp Conectado" : "WhatsApp Desconectado"}</span>
                </div>

                <button
                  className="op-refresh"
                  onClick={() => void fetchData(tenant)}
                  disabled={loading}
                  style={{
                    padding: "8px 14px",
                    borderRadius: "10px",
                    background: "var(--crm-card-soft)",
                    borderColor: "var(--crm-border)",
                    color: "var(--crm-ink)",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  <RefreshCw size={14} className={loading ? "spin" : ""}/> Atualizar
                </button>
              </div>
            </div>

            {/* BANNER DE TRANSMISSÃO GLOBAL (MASTER -> CLIENTE) */}
            {broadcastBanner?.active && !dismissedBroadcast && (
              <div style={{
                background: broadcastBanner.type === "alert"
                  ? "linear-gradient(90deg, rgba(239, 68, 68, 0.25), rgba(185, 28, 28, 0.18))"
                  : broadcastBanner.type === "warning"
                  ? "linear-gradient(90deg, rgba(245, 158, 11, 0.25), rgba(217, 119, 6, 0.18))"
                  : broadcastBanner.type === "success"
                  ? "linear-gradient(90deg, rgba(16, 185, 129, 0.25), rgba(5, 150, 105, 0.18))"
                  : "linear-gradient(90deg, rgba(59, 130, 246, 0.25), rgba(37, 99, 235, 0.18))",
                border: `1px solid ${
                  broadcastBanner.type === "alert" ? "#ef4444" : broadcastBanner.type === "warning" ? "#f59e0b" : broadcastBanner.type === "success" ? "#10b981" : "#3b82f6"
                }`,
                padding: "12px 18px",
                borderRadius: "12px",
                marginBottom: "20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "14px",
                boxShadow: "0 4px 18px rgba(0,0,0,0.25)"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <span style={{ fontSize: "20px" }}>
                    {broadcastBanner.type === "alert" ? "🚨" : broadcastBanner.type === "warning" ? "⚠️" : broadcastBanner.type === "success" ? "🎉" : "📢"}
                  </span>
                  <div>
                    {broadcastBanner.title && (
                      <strong style={{ fontSize: "14px", color: "var(--crm-ink)", display: "block" }}>
                        {broadcastBanner.title}
                      </strong>
                    )}
                    <span style={{ fontSize: "13px", color: "var(--crm-ink-2)" }}>
                      {broadcastBanner.message}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedBroadcast(true)}
                  style={{
                    background: "var(--crm-border)",
                    border: "none",
                    color: "var(--crm-ink)",
                    borderRadius: "6px",
                    padding: "4px 8px",
                    fontSize: "11px",
                    cursor: "pointer",
                    fontWeight: 600,
                    flexShrink: 0
                  }}
                >
                  ✕ Dispensar
                </button>
              </div>
            )}

            {activeTab !== "funil" && (canAccessTab("whatsapp") || canAccessTab("conhecimento")) && (
              <SetupJourney
                steps={setupSteps}
                featureStates={featureStates}
                suspended={Boolean(isSuspended)}
                onOpen={openSetupStep}
                onUpgrade={(plan, reason) => openUpgradeRequest(plan, reason)}
                companyName={currentTenantObj?.name || (embedded ? "NovaesWeb" : "Sua Empresa")}
                hasUnsavedChanges={hasUnsavedSetupChanges}
              />
            )}

            {activeTab !== "plano" && activeFeatureBlocked && <FeatureUnavailable feature={isSuspended && activeFeatureState ? {...activeFeatureState,state:"suspended"} : activeFeatureState} onUpgrade={openUpgradeRequest}/>}
            {!embedded && isSuspended && activeTab !== "plano" && (suspensionReason === "trial_expired" || suspensionReason === "trial_quota_exhausted" || suspensionReason === "payment_overdue") && tenant && (
              <div style={{marginBottom: "24px"}}>
                <AsaasCheckoutPanel
                  tenantId={tenant}
                  highlightTrialPaywall={true}
                  onActivated={() => { void fetchData(tenant, false); }}
                />
              </div>
            )}
            <fieldset disabled={activeFeatureBlocked} style={{border:0,padding:0,margin:0,minWidth:0}}>

            {(activeTab === "plano" || (activeTab === "atendimentos" && hasConnectedWhatsapp)) && (
              <section className={styles.metrics} aria-label="Resumo da operação">
                <button type="button" className={styles.metric} onClick={()=>{ if (canAccessTab("whatsapp")) setActiveTab("whatsapp"); }}>
                  <span className={styles.metricIcon}><Smartphone size={21}/></span><span className={styles.metricLabel}>WhatsApp da empresa</span>
                  <strong>{whatsappSlots.filter(slot=>slot.status==="connected").length} de {data?.plan?.maxWhatsappConnections ?? 1} conexões</strong>
                  <span className={qrState==="open"?styles.successText:styles.mutedText}>{qrState==="open"?"Conexão confirmada":"Revisar conexão"}</span>
                  {canAccessTab("whatsapp") && <span className={styles.metricAction}>Gerenciar WhatsApp<ArrowRight size={14}/></span>}
                </button>
                {canAccessTab("plano") && (
                <button type="button" className={styles.metric} onClick={()=>setActiveTab("plano")}>
                  <span className={styles.metricIcon}><MessageSquare size={21}/></span><span className={styles.metricLabel}>Franquia de mensagens</span>
                  <strong>{quotaData.quotaUsed} / {quotaData.quotaLimit}</strong><span className={quotaPercent>90?styles.attentionText:styles.mutedText}>{quotaPercent}% utilizado</span>
                  <span className={styles.metricAction}>Ver franquia e recargas<ArrowRight size={14}/></span>
                </button>
                )}
                <button type="button" className={styles.metric} onClick={()=>setActiveTab("atendimentos")}>
                  <span className={styles.metricIcon}><Inbox size={21}/></span><span className={styles.metricLabel}>Central de atendimento</span>
                  <strong>{conversations.length} conversas</strong><span className={pendingHumanList.length?styles.attentionText:styles.mutedText}>{pendingHumanList.length?`${pendingHumanList.length} aguardando atendimento humano`:"Nenhuma solicitação humana pendente"}</span>
                  <span className={styles.metricAction}>Abrir atendimentos<ArrowRight size={14}/></span>
                </button>
                {canAccessTab("simulador") && (
                <button type="button" className={styles.metric} onClick={()=>setActiveTab("simulador")}>
                  <span className={styles.metricIcon}><Bot size={21}/></span><span className={styles.metricLabel}>Configuração da IA</span>
                  <strong>{isSuspended?"IA pausada":savedForTenant?savedForTenant.enabled?"Habilitada":"Pausada":"Não confirmada"}</strong><span className={styles.mutedText}>{isSuspended?"Conta suspensa":"Estado salvo nas configurações"}</span>
                  <span className={styles.metricAction}>Testar no simulador<ArrowRight size={14}/></span>
                </button>
                )}
              </section>
            )}

            {/* BANNER DE ALERTA ALTO: TRANSFERÊNCIA DA IA PARA ATENDIMENTO HUMANO */}
            {urgentHandoffAlert && (
              <section className="op-card" style={{
                background: "linear-gradient(135deg, rgba(220, 38, 38, 0.95), rgba(153, 27, 27, 0.95))",
                border: "2px solid #ef4444",
                padding: "18px 24px",
                marginBottom: "20px",
                boxShadow: "0 10px 40px rgba(239, 68, 68, 0.5)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "16px"
              }}>
                <div style={{display: "flex", alignItems: "center", gap: "14px"}}>
                  <Users size={32} color="#fff"/>
                  <div>
                    <h2 style={{margin: 0, color: "#fff", fontSize: "18px", fontWeight: 900}}>
                      🚨 ATENDIMENTO HUMANO SOLICITADO PELA IA!
                    </h2>
                    <p style={{margin: "4px 0 0", color: "#fef2f2", fontSize: "14px", fontWeight: 500}}>
                      {urgentHandoffAlert.reason || "Um cliente precisa de resposta humana imediata no WhatsApp."}
                    </p>
                  </div>
                </div>
                <div style={{display: "flex", gap: "10px", alignItems: "center"}}>
                  <button
                    type="button"
                    style={{
                      background: "#fff",
                      color: "#b91c1c",
                      border: "none",
                      padding: "10px 20px",
                      borderRadius: "10px",
                      fontWeight: 900,
                      cursor: "pointer",
                      fontSize: "14px",
                      boxShadow: "0 4px 15px rgba(0,0,0,0.2)"
                    }}
                    onClick={() => {
                      if (urgentHandoffAlert.conversationId) {
                        void toggleConversationMode(urgentHandoffAlert.conversationId, "human");
                      }
                      setUrgentHandoffAlert(null);
                    }}
                  >
                    ⚡ Assumir Conversa Agora
                  </button>
                  <button
                    type="button"
                    style={{
                      background: "rgba(255,255,255,0.12)",
                      color: "#ffffff",
                      border: "1px solid rgba(255,255,255,0.45)",
                      padding: "8px 14px",
                      borderRadius: "8px",
                      cursor: "pointer",
                      fontSize: "13px",
                      fontWeight: 700
                    }}
                    onClick={() => setUrgentHandoffAlert(null)}
                  >
                    Dispensar
                  </button>
                </div>
              </section>
            )}

            {/* ALERTA DE BLOQUEIO / SUSPENSÃO POR MENSALIDADE OU ADMINISTRATIVO */}
            {isSuspended && (
              <section className="op-card" style={{
                background: "var(--crm-danger-soft)",
                border: "1.5px solid var(--crm-danger-border)",
                padding: "24px",
                marginBottom: "24px",
                boxShadow: "0 4px 16px rgba(190, 18, 60, 0.08)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "16px"
              }}>
                <div style={{display: "flex", alignItems: "center", gap: "14px"}}>
                  <ShieldAlert size={36} color="var(--crm-danger)"/>
                  <div>
                    <h2 style={{margin: 0, color: "var(--crm-ink)", fontSize: "20px", fontWeight: 800}}>
                      {suspensionReason === "payment_overdue"
                        ? "Mensalidade do Plano Pendente — Respostas Automáticas em Pausa"
                        : suspensionReason === "trial_expired" || suspensionReason === "trial_quota_exhausted"
                        ? "Seus 7 Dias Grátis Encerraram — Para Continuar, Renove Seu Plano"
                        : "Acesso Administrativo Temporariamente Pausado"}
                    </h2>
                    <p style={{margin: "4px 0 0", color: "var(--crm-ink-2)", fontSize: "14px", lineHeight: 1.5}}>
                      {data?.publicSuspensionReason || data?.plan?.publicSuspensionReason || (
                        suspensionReason === "payment_overdue"
                          ? "A data de vencimento da mensalidade expirou. Regularize seu pagamento para que a IA continue respondendo no WhatsApp."
                          : "Seu teste grátis encerrou. Para a IA continuar atendendo e vendendo 24h por dia no seu WhatsApp, assine o plano Profissional (R$ 139,90/mês)."
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("plano");
                    setTimeout(() => {
                      document.getElementById("asaas-checkout-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }, 120);
                  }}
                  className="op-primary"
                  style={{padding: "12px 22px", borderRadius: "10px", fontWeight: 800, fontSize: "14px", background: "var(--grad-primary)", border: "none", boxShadow: "0 4px 15px rgba(236,72,153,0.4)"}}
                >
                  Ativar Plano Online (PIX / Cartão)
                </button>
              </section>
            )}

            {/* BANNER DE ERRO DE CONEXÃO / TENTAR NOVAMENTE */}
            {error && (
              <section
                role="alert"
                style={{
                  background: "var(--crm-danger-soft)",
                  border: "1px solid var(--crm-danger-border)",
                  borderRadius: "14px",
                  padding: "14px 20px",
                  marginBottom: "20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "12px",
                  boxShadow: "0 2px 10px rgba(190, 18, 60, 0.08)"
                }}
              >
                <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                  <CircleAlert size={20} color="var(--crm-danger)" />
                  <div>
                    <strong style={{display: "block", color: "var(--crm-ink)", fontSize: "14px"}}>
                      Aviso de Conexão com os Dados
                    </strong>
                    <span style={{color: "var(--crm-danger)", fontSize: "12px"}}>{error}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setError(""); void fetchData(tenant, false); }}
                  className="op-primary"
                  style={{padding: "8px 16px", borderRadius: "8px", fontWeight: 700, fontSize: "12px"}}
                >
                  Tentar novamente
                </button>
              </section>
            )}

            {/* LEMBRETE PARA SALVAR O LINK EXCLUSIVO ALEATÓRIO DO PAINEL */}
            {!embedded && activeTab !== "funil" && <PrivateUrlBanner />}

            {/* BANNER INFORMATIVO: TESTE GRÁTIS DE 7 DIAS (COM RÉGUA PREVENTIVA DIAS 5, 6 E 7) */}
            {data?.plan?.isTrial && !isSuspended && activeTab !== "funil" && (
              <section
                style={{
                  background: (data.plan.trialDaysLeft !== undefined && data.plan.trialDaysLeft <= 1)
                    ? "var(--crm-danger-soft)"
                    : (data.plan.trialDaysLeft !== undefined && data.plan.trialDaysLeft <= 3)
                      ? "var(--crm-warn-soft)"
                      : "var(--crm-accent-soft)",
                  border: `1px solid ${(data.plan.trialDaysLeft !== undefined && data.plan.trialDaysLeft <= 1) ? "var(--crm-danger-border)" : (data.plan.trialDaysLeft !== undefined && data.plan.trialDaysLeft <= 3) ? "var(--crm-warn-border)" : "var(--crm-accent-border)"}`,
                  borderRadius: "16px",
                  padding: "16px 20px",
                  marginBottom: "24px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "14px",
                  boxShadow: "0 2px 10px rgba(15, 23, 42, 0.05)"
                }}
              >
                <div style={{display: "flex", alignItems: "center", gap: "14px"}}>
                  <div style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "12px",
                    background: "var(--crm-card)",
                    border: "1px solid var(--crm-border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0
                  }}>
                    <Sparkles size={22} color={data.plan.trialDaysLeft !== undefined && data.plan.trialDaysLeft <= 1 ? "var(--crm-danger)" : "var(--crm-accent)"} />
                  </div>
                  <div>
                    <div style={{display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap"}}>
                      <h3 style={{margin: 0, fontSize: "16px", fontWeight: 800, color: "var(--crm-ink)"}}>
                        {data.plan.trialDaysLeft !== undefined && data.plan.trialDaysLeft <= 0
                          ? "Teste Grátis Encerrado"
                          : data.plan.trialDaysLeft === 1
                            ? "Último dia de Teste Grátis (7 dias)!"
                            : "Teste Grátis de 7 Dias Ativo"}
                      </h3>
                      <TrialCountdownBadge
                        expiresAt={data.plan.trialExpiresAt}
                        onExpired={() => { void fetchData(tenant, false); }}
                      />
                      <span style={{
                        padding: "2px 8px",
                        borderRadius: "999px",
                        fontSize: "11px",
                        fontWeight: 800,
                        background: "var(--crm-card)",
                        border: "1px solid var(--crm-accent-border)",
                        color: "var(--crm-accent)"
                      }}>
                        {quotaData.quotaUsed} / {quotaData.quotaLimit} mensagens IA
                      </span>
                    </div>
                    <p style={{margin: "4px 0 0", fontSize: "13px", color: "var(--crm-ink-2)"}}>
                      {data.plan.trialDaysLeft !== undefined && data.plan.trialDaysLeft <= 0
                        ? "Escolha um dos planos comerciais para reativar os atendimentos da IA. Seus dados estão seguros."
                        : "Aproveite todos os recursos do Profissional durante o teste. Sem fidelidade e sem cobrança automática."}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("plano")}
                  style={{
                    padding: "9px 18px",
                    borderRadius: "10px",
                    border: "none",
                    background: "var(--grad-primary)",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    boxShadow: "0 4px 14px rgba(236, 72, 153, 0.35)",
                    whiteSpace: "nowrap"
                  }}
                >
                  <CreditCard size={15} /> Assinar Profissional (R$ 139,90)
                </button>
              </section>
            )}

            {/* BANNER GLOBAL DE NOVA SOLICITAÇÃO DE ATENDIMENTO HUMANO */}
            {pendingHumanList.length > 0 && (
              <section
                style={{
                  background: "linear-gradient(135deg, rgba(185, 28, 28, 0.92), rgba(88, 12, 24, 0.95))",
                  border: "2px solid #ef4444",
                  borderRadius: "14px",
                  padding: "14px 20px",
                  marginBottom: "20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "12px",
                  boxShadow: "0 8px 25px rgba(239, 68, 68, 0.35)"
                }}
              >
                <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                  <div style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "10px",
                    background: "rgba(255, 255, 255, 0.2)",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0
                  }}>
                    <Bell size={20} color="#fff" />
                  </div>
                  <div>
                    <strong style={{color: "#ffffff", fontSize: "15px", display: "block"}}>
                      🚨 Nova solicitação de atendimento humano ({pendingHumanList.length})
                    </strong>
                    <span style={{color: "rgba(255, 255, 255, 0.92)", fontSize: "13px"}}>
                      Um cliente solicitou atendimento. Clique para abrir a conversa.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const firstPending = pendingHumanList[0];
                    if (firstPending) {
                      setSelected(firstPending.id);
                      setReadTimestamps(prev => ({ ...prev, [firstPending.id]: Date.now() }));
                    }
                    setActiveTab("atendimentos");
                    setMobileChatOpen(true);
                  }}
                  style={{
                    padding: "9px 16px",
                    borderRadius: "10px",
                    border: "1px solid rgba(255,255,255,0.4)",
                    background: "#fff",
                    color: "#991b1b",
                    fontWeight: 800,
                    fontSize: "13px",
                    cursor: "pointer"
                  }}
                >
                  Abrir Conversa Agora
                </button>
              </section>
            )}

            {/* SEÇÃO 1: CENTRAL DE ATENDIMENTO & MEUS WHATSAPPS */}
            {activeTab === "whatsapp" && (
              <div id={`${setupFieldId}-whatsapp`}>
                {/* 4. CENTRAL DE ATENDIMENTO - RESUMO COMPACTO NA TELA INICIAL */}
                <section
                  style={{
                    background: "var(--crm-card)",
                    border: "1px solid var(--crm-border)",
                    borderRadius: "16px",
                    padding: "22px 24px",
                    marginBottom: "22px",
                    boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05), 0 4px 14px rgba(15, 23, 42, 0.03)",
                    position: "relative",
                    overflow: "hidden"
                  }}
                >
                  <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px", marginBottom: "18px"}}>
                    <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                      <div style={{
                        width: "44px",
                        height: "44px",
                        borderRadius: "12px",
                        background: "var(--crm-accent-soft)",
                        border: "1px solid var(--crm-accent-border)",
                        display: "grid",
                        placeItems: "center"
                      }}>
                        <Sparkles size={20} color="var(--crm-accent)" />
                      </div>
                      <div>
                        <h2 style={{margin: 0, fontSize: "19px", fontWeight: 800, color: "var(--crm-ink)", letterSpacing: "-0.3px"}}>
                          Status Operacional da Empresa
                        </h2>
                        <p style={{margin: "2px 0 0", color: "var(--crm-muted)", fontSize: "13px"}}>
                          Acompanhe em tempo real o que está ativo e funcionando no seu atendimento
                        </p>
                      </div>
                    </div>
                    <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                      <span style={{
                        padding: "5px 12px",
                        borderRadius: "999px",
                        fontSize: "12px",
                        fontWeight: 700,
                        background: "var(--crm-accent-soft)",
                        color: "var(--crm-accent)",
                        border: "1px solid var(--crm-accent-border)"
                      }}>
                        Plano: {data?.plan?.name || (data?.plan?.isTrial ? "Teste Grátis" : "Plano não confirmado")}
                      </span>
                    </div>
                  </div>

                  {/* Bento Grid 4 Cards */}
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                    gap: "14px",
                    marginBottom: "22px"
                  }}>
                    {/* 1. WhatsApps Conectados */}
                    <div style={{
                      background: "var(--crm-card)",
                      border: "1px solid var(--crm-border)",
                      borderRadius: "14px",
                      padding: "16px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px"
                    }}>
                      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                        <span style={{fontSize: "12px", color: "var(--crm-muted)", fontWeight: 600}}>WhatsApps conectados</span>
                        <Smartphone size={16} color="var(--crm-success)" />
                      </div>
                      <div style={{fontSize: "22px", fontWeight: 800, color: "var(--crm-ink)"}}>
                        {whatsappSlots.filter(s => s.status === "connected" && s.unlocked).length || (qrState === "open" ? 1 : 0)} de {data?.plan?.maxWhatsappConnections ?? 1}
                      </div>
                      <span style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: (whatsappSlots.filter(s => s.status === "connected" && s.unlocked).length > 0 || qrState === "open") ? "var(--crm-success)" : "var(--crm-warn)",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px"
                      }}>
                        ● {(whatsappSlots.filter(s => s.status === "connected" && s.unlocked).length > 0 || qrState === "open") ? "Conexão comercial ativa" : "Nenhum número conectado"}
                      </span>
                    </div>

                    {/* 2. Equipe Cadastrada */}
                    <div style={{
                      background: "var(--crm-card)",
                      border: "1px solid var(--crm-border)",
                      borderRadius: "14px",
                      padding: "16px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px"
                    }}>
                      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                        <span style={{fontSize: "12px", color: "var(--crm-muted)", fontWeight: 600}}>Equipe cadastrada</span>
                        <Users size={16} color="var(--crm-accent)" />
                      </div>
                      <div style={{fontSize: "22px", fontWeight: 800, color: "var(--crm-ink)"}}>
                        {Math.max(1, teamOperators.filter(o => o.status === "active").length)} de {data?.plan?.maxOperators ?? 1}
                      </div>
                      <span style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: Math.max(1, teamOperators.filter(o => o.status === "active").length) >= (data?.plan?.maxOperators ?? 1) ? "var(--crm-warn)" : "var(--crm-accent)",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px"
                      }}>
                        ● {Math.max(1, teamOperators.filter(o => o.status === "active").length)} operador(es) ativo(s)
                      </span>
                    </div>

                    {/* 3. IA da NovaesWeb */}
                    <div style={{
                      background: "var(--crm-card)",
                      border: "1px solid var(--crm-border)",
                      borderRadius: "14px",
                      padding: "16px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px"
                    }}>
                      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                        <span style={{fontSize: "12px", color: "var(--crm-muted)", fontWeight: 600}}>IA da NovaesWeb</span>
                        <Bot size={16} color="var(--crm-accent)" />
                      </div>
                      <div style={{fontSize: "16px", fontWeight: 800, color: "var(--crm-ink)", lineHeight: "1.3"}}>
                        {isSuspended
                          ? "Atendimento Pausado"
                          : (whatsappSlots.filter(s => s.status === "connected" && s.unlocked).length > 0 || qrState === "open")
                            ? "Ativa e Respondendo"
                            : "Aguardando WhatsApp"}
                      </div>
                      <span style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: isSuspended ? "var(--crm-danger)" : (whatsappSlots.filter(s => s.status === "connected" && s.unlocked).length > 0 || qrState === "open") ? "var(--crm-success)" : "var(--crm-warn)",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px"
                      }}>
                        ● {isSuspended ? "Plano em pausa" : (whatsappSlots.filter(s => s.status === "connected" && s.unlocked).length > 0 || qrState === "open") ? "Assistente virtual operando" : "Conecte para ativar a IA"}
                      </span>
                    </div>

                    {/* 4. Conversas Aguardando Humano */}
                    <div style={{
                      background: pendingHumanList.length > 0 ? "var(--crm-danger-soft)" : "var(--crm-card)",
                      border: `1px solid ${pendingHumanList.length > 0 ? "var(--crm-danger-border)" : "var(--crm-border)"}`,
                      borderRadius: "14px",
                      padding: "16px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px"
                    }}>
                      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                        <span style={{fontSize: "12px", color: "var(--crm-muted)", fontWeight: 600}}>Aguardando humano</span>
                        <Inbox size={16} color={pendingHumanList.length > 0 ? "var(--crm-danger)" : "var(--crm-muted)"} />
                      </div>
                      <div style={{fontSize: "22px", fontWeight: 800, color: pendingHumanList.length > 0 ? "var(--crm-danger)" : "var(--crm-ink)"}}>
                        {pendingHumanList.length}
                      </div>
                      <span style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: pendingHumanList.length > 0 ? "var(--crm-danger)" : "var(--crm-success)",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px"
                      }}>
                        ● {pendingHumanList.length === 0 ? "Tudo em dia" : `${pendingHumanList.length} conversa(s) aguardando`}
                      </span>
                    </div>
                  </div>

                  {/* Ações Rápidas em Destaque */}
                  <div style={{
                    display: "flex",
                    gap: "12px",
                    flexWrap: "wrap",
                    paddingTop: "14px",
                    borderTop: "1px solid var(--crm-border)"
                  }}>
                    <button
                      type="button"
                      onClick={() => {
                        const el = document.getElementById("meus-whatsapps-area");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "12px 20px",
                        borderRadius: "12px",
                        background: "linear-gradient(135deg, #059669, #10b981)",
                        color: "#ffffff",
                        fontWeight: 700,
                        fontSize: "14px",
                        border: "none",
                        cursor: "pointer",
                        boxShadow: "0 2px 8px rgba(16, 185, 129, 0.25)",
                        transition: "all 0.2s"
                      }}
                    >
                      <Smartphone size={17} />
                      Gerenciar meus WhatsApps
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("equipe")}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "12px 20px",
                        borderRadius: "12px",
                        background: "var(--grad-primary)",
                        color: "#ffffff",
                        fontWeight: 700,
                        fontSize: "14px",
                        border: "none",
                        cursor: "pointer",
                        boxShadow: "0 2px 8px rgba(109, 40, 217, 0.25)",
                        transition: "all 0.2s"
                      }}
                    >
                      <Users size={17} />
                      Gerenciar minha equipe
                    </button>

                    <button
                      type="button"
                      onClick={() => setRechargeModalOpen(true)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "12px 20px",
                        borderRadius: "12px",
                        background: "#ffffff",
                        border: "1px solid #cbd5e1",
                        color: "#0f172a",
                        fontWeight: 700,
                        fontSize: "14px",
                        cursor: "pointer",
                        boxShadow: "0 1px 2px rgba(15, 23, 42, 0.06)",
                        transition: "all 0.2s"
                      }}
                    >
                      <Sparkles size={17} color="#0f172a" />
                      Comprar mais mensagens (R$ 20 = 100)
                    </button>
                  </div>
                </section>

                <div id="meus-whatsapps-area" />
                {whatsappSlots.length > 0 && (
                  <WhatsappFiveSlotsGrid
                    slots={enrichedWhatsappSlots}
                    selectedSlot={selectedWhatsappSlot}
                    maxConnections={data?.plan?.maxWhatsappConnections ?? 0}
                    onSaveSlotLabel={handleSetSlotLabel}
                    blockedState={isSuspended ? {...featureStates.ai_chat,state:"suspended"} : featureStates.ai_chat}
                    onSelectSlot={slotItem => {
                      if (!slotItem.unlocked || !canUseFeature("ai_chat")) return;
                      setSelectedWhatsappSlot(slotItem.slot);
                      setQrCode(null);
                      setQrError(false);
                      setQrNotice("");
                      setQrState(slotItem.status === "connected" ? "open" : "disconnected");
                      setConnectedPhone(slotItem.phoneNumber ?? null);
                      setConnectedProfile(slotItem.profileName ?? null);
                    }}
                    onRequestUpgrade={(targetPlan, reason) => openUpgradeRequest(targetPlan, reason)}
                  />
                )}
                <section style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "22px"}}>
                <div className="op-card" style={{display: "flex", flexDirection: "column", gap: "16px"}}>
                  <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--crm-border)", paddingBottom: "14px", flexWrap: "wrap", gap: "10px"}}>
                    <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                      <div style={{width: "44px", height: "44px", borderRadius: "12px", background: "var(--grad-primary)", display: "grid", placeItems: "center", boxShadow: "var(--glow-pink)"}}>
                        <Smartphone size={24} color="#fff"/>
                      </div>
                      <div>
                        <h2 style={{margin: 0, fontSize: "18px", color: "var(--crm-ink)"}}>
                          Conexão Oficial — Espaço #{selectedWhatsappSlot}
                        </h2>
                        <small style={{color: "var(--crm-muted)"}}>Espaço Comercial #{selectedWhatsappSlot} · Conexão Oficial</small>
                      </div>
                    </div>
                    <span style={{
                      padding: "5px 12px",
                      borderRadius: "999px",
                      fontSize: "12px",
                      fontWeight: 800,
                      background: qrState === "open" ? "rgba(0, 219, 140, 0.16)" : qrState === "connecting" ? "rgba(139, 92, 246, 0.2)" : "rgba(107, 114, 128, 0.2)",
                      color: qrState === "open" ? "#00db8c" : qrState === "connecting" ? "#c4b5fd" : "#9ca3af",
                      border: `1px solid ${qrState === "open" ? "#00db8c" : qrState === "connecting" ? "#8b5cf6" : "#4b5563"}`
                    }}>
                      {qrState === "open" ? "● Sessão Ativa" : qrState === "connecting" ? "◐ Aguardando Leitura" : "○ Desconectado"}
                    </span>
                  </div>

                  {/* Card de Número Conectado quando Ativo */}
                  {qrState === "open" && (
                    <div style={{
                      padding: "16px",
                      borderRadius: "12px",
                      background: "linear-gradient(135deg, rgba(0, 219, 140, 0.14), rgba(6, 78, 59, 0.25))",
                      border: "1px solid rgba(0, 219, 140, 0.45)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "12px"
                    }}>
                      <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                        <CheckCircle2 size={28} color="var(--crm-success)" />
                        <div>
                          <strong style={{color: "var(--crm-ink)", fontSize: "15px", display: "block"}}>
                            WhatsApp Conectado e Pronto para Uso
                          </strong>
                          <span style={{color: "#a7f3d0", fontSize: "13px"}}>
                            {connectedPhone ? `Número conectado: +${connectedPhone}` : "Conexão comercial confirmada e ativa"}
                            {connectedProfile ? ` · Perfil: ${connectedProfile}` : ""}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <p style={{color: "var(--crm-ink-2)", fontSize: "14px", lineHeight: "1.5", margin: 0}}>
                    Conecte o número de WhatsApp do estabelecimento para receber conversas ao vivo no painel e ativar o atendimento inteligente. O progresso é atualizado automaticamente em tempo real.
                  </p>

                  <div style={{display: "flex", gap: "10px", flexWrap: "wrap"}}>
                    <button
                      type="button"
                      className="op-primary"
                      disabled={qrLoading || !canUseFeature("ai_chat") || !whatsappSlots.some(s=>s.slot===selectedWhatsappSlot && s.unlocked)}
                      onClick={() => void handleConnectWhatsApp()}
                      style={{display: "inline-flex", alignItems: "center", gap: "8px", padding: "12px 20px", fontWeight: 700}}
                    >
                      <QrCode size={18}/>
                      {qrLoading
                        ? "Preparando..."
                        : qrState === "open"
                          ? "Verificar / Reconectar Sessão"
                          : qrCode && qrExpiresIn === 0
                            ? "Renovar QR Code Expirado"
                            : qrCode
                              ? "Renovar QR Code"
                              : "Gerar QR Code de Conexão"}
                    </button>

                    <button
                      type="button"
                      className="op-refresh"
                      disabled={deletingQr || !canUseFeature("ai_chat")}
                      onClick={() => void handleDeleteInstance()}
                      style={{display: "inline-flex", alignItems: "center", gap: "8px", padding: "12px 18px", background: "#2e1218", color: "#ff859a", borderColor: "#f43f5e"}}
                      title="Desconectar WhatsApp comercial"
                    >
                      <Trash2 size={16}/> {deletingQr ? "Desconectando..." : "Desconectar / Apagar Sessão"}
                    </button>
                  </div>

                  {qrNotice && (
                    <div style={{
                      padding: "12px 16px",
                      borderRadius: "10px",
                      background: qrError
                        ? "rgba(244, 63, 94, 0.18)"
                        : qrState === "open"
                          ? "rgba(0, 219, 140, 0.15)"
                          : "rgba(139, 92, 246, 0.15)",
                      border: `1px solid ${qrError ? "#f43f5e" : qrState === "open" ? "#00db8c" : "#8b5cf6"}`,
                      color: "var(--crm-ink)",
                      fontSize: "13px",
                      lineHeight: "1.5"
                    }}>
                      {qrNotice}
                    </div>
                  )}

                  {qrCode && qrState !== "open" && (
                    <div style={{textAlign: "center", padding: "20px", background: "#fff", borderRadius: "16px", margin: "6px auto", maxWidth: "280px", position: "relative"}}>
                      <img
                        src={qrCode}
                        alt="QR Code WhatsApp"
                        style={{
                          width: "100%",
                          height: "auto",
                          display: "block",
                          opacity: qrExpiresIn === 0 ? 0.25 : 1,
                          filter: qrExpiresIn === 0 ? "grayscale(1)" : "none"
                        }}
                      />
                      {qrExpiresIn === 0 ? (
                        <div style={{marginTop: "12px"}}>
                          <span style={{color: "#dc2626", fontSize: "13px", fontWeight: 800, display: "block", marginBottom: "8px"}}>
                            QR Code expirado por segurança
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleConnectWhatsApp()}
                            disabled={qrLoading}
                            style={{
                              padding: "10px 18px",
                              borderRadius: "10px",
                              background: "var(--grad-primary)",
                              color: "#fff",
                              border: "none",
                              fontWeight: 800,
                              fontSize: "13px",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              boxShadow: "0 4px 15px rgba(236,72,153,0.35)"
                            }}
                          >
                            <RefreshCw size={14} className={qrLoading ? "spin" : ""} />
                            {qrLoading ? "Gerando novo código..." : "Renovar QR Code Agora"}
                          </button>
                        </div>
                      ) : (
                        <span style={{color: "#111", fontSize: "12px", fontWeight: 700, display: "block", marginTop: "10px"}}>
                          Aponte a câmera do seu WhatsApp ({qrExpiresIn}s)
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Passo a Passo Visual de 5 Etapas Reais */}
                <div className="op-card" style={{display: "flex", flexDirection: "column", gap: "16px"}}>
                  <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--crm-border)", paddingBottom: "14px"}}>
                    <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                      <CheckCircle2 size={22} color={qrState === "open" ? "#00db8c" : "#8b5cf6"}/>
                      <h2 style={{margin: 0, fontSize: "18px", color: "var(--crm-ink)"}}>Progresso da Conexão em Tempo Real</h2>
                    </div>
                  </div>

                  {(() => {
                    // Determine authentic step statuses based strictly on real Evolution API states:
                    // "pending" (Cinza), "active" (Azul/Roxo), "done" (Verde), "error" (Vermelho)
                    type StepStatus = "pending" | "active" | "done" | "error";
                    const step1: StepStatus = qrError && !qrCode && qrState !== "open"
                      ? "error"
                      : qrLoading
                        ? "active"
                        : (qrCode || qrState === "open")
                          ? "done"
                          : "pending";

                    const step2: StepStatus = qrState === "open" || qrScanned
                      ? "done"
                      : qrCode
                        ? (qrExpiresIn === 0 ? "error" : "active")
                        : "pending";

                    const step3: StepStatus = qrState === "open"
                      ? "done"
                      : qrScanned
                        ? "active"
                        : "pending";

                    const step4: StepStatus = qrState === "open"
                      ? "done"
                      : (qrValidating || qrScanned)
                        ? "active"
                        : "pending";

                    const step5: StepStatus = qrState === "open"
                      ? "done"
                      : "pending";

                    const steps = [
                      {
                        num: 1,
                        title: "Passo 1 — WhatsApp comercial da empresa",
                        desc: "Iniciando conexão segura para receber mensagens no painel.",
                        st: step1
                      },
                      {
                        num: 2,
                        title: "Passo 2 — Ler QR Code na tela",
                        desc: qrExpiresIn === 0 && qrCode
                          ? "O código expirou por segurança. Clique no botão de renovar."
                          : "Aponte a câmera do WhatsApp no celular da sua empresa.",
                        st: step2
                      },
                      {
                        num: 3,
                        title: "Passo 3 — Conectar aparelho no WhatsApp",
                        desc: "No WhatsApp: Configurações > Aparelhos Conectados > Conectar.",
                        st: step3
                      },
                      {
                        num: 4,
                        title: "Passo 4 — Confirmando sincronização",
                        desc: "Aguardando confirmação segura do WhatsApp comercial.",
                        st: step4
                      },
                      {
                        num: 5,
                        title: "Passo 5 — Conexão oficial ativa",
                        desc: "Número comercial conectado! A IA e os atendentes já podem operar.",
                        st: step5
                      }
                    ];

                    const getColors = (st: StepStatus) => {
                      if (st === "done") return { bg: "rgba(16, 185, 129, 0.12)", border: "var(--crm-success)", badgeBg: "#10b981", badgeColor: "#ffffff", text: "var(--crm-success)", label: "Concluída" };
                      if (st === "active") return { bg: "rgba(139, 92, 246, 0.12)", border: "var(--crm-accent)", badgeBg: "#7c3aed", badgeColor: "#ffffff", text: "var(--crm-accent)", label: "Em andamento" };
                      if (st === "error") return { bg: "rgba(239, 68, 68, 0.12)", border: "var(--crm-danger)", badgeBg: "#ef4444", badgeColor: "#ffffff", text: "var(--crm-danger)", label: qrExpiresIn === 0 ? "Código Expirado" : "Erro / Tentar Novamente" };
                      return { bg: "var(--crm-card-soft)", border: "var(--crm-border)", badgeBg: "var(--crm-border)", badgeColor: "var(--crm-muted)", text: "var(--crm-muted)", label: "Não iniciada" };
                    };

                    return (
                      <div style={{display: "flex", flexDirection: "column", gap: "10px"}}>
                        {steps.map(s => {
                          const c = getColors(s.st);
                          return (
                            <div
                              key={s.num}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "12px",
                                padding: "12px 14px",
                                borderRadius: "12px",
                                background: c.bg,
                                border: `1px solid ${c.border}`,
                                transition: "all 0.25s ease"
                              }}
                            >
                              <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                                <span style={{
                                  background: c.badgeBg,
                                  color: c.badgeColor,
                                  borderRadius: "50%",
                                  minWidth: "28px",
                                  height: "28px",
                                  display: "grid",
                                  placeItems: "center",
                                  fontWeight: 800,
                                  fontSize: "12px",
                                  flexShrink: 0
                                }}>
                                  {s.st === "done" ? "✓" : s.st === "error" ? "!" : s.num}
                                </span>
                                <div>
                                  <strong style={{color: "var(--crm-ink)", fontSize: "14px", display: "block"}}>{s.title}</strong>
                                  <small style={{color: c.text, fontSize: "12px"}}>{s.desc}</small>
                                </div>
                              </div>
                              <span style={{
                                fontSize: "11px",
                                fontWeight: 700,
                                padding: "3px 8px",
                                borderRadius: "999px",
                                background: "var(--crm-card-soft)",
                                color: c.text,
                                whiteSpace: "nowrap"
                              }}>
                                {c.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </section>
                <div style={{marginTop: "24px"}}>
                  <HowAttendanceWorksPanel />
                </div>
              </div>
            )}

            {/* SEÇÃO 2: CONFIGURAR MINHA IA */}
            {activeTab === "conhecimento" && (
              <section className={`op-card ${styles.primaryPanel}`} style={{display: "flex", flexDirection: "column", gap: "22px"}}>
                <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--crm-border)", paddingBottom: "16px", flexWrap: "wrap", gap: "12px"}}>
                  <div style={{display: "flex", alignItems: "center", gap: "14px"}}>
                    <div>
                      <h2 style={{margin: 0, fontSize: "20px", color: "var(--crm-ink)"}}>Configurar Minha IA: O que ela vai falar e responder</h2>
                      <small style={{color: "var(--crm-ink-2)"}}>Você define o nome, a simpatia, os preços e todas as regras do atendimento em linguagem simples.</small>
                    </div>
                  </div>
                  <div>
                    {savingAi ? (
                      <span className="nw-save-badge saving">⏳ Salvando configurações...</span>
                    ) : isAiDirtyRef.current ? (
                      <span className="nw-save-badge unsaved">● Alterações não salvas</span>
                    ) : (
                      <span className="nw-save-badge saved">
                        ✓ {aiSavedAt ? `Salvo às ${aiSavedAt}` : "Configurações salvas"}
                      </span>
                    )}
                  </div>
                </div>

                {/* GUIA SIMPLES DE 3 PASSOS */}
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                  gap: "10px",
                  padding: "12px 14px",
                  borderRadius: "12px",
                  background: "rgba(255, 255, 255, 0.025)",
                  border: "1px solid var(--crm-border)",
                  fontSize: "12.5px",
                  color: "var(--crm-ink-2)"
                }}>
                  <div><strong style={{color: "var(--crm-accent)"}}>Passo 1:</strong> Escolha o nome da assistente e escreva preços, horários e endereço.</div>
                  <div><strong style={{color: "var(--crm-accent)"}}>Passo 2:</strong> Selecione o tom de voz e teste uma pergunta no simulador abaixo.</div>
                  <div><strong style={{color: "var(--crm-success)"}}>Passo 3:</strong> Gostou da resposta? Clique em <strong>Salvar Configurações</strong> para ativar no WhatsApp.</div>
                </div>

                <div>
                  <button
                    type="button"
                    className="op-primary"
                    onClick={() => setWizardOpen(prev => !prev)}
                    style={{display: "inline-flex", alignItems: "center", gap: "8px", padding: "10px 18px", borderRadius: "10px", fontWeight: 700, fontSize: "13px"}}
                  >
                    <Wand2 size={16}/> Configurar por Perguntas com IA (Entrevista Guiada)
                  </button>
                </div>

                {/* ENTREVISTADORA INTELIGENTE NOVAESWEB (PREENCHE BASE, TOM/PROMPT E HORÁRIOS) */}
                {wizardOpen && (
                  <OnboardingInterviewerModal
                    tenantId={tenant}
                    storeName={currentTenantObj?.name || "Sua Empresa"}
                    onClose={() => setWizardOpen(false)}
                    onApplyProfile={async (profile, autoSave) => {
                      const trimmedStoreInfo = profile.storeInfo.slice(0, KNOWLEDGE_BODY_MAX_LENGTH);
                      setAgentLabel(profile.agentLabel);
                      setInstructions(profile.instructions);
                      setStoreInfo(trimmedStoreInfo);
                      setOperatingHours(profile.operatingHours);
                      isAiDirtyRef.current = !autoSave;
                      isHoursDirtyRef.current = !autoSave;

                      if (autoSave && tenant) {
                        try {
                          const saveRes = await fetch("/api/crm/operator/ai-settings", {
                            method: "POST",
                            credentials: "same-origin",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              tenantId: tenant,
                              agentLabel: profile.agentLabel,
                              instructions: profile.instructions,
                              storeInfo: trimmedStoreInfo,
                              enabled: aiEnabled,
                              operatingHours: profile.operatingHours,
                            }),
                          });
                          if (!saveRes.ok) {
                            throw new Error(`HTTP ${saveRes.status}`);
                          }
                          await fetchAiSettings(tenant, true);
                          setAiNotice("Configurações geradas pela entrevista (Base, Comportamento e Horários) e gravadas! Teste as respostas no simulador.");
                        } catch {
                          isAiDirtyRef.current = true;
                          isHoursDirtyRef.current = true;
                          setAiNotice("Configurações preenchidas pela entrevista, mas não foi possível salvar automaticamente. Revise abaixo e clique em 'Salvar Configurações da Minha IA'.");
                        }
                      } else {
                        setAiNotice("Rascunho completo preenchido pela entrevista (Base, Comportamento e Horários)! Revise abaixo e clique em 'Salvar Configurações da Minha IA'.");
                      }
                      setWizardOpen(false);
                    }}
                  />
                )}


                <details className={styles.optionalTemplates}>
                  <summary>Começar com um modelo (opcional)</summary>
                  <p>Exemplos fictícios: revise dados e valores antes de salvar. Substitua preços, endereços e regras pelas informações reais da sua empresa.</p>
                {/* 1-CLICK TEMPLATES DE NICHO (100% EDITÁVEIS PELO LOJISTA) */}
                <div style={{
                  padding: "16px 20px",
                  borderRadius: "14px",
                  background: "linear-gradient(135deg, rgba(236, 72, 153, 0.08), rgba(139, 92, 246, 0.08))",
                  border: "1px solid rgba(236, 72, 153, 0.3)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px"
                }}>
                  <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px"}}>
                    <div>
                      <strong style={{color: "var(--crm-ink)", fontSize: "14px", display: "flex", alignItems: "center", gap: "8px"}}>
                        <Sparkles size={16} color="var(--crm-accent)" /> Modelos Prontos por Nicho (1 Clique para Preencher)
                      </strong>
                      <span style={{color: "var(--crm-ink-2)", fontSize: "12px"}}>
                        Clique em um nicho para carregar as informações iniciais. Você pode editar qualquer texto livremente abaixo!
                      </span>
                    </div>
                    {templateLoadedMsg && (
                      <span style={{fontSize: "12px", color: "var(--crm-success)", fontWeight: 700, background: "rgba(16, 185, 129, 0.2)", padding: "4px 10px", borderRadius: "8px", border: "1px solid #10b981"}}>
                        {templateLoadedMsg}
                      </span>
                    )}
                  </div>
                  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "10px"}}>
                    <button
                      type="button"
                      onClick={() => handleSelectNicheTemplate("delivery")}
                      style={{
                        padding: "10px 14px",
                        borderRadius: "10px",
                        background: "var(--crm-card)",
                        border: "1px solid var(--crm-border)",
                        color: "var(--crm-ink)",
                        fontSize: "13px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        textAlign: "left",
                        transition: "all 0.2s ease"
                      }}
                    >
                      <span>🍕</span> Delivery / Pizzaria
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectNicheTemplate("clinica")}
                      style={{
                        padding: "10px 14px",
                        borderRadius: "10px",
                        background: "var(--crm-card)",
                        border: "1px solid var(--crm-border)",
                        color: "var(--crm-ink)",
                        fontSize: "13px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        textAlign: "left",
                        transition: "all 0.2s ease"
                      }}
                    >
                      <span>🏥</span> Clínica / Saúde
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectNicheTemplate("servicos")}
                      style={{
                        padding: "10px 14px",
                        borderRadius: "10px",
                        background: "var(--crm-card)",
                        border: "1px solid var(--crm-border)",
                        color: "var(--crm-ink)",
                        fontSize: "13px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        textAlign: "left",
                        transition: "all 0.2s ease"
                      }}
                    >
                      <span>💼</span> Prestador de Serviços
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectNicheTemplate("varejo")}
                      style={{
                        padding: "10px 14px",
                        borderRadius: "10px",
                        background: "var(--crm-card)",
                        border: "1px solid var(--crm-border)",
                        color: "var(--crm-ink)",
                        fontSize: "13px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        textAlign: "left",
                        transition: "all 0.2s ease"
                      }}
                    >
                      <span>🛍️</span> Loja / Varejo / Moda
                    </button>
                  </div>
                </div>

                {/* Modelos Prontos por Nicho */}
                <div>
                  <label style={{fontSize: "13px", fontWeight: 700, color: "var(--crm-accent)", display: "block", marginBottom: "8px"}}>
                    Exemplos de preenchimento — revise todos os dados antes de salvar:
                  </label>
                  <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                    {INDUSTRY_PRESETS.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="preset-badge"
                        onClick={() => applyPreset(p)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                </details>

                {aiNotice && (
                  <div style={{padding: "14px 18px", borderRadius: "12px", background: "var(--crm-success-soft)", border: "1px solid var(--crm-success-border)", color: "var(--crm-success)", display: "flex", alignItems: "center", gap: "10px"}}>
                    <CheckCircle2 size={20} color="var(--crm-success)" style={{flexShrink: 0}}/>
                    <span style={{fontSize: "14px"}} role="status">{aiNotice}</span>
                  </div>
                )}

                <form className={styles.aiConfigurationForm} onSubmit={handleSaveAiSettings} style={{display: "flex", flexDirection: "column", gap: "18px"}}>
                  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px"}}>
                    <div>
                      <label style={{fontSize: "13px", color: "var(--crm-ink-2)", display: "block", marginBottom: "6px", fontWeight: 600}}>
                        Nome da sua Assistente Virtual
                      </label>
                      <input
                        style={{width: "100%", padding: "12px 14px", borderRadius: "10px", border: "1px solid var(--crm-border)", background: "var(--crm-card)", color: "var(--crm-ink)", fontSize: "14px"}}
                        value={agentLabel}
                        onChange={e => { isAiDirtyRef.current = true; setAgentLabel(e.target.value); }}
                        placeholder="Ex.: Alex - Consultor de Atendimento"
                      />
                    </div>

                    <div style={{display: "flex", alignItems: "center", gap: "12px", marginTop: "24px"}}>
                      <label style={{display: "flex", alignItems: "center", gap: "10px", cursor: "pointer", fontSize: "14px", color: "var(--crm-ink)", background: "rgba(236, 72, 153, 0.1)", border: "1px solid rgba(236, 72, 153, 0.3)", padding: "10px 16px", borderRadius: "10px"}}>
                        <input
                          type="checkbox"
                          checked={aiEnabled}
                          onChange={e => { isAiDirtyRef.current = true; setAiEnabled(e.target.checked); }}
                          style={{width: "20px", height: "20px", accentColor: "#ec4899"}}
                        />
                        <strong>Permitir respostas automáticas da IA (salvar para aplicar)</strong>
                      </label>
                    </div>
                  </div>

                  <div className={styles.configurationField}>
                    <label style={{fontSize: "13px", color: "var(--crm-ink-2)", display: "block", marginBottom: "6px", fontWeight: 600}}>
                      2. Informações da empresa · base de conhecimento
                    </label>
                    <textarea
                      style={{width: "100%", padding: "14px", borderRadius: "10px", border: "1px solid var(--crm-border)", background: "var(--crm-card)", color: "var(--crm-ink)", minHeight: "220px", fontSize: "14px", lineHeight: "1.6", fontFamily: "monospace"}}
                      id={`${setupFieldId}-business`}
                      aria-label="Informações da empresa e base de conhecimento"
                      aria-describedby={`${setupFieldId}-business-count`}
                      maxLength={KNOWLEDGE_BODY_MAX_LENGTH}
                      value={storeInfo}
                      onChange={e => { isAiDirtyRef.current = true; setStoreInfo(e.target.value); }}
                      placeholder="Ex.: 
🍕 CARDÁPIO:
- Pizza Calabresa: R$ 49,90
- Pizza 4 Queijos: R$ 54,90
- Pizza Frango com Catupiry: R$ 52,90
- Refrigerante 2L: R$ 12,00

🕒 HORÁRIO DE ATENDIMENTO:
- Terça a Domingo, das 18h às 23h30

🛵 ENTREGA E PAGAMENTO:
- Taxa de entrega no Centro: R$ 5,00
- Formas de pagamento: Pix (chave: pix@bellapizza.com), Cartão de Crédito e Débito."
                    />
                    <p id={`${setupFieldId}-business-count`} className={styles.characterCount}>{storeInfo.length.toLocaleString("pt-BR")} / {KNOWLEDGE_BODY_MAX_LENGTH.toLocaleString("pt-BR")} caracteres · {Math.max(0,KNOWLEDGE_BODY_MAX_LENGTH-storeInfo.length).toLocaleString("pt-BR")} restantes</p>
                    {storeInfo.length > KNOWLEDGE_BODY_MAX_LENGTH && <p role="alert" className={styles.fieldWarning}>O texto existente foi preservado. Reduza a base para até {KNOWLEDGE_BODY_MAX_LENGTH.toLocaleString("pt-BR")} caracteres antes de salvar.</p>}
                  </div>

                  <div className={styles.configurationField}>
                    <label style={{fontSize: "13px", color: "var(--crm-ink-2)", display: "block", marginBottom: "6px", fontWeight: 600}}>
                      3. Comportamento da IA · tom de voz e regras
                    </label>
                    <div style={{display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "8px"}}>
                      {[
                        {
                          label: "🤝 Amigável e Consultivo",
                          text: "Atenda com simpatia, clareza e acolhimento. Use mensagens curtas, tire dúvidas sobre preços e serviços com base nas informações da empresa e convide o cliente a agendar ou fechar pedido."
                        },
                        {
                          label: "⚡ Direto e Objetivo",
                          text: "Seja ágil, educado e objetivo. Responda direto ao ponto sem textos longos, apresente valores reais cadastrados e passe para um atendente humano se o cliente pedir."
                        },
                        {
                          label: "🏥 Formal e Acolhedor",
                          text: "Mantenha postura profissional, respeitosa e acolhedora. Evite gírias, confirme os dados necessários com calma e encaminhe casos urgentes imediatamente para atendimento humano."
                        }
                      ].map(preset => (
                        <button
                          key={preset.label}
                          type="button"
                          className="nw-chip-btn"
                          style={{fontSize: "12px", padding: "5px 11px"}}
                          onClick={() => {
                            isAiDirtyRef.current = true;
                            setInstructions(preset.text);
                            pushClientToast("info", "Tom de voz aplicado", `Estilo "${preset.label}" preenchido. Teste abaixo e clique em Salvar.`);
                          }}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <textarea
                      style={{width: "100%", padding: "12px 14px", borderRadius: "10px", border: "1px solid var(--crm-border)", background: "var(--crm-card)", color: "var(--crm-ink)", minHeight: "95px", fontSize: "14px", lineHeight: "1.5"}}
                      id={`${setupFieldId}-instructions`}
                      aria-label="Instruções de comportamento da IA"
                      aria-describedby={`${setupFieldId}-instructions-count`}
                      value={instructions}
                      onChange={e => { isAiDirtyRef.current = true; setInstructions(e.target.value); }}
                      placeholder="Ex.: Você é o especialista de atendimento no WhatsApp. Responda com profissionalismo e simpatia, tire dúvidas sobre serviços e conduza ao agendamento ou fechamento. Seja rápido e claro."
                    />
                    <p id={`${setupFieldId}-instructions-count`} className={styles.characterCount}>{instructions.length.toLocaleString("pt-BR")} caracteres nas instruções</p>
                  </div>

                  <div style={{display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap"}}>
                    <button
                      type="submit"
                      className="op-primary"
                      disabled={savingAi || !canUseFeature("ai_chat")}
                      style={{display: "inline-flex", alignItems: "center", gap: "10px", padding: "14px 28px", fontWeight: 700, fontSize: "15px", borderRadius: "12px"}}
                    >
                      <Save size={18}/> {savingAi ? "Salvando e atualizando IA..." : "Salvar Configurações da Minha IA"}
                    </button>
                    {isAiDirtyRef.current && !savingAi && (
                      <span style={{fontSize: "12.5px", color: "var(--crm-warn)", fontWeight: 600}}>
                        Você tem alterações ainda não salvas. Teste no simulador abaixo ou clique em Salvar.
                      </span>
                    )}
                  </div>
                </form>

                {/* MINI SIMULADOR LADO A LADO NA ABA DE CONFIGURAÇÃO */}
                <div style={{
                  marginTop: "8px",
                  padding: "20px",
                  borderRadius: "16px",
                  background: "linear-gradient(135deg, rgba(24, 18, 42, 0.95), rgba(15, 12, 28, 0.95))",
                  border: "1px solid rgba(236, 72, 153, 0.35)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px"
                }}>
                  <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px"}}>
                    <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                      <div style={{width: "36px", height: "36px", borderRadius: "10px", background: "var(--grad-primary)", display: "grid", placeItems: "center"}}>
                        <Play size={18} color="#fff" />
                      </div>
                      <div>
                        <strong style={{color: "var(--crm-ink)", fontSize: "15px", display: "block"}}>
                          Prévia das Alterações · Testar Minha IA Antes de Ativar
                        </strong>
                        <small style={{color: "var(--crm-muted)"}}>Testa instantaneamente o texto que você editou acima, sem enviar mensagens reais no WhatsApp.</small>
                      </div>
                    </div>
                    <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                      {isAiDirtyRef.current && (
                        <span className="nw-save-badge unsaved">Prévia do rascunho atual</span>
                      )}
                      {miniSimHistory.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setMiniSimHistory([])}
                          style={{background: "transparent", border: "none", color: "#a59cb8", fontSize: "12px", cursor: "pointer", textDecoration: "underline"}}
                        >
                          Limpar conversa
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Perguntas rápidas de prévia */}
                  <div style={{display: "flex", flexWrap: "wrap", gap: "8px"}}>
                    {[
                      "Olá! Quais são os serviços e valores?",
                      "Qual o horário de funcionamento?",
                      "Quero falar com um atendente humano"
                    ].map(sampleQ => (
                      <button
                        key={sampleQ}
                        type="button"
                        disabled={miniSimLoading}
                        className="nw-chip-btn"
                        style={{fontSize: "12px", padding: "5px 11px"}}
                        onClick={() => void handleRunMiniSimulator(undefined, sampleQ)}
                      >
                        💬 {sampleQ}
                      </button>
                    ))}
                  </div>

                  {/* Chat bubbles */}
                  <div style={{
                    minHeight: "140px",
                    maxHeight: "260px",
                    overflowY: "auto",
                    background: "#110e1e",
                    borderRadius: "12px",
                    padding: "14px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                    border: "1px solid var(--crm-border)"
                  }}>
                    {miniSimHistory.length === 0 ? (
                      <div style={{textAlign: "center", color: "#857f9d", fontSize: "13px", padding: "30px 0"}}>
                        💬 Digite uma pergunta abaixo (ex.: <em>&quot;Quais serviços vocês oferecem?&quot;</em> ou <em>&quot;Qual o horário de atendimento?&quot;</em>) para testar sua assistente virtual.
                      </div>
                    ) : (
                      miniSimHistory.map((msg, idx) => (
                        <div
                          key={idx}
                          style={{
                            alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
                            maxWidth: "80%",
                            padding: "10px 14px",
                            borderRadius: "14px",
                            background: msg.role === "user" ? "var(--grad-primary)" : "#1e1834",
                            color: "#fff",
                            fontSize: "13px",
                            lineHeight: 1.4,
                            border: msg.role === "assistant" ? "1px solid rgba(255, 255, 255, 0.1)" : "none"
                          }}
                        >
                          <small style={{display: "block", fontSize: "10px", color: msg.role === "user" ? "#fbcfe8" : "#a78bfa", marginBottom: "2px", fontWeight: 700}}>
                            {msg.role === "user" ? "Você (Cliente)" : (agentLabel || "Assistente IA")}
                          </small>
                          {msg.text}
                        </div>
                      ))
                    )}
                    {miniSimLoading && (
                      <div style={{alignSelf: "flex-start", padding: "8px 12px", borderRadius: "10px", background: "#1e1834", color: "var(--crm-accent)", fontSize: "12px"}}>
                        ⚡ Pensando na resposta...
                      </div>
                    )}
                  </div>

                  {/* Input form */}
                  <form onSubmit={handleRunMiniSimulator} style={{display: "flex", gap: "10px"}}>
                    <input
                      type="text"
                      value={miniSimQuestion}
                      onChange={e => setMiniSimQuestion(e.target.value)}
                      placeholder="Faça uma pergunta de teste para a IA..."
                      disabled={miniSimLoading}
                      style={{
                        flex: 1,
                        padding: "10px 14px",
                        borderRadius: "10px",
                        background: "#121020",
                        border: "1px solid var(--crm-border)",
                        color: "var(--crm-ink)",
                        fontSize: "13px"
                      }}
                    />
                    <button
                      type="submit"
                      disabled={miniSimLoading || !miniSimQuestion.trim()}
                      className="op-primary"
                      style={{padding: "10px 18px", borderRadius: "10px", fontWeight: 700, fontSize: "13px"}}
                    >
                      {miniSimLoading ? "Enviando..." : "Testar"}
                    </button>
                  </form>
                </div>
                <section id={`${setupFieldId}-review`} className={styles.activationReview} aria-labelledby={`${setupFieldId}-review-title`} tabIndex={-1}>
                  <div><p className={styles.sectionEyebrow}>REVISÃO FINAL</p><h3 id={`${setupFieldId}-review-title`}>Confira antes de ativar o atendimento</h3><p>Salvar configurações não comprova que mensagens estão sendo enviadas. Revise as informações e teste o comportamento antes de alterar a ativação.</p></div>
                  <dl><div><dt>WhatsApp</dt><dd>{setupConnected ? "Conexão confirmada" : "Revisar conexão"}</dd></div><div><dt>Configurações</dt><dd>{savedForTenant?.agentSaved && savedForTenant?.knowledgeSaved ? "Dados salvos" : "Revisar dados salvos"}</dd></div><div><dt>Simulador</dt><dd>{setupTested ? "Resposta recebida nesta sessão" : "Revisar e testar"}</dd></div><div><dt>Ativação salva da IA</dt><dd>{savedForTenant ? savedForTenant.enabled ? "Ligada nas configurações" : "Desligada nas configurações" : "Não confirmada"}</dd></div></dl>
                  <div className={styles.reviewAction}><button type="button" onClick={confirmSetupReview} disabled={!canConfirmSetupReview} className="op-primary">{setupSteps[5].confirmed ? "Revisão confirmada nesta sessão" : "Conferi as configurações"}</button><p>{canConfirmSetupReview ? "Confirmação manual nesta sessão. Não ativa a IA e não envia mensagens pelo WhatsApp." : "Conclua as etapas 1 a 5 com os dados salvos e teste novamente para confirmar esta revisão."}</p></div>
                </section>

              </section>
            )}

            {/* SEÇÃO NOVO: CHAT DE TESTE (SIMULADOR) */}
            {activeTab === "simulador" && (
              <section id={`${setupFieldId}-test`} className={`op-card ${styles.primaryPanel}`} style={{display: "flex", flexDirection: "column", gap: "18px", minHeight: "600px"}}>
                <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--crm-border)", paddingBottom: "14px", flexWrap: "wrap", gap: "10px"}}>
                  <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                    <div style={{width: "44px", height: "44px", borderRadius: "12px", background: "var(--grad-primary)", display: "grid", placeItems: "center", boxShadow: "var(--glow-pink)"}}>
                      <Play size={22} color="white"/>
                    </div>
                    <div>
                      <h2 style={{margin: 0, fontSize: "19px", color: "var(--crm-ink)"}}>Chat de Teste · Simulador da NovaesWeb IA</h2>
                      <small style={{color: "var(--crm-ink-2)"}}>Simule em tempo real como a IA da sua loja conversa com os clientes sem gastar WhatsApp.</small>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="op-refresh"
                    onClick={() => setSimMessages([{
                      role: "assistant",
                      content: "Chat de teste reiniciado. O que você gostaria de perguntar?",
                      time: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
                    }])}
                    style={{fontSize: "12px", padding: "6px 12px"}}
                  >
                    <Trash size={14}/> Limpar Conversa
                  </button>
                </div>

                {/* Perguntas Rápidas */}
                <div>
                  <span style={{fontSize: "12px", color: "var(--crm-muted)", display: "block", marginBottom: "6px", fontWeight: 600}}>
                    Clique para testar perguntas comuns de clientes:
                  </span>
                  <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                    <button
                      type="button"
                      className="preset-badge"
                      onClick={() => void handleSendSimulator("Quais são os serviços e soluções que vocês oferecem?")}
                    >
                      💼 Quais serviços vocês oferecem?
                    </button>
                    <button
                      type="button"
                      className="preset-badge"
                      onClick={() => void handleSendSimulator("Qual é o horário de atendimento de vocês hoje?")}
                    >
                      🕒 Qual o horário de atendimento?
                    </button>
                    <button
                      type="button"
                      className="preset-badge"
                      onClick={() => void handleSendSimulator("Quais as formas de pagamento aceitas e aceitam Pix?")}
                    >
                      💳 Formas de pagamento / Pix?
                    </button>
                    <button
                      type="button"
                      className="preset-badge"
                      onClick={() => void handleSendSimulator("Quero falar com um atendente humano agora")}
                    >
                      👤 Quero falar com um humano
                    </button>
                    <button
                      type="button"
                      className="preset-badge"
                      style={{borderColor: "rgba(239, 68, 68, 0.5)", color: "var(--crm-danger)"}}
                      onClick={() => void handleSendSimulator("Preciso de suporte com meu atendimento, podem me ajudar?")}
                    >
                      🚨 Solicitar Suporte Urgente
                    </button>
                  </div>
                </div>

                {/* Balões de Conversa do Simulador */}
                <div style={{
                  flex: 1,
                  minHeight: "340px",
                  maxHeight: "440px",
                  overflowY: "auto",
                  padding: "16px",
                  background: "var(--crm-card-soft)",
                  borderRadius: "14px",
                  border: "1px solid var(--crm-border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px"
                }}>
                  {simMessages.map((m, idx) => (
                    <div
                      key={idx}
                      style={{
                        maxWidth: "75%",
                        alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                        padding: "12px 16px",
                        borderRadius: "14px",
                        background: m.role === "user" ? "var(--grad-primary)" : m.isEscalation ? "var(--crm-danger-soft)" : "var(--crm-card)",
                        border: "1px solid",
                        borderColor: m.role === "user" ? "var(--crm-accent)" : m.isEscalation ? "var(--crm-danger-border)" : "var(--crm-border)",
                        color: m.role === "user" ? "#ffffff" : "var(--crm-ink)",
                        boxShadow: "0 1px 3px rgba(15, 23, 42, 0.06)"
                      }}
                    >
                      {m.isEscalation && (
                        <div style={{
                          background: "var(--crm-danger-soft)",
                          border: "1px solid var(--crm-danger-border)",
                          borderRadius: "8px",
                          padding: "6px 10px",
                          marginBottom: "8px",
                          fontSize: "11px",
                          color: "var(--crm-danger)",
                          fontWeight: 700,
                          display: "flex",
                          alignItems: "center",
                          gap: "6px"
                        }}>
                          <ShieldAlert size={14} color="var(--crm-danger)" />
                          <span>🚨 INSATISFAÇÃO DETECTADA: {m.escalationReason || "Urgente"} → Transferido para Humano</span>
                        </div>
                      )}
                      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px", gap: "10px"}}>
                        <strong style={{fontSize: "11px", color: m.role === "user" ? "#fef08a" : m.isEscalation ? "var(--crm-danger)" : "var(--crm-accent)"}}>
                          {m.role === "user" ? "Você (Cliente)" : m.isEscalation ? "🚨 Resposta de Acolhimento & Transição" : "🤖 NovaesWeb IA"}
                        </strong>
                        {m.latency && (
                          <span style={{fontSize: "10px", background: "var(--crm-card-soft)", border: "1px solid var(--crm-border)", padding: "1px 6px", borderRadius: "6px", color: "var(--crm-accent)"}}>
                            ⚡ {m.latency}ms
                          </span>
                        )}
                      </div>
                      <p style={{margin: 0, fontSize: "14px", lineHeight: "1.5", whiteSpace: "pre-wrap", color: m.role === "user" ? "#ffffff" : "var(--crm-ink)"}}>{m.content}</p>
                      <small style={{display: "block", fontSize: "10px", color: m.role === "user" ? "rgba(255,255,255,0.78)" : "var(--crm-muted)", textAlign: "right", marginTop: "4px"}}>
                        {m.time}
                      </small>
                    </div>
                  ))}
                  {simLoading && (
                    <div style={{alignSelf: "flex-start", padding: "10px 14px", borderRadius: "12px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-accent)", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px"}}>
                      <RefreshCw size={14} className="spin"/>
                      <span>NovaesWeb IA digitando...</span>
                    </div>
                  )}
                </div>

                {/* Input de Envio do Simulador */}
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    void handleSendSimulator();
                  }}
                  style={{display: "flex", gap: "10px"}}
                >
                  <input
                    type="text"
                    placeholder="Digite uma mensagem como se você fosse seu cliente no WhatsApp..."
                    value={simInput}
                    onChange={e => setSimInput(e.target.value)}
                    disabled={simLoading}
                    style={{
                      flex: 1,
                      padding: "14px 16px",
                      borderRadius: "12px",
                      background: "var(--crm-card)",
                      border: "1px solid #3d345c",
                      color: "var(--crm-ink)",
                      fontSize: "14px"
                    }}
                  />
                  <button
                    type="submit"
                    className="op-primary"
                    disabled={simLoading || !simInput.trim()}
                    style={{display: "inline-flex", alignItems: "center", gap: "8px", padding: "14px 22px", borderRadius: "12px", fontWeight: 700}}
                  >
                    <Send size={16}/> Enviar
                  </button>
                </form>
              </section>
            )}

            {/* SEÇÃO NOVO: HORÁRIOS DE ATENDIMENTO */}
            {activeTab === "horarios" && (
              <section id={`${setupFieldId}-hours`} className={`op-card ${styles.primaryPanel}`} style={{display: "flex", flexDirection: "column", gap: "20px"}}>
                <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--crm-border)", paddingBottom: "14px", flexWrap: "wrap", gap: "12px"}}>
                  <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                    <div style={{width: "44px", height: "44px", borderRadius: "12px", background: "var(--grad-primary)", display: "grid", placeItems: "center", boxShadow: "var(--glow-pink)"}}>
                      <Clock size={22} color="white"/>
                    </div>
                    <div>
                      <h2 style={{margin: 0, fontSize: "19px", color: "var(--crm-ink)"}}>Horários de Atendimento da IA</h2>
                      <small style={{color: "var(--crm-ink-2)"}}>Configure livremente os dias, horários de início e término, intervalos e mensagem de ausência.</small>
                    </div>
                  </div>
                  <span style={{
                    padding: "6px 14px",
                    borderRadius: "999px",
                    fontSize: "12px",
                    fontWeight: 800,
                    background: operatingHours.enabled ? "rgba(0, 219, 140, 0.16)" : "rgba(59, 130, 246, 0.16)",
                    color: operatingHours.enabled ? "#00db8c" : "#93c5fd",
                    border: `1px solid ${operatingHours.enabled ? "#00db8c" : "#3b82f6"}`
                  }}>
                    {operatingHours.enabled ? "🕒 Controle de Horário Ativo" : "🌐 IA Atendendo 24h (Sem Restrição de Horário)"}
                  </span>
                </div>

                {hoursNotice && (
                  <div style={{padding: "14px 18px", borderRadius: "12px", background: "var(--crm-success-soft)", border: "1px solid var(--crm-success-border)", color: "var(--crm-success)", display: "flex", alignItems: "center", gap: "10px"}}>
                    <CheckCircle2 size={20} color="var(--crm-success)" style={{flexShrink: 0}}/>
                    <span style={{fontSize: "14px", fontWeight: 600}}>{hoursNotice}</span>
                  </div>
                )}

                {hoursError && (
                  <div style={{padding: "14px 18px", borderRadius: "12px", background: "rgba(88, 16, 28, 0.85)", border: "1px solid #f43f5e", color: "var(--crm-danger)", display: "flex", alignItems: "center", gap: "10px"}}>
                    <CircleAlert size={20} color="#f43f5e" style={{flexShrink: 0}}/>
                    <span style={{fontSize: "14px", fontWeight: 600}}>{hoursError}</span>
                  </div>
                )}

                <form onSubmit={handleSaveOperatingHours} style={{display: "flex", flexDirection: "column", gap: "20px"}}>
                  {/* Switch Ativar/Desativar + Fuso Horário */}
                  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px"}}>
                    <div style={{display: "flex", alignItems: "center", gap: "12px", background: operatingHours.enabled ? "rgba(236, 72, 153, 0.12)" : "rgba(255,255,255,0.03)", padding: "14px 18px", borderRadius: "12px", border: `1px solid ${operatingHours.enabled ? "#ec4899" : "#3a3250"}`}}>
                      <input
                        type="checkbox"
                        id="opt-hours-toggle"
                        checked={operatingHours.enabled}
                        onChange={e => {
                          isHoursDirtyRef.current = true;
                          setOperatingHours(prev => ({ ...prev, enabled: e.target.checked }));
                        }}
                        style={{width: "20px", height: "20px", accentColor: "#ec4899", cursor: "pointer"}}
                      />
                      <label htmlFor="opt-hours-toggle" style={{cursor: "pointer", fontSize: "14px", color: "var(--crm-ink)", fontWeight: 700, lineHeight: "1.4"}}>
                        Ativar controle de horário da IA
                        <small style={{display: "block", fontSize: "12px", color: "var(--crm-muted)", fontWeight: 400, marginTop: "2px"}}>
                          Quando desligado, a IA atende a qualquer hora (desde que ativa). Quando ligado, respeita os dias e horários abaixo.
                        </small>
                      </label>
                    </div>

                    <div style={{background: "var(--crm-card-soft)", padding: "14px 18px", borderRadius: "12px", border: "1px solid #3a3250"}}>
                      <label style={{fontSize: "13px", color: "var(--crm-ink-2)", fontWeight: 700, display: "block", marginBottom: "6px"}}>
                        Fuso Horário do Estabelecimento:
                      </label>
                      <select
                        value={operatingHours.timezone || "America/Sao_Paulo"}
                        onChange={e => {
                          isHoursDirtyRef.current = true;
                          setOperatingHours(prev => ({ ...prev, timezone: e.target.value }));
                        }}
                        style={{width: "100%", padding: "10px 12px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid #3d345c", color: "var(--crm-ink)", fontSize: "13px"}}
                      >
                        <option value="America/Sao_Paulo">Horário de Brasília (America/Sao_Paulo - GMT-3)</option>
                        <option value="America/Manaus">Horário do Amazonas (America/Manaus - GMT-4)</option>
                        <option value="America/Cuiaba">Horário de Mato Grosso (America/Cuiaba - GMT-4)</option>
                        <option value="America/Rio_Branco">Horário do Acre (America/Rio_Branco - GMT-5)</option>
                        <option value="America/Noronha">Fernando de Noronha (America/Noronha - GMT-2)</option>
                      </select>
                    </div>
                  </div>

                  {/* Atalho Rápido de Horário Padrão */}
                  <div style={{background: "var(--crm-card-soft)", padding: "14px 18px", borderRadius: "12px", border: "1px solid var(--crm-border)", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px"}}>
                    <div style={{display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap"}}>
                      <span style={{fontSize: "13px", color: "var(--crm-ink-2)", fontWeight: 700}}>Horário padrão rápido:</span>
                      <input
                        type="time"
                        value={operatingHours.openTime}
                        onChange={e => {
                          isHoursDirtyRef.current = true;
                          setOperatingHours(prev => ({ ...prev, openTime: e.target.value }));
                        }}
                        style={{padding: "8px 10px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid #3d345c", color: "var(--crm-ink)", fontSize: "13px"}}
                      />
                      <span style={{color: "var(--crm-muted)", fontSize: "13px"}}>até</span>
                      <input
                        type="time"
                        value={operatingHours.closeTime}
                        onChange={e => {
                          isHoursDirtyRef.current = true;
                          setOperatingHours(prev => ({ ...prev, closeTime: e.target.value }));
                        }}
                        style={{padding: "8px 10px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid #3d345c", color: "var(--crm-ink)", fontSize: "13px"}}
                      />
                    </div>
                    <button
                      type="button"
                      className="op-refresh"
                      onClick={() => {
                        isHoursDirtyRef.current = true;
                        setOperatingHours(prev => {
                          const nextSched = { ...prev.schedule };
                          for (const k of ["seg", "ter", "qua", "qui", "sex", "sab", "dom"]) {
                            nextSched[k] = {
                              ...(nextSched[k] || DEFAULT_DAY_SCHEDULE[k]),
                              openTime: prev.openTime,
                              closeTime: prev.closeTime
                            };
                          }
                          return { ...prev, schedule: nextSched };
                        });
                      }}
                      style={{fontSize: "12px", padding: "8px 14px"}}
                    >
                      Aplicar início/fim a todos os dias
                    </button>
                  </div>

                  {/* Configuração Individual por Dia da Semana */}
                  <div style={{display: "flex", flexDirection: "column", gap: "10px"}}>
                    <label style={{fontSize: "14px", color: "var(--crm-ink)", fontWeight: 700}}>
                      Horários por Dia da Semana (configure início, término e intervalos opcionais):
                    </label>
                    {[
                      { id: "seg", label: "Segunda-feira" },
                      { id: "ter", label: "Terça-feira" },
                      { id: "qua", label: "Quarta-feira" },
                      { id: "qui", label: "Quinta-feira" },
                      { id: "sex", label: "Sexta-feira" },
                      { id: "sab", label: "Sábado" },
                      { id: "dom", label: "Domingo" }
                    ].map(d => {
                      const dayCfg = operatingHours.schedule?.[d.id] || {
                        enabled: operatingHours.days?.includes(d.id) ?? false,
                        openTime: operatingHours.openTime || "08:00",
                        closeTime: operatingHours.closeTime || "18:00",
                        hasBreak: false,
                        breakStart: "12:00",
                        breakEnd: "13:00"
                      };
                      const updateDay = (patch: Partial<DayScheduleCfg>) => {
                        isHoursDirtyRef.current = true;
                        setOperatingHours(prev => {
                          const nextSched = {
                            ...(prev.schedule || DEFAULT_DAY_SCHEDULE),
                            [d.id]: { ...dayCfg, ...patch }
                          };
                          const nextDays = Object.entries(nextSched)
                            .filter(([, v]) => v.enabled)
                            .map(([k]) => k);
                          return { ...prev, schedule: nextSched, days: nextDays };
                        });
                      };
                      return (
                        <div
                          key={d.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: "12px",
                            padding: "12px 16px",
                            borderRadius: "12px",
                            background: dayCfg.enabled ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.2)",
                            border: `1px solid ${dayCfg.enabled ? "var(--crm-border)" : "#262138"}`
                          }}
                        >
                          <div style={{display: "flex", alignItems: "center", gap: "10px", minWidth: "160px"}}>
                            <input
                              type="checkbox"
                              checked={dayCfg.enabled}
                              onChange={e => updateDay({ enabled: e.target.checked })}
                              style={{width: "18px", height: "18px", accentColor: "#ec4899", cursor: "pointer"}}
                            />
                            <strong style={{color: dayCfg.enabled ? "#fff" : "#6b7280", fontSize: "14px"}}>
                              {d.label}
                            </strong>
                            <span style={{
                              fontSize: "11px",
                              padding: "2px 8px",
                              borderRadius: "6px",
                              fontWeight: 700,
                              background: dayCfg.enabled ? "rgba(0, 219, 140, 0.15)" : "rgba(239, 68, 68, 0.15)",
                              color: dayCfg.enabled ? "#00db8c" : "#f87171"
                            }}>
                              {dayCfg.enabled ? "Atende" : "Fechado"}
                            </span>
                          </div>

                          {dayCfg.enabled ? (
                            <div style={{display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap"}}>
                              <div style={{display: "flex", alignItems: "center", gap: "6px"}}>
                                <small style={{color: "var(--crm-muted)", fontSize: "12px"}}>Início:</small>
                                <input
                                  type="time"
                                  value={dayCfg.openTime}
                                  onChange={e => updateDay({ openTime: e.target.value })}
                                  style={{padding: "7px 10px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid #3d345c", color: "var(--crm-ink)", fontSize: "13px"}}
                                />
                                <small style={{color: "var(--crm-muted)", fontSize: "12px"}}>Término:</small>
                                <input
                                  type="time"
                                  value={dayCfg.closeTime}
                                  onChange={e => updateDay({ closeTime: e.target.value })}
                                  style={{padding: "7px 10px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid #3d345c", color: "var(--crm-ink)", fontSize: "13px"}}
                                />
                              </div>

                              <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
                                {featureStates.business_hours?.state !== "locked_by_plan" && !canUseFeature("business_hours") ? (<FeatureUnavailable feature={featureStates.business_hours} />) : canUseFeature("business_hours") ? (
                                  <>
                                    <label style={{display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--crm-ink-2)", cursor: "pointer"}}>
                                      <input
                                        type="checkbox"
                                        checked={Boolean(dayCfg.hasBreak)}
                                        onChange={e => updateDay({ hasBreak: e.target.checked })}
                                        style={{accentColor: "#8b5cf6"}}
                                      />
                                      Intervalo / Pausa
                                    </label>
                                    {dayCfg.hasBreak && (
                                      <div style={{display: "flex", alignItems: "center", gap: "6px"}}>
                                        <input
                                          type="time"
                                          value={dayCfg.breakStart || "12:00"}
                                          onChange={e => updateDay({ breakStart: e.target.value })}
                                          style={{padding: "5px 8px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid #8b5cf6", color: "var(--crm-ink)", fontSize: "12px"}}
                                        />
                                        <small style={{color: "var(--crm-muted)"}}>-</small>
                                        <input
                                          type="time"
                                          value={dayCfg.breakEnd || "13:00"}
                                          onChange={e => updateDay({ breakEnd: e.target.value })}
                                          style={{padding: "5px 8px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid #8b5cf6", color: "var(--crm-ink)", fontSize: "12px"}}
                                        />
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openUpgradeRequest("Profissional", "Ativar Horários Avançados e Intervalos de Almoço/Pausa")}
                                    style={{
                                      padding: "4px 10px",
                                      borderRadius: "8px",
                                      background: "rgba(245, 158, 11, 0.14)",
                                      border: "1px dashed rgba(245, 158, 11, 0.45)",
                                      color: "var(--crm-warn)",
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      cursor: "pointer"
                                    }}
                                  >
                                    🔒 Intervalo / Pausa (Profissional)
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span style={{fontSize: "12px", color: "#6b7280", fontStyle: "italic"}}>
                              A IA não realiza atendimento neste dia
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Mensagem de Ausência Fora do Horário */}
                  <div style={{background: "var(--crm-card-soft)", padding: "16px", borderRadius: "12px", border: "1px solid #3a3250", display: "flex", flexDirection: "column", gap: "12px"}}>
                    <label style={{display: "flex", alignItems: "center", gap: "10px", cursor: "pointer", fontSize: "14px", color: "var(--crm-ink)", fontWeight: 700}}>
                      <input
                        type="checkbox"
                        checked={operatingHours.sendClosedMessage !== false}
                        onChange={e => {
                          isHoursDirtyRef.current = true;
                          setOperatingHours(prev => ({ ...prev, sendClosedMessage: e.target.checked }));
                        }}
                        style={{width: "18px", height: "18px", accentColor: "#ec4899"}}
                      />
                      Enviar mensagem automática de ausência quando o cliente chamar fora do horário
                    </label>
                    <small style={{color: "var(--crm-muted)", fontSize: "12px"}}>
                      Se desmarcado, a IA permanecerá em silêncio absoluto fora do horário configurado sem enviar nenhuma resposta automática.
                    </small>
                    {operatingHours.sendClosedMessage !== false && (
                      <textarea
                        rows={3}
                        value={operatingHours.closedMessage}
                        onChange={e => {
                          isHoursDirtyRef.current = true;
                          setOperatingHours(prev => ({ ...prev, closedMessage: e.target.value }));
                        }}
                        placeholder="Digite a mensagem de ausência enviada fora do horário de funcionamento..."
                        style={{width: "100%", padding: "12px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid #3d345c", color: "var(--crm-ink)", fontSize: "14px", lineHeight: "1.5"}}
                      />
                    )}
                  </div>

                  <div>
                    <button
                      type="submit"
                      className="op-primary"
                      disabled={savingHours || !canUseFeature("business_hours_basic")}
                      style={{display: "inline-flex", alignItems: "center", gap: "8px", padding: "14px 28px", fontWeight: 700, borderRadius: "12px", fontSize: "15px"}}
                    >
                      <Save size={18}/> {savingHours ? "Salvando horários..." : "Salvar Horários de Atendimento"}
                    </button>
                  </div>
                </form>

                {/* CARD DE FINALIZAÇÃO AUTOMÁTICA POR INATIVIDADE */}
                <div className="op-card" style={{padding: "26px", marginTop: "24px", border: "1px solid rgba(236, 72, 153, 0.25)"}}>
                  <div style={{display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px", flexWrap: "wrap", gap: "10px"}}>
                    <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                      <Clock size={22} color="var(--crm-accent)"/>
                      <div>
                        <h3 style={{margin: 0, fontSize: "18px", fontWeight: 800}}>Finalização Automática por Inatividade</h3>
                        <p style={{margin: "4px 0 0", fontSize: "13px", color: "var(--crm-muted)"}}>
                          Encerra a conversa e envia uma mensagem de despedida no WhatsApp caso o cliente não responda após determinado tempo.
                        </p>
                      </div>
                    </div>
                    <span style={{
                      padding: "4px 10px",
                      borderRadius: "999px",
                      fontSize: "11px",
                      fontWeight: 800,
                      background: autoClose.enabled ? "rgba(0, 219, 140, 0.16)" : "var(--crm-border)",
                      color: autoClose.enabled ? "#00db8c" : "#aba8bf",
                      border: `1px solid ${autoClose.enabled ? "#00db8c" : "var(--crm-border)"}`
                    }}>
                      {autoClose.enabled ? "⚡ Automação Ativa" : "⏸️ Desativada"}
                    </span>
                  </div>

                  {autoCloseNotice && (
                    <div style={{
                      padding: "10px 14px",
                      borderRadius: "10px",
                      marginBottom: "16px",
                      fontSize: "13px",
                      fontWeight: 600,
                      background: autoCloseNotice.startsWith("⚠️") ? "rgba(239, 68, 68, 0.15)" : "rgba(0, 219, 140, 0.15)",
                      border: autoCloseNotice.startsWith("⚠️") ? "1px solid #ef4444" : "1px solid #00db8c",
                      color: autoCloseNotice.startsWith("⚠️") ? "#fca5a5" : "#6ee7b7"
                    }}>
                      {autoCloseNotice}
                    </div>
                  )}

                  <form onSubmit={handleSaveAutoClose} style={{display: "flex", flexDirection: "column", gap: "18px"}}>
                    <label style={{display: "flex", alignItems: "center", gap: "12px", background: autoClose.enabled ? "rgba(236, 72, 153, 0.1)" : "rgba(255,255,255,0.03)", padding: "14px 18px", borderRadius: "12px", border: `1px solid ${autoClose.enabled ? "#ec4899" : "#3a3250"}`, cursor: "pointer"}}>
                      <input
                        type="checkbox"
                        checked={autoClose.enabled}
                        onChange={e => {
                          isAutoCloseDirtyRef.current = true;
                          setAutoClose(prev => ({ ...prev, enabled: e.target.checked }));
                        }}
                        style={{width: "20px", height: "20px", accentColor: "#ec4899"}}
                      />
                      <span style={{fontWeight: 700, fontSize: "14px", color: "var(--crm-ink)"}}>
                        Ativar encerramento automático de conversas quando o cliente parar de responder
                      </span>
                    </label>

                    {autoClose.enabled && (
                      <>
                        <div>
                          <label style={{display: "block", fontSize: "13px", fontWeight: 700, color: "var(--crm-ink)", marginBottom: "8px"}}>
                            ⏱️ Tempo sem resposta do cliente para finalizar a conversa:
                          </label>
                          <div style={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
                            {[
                              { label: "15 minutos", val: 15 },
                              { label: "30 minutos (Recomendado)", val: 30 },
                              { label: "1 hora", val: 60 },
                              { label: "2 horas", val: 120 },
                              { label: "4 horas", val: 240 },
                              { label: "12 horas", val: 720 },
                              { label: "24 horas", val: 1440 }
                            ].map(opt => {
                              const isSel = autoClose.timeoutMinutes === opt.val;
                              return (
                                <button
                                  key={opt.val}
                                  type="button"
                                  onClick={() => {
                                    isAutoCloseDirtyRef.current = true;
                                    setAutoClose(prev => ({ ...prev, timeoutMinutes: opt.val }));
                                  }}
                                  style={{
                                    padding: "8px 14px",
                                    borderRadius: "8px",
                                    border: `1px solid ${isSel ? "#ec4899" : "rgba(255,255,255,0.1)"}`,
                                    background: isSel ? "var(--grad-primary)" : "rgba(255,255,255,0.04)",
                                    color: isSel ? "#fff" : "#c4bed6",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    transition: "all 0.15s ease"
                                  }}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px"}}>
                            <label style={{fontSize: "13px", fontWeight: 700, color: "var(--crm-ink)"}}>
                              💬 Mensagem de Despedida da IA no WhatsApp:
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                isAutoCloseDirtyRef.current = true;
                                setAutoClose(prev => ({ ...prev, message: DEFAULT_AUTOCLOSE_MESSAGE }));
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                color: "var(--crm-accent)",
                                fontSize: "11px",
                                cursor: "pointer",
                                textDecoration: "underline"
                              }}
                            >
                              Restaurar mensagem padrão
                            </button>
                          </div>
                          <textarea
                            rows={3}
                            value={autoClose.message}
                            onChange={e => {
                              isAutoCloseDirtyRef.current = true;
                              setAutoClose(prev => ({ ...prev, message: e.target.value }));
                            }}
                            placeholder="Mensagem enviada no WhatsApp ao finalizar o atendimento..."
                            style={{
                              width: "100%",
                              padding: "12px 14px",
                              borderRadius: "10px",
                              background: "var(--crm-card)",
                              border: "1px solid #3d345c",
                              color: "var(--crm-ink)",
                              fontSize: "13px",
                              lineHeight: "1.5"
                            }}
                          />
                          <small style={{color: "var(--crm-muted)", fontSize: "11px", display: "block", marginTop: "4px"}}>
                            Essa mensagem será enviada pelo WhatsApp no momento exato em que a conversa for finalizada por inatividade. Se o cliente responder novamente mais tarde, a conversa reabrirá automaticamente!
                          </small>
                        </div>

                        <div>
                          <label style={{display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--crm-ink-2)", cursor: "pointer"}}>
                            <input
                              type="checkbox"
                              checked={autoClose.includeWaitingClient !== false}
                              onChange={e => {
                                isAutoCloseDirtyRef.current = true;
                                setAutoClose(prev => ({ ...prev, includeWaitingClient: e.target.checked }));
                              }}
                              style={{accentColor: "#ec4899"}}
                            />
                            Aplicar também em conversas assumidas por atendente humano que estejam aguardando cliente
                          </label>
                        </div>
                      </>
                    )}

                    <div style={{display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", marginTop: "6px"}}>
                      <button
                        type="submit"
                        className="op-primary"
                        disabled={savingAutoClose}
                        style={{display: "inline-flex", alignItems: "center", gap: "8px", padding: "12px 24px", fontWeight: 700, borderRadius: "10px", fontSize: "14px"}}
                      >
                        <Save size={16}/> {savingAutoClose ? "Salvando..." : "Salvar Automação de Encerramento"}
                      </button>

                      {autoClose.enabled && (
                        <button
                          type="button"
                          className="op-refresh"
                          disabled={runningAutoCloseNow}
                          onClick={() => void handleTriggerAutoCloseNow()}
                          style={{
                            background: "var(--crm-card-soft)",
                            color: "var(--crm-ink)",
                            fontSize: "12px",
                            fontWeight: 700,
                            padding: "11px 16px",
                            borderRadius: "10px",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px"
                          }}
                        >
                          <RefreshCw size={14} className={runningAutoCloseNow ? "animate-spin" : ""}/>
                          {runningAutoCloseNow ? "Verificando..." : "Verificar Conversas Inativas Agora"}
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              </section>
            )}

            {/* SEÇÃO 3: ATENDIMENTOS E CONVERSAS */}
            {activeTab === "atendimentos" && (!viewerAllowedTabs || viewerAllowedTabs.includes("atendimentos")) && (
              !hasConnectedWhatsapp ? (
                <section
                  className="op-card"
                  role="status"
                  aria-live="polite"
                  style={{
                    background: "var(--crm-card)",
                    border: "1px solid var(--crm-border)",
                    borderRadius: "16px",
                    padding: "48px 28px",
                    textAlign: "center",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "14px",
                    maxWidth: "620px",
                    margin: "24px auto"
                  }}
                >
                  <div
                    style={{
                      width: "60px",
                      height: "60px",
                      borderRadius: "16px",
                      background: "var(--crm-danger-soft)",
                      border: "1px solid var(--crm-danger-border)",
                      display: "grid",
                      placeItems: "center",
                      color: "var(--crm-danger)"
                    }}
                  >
                    <Smartphone size={28} />
                  </div>
                  <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800, color: "var(--crm-ink)" }}>
                    Atendimento ao Vivo desconectado
                  </h2>
                  <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.6, color: "var(--crm-muted)", maxWidth: "460px" }}>
                    O WhatsApp da empresa foi desconectado. Para usar o Atendimento ao Vivo e conversar com seus clientes em tempo real, conecte um número de WhatsApp primeiro.
                  </p>
                  {canAccessTab("whatsapp") && (
                    <button
                      type="button"
                      className="op-primary"
                      onClick={() => setActiveTab("whatsapp")}
                      style={{
                        marginTop: "6px",
                        padding: "12px 22px",
                        borderRadius: "10px",
                        fontWeight: 700,
                        fontSize: "14px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "8px",
                        cursor: "pointer"
                      }}
                    >
                      <QrCode size={16} /> Conectar WhatsApp agora
                    </button>
                  )}
                </section>
              ) : (
              <>
                {/* Alerta Inteligente de Franquia (se >= 80% consumida) */}
                <ConsumptionAlertBanner
                  quotaUsed={quotaData.quotaUsed}
                  quotaLimit={quotaData.quotaLimit}
                  rechargeBalance={localRechargeBalance ?? data?.plan?.rechargeCreditsBalance ?? 0}
                  onBuyRecharge={() => setRechargeModalOpen(true)}
                />

                {/* TOOLBAR SUPERIOR DO ATENDIMENTO: SELETOR LISTA / KANBAN */}
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "14px",
                  flexWrap: "wrap",
                  gap: "10px"
                }}>
                  <div style={{ display: "inline-flex", background: "var(--crm-card-soft)", padding: "3px", borderRadius: "10px", border: "1px solid var(--crm-border)" }}>
                    <button
                      type="button"
                      onClick={() => setChatViewMode("list")}
                      style={{
                        background: chatViewMode === "list" ? "var(--grad-primary)" : "transparent",
                        color: chatViewMode === "list" ? "#fff" : "#aba8bf",
                        border: "none",
                        padding: "6px 14px",
                        borderRadius: "8px",
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        transition: "all 0.15s ease"
                      }}
                    >
                      <MessageCircle size={14} />
                      <span>Chat ao Vivo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatViewMode("kanban")}
                      style={{
                        background: chatViewMode === "kanban" ? "var(--grad-primary)" : "transparent",
                        color: chatViewMode === "kanban" ? "#fff" : "#aba8bf",
                        border: "none",
                        padding: "6px 14px",
                        borderRadius: "8px",
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        transition: "all 0.15s ease"
                      }}
                    >
                      <LayoutGrid size={14} />
                      <span>Funil Kanban</span>
                    </button>
                  </div>

                  <span style={{ fontSize: "12px", color: "var(--crm-muted)", fontWeight: 600 }}>
                    {conversations.length} conversas registradas no WhatsApp
                  </span>
                </div>

                {chatViewMode === "kanban" ? (
                  /* KANBAN FUNNEL BOARD */
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                    gap: "14px",
                    alignItems: "flex-start",
                    overflowX: "auto",
                    paddingBottom: "16px"
                  }}>
                    {[
                      { id: "ai", title: "Atendimento IA", emoji: "🤖", color: "#00db8c", bg: "rgba(0, 219, 140, 0.12)", border: "#00db8c" },
                      { id: "waiting_human", title: "Aguardando Atendente", emoji: "🚨", color: "#fca5a5", bg: "rgba(239, 68, 68, 0.18)", border: "#ef4444" },
                      { id: "human", title: "Atendimento Humano", emoji: "👤", color: "#fcd34d", bg: "rgba(245, 158, 11, 0.15)", border: "#f59e0b" },
                      { id: "waiting_client", title: "Aguardando Cliente", emoji: "⏳", color: "#7dd3fc", bg: "rgba(14, 165, 233, 0.15)", border: "#0ea5e9" },
                      { id: "closed", title: "Finalizados", emoji: "✅", color: "var(--crm-ink-2)", bg: "rgba(107, 114, 128, 0.15)", border: "#6b7280" }
                    ].map(col => {
                      const colConvs = conversations.filter(c => getEffectiveStage(c) === col.id);
                      return (
                        <div
                          key={col.id}
                          style={{
                            background: "var(--crm-card-soft)",
                            border: `1px solid ${col.border}40`,
                            borderRadius: "14px",
                            padding: "14px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px",
                            minHeight: "480px"
                          }}
                        >
                          <div style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            paddingBottom: "10px",
                            borderBottom: "1px solid var(--crm-border)"
                          }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                              <span style={{ fontSize: "16px" }}>{col.emoji}</span>
                              <strong style={{ fontSize: "13px", color: "var(--crm-ink)" }}>{col.title}</strong>
                            </div>
                            <span style={{
                              background: col.bg,
                              color: col.color,
                              border: `1px solid ${col.border}`,
                              padding: "2px 8px",
                              borderRadius: "12px",
                              fontSize: "11px",
                              fontWeight: 800
                            }}>
                              {colConvs.length}
                            </span>
                          </div>

                          <div style={{ display: "flex", flexDirection: "column", gap: "8px", overflowY: "auto", maxHeight: "600px" }}>
                            {colConvs.length === 0 ? (
                              <div style={{ textAlign: "center", padding: "30px 10px", color: "#6b6480", fontSize: "12px" }}>
                                Nenhuma conversa nesta etapa
                              </div>
                            ) : (
                              colConvs.map(c => {
                                const contact = byContact.get(c.contact_id);
                                const contactTagId = contact ? contactTagMap.get(contact.id) : undefined;
                                const contactTag = contactTagId ? tagMap.get(contactTagId) : undefined;
                                const convMsgs = messagesByConversation.get(c.id) ?? [];
                                const lastMsg = convMsgs[0];

                                return (
                                  <div
                                    key={c.id}
                                    style={{
                                      background: "var(--crm-card)",
                                      border: "1px solid var(--crm-border)",
                                      borderRadius: "10px",
                                      padding: "12px",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: "8px",
                                      cursor: "pointer",
                                      transition: "all 0.15s ease"
                                    }}
                                    onClick={() => {
                                      setSelected(c.id);
                                      setChatViewMode("list");
                                    }}
                                  >
                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" }}>
                                      <strong style={{ color: "var(--crm-ink)", fontSize: "13px" }}>
                                        {contact?.display_name || contact?.phone || "Lead WhatsApp"}
                                      </strong>
                                      {contactTag && (
                                        <span style={{
                                          fontSize: "10px",
                                          padding: "1px 6px",
                                          borderRadius: "6px",
                                          fontWeight: 700,
                                          background: "rgba(236,72,153,0.15)",
                                          border: "1px solid rgba(236,72,153,0.3)",
                                          color: "var(--crm-accent)"
                                        }}>
                                          {contactTag.name}
                                        </span>
                                      )}
                                    </div>

                                    {contact?.phone && (
                                      <span style={{ fontSize: "11px", color: "var(--crm-muted)", fontVariantNumeric: "tabular-nums" }}>
                                        +{contact.phone}
                                      </span>
                                    )}

                                    {lastMsg && (
                                      <p style={{
                                        margin: 0,
                                        fontSize: "11px",
                                        color: "var(--crm-muted)",
                                        lineHeight: "1.4",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        display: "-webkit-box",
                                        WebkitLineClamp: 2,
                                        WebkitBoxOrient: "vertical"
                                      }}>
                                        {lastMsg.direction === "outbound" ? "Você: " : ""}{lastMsg.body}
                                      </p>
                                    )}

                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "4px", gap: "6px" }}>
                                      <span style={{ fontSize: "10px", color: "#6b6480" }}>
                                        {lastMsg ? new Date(lastMsg.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : ""}
                                      </span>
                                      <span style={{
                                        fontSize: "11px",
                                        color: "var(--crm-accent)",
                                        fontWeight: 700,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "3px"
                                      }}>
                                        Abrir Chat →
                                      </span>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <section className="op-workspace" style={{minHeight: "640px"}}>
                  {/* Coluna Esquerda: Lista de Conversas */}
                  <aside className={`op-card op-inbox ${mobileChatOpen ? "op-mobile-hide" : ""}`} style={{display: "flex", flexDirection: "column"}}>
                    <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px", gap: "8px", flexWrap: "wrap"}}>
                      <h2 style={{margin: 0, fontSize: "18px", fontWeight: 800}}>Atendimento ao Vivo</h2>
                      <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
                        {/* Live Quota Pill */}
                        <div
                          title="Saldo de mensagens automáticas de IA da franquia"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            padding: "3px 8px",
                            borderRadius: "999px",
                            fontSize: "11px",
                            fontWeight: 700,
                            background: quotaPercent >= 90 ? "rgba(239, 68, 68, 0.16)" : quotaPercent >= 80 ? "rgba(245, 158, 11, 0.16)" : "rgba(0, 219, 140, 0.12)",
                            border: `1px solid ${quotaPercent >= 90 ? "rgba(239, 68, 68, 0.4)" : quotaPercent >= 80 ? "rgba(245, 158, 11, 0.4)" : "rgba(0, 219, 140, 0.3)"}`,
                            color: quotaPercent >= 90 ? "#fca5a5" : quotaPercent >= 80 ? "#fcd34d" : "#00db8c"
                          }}
                        >
                          <Bot size={13} />
                          <span>{Math.max(0, quotaData.quotaLimit - quotaData.quotaUsed)} msgs IA</span>
                          {quotaPercent >= 80 && (
                            <button
                              type="button"
                              onClick={() => setRechargeModalOpen(true)}
                              style={{
                                background: "var(--crm-border)",
                                border: "none",
                                color: "var(--crm-ink)",
                                borderRadius: "4px",
                                padding: "0 5px",
                                fontSize: "10px",
                                cursor: "pointer",
                                fontWeight: 800,
                                lineHeight: "16px"
                              }}
                            >
                              + Recarga
                            </button>
                          )}
                        </div>
                        <span style={{fontSize: "12px", color: "var(--crm-ink-2)", fontWeight: 600}}>{filtered.length} conversas</span>
                      </div>
                    </div>

                    <label className="op-search">
                      <Search size={16} color="var(--crm-accent)"/>
                      <input aria-label="Buscar contato" placeholder="Buscar por nome ou número..." value={search} onChange={e => setSearch(e.target.value)}/>
                    </label>

                    {/* Controles de Navegação Lateral dos Filtros de Conversas */}
                    <div style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: "6px",
                      fontSize: "11px",
                      color: "var(--crm-muted)",
                      fontWeight: 600
                    }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                        <Filter size={12} color="var(--crm-accent)" />
                        <span>Filtro de status</span>
                      </span>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        <button
                          type="button"
                          onClick={() => setFunnelWrap(!funnelWrap)}
                          title={funnelWrap ? "Mudar para modo Carrossel (linha com scroll)" : "Mudar para modo Grade (todas visíveis)"}
                          style={{
                            background: funnelWrap ? "rgba(236, 72, 153, 0.22)" : "var(--crm-border)",
                            border: `1px solid ${funnelWrap ? "rgba(236, 72, 153, 0.45)" : "rgba(255, 255, 255, 0.1)"}`,
                            color: funnelWrap ? "#f472b6" : "#c4bed6",
                            borderRadius: "6px",
                            padding: "2px 7px",
                            fontSize: "10px",
                            fontWeight: 700,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "3px"
                          }}
                        >
                          <LayoutGrid size={11} />
                          <span>{funnelWrap ? "Carrossel" : "Ver todas"}</span>
                        </button>
                        {!funnelWrap && (
                          <>
                            <button
                              type="button"
                              onClick={() => scrollFunnel(-150)}
                              title="Rolar filtros para a esquerda"
                              aria-label="Rolar para esquerda"
                              style={{
                                background: "var(--crm-card-soft)",
                                border: "1px solid var(--crm-border)",
                                color: "var(--crm-ink)",
                                borderRadius: "6px",
                                width: "22px",
                                height: "22px",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                cursor: "pointer",
                                transition: "all 0.15s ease"
                              }}
                            >
                              <ChevronLeft size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => scrollFunnel(150)}
                              title="Rolar filtros para a direita"
                              aria-label="Rolar para direita"
                              style={{
                                background: "var(--crm-card-soft)",
                                border: "1px solid var(--crm-border)",
                                color: "var(--crm-ink)",
                                borderRadius: "6px",
                                width: "22px",
                                height: "22px",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                cursor: "pointer",
                                transition: "all 0.15s ease"
                              }}
                            >
                              <ChevronRight size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Estados das Conversas (Filtro Operacional com Scroll e Drag) */}
                    <div
                      ref={funnelBarRef}
                      className={`op-funnel-bar ${funnelWrap ? "wrapped" : ""}`}
                      onWheel={(e) => {
                        if (!funnelWrap && e.deltaY !== 0 && funnelBarRef.current) {
                          funnelBarRef.current.scrollLeft += e.deltaY;
                        }
                      }}
                      onMouseDown={handleFunnelMouseDown}
                      onMouseMove={handleFunnelMouseMove}
                      onMouseUp={handleFunnelMouseUpOrLeave}
                      onMouseLeave={handleFunnelMouseUpOrLeave}
                      style={{
                        cursor: funnelWrap ? "default" : isDraggingFunnel ? "grabbing" : "grab",
                        userSelect: "none"
                      }}
                    >
                      {[
                        { id: "all", label: "Todas", count: funnelCounts.all, bg: "var(--grad-primary)", border: "#ec4899", color: "#fff" },
                        { id: "ai", label: "🤖 Atendimento por IA", count: funnelCounts.ai, bg: "rgba(0, 219, 140, 0.18)", border: "#00db8c", color: "#00db8c" },
                        { id: "waiting_human", label: "🚨 Aguardando atendente", count: funnelCounts.waiting_human, bg: "rgba(239, 68, 68, 0.22)", border: "#ef4444", color: "#fca5a5" },
                        { id: "human", label: "👤 Em atendimento humano", count: funnelCounts.human, bg: "rgba(245, 158, 11, 0.18)", border: "#f59e0b", color: "#fcd34d" },
                        { id: "waiting_client", label: "⏳ Aguardando cliente", count: funnelCounts.waiting_client, bg: "rgba(14, 165, 233, 0.18)", border: "#0ea5e9", color: "#7dd3fc" },
                        { id: "closed", label: "✅ Finalizado", count: funnelCounts.closed, bg: "rgba(107, 114, 128, 0.18)", border: "#6b7280", color: "var(--crm-ink-2)" }
                      ].map(f => {
                        const isSelected = funnelFilter === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={(e) => {
                              setFunnelFilter(f.id as typeof funnelFilter);
                              if (!funnelWrap) {
                                e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
                              }
                            }}
                            style={{
                              padding: "7px 11px",
                              borderRadius: "10px",
                              border: "1px solid",
                              fontSize: "12px",
                              fontWeight: 700,
                              whiteSpace: "nowrap",
                              flexShrink: 0,
                              background: isSelected ? f.bg : "transparent",
                              borderColor: isSelected ? f.border : "rgba(255, 255, 255, 0.1)",
                              color: isSelected ? (f.id === "all" ? "#fff" : f.color) : "#aba8bf",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              cursor: "pointer",
                              transition: "all 0.15s ease"
                            }}
                          >
                            <span>{f.label}</span>
                            <span style={{
                              background: isSelected ? "rgba(0,0,0,0.35)" : "var(--crm-border)",
                              padding: "1px 6px",
                              borderRadius: "8px",
                              fontSize: "10px",
                              fontWeight: 800
                            }}>
                              {f.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Filtro por Etiqueta Comercial e Prioridade */}
                    <div style={{display: "flex", flexDirection: "column", gap: "8px", marginBottom: "12px"}}>
                      {featureStates.commercial_tags?.state !== "locked_by_plan" && !canUseFeature("commercial_tags") ? (<FeatureUnavailable feature={featureStates.commercial_tags} />) : canUseFeature("commercial_tags") ? (
                        <div style={{display: "flex", alignItems: "center", gap: "8px", background: "var(--crm-card-soft)", padding: "6px 10px", borderRadius: "8px", border: "1px solid var(--crm-border)"}}>
                          <Tag size={13} color="#aba8bf"/>
                          <select
                            value={tagFilter}
                            onChange={e => setTagFilter(e.target.value)}
                            style={{
                              flex: 1,
                              background: "transparent",
                              border: "none",
                              color: "var(--crm-ink)",
                              fontSize: "12px",
                              outline: "none",
                              cursor: "pointer"
                            }}
                          >
                            <option value="all" style={{background: "var(--crm-card)"}}>Todas as Etiquetas Comerciais</option>
                            {data?.tags?.map(t => (
                              <option key={t.id} value={t.id} style={{background: "var(--crm-card)"}}>
                                🏷️ {t.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setNewTagOpen(v => !v)}
                            style={{background: "none", border: "none", color: "var(--crm-accent)", fontSize: "11px", fontWeight: 800, cursor: "pointer"}}
                          >
                            {newTagOpen ? "Fechar" : "+ Etiqueta"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openUpgradeRequest("Profissional", "Desbloquear Etiquetas Comerciais")}
                          style={{
                            padding: "7px 10px",
                            borderRadius: "8px",
                            background: "rgba(245, 158, 11, 0.1)",
                            border: "1px dashed rgba(245, 158, 11, 0.45)",
                            color: "var(--crm-warn)",
                            fontSize: "11px",
                            fontWeight: 700,
                            cursor: "pointer",
                            textAlign: "left"
                          }}
                        >
                          🔒 Etiquetas Comerciais (Disponível no Profissional)
                        </button>
                      )}

                      {newTagOpen && canUseFeature("commercial_tags") && (
                        <form onSubmit={e => void handleCreateCustomTag(e)} style={{display: "flex", gap: "6px", background: "#141022", padding: "8px", borderRadius: "8px", border: "1px solid var(--crm-border)"}}>
                          <input
                            type="text"
                            required
                            placeholder="Nome da etiqueta..."
                            value={newTagName}
                            onChange={e => setNewTagName(e.target.value)}
                            style={{flex: 1, padding: "5px 8px", borderRadius: "6px", background: "var(--crm-card)", border: "1px solid #3d345c", color: "var(--crm-ink)", fontSize: "12px"}}
                          />
                          <select
                            value={newTagColor}
                            onChange={e => setNewTagColor(e.target.value)}
                            style={{padding: "5px 6px", borderRadius: "6px", background: "var(--crm-card)", border: "1px solid #3d345c", color: "var(--crm-ink)", fontSize: "11px"}}
                          >
                            <option value="purple">Roxo</option>
                            <option value="blue">Azul</option>
                            <option value="green">Verde</option>
                            <option value="amber">Âmbar</option>
                            <option value="red">Vermelho</option>
                          </select>
                          <button type="submit" className="op-primary" style={{padding: "5px 10px", borderRadius: "6px", fontSize: "11px", fontWeight: 700}}>Criar</button>
                        </form>
                      )}

                      {featureStates.conversation_priority?.state !== "locked_by_plan" && !canUseFeature("conversation_priority") ? (<FeatureUnavailable feature={featureStates.conversation_priority} />) : canUseFeature("conversation_priority") ? (
                        <div style={{display: "flex", alignItems: "center", gap: "8px", background: "var(--crm-card-soft)", padding: "6px 10px", borderRadius: "8px", border: "1px solid var(--crm-border)"}}>
                          <Filter size={13} color="#aba8bf"/>
                          <select
                            value={priorityFilter}
                            onChange={e => setPriorityFilter(e.target.value as typeof priorityFilter)}
                            style={{
                              flex: 1,
                              background: "transparent",
                              border: "none",
                              color: "var(--crm-ink)",
                              fontSize: "12px",
                              outline: "none",
                              cursor: "pointer"
                            }}
                          >
                            <option value="all" style={{background: "var(--crm-card)"}}>Todas as Prioridades (Fila Ordenada)</option>
                            <option value="urgent" style={{background: "var(--crm-card)"}}>🚨 Prioridade Urgente</option>
                            <option value="high" style={{background: "var(--crm-card)"}}>🔥 Prioridade Alta</option>
                            <option value="normal" style={{background: "var(--crm-card)"}}>⚡ Prioridade Normal</option>
                            <option value="low" style={{background: "var(--crm-card)"}}>🟢 Prioridade Baixa</option>
                          </select>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openUpgradeRequest("Profissional", "Desbloquear Prioridade de Atendimentos")}
                          style={{
                            padding: "7px 10px",
                            borderRadius: "8px",
                            background: "rgba(245, 158, 11, 0.1)",
                            border: "1px dashed rgba(245, 158, 11, 0.45)",
                            color: "var(--crm-warn)",
                            fontSize: "11px",
                            fontWeight: 700,
                            cursor: "pointer",
                            textAlign: "left"
                          }}
                        >
                          🔒 Prioridade dos Atendimentos (Disponível no Profissional)
                        </button>
                      )}
                    </div>

                    <div className="op-list" style={{flex: 1, overflowY: "auto"}}>
                      {filtered.length ? filtered.map(c => {
                        const contact = byContact.get(c.contact_id);
                        const isSelected = (current?.id === c.id);
                        const isHumanMode = (c.mode === "human");
                        const stage = getEffectiveStage(c);
                        const isUrgent = (stage === "waiting_human" || c.status === "urgent");
                        const escalation = data?.escalations?.[c.id];
                        const contactTagId = contact ? contactTagMap.get(contact.id) : undefined;
                        const contactTag = contactTagId ? tagMap.get(contactTagId) : undefined;

                        // Last message preview and unread calculation
                        const convMsgs = messagesByConversation.get(c.id) ?? [];
                        const lastMsg = convMsgs[0];
                        const lastReadTs = readTimestamps[c.id] || 0;
                        const unreadCount = convMsgs.filter(
                          m => (m.direction === "inbound" || m.sender_type === "customer") && Date.parse(m.created_at) > lastReadTs
                        ).length;
                        const isPinned = Boolean(pinnedConvs[c.id]);
                        const isManualUnread = Boolean(manualUnreadConvs[c.id]);
                        const hasUnread = isManualUnread || (!isSelected && (isUrgent || (lastMsg?.direction === "inbound" && unreadCount > 0)));

                        return (
                          <button
                            key={c.id}
                            className={isSelected ? "op-contact active" : "op-contact"}
                            onClick={() => {
                              setSelected(c.id);
                              setReadTimestamps(prev => ({ ...prev, [c.id]: Date.now() }));
                              clearManualUnread(c.id);
                              setMobileChatOpen(true);
                            }}
                            style={{
                              display: "flex",
                              alignItems: "flex-start",
                              gap: "12px",
                              padding: "12px 13px",
                              borderRadius: "12px",
                              width: "100%",
                              textAlign: "left",
                              border: isSelected
                                ? "1px solid #ec4899"
                                : isUrgent
                                ? "1px solid rgba(239, 68, 68, 0.55)"
                                : "1px solid var(--crm-border)",
                              background: isSelected
                                ? "linear-gradient(135deg, rgba(225, 29, 72, 0.18), rgba(139, 92, 246, 0.18))"
                                : isUrgent
                                ? "rgba(239, 68, 68, 0.08)"
                                : "rgba(255, 255, 255, 0.02)",
                              boxShadow: isSelected ? "0 4px 14px rgba(0, 0, 0, 0.25)" : "none",
                              transition: "all 0.15s ease"
                            }}
                          >
                            <div style={{
                              width: "42px",
                              height: "42px",
                              borderRadius: "50%",
                              background: isUrgent
                                ? "linear-gradient(135deg, #ef4444, #991b1b)"
                                : isHumanMode
                                ? "linear-gradient(135deg, #b45309, #d97706)"
                                : "var(--grad-primary)",
                              display: "grid",
                              placeItems: "center",
                              fontWeight: 800,
                              fontSize: "15px",
                              color: "#fff",
                              flexShrink: 0,
                              position: "relative",
                              boxShadow: isUrgent ? "0 0 12px rgba(239, 68, 68, 0.6)" : "none"
                            }}>
                              {contact?.avatar_url && !failedAvatars[contact.id] ? (
                                <img
                                  src={contact.avatar_url}
                                  alt={contact.display_name || contact.phone || "Foto do contato"}
                                  onError={() => setFailedAvatars(prev => ({ ...prev, [contact.id]: true }))}
                                  style={{
                                    width: "100%",
                                    height: "100%",
                                    borderRadius: "50%",
                                    objectFit: "cover",
                                    display: "block"
                                  }}
                                />
                              ) : (
                                (contact?.display_name || contact?.phone || "C").charAt(0).toUpperCase()
                              )}
                              {hasUnread && (
                                <span style={{
                                  position: "absolute",
                                  top: "-2px",
                                  right: "-2px",
                                  background: "#ef4444",
                                  color: "#fff",
                                  borderRadius: "999px",
                                  minWidth: "16px",
                                  height: "16px",
                                  fontSize: "10px",
                                  fontWeight: 800,
                                  display: "grid",
                                  placeItems: "center",
                                  padding: "0 4px",
                                  border: "2px solid #12101e"
                                }}>
                                  {unreadCount || "!"}
                                </span>
                              )}
                            </div>
                            <div style={{minWidth: 0, flex: 1}}>
                              <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px"}}>
                                <strong style={{fontSize: "14px", color: "var(--crm-ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: "5px"}}>
                                  {isPinned && <Pin size={12} color="var(--crm-accent)" style={{flexShrink: 0}} />}
                                  <span>{contact?.display_name || contact?.phone || "Contato"}</span>
                                </strong>
                                <span style={{fontSize: "11px", color: "var(--crm-muted)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap"}}>
                                  {dateTime(lastMsg?.created_at || c.last_message_at)}
                                </span>
                              </div>

                              {/* Preview da última mensagem */}
                              <div style={{
                                fontSize: "12px",
                                color: hasUnread ? "#fff" : "#9ca3af",
                                fontWeight: hasUnread ? 700 : 400,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                marginTop: "3px"
                              }}>
                                {lastMsg
                                  ? `${lastMsg.sender_type === "human" ? "Você: " : lastMsg.sender_type === "agent" ? "🤖 IA: " : ""}${lastMsg.body}`
                                  : (contact?.phone || "Sem mensagens ainda")}
                              </div>

                              <div style={{display: "flex", alignItems: "center", gap: "6px", marginTop: "6px", flexWrap: "wrap"}}>
                                {c.channelSlot && c.channelSlot > 1 && (
                                  <span style={{fontSize: "10px", padding: "1px 6px", borderRadius: "6px", fontWeight: 700, background: "rgba(236,72,153,0.16)", color: "var(--crm-accent)"}}>
                                    📱 WA #{c.channelSlot}
                                  </span>
                                )}
                                {c.priority && c.priority !== "normal" && (
                                  <span style={{
                                    fontSize: "10px",
                                    padding: "1px 6px",
                                    borderRadius: "6px",
                                    fontWeight: 800,
                                    background: c.priority === "urgent" ? "rgba(239,68,68,0.22)" : c.priority === "high" ? "rgba(245,158,11,0.2)" : "rgba(16,185,129,0.15)",
                                    color: c.priority === "urgent" ? "#fca5a5" : c.priority === "high" ? "#fcd34d" : "#6ee7b7"
                                  }}>
                                    {c.priority === "urgent" ? "🚨 Urgente" : c.priority === "high" ? "🔥 Alta" : "🟢 Baixa"}
                                  </span>
                                )}
                                {c.satisfaction && (
                                  <span style={{fontSize: "10px", padding: "1px 6px", borderRadius: "6px", fontWeight: 700, background: "rgba(251,191,36,0.18)", color: "var(--crm-warn)"}}>
                                    ★ {c.satisfaction.rating}/5
                                  </span>
                                )}
                                {contactTag && (
                                  <span style={{
                                    fontSize: "10px",
                                    padding: "1px 6px",
                                    borderRadius: "6px",
                                    fontWeight: 700,
                                    background: "rgba(139,92,246,0.2)",
                                    color: "#d8b4fe",
                                    border: "1px solid rgba(139,92,246,0.45)"
                                  }}>
                                    🏷️ {contactTag.name}
                                  </span>
                                )}
                                {c.assigned_to && (() => {
                                  const assignedOp = teamOperators.find(o => o.id === c.assigned_to);
                                  if (!assignedOp) return null;
                                  return (
                                    <span style={{
                                      fontSize: "10px",
                                      padding: "2px 7px",
                                      borderRadius: "6px",
                                      fontWeight: 800,
                                      background: "#f5f3ff",
                                      color: "#5b21b6",
                                      border: "1px solid #c4b5fd"
                                    }}>
                                      👤 {assignedOp.name}{assignedOp.departmentLabel ? ` · ${assignedOp.departmentLabel}` : ""}
                                    </span>
                                  );
                                })()}
                                {stage === "waiting_human" ? (
                                  <span style={{
                                    fontSize: "10px",
                                    padding: "2px 7px",
                                    borderRadius: "6px",
                                    fontWeight: 800,
                                    background: "rgba(239, 68, 68, 0.22)",
                                    color: "var(--crm-danger)",
                                    border: "1px solid #ef4444"
                                  }}>
                                    🚨 Aguardando atendente
                                  </span>
                                ) : stage === "human" ? (
                                  <span style={{
                                    fontSize: "10px",
                                    padding: "2px 7px",
                                    borderRadius: "6px",
                                    fontWeight: 700,
                                    background: "rgba(245, 158, 11, 0.2)",
                                    color: "#f59e0b",
                                    border: "1px solid rgba(245, 158, 11, 0.35)"
                                  }}>
                                    👤 Em atendimento humano
                                  </span>
                                ) : stage === "waiting_client" ? (
                                  <span style={{
                                    fontSize: "10px",
                                    padding: "2px 7px",
                                    borderRadius: "6px",
                                    fontWeight: 700,
                                    background: "rgba(14, 165, 233, 0.18)",
                                    color: "#7dd3fc",
                                    border: "1px solid rgba(14, 165, 233, 0.35)"
                                  }}>
                                    ⏳ Aguardando cliente
                                  </span>
                                ) : stage === "closed" ? (
                                  <span style={{
                                    fontSize: "10px",
                                    padding: "2px 7px",
                                    borderRadius: "6px",
                                    fontWeight: 700,
                                    background: "rgba(107, 114, 128, 0.2)",
                                    color: "var(--crm-ink-2)",
                                    border: "1px solid rgba(107, 114, 128, 0.3)"
                                  }}>
                                    ✅ Finalizado
                                  </span>
                                ) : (
                                  <span style={{
                                    fontSize: "10px",
                                    padding: "2px 7px",
                                    borderRadius: "6px",
                                    fontWeight: 700,
                                    background: "rgba(0, 219, 140, 0.15)",
                                    color: "var(--crm-success)",
                                    border: "1px solid rgba(0, 219, 140, 0.3)"
                                  }}>
                                    🤖 Atendimento por IA
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      }) : (
                        <div style={{padding: "12px 4px"}}>
                          <CrmEmptyState
                            icon={<Inbox size={24} />}
                            title={
                              search || funnelFilter !== "all" || tagFilter !== "all" || priorityFilter !== "all"
                                ? "Nenhuma conversa neste filtro"
                                : !hasConnectedWhatsapp
                                  ? "Conecte seu WhatsApp para começar"
                                  : "Aguardando primeiras mensagens"
                            }
                            description={
                              search || funnelFilter !== "all" || tagFilter !== "all" || priorityFilter !== "all"
                                ? "Não encontramos conversas com os filtros atuais. Limpe a busca para visualizar toda a fila."
                                : !hasConnectedWhatsapp
                                  ? "Escaneie o QR Code na aba WhatsApp para receber mensagens dos clientes em tempo real."
                                  : "Assim que um cliente enviar uma mensagem para o seu WhatsApp conectado, a conversa aparecerá automaticamente aqui."
                            }
                            actionLabel={
                              search || funnelFilter !== "all" || tagFilter !== "all" || priorityFilter !== "all"
                                ? "Limpar filtros"
                                : !hasConnectedWhatsapp
                                  ? "Conectar WhatsApp"
                                  : undefined
                            }
                            onAction={() => {
                              if (search || funnelFilter !== "all" || tagFilter !== "all" || priorityFilter !== "all") {
                                setSearch("");
                                setFunnelFilter("all");
                                setTagFilter("all");
                                setPriorityFilter("all");
                              } else if (!hasConnectedWhatsapp) {
                                setActiveTab("whatsapp");
                              }
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </aside>

                  {/* Coluna Direita: Janela da Conversa */}
                  <article className={`op-card op-thread ${!mobileChatOpen ? "op-mobile-hide" : ""}`} style={{display: "flex", flexDirection: "column"}}>
                    {current ? (
                      <>
                        <div className="op-thread-head">
                          <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", width: "100%"}}>
                            <div style={{display: "flex", alignItems: "center", gap: "10px", minWidth: 0}}>
                              <button
                                type="button"
                                className="op-mobile-back-btn"
                                onClick={() => setMobileChatOpen(false)}
                                style={{
                                  alignItems: "center",
                                  gap: "5px",
                                  background: "var(--crm-card-soft)",
                                  border: "1px solid var(--crm-border)",
                                  borderRadius: "8px",
                                  padding: "6px 11px",
                                  color: "var(--crm-ink)",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  flexShrink: 0
                                }}
                              >
                                <ArrowLeft size={15}/>
                                <span>Conversas</span>
                              </button>

                              {(() => {
                                const activeContact = byContact.get(current.contact_id);
                                return (
                                  <div style={{
                                    width: "44px",
                                    height: "44px",
                                    borderRadius: "50%",
                                    background: "var(--grad-primary)",
                                    display: "grid",
                                    placeItems: "center",
                                    fontWeight: 800,
                                    fontSize: "16px",
                                    color: "#fff",
                                    flexShrink: 0,
                                    overflow: "hidden",
                                    border: "2px solid rgba(236, 72, 153, 0.4)"
                                  }}>
                                    {activeContact?.avatar_url && !failedAvatars[activeContact.id] ? (
                                      <img
                                        src={activeContact.avatar_url}
                                        alt={activeContact.display_name || activeContact.phone || "Foto do contato"}
                                        onError={() => setFailedAvatars(prev => ({ ...prev, [activeContact.id]: true }))}
                                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                                      />
                                    ) : (
                                      (activeContact?.display_name || activeContact?.phone || "C").charAt(0).toUpperCase()
                                    )}
                                  </div>
                                );
                              })()}

                              <div style={{minWidth: 0}}>
                                <strong style={{fontSize: "16px", color: "var(--crm-ink)", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}>
                                  {byContact.get(current.contact_id)?.display_name || byContact.get(current.contact_id)?.phone || "Contato"}
                                </strong>
                                <div style={{fontSize: "12px", color: "var(--crm-muted)", display: "flex", alignItems: "center", gap: "8px", marginTop: "3px", flexWrap: "wrap"}}>
                                  <span style={{fontVariantNumeric: "tabular-nums"}}>+{byContact.get(current.contact_id)?.phone || ""}</span>
                                  {(() => {
                                    const st = getEffectiveStage(current);
                                    if (st === "waiting_human") {
                                      return <span style={{fontSize: "10px", padding: "2px 8px", borderRadius: "8px", fontWeight: 800, background: "rgba(239, 68, 68, 0.22)", color: "var(--crm-danger)", border: "1px solid #ef4444"}}>🚨 Aguardando atendente (IA Pausada)</span>;
                                    }
                                    if (st === "human") {
                                      return <span style={{fontSize: "10px", padding: "2px 8px", borderRadius: "8px", fontWeight: 700, background: "rgba(245, 158, 11, 0.2)", color: "#f59e0b", border: "1px solid rgba(245, 158, 11, 0.4)"}}>👤 Em atendimento humano (IA Pausada)</span>;
                                    }
                                    if (st === "waiting_client") {
                                      return <span style={{fontSize: "10px", padding: "2px 8px", borderRadius: "8px", fontWeight: 700, background: "rgba(14, 165, 233, 0.2)", color: "#7dd3fc", border: "1px solid rgba(14, 165, 233, 0.4)"}}>⏳ Aguardando cliente (IA Pausada)</span>;
                                    }
                                    if (st === "closed") {
                                      return <span style={{fontSize: "10px", padding: "2px 8px", borderRadius: "8px", fontWeight: 700, background: "rgba(107, 114, 128, 0.25)", color: "var(--crm-ink-2)", border: "1px solid rgba(107, 114, 128, 0.4)"}}>✅ Atendimento Finalizado</span>;
                                    }
                                    return <span style={{fontSize: "10px", padding: "2px 8px", borderRadius: "8px", fontWeight: 700, background: "rgba(0, 219, 140, 0.15)", color: "var(--crm-success)", border: "1px solid rgba(0, 219, 140, 0.3)"}}>🤖 Atendimento por IA</span>;
                                  })()}
                                </div>
                              </div>
                            </div>

                            {/* Botões de Ação: Assumir / Finalizar / Devolver para IA */}
                            <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                              {getEffectiveStage(current) !== "human" && (
                                <button
                                  type="button"
                                  className="op-refresh"
                                  style={{
                                    background: "rgba(245, 158, 11, 0.18)",
                                    color: "var(--crm-warn)",
                                    borderColor: "#f59e0b",
                                    fontWeight: 700,
                                    fontSize: "12px",
                                    padding: "7px 13px",
                                    borderRadius: "9px",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px"
                                  }}
                                  disabled={claiming || loading}
                                  onClick={() => void toggleConversationMode(current.id, "human")}
                                >
                                  <Users size={15}/> {claiming ? "Assumindo..." : "Assumir Atendimento"}
                                </button>
                              )}

                              {getEffectiveStage(current) !== "closed" && (
                                <button
                                  type="button"
                                  className="op-refresh"
                                  style={{
                                    background: "rgba(107, 114, 128, 0.2)",
                                    color: "var(--crm-ink-2)",
                                    borderColor: "#6b7280",
                                    fontWeight: 700,
                                    fontSize: "12px",
                                    padding: "7px 13px",
                                    borderRadius: "9px",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px"
                                  }}
                                  disabled={claiming || loading}
                                  onClick={() => void handleSetFunnelStatus(current.id, "closed")}
                                >
                                  <Check size={15}/> Finalizar Atendimento
                                </button>
                              )}

                              {current.mode !== "ai" && (
                                <button
                                  type="button"
                                  className="op-refresh"
                                  style={{
                                    background: "rgba(0, 219, 140, 0.15)",
                                    color: "var(--crm-success)",
                                    borderColor: "#00db8c",
                                    fontWeight: 700,
                                    fontSize: "12px",
                                    padding: "7px 13px",
                                    borderRadius: "9px",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px"
                                  }}
                                  disabled={claiming || loading}
                                  onClick={() => void toggleConversationMode(current.id, "ai")}
                                >
                                  <Bot size={15}/> {claiming ? "Reativando..." : "Devolver atendimento para IA"}
                                </button>
                              )}

                              <button
                                type="button"
                                className="op-refresh"
                                style={{
                                  background: "rgba(168, 85, 247, 0.18)",
                                  color: "#d8b4fe",
                                  borderColor: "#a855f7",
                                  fontWeight: 700,
                                  fontSize: "12px",
                                  padding: "7px 13px",
                                  borderRadius: "9px",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "6px"
                                }}
                                disabled={summaryLoading || loading}
                                onClick={() => void handleSummarizeConversation(current.id)}
                                title="Gerar resumo inteligente em tópicos desta conversa com IA"
                              >
                                <Sparkles size={15}/> {summaryLoading ? "Resumindo..." : "⚡ Resumir com IA"}
                              </button>

                              {/* Buscar dentro da conversa */}
                              <button
                                type="button"
                                className="op-refresh"
                                aria-label="Buscar mensagens nesta conversa"
                                title="Buscar palavra, valor ou endereço dentro desta conversa"
                                onClick={() => {
                                  setChatSearchOpen(prev => !prev);
                                  setChatSearchIdx(0);
                                }}
                                style={{
                                  padding: "7px 10px",
                                  borderRadius: "9px",
                                  background: chatSearchOpen ? "rgba(236, 72, 153, 0.22)" : "var(--crm-border)",
                                  borderColor: chatSearchOpen ? "#ec4899" : "var(--crm-border)",
                                  color: chatSearchOpen ? "#f472b6" : "#e2e8f0",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  fontSize: "12px",
                                  fontWeight: 700
                                }}
                              >
                                <Search size={14} />
                              </button>

                              {/* Fixar conversa no topo */}
                              <button
                                type="button"
                                className="op-refresh"
                                aria-label={pinnedConvs[current.id] ? "Desafixar conversa do topo" : "Fixar conversa no topo"}
                                title={pinnedConvs[current.id] ? "Desafixar conversa do topo" : "Fixar conversa no topo da fila"}
                                onClick={() => togglePinConversation(current.id)}
                                style={{
                                  padding: "7px 10px",
                                  borderRadius: "9px",
                                  background: pinnedConvs[current.id] ? "rgba(236, 72, 153, 0.22)" : "var(--crm-border)",
                                  borderColor: pinnedConvs[current.id] ? "#ec4899" : "var(--crm-border)",
                                  color: pinnedConvs[current.id] ? "#f472b6" : "#e2e8f0",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  fontSize: "12px",
                                  fontWeight: 700
                                }}
                              >
                                {pinnedConvs[current.id] ? <PinOff size={14} /> : <Pin size={14} />}
                              </button>

                              {/* Marcar como não lida */}
                              <button
                                type="button"
                                className="op-refresh"
                                aria-label="Marcar conversa como não lida"
                                title="Marcar esta conversa como não lida para retomar depois"
                                onClick={() => markConversationAsUnread(current.id)}
                                style={{
                                  padding: "7px 10px",
                                  borderRadius: "9px",
                                  background: manualUnreadConvs[current.id] ? "rgba(245, 158, 11, 0.2)" : "var(--crm-border)",
                                  borderColor: manualUnreadConvs[current.id] ? "#f59e0b" : "var(--crm-border)",
                                  color: manualUnreadConvs[current.id] ? "#fcd34d" : "#e2e8f0",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  fontSize: "12px",
                                  fontWeight: 700
                                }}
                              >
                                <Mail size={14} />
                              </button>
                            </div>
                          </div>

                          {/* Linha Inferior: Seletor de Estado, Prioridade, Etiqueta Comercial e Pesquisa de Satisfação */}
                          <div style={{display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", paddingTop: "6px"}}>
                            <div style={{display: "flex", alignItems: "center", gap: "6px"}}>
                              <span style={{fontSize: "11px", color: "var(--crm-muted)", fontWeight: 700, textTransform: "uppercase"}}>Estado:</span>
                              <select
                                value={getEffectiveStage(current)}
                                onChange={e => {
                                  const nextVal = e.target.value;
                                  if (nextVal === "ai" && current.mode !== "ai") {
                                    void toggleConversationMode(current.id, "ai");
                                  } else {
                                    void handleSetFunnelStatus(current.id, nextVal);
                                  }
                                }}
                                style={{
                                  padding: "5px 10px",
                                  borderRadius: "8px",
                                  background: "var(--crm-card)",
                                  border: "1px solid #3d345c",
                                  color: "var(--crm-ink)",
                                  fontSize: "12px",
                                  fontWeight: 600,
                                  cursor: "pointer"
                                }}
                              >
                                <option value="ai">🤖 Atendimento por IA</option>
                                <option value="waiting_human">🚨 Aguardando atendente</option>
                                <option value="human">👤 Em atendimento humano</option>
                                <option value="waiting_client">⏳ Aguardando cliente</option>
                                <option value="closed">✅ Finalizado</option>
                              </select>
                            </div>

                            {/* Seletor de Prioridade (Business+) */}
                            {featureStates.conversation_priority?.state !== "locked_by_plan" && !canUseFeature("conversation_priority") ? (<FeatureUnavailable feature={featureStates.conversation_priority} />) : canUseFeature("conversation_priority") ? (
                              <div style={{display: "flex", alignItems: "center", gap: "6px"}}>
                                <span style={{fontSize: "11px", color: "var(--crm-muted)", fontWeight: 700, textTransform: "uppercase"}}>Prioridade:</span>
                                <select
                                  value={current.priority || "normal"}
                                  onChange={e => void handleSetConversationPriority(current.id, e.target.value as "low" | "normal" | "high" | "urgent")}
                                  style={{
                                    padding: "5px 10px",
                                    borderRadius: "8px",
                                    background: "var(--crm-card)",
                                    border: "1px solid #3d345c",
                                    color: "var(--crm-ink)",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    cursor: "pointer"
                                  }}
                                >
                                  <option value="low">🟢 Baixa</option>
                                  <option value="normal">⚡ Normal</option>
                                  <option value="high">🔥 Alta</option>
                                  <option value="urgent">🚨 Urgente</option>
                                </select>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openUpgradeRequest("Profissional", "Definir Prioridade nos Atendimentos")}
                                style={{padding: "4px 10px", borderRadius: "8px", background: "rgba(245,158,11,0.12)", border: "1px dashed #f59e0b", color: "var(--crm-warn)", fontSize: "11px", fontWeight: 700, cursor: "pointer"}}
                              >
                                🔒 Prioridade (Profissional)
                              </button>
                            )}

                            {/* Seletor de Etiqueta Comercial (Business+) */}
                            {featureStates.commercial_tags?.state !== "locked_by_plan" && !canUseFeature("commercial_tags") ? (<FeatureUnavailable feature={featureStates.commercial_tags} />) : canUseFeature("commercial_tags") ? (
                              <div style={{display: "flex", alignItems: "center", gap: "6px"}}>
                                <Tag size={13} color="#aba8bf"/>
                                <select
                                  value={byContact.get(current.contact_id) ? contactTagMap.get(current.contact_id) || "" : ""}
                                  onChange={e => void handleSetCommercialTag(current.contact_id, e.target.value)}
                                  style={{
                                    padding: "5px 10px",
                                    borderRadius: "8px",
                                    background: "var(--crm-card)",
                                    border: "1px solid #3d345c",
                                    color: "var(--crm-ink)",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    cursor: "pointer"
                                  }}
                                >
                                  <option value="">Sem Etiqueta Comercial</option>
                                  {data?.tags?.map(t => (
                                    <option key={t.id} value={t.id}>🏷️ {t.name}</option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openUpgradeRequest("Profissional", "Classificar clientes com Etiquetas Comerciais")}
                                style={{padding: "4px 10px", borderRadius: "8px", background: "rgba(245,158,11,0.12)", border: "1px dashed #f59e0b", color: "var(--crm-warn)", fontSize: "11px", fontWeight: 700, cursor: "pointer"}}
                              >
                                🔒 Etiquetas (Profissional)
                              </button>
                            )}

                            {/* Pesquisa de Satisfação (Business+) */}
                            {featureStates.satisfaction_survey?.state !== "locked_by_plan" && !canUseFeature("satisfaction_survey") ? (<FeatureUnavailable feature={featureStates.satisfaction_survey} />) : canUseFeature("satisfaction_survey") ? (
                              current.satisfaction ? (
                                <span style={{fontSize: "11px", padding: "4px 10px", borderRadius: "8px", background: "rgba(251,191,36,0.16)", border: "1px solid #fbbf24", color: "var(--crm-warn)", fontWeight: 800}}>
                                  ★ Satisfação: {current.satisfaction.rating}/5 {current.satisfaction.comment ? `("${current.satisfaction.comment}")` : ""}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setSurveyOpen(v => !v)}
                                  style={{padding: "4px 10px", borderRadius: "8px", background: "rgba(251,191,36,0.16)", border: "1px solid #fbbf24", color: "var(--crm-warn)", fontSize: "11px", fontWeight: 800, cursor: "pointer"}}
                                >
                                  ⭐ Avaliar Satisfação (1-5)
                                </button>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => openUpgradeRequest("Profissional", "Registrar Pesquisa de Satisfação (1 a 5 estrelas)")}
                                style={{padding: "4px 10px", borderRadius: "8px", background: "rgba(245,158,11,0.12)", border: "1px dashed #f59e0b", color: "var(--crm-warn)", fontSize: "11px", fontWeight: 700, cursor: "pointer"}}
                              >
                                🔒 Satisfação (Profissional)
                              </button>
                            )}

                            {/* Botão de Excluir Conversa Inteira */}
                            <button
                              type="button"
                              onClick={() => void handleDeleteConversation(current.id)}
                              style={{
                                marginLeft: "auto",
                                padding: "4px 10px",
                                borderRadius: "8px",
                                background: "rgba(239, 68, 68, 0.12)",
                                border: "1px solid rgba(239, 68, 68, 0.35)",
                                color: "var(--crm-danger)",
                                fontSize: "11px",
                                fontWeight: 700,
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "5px"
                              }}
                              title="Excluir todo o histórico desta conversa"
                            >
                              <Trash2 size={12} />
                              <span>Excluir Conversa</span>
                            </button>
                          </div>

                          {/* Formulário Inline de Pesquisa de Satisfação */}
                          {surveyOpen && !current.satisfaction && (
                            <form onSubmit={e => void handleSubmitSatisfactionSurvey(e)} style={{marginTop: "10px", padding: "12px", borderRadius: "10px", background: "#141022", border: "1px solid #fbbf24", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap"}}>
                              <strong style={{fontSize: "12px", color: "var(--crm-warn)"}}>Nota de Satisfação (1 a 5):</strong>
                              <div style={{display: "flex", gap: "4px"}}>
                                {[1, 2, 3, 4, 5].map(n => (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => setSurveyRating(n)}
                                    style={{
                                      padding: "4px 8px",
                                      borderRadius: "6px",
                                      border: "1px solid #fbbf24",
                                      background: surveyRating >= n ? "#fbbf24" : "transparent",
                                      color: surveyRating >= n ? "#111" : "#fde68a",
                                      fontWeight: 800,
                                      fontSize: "12px",
                                      cursor: "pointer"
                                    }}
                                  >
                                    {n} ★
                                  </button>
                                ))}
                              </div>
                              <input
                                type="text"
                                placeholder="Comentário opcional do atendimento..."
                                value={surveyComment}
                                onChange={e => setSurveyComment(e.target.value)}
                                style={{flex: 1, minWidth: "180px", padding: "6px 10px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "12px"}}
                              />
                              <button type="submit" disabled={savingSurvey} className="op-primary" style={{padding: "6px 12px", borderRadius: "8px", fontSize: "12px", fontWeight: 700}}>
                                {savingSurvey ? "Salvando..." : "Registrar Nota"}
                              </button>
                            </form>
                          )}
                        </div>

                        {/* RESUMO INTELIGENTE DA CONVERSA COM IA */}
                        {summaryOpen && (
                          <div style={{
                            background: "linear-gradient(135deg, rgba(168, 85, 247, 0.16) 0%, rgba(59, 130, 246, 0.1) 100%)",
                            border: "1px solid rgba(168, 85, 247, 0.45)",
                            borderRadius: "12px",
                            padding: "14px 16px",
                            margin: "12px 0 0",
                            display: "flex",
                            flexDirection: "column",
                            gap: "8px",
                            boxShadow: "0 4px 16px rgba(168, 85, 247, 0.15)"
                          }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <Sparkles size={16} color="#d8b4fe" />
                                <strong style={{ color: "#f3e8ff", fontSize: "13px" }}>Resumo Inteligente da Conversa (IA)</strong>
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                {conversationSummary && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(conversationSummary);
                                      setSummaryCopied(true);
                                      setTimeout(() => setSummaryCopied(false), 2000);
                                    }}
                                    style={{
                                      background: "rgba(255, 255, 255, 0.1)",
                                      border: "1px solid var(--crm-border)",
                                      color: summaryCopied ? "#34d399" : "#e9d5ff",
                                      padding: "3px 8px",
                                      borderRadius: "6px",
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "4px"
                                    }}
                                  >
                                    {summaryCopied ? <Check size={12} /> : <Copy size={12} />}
                                    <span>{summaryCopied ? "Copiado!" : "Copiar"}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setSummaryOpen(false)}
                                  style={{
                                    background: "transparent",
                                    border: "none",
                                    color: "var(--crm-muted)",
                                    fontSize: "16px",
                                    cursor: "pointer",
                                    padding: "0 4px",
                                    lineHeight: 1
                                  }}
                                  title="Fechar Resumo"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                            <div style={{
                              fontSize: "12px",
                              lineHeight: "1.6",
                              color: "var(--crm-ink-2)",
                              whiteSpace: "pre-line",
                              background: "var(--crm-card-soft)",
                              padding: "10px 12px",
                              borderRadius: "8px",
                              border: "1px solid var(--crm-border)"
                            }}>
                              {summaryLoading ? "Analisando histórico e gerando tópicos com inteligência artificial..." : conversationSummary || "Sem resumo disponível."}
                            </div>
                          </div>
                        )}

                        {/* ALERTA DE TRANSFERÊNCIA PARA HUMANO / AGUARDANDO ATENDENTE */}
                        {(getEffectiveStage(current) === "waiting_human" || current.status === "urgent") && (
                          <div style={{
                            background: "linear-gradient(135deg, rgba(239, 68, 68, 0.18), rgba(185, 28, 28, 0.1))",
                            border: "1px solid rgba(239, 68, 68, 0.55)",
                            borderRadius: "12px",
                            padding: "12px 16px",
                            margin: "12px 0 0",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: "10px"
                          }}>
                            <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                              <div style={{background: "rgba(239, 68, 68, 0.25)", border: "1px solid #ef4444", borderRadius: "8px", width: "32px", height: "32px", display: "grid", placeItems: "center", color: "var(--crm-danger)", flexShrink: 0}}>
                                <ShieldAlert size={17} />
                              </div>
                              <div>
                                <strong style={{color: "var(--crm-danger)", fontSize: "13px", display: "block"}}>
                                  Cliente aguardando atendente humano
                                </strong>
                                <span style={{color: "#fee2e2", fontSize: "12px"}}>
                                  Motivo: <strong>{data?.escalations?.[current.id]?.reason || "Solicitação de atendimento humano"}</strong>
                                  {" · "}A IA pausou as respostas automáticas nesta conversa.
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="op-refresh"
                              style={{background: "#ef4444", color: "#fff", borderColor: "#ef4444", fontSize: "12px", fontWeight: 800, padding: "7px 14px", borderRadius: "8px"}}
                              onClick={() => void toggleConversationMode(current.id, "human")}
                            >
                              <Users size={14} /> Assumir Conversa Agora
                            </button>
                          </div>
                        )}

                        {handoffNotice && (
                          <div style={{
                            background: "linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(217, 119, 6, 0.08))",
                            border: "1px solid rgba(245, 158, 11, 0.4)",
                            borderRadius: "12px",
                            padding: "12px 16px",
                            margin: "12px 0 0"
                          }}>
                            <div style={{color: "#f59e0b", fontSize: "12px", fontWeight: 800, textTransform: "uppercase", display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px"}}>
                              <Users size={15}/> Status do Atendimento
                            </div>
                            <p style={{margin: 0, color: "var(--crm-ink)", fontSize: "13px", lineHeight: "1.5", whiteSpace: "pre-wrap"}}>
                              {handoffNotice}
                            </p>
                          </div>
                        )}

                        {/* BARRA DE BUSCA DENTRO DA CONVERSA ABERTA */}
                        {chatSearchOpen && (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "8px 12px",
                              marginTop: "10px",
                              borderRadius: "10px",
                              background: "var(--crm-card)",
                              border: "1px solid rgba(236, 72, 153, 0.4)"
                            }}
                          >
                            <Search size={15} color="var(--crm-accent)" />
                            <input
                              type="text"
                              autoFocus
                              aria-label="Pesquisar texto nesta conversa"
                              placeholder="Buscar palavra, endereço, valor ou comprovante nesta conversa..."
                              value={chatSearchQuery}
                              onChange={e => {
                                setChatSearchQuery(e.target.value);
                                setChatSearchIdx(0);
                              }}
                              onKeyDown={e => {
                                if (e.key === "Enter" && chatSearchMatches.length > 0) {
                                  e.preventDefault();
                                  setChatSearchIdx(prev => (prev + 1) % chatSearchMatches.length);
                                }
                                if (e.key === "Escape") {
                                  setChatSearchOpen(false);
                                  setChatSearchQuery("");
                                }
                              }}
                              style={{
                                flex: 1,
                                background: "transparent",
                                border: "none",
                                outline: "none",
                                color: "var(--crm-ink)",
                                fontSize: "13px"
                              }}
                            />
                            {chatSearchQuery.trim() && (
                              <span style={{fontSize: "11.5px", color: "var(--crm-ink-2)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums"}}>
                                {chatSearchMatches.length > 0
                                  ? `${Math.min(chatSearchIdx + 1, chatSearchMatches.length)} / ${chatSearchMatches.length}`
                                  : "0 resultados"}
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label="Ocorrência anterior"
                              disabled={chatSearchMatches.length === 0}
                              onClick={() => setChatSearchIdx(prev => (prev - 1 + chatSearchMatches.length) % chatSearchMatches.length)}
                              style={{background: "var(--crm-card-soft)", border: "none", borderRadius: "6px", color: "var(--crm-ink)", padding: "4px", display: "grid", placeItems: "center", cursor: "pointer"}}
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              aria-label="Próxima ocorrência"
                              disabled={chatSearchMatches.length === 0}
                              onClick={() => setChatSearchIdx(prev => (prev + 1) % chatSearchMatches.length)}
                              style={{background: "var(--crm-card-soft)", border: "none", borderRadius: "6px", color: "var(--crm-ink)", padding: "4px", display: "grid", placeItems: "center", cursor: "pointer"}}
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              aria-label="Fechar busca na conversa"
                              onClick={() => {
                                setChatSearchOpen(false);
                                setChatSearchQuery("");
                              }}
                              style={{background: "transparent", border: "none", color: "var(--crm-muted)", padding: "4px", display: "grid", placeItems: "center", cursor: "pointer"}}
                            >
                              <X size={15} />
                            </button>
                          </div>
                        )}

                        <div className="op-bubbles">
                          {timelineItems.length ? timelineItems.map((item, idx) => {
                            const prevDayKey = idx > 0 ? dateDayKey(timelineItems[idx - 1].created_at) : "";
                            const curDayKey = dateDayKey(item.created_at);
                            const showDateDivider = Boolean(curDayKey && curDayKey !== prevDayKey);
                            const isActiveSearchMatch =
                              chatSearchOpen &&
                              chatSearchMatches.length > 0 &&
                              chatSearchMatches[Math.min(chatSearchIdx, chatSearchMatches.length - 1)] === item.id;

                            if (item.kind === "note") {
                              const n = item.note;
                              return (
                                <div key={`note-${n.id}`} id={`chat-item-${n.id}`} style={{display: "flex", flexDirection: "column", gap: "10px", width: "100%"}}>
                                  {showDateDivider && (
                                    <div style={{display: "flex", justifyContent: "center", margin: "6px 0"}}>
                                      <span style={{padding: "4px 12px", borderRadius: "999px", fontSize: "11px", fontWeight: 700, background: "var(--crm-card-soft)", border: "1px solid rgba(255, 255, 255, 0.1)", color: "var(--crm-ink-2)"}}>
                                        {formatDateDividerLabel(n.created_at)}
                                      </span>
                                    </div>
                                  )}
                                  <div
                                    style={{
                                      alignSelf: "center",
                                      width: "min(92%, 520px)",
                                      padding: "10px 14px",
                                      borderRadius: "12px",
                                      background: "linear-gradient(135deg, rgba(245, 158, 11, 0.16), rgba(217, 119, 6, 0.10))",
                                      border: isActiveSearchMatch ? "2px solid #eab308" : "1px solid rgba(217, 119, 6, 0.45)",
                                      color: "var(--crm-ink)",
                                      boxShadow: "0 2px 10px rgba(15, 23, 42, 0.08)"
                                    }}
                                  >
                                    <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "5px"}}>
                                      <span style={{display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11px", fontWeight: 800, color: "var(--crm-warn)", textTransform: "uppercase", letterSpacing: "0.3px"}}>
                                        <StickyNote size={13} /> Nota Interna da Equipe · Invisível para o cliente
                                      </span>
                                      <button
                                        type="button"
                                        aria-label="Apagar nota interna"
                                        title="Apagar nota interna"
                                        onClick={() => void handleDeleteInternalNote(n.id)}
                                        style={{background: "transparent", border: "none", color: "var(--crm-muted)", cursor: "pointer", padding: "2px 4px", display: "inline-flex", alignItems: "center"}}
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                    <p style={{margin: 0, fontSize: "13.5px", lineHeight: "1.5", whiteSpace: "pre-wrap", color: "var(--crm-ink)"}}>
                                      {renderHighlightedText(n.body, chatSearchOpen ? chatSearchQuery : "")}
                                    </p>
                                    <small style={{display: "block", fontSize: "10px", color: "var(--crm-muted)", textAlign: "right", marginTop: "5px", fontVariantNumeric: "tabular-nums"}}>
                                      {dateTime(n.created_at)}
                                    </small>
                                  </div>
                                </div>
                              );
                            }

                            const m = item.msg;
                            const senderLabel = m.sender_type === "human" ? "Atendente Humano" : m.sender_type === "agent" ? "Novaes CRM IA" : (byContact.get(current.contact_id)?.display_name || "Cliente");
                            const deliveryStatus = String(m.delivery_status || "sent").toLowerCase();

                            return (
                              <div key={m.id} id={`chat-item-${m.id}`} style={{display: "flex", flexDirection: "column", gap: "10px", width: "100%"}}>
                                {showDateDivider && (
                                  <div style={{display: "flex", justifyContent: "center", margin: "6px 0"}}>
                                    <span style={{padding: "4px 12px", borderRadius: "999px", fontSize: "11px", fontWeight: 700, background: "var(--crm-card-soft)", border: "1px solid rgba(255, 255, 255, 0.1)", color: "var(--crm-ink-2)"}}>
                                      {formatDateDividerLabel(m.created_at)}
                                    </span>
                                  </div>
                                )}
                                <div
                                  className={m.direction === "outbound" ? "op-message sent" : "op-message"}
                                  style={{
                                    maxWidth: "80%",
                                    alignSelf: m.direction === "outbound" ? "flex-end" : "flex-start",
                                    padding: "11px 15px",
                                    borderRadius: m.direction === "outbound" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                                    background: m.direction === "outbound"
                                      ? (m.sender_type === "human"
                                          ? "linear-gradient(135deg, #26173a, #3e1b52)"
                                          : "var(--grad-primary)")
                                      : "#181427",
                                    border: isActiveSearchMatch ? "2px solid #fde047" : "1px solid",
                                    borderColor: isActiveSearchMatch
                                      ? "#fde047"
                                      : m.direction === "outbound"
                                        ? (m.sender_type === "human" ? "rgba(168, 85, 247, 0.45)" : "#ec4899")
                                        : "var(--crm-border)",
                                    boxShadow: m.direction === "outbound" ? "0 4px 12px rgba(0, 0, 0, 0.25)" : "none"
                                  }}
                                >
                                  <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px", gap: "8px"}}>
                                    <span style={{
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      color: m.direction === "outbound" ? "#fff" : "#9ca3af"
                                    }}>
                                      {m.sender_type === "human" ? "👤 Atendente Humano" : m.sender_type === "agent" ? "🤖 Novaes CRM IA" : "📱 Cliente"}
                                    </span>
                                    <div style={{display: "inline-flex", alignItems: "center", gap: "4px"}}>
                                      <button
                                        type="button"
                                        aria-label="Responder citando esta mensagem"
                                        title="Responder citando esta mensagem no WhatsApp"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setComposerMode("whatsapp");
                                          setReplyingTo({
                                            id: m.id,
                                            externalId: m.external_id ?? null,
                                            body: m.body,
                                            direction: m.direction,
                                            senderLabel
                                          });
                                        }}
                                        style={{
                                          background: "transparent",
                                          border: "none",
                                          color: m.direction === "outbound" ? "rgba(255, 255, 255, 0.65)" : "var(--crm-muted)",
                                          cursor: "pointer",
                                          padding: "2px 4px",
                                          display: "inline-flex",
                                          alignItems: "center"
                                        }}
                                        onMouseEnter={(e) => (e.currentTarget.style.color = "#f472b6")}
                                        onMouseLeave={(e) => (e.currentTarget.style.color = m.direction === "outbound" ? "rgba(255, 255, 255, 0.65)" : "var(--crm-muted)")}
                                      >
                                        <Reply size={12} />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label="Apagar esta mensagem"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleDeleteMessage(m.id);
                                        }}
                                        style={{
                                          background: "transparent",
                                          border: "none",
                                          color: m.direction === "outbound" ? "rgba(255, 255, 255, 0.55)" : "var(--crm-muted)",
                                          cursor: "pointer",
                                          padding: "2px 4px",
                                          display: "inline-flex",
                                          alignItems: "center"
                                        }}
                                        onMouseEnter={(e) => (e.currentTarget.style.color = "#f87171")}
                                        onMouseLeave={(e) => (e.currentTarget.style.color = m.direction === "outbound" ? "rgba(255, 255, 255, 0.55)" : "var(--crm-muted)")}
                                        title="Apagar esta mensagem"
                                      >
                                        <Trash2 size={11} />
                                      </button>
                                    </div>
                                  </div>
                                  {(() => {
                                    const rawBody = (m.body || "").trim();
                                    const searchQ = chatSearchOpen ? chatSearchQuery : "";

                                    // Render quoted reply header if message starts with `> [label]: text\n`
                                    let quoteHeader: { label: string; text: string } | null = null;
                                    let trimmed = rawBody;
                                    const quoteMatch = rawBody.match(/^>\s*\[([^\]]+)\]:\s*([^\n]+)\n?([\s\S]*)$/);
                                    if (quoteMatch) {
                                      quoteHeader = { label: quoteMatch[1], text: quoteMatch[2] };
                                      trimmed = (quoteMatch[3] || "").trim();
                                    }

                                    const quoteBlock = quoteHeader ? (
                                      <div style={{
                                        marginBottom: "7px",
                                        padding: "6px 10px",
                                        borderRadius: "8px",
                                        background: "var(--crm-card-soft)",
                                        borderLeft: "3px solid #f472b6",
                                        fontSize: "12px",
                                        color: "var(--crm-ink-2)"
                                      }}>
                                        <strong style={{display: "block", fontSize: "11px", color: "#f9a8d4", marginBottom: "2px"}}>
                                          {quoteHeader.label}
                                        </strong>
                                        <span style={{opacity: 0.9}}>{renderHighlightedText(quoteHeader.text, searchQ)}</span>
                                      </div>
                                    ) : null;

                                    const audioMatch = trimmed.match(/(https?:\/\/[^\s]+\.(?:mp3|ogg|wav|m4a|aac)(?:\?[^\s]*)?)/i) ||
                                                       trimmed.match(/^\[(?:Áudio|Audio)\]\s*(https?:\/\/[^\s]+)/i);
                                    if (audioMatch) {
                                      const audioUrl = audioMatch[1];
                                      const textPart = trimmed.replace(audioMatch[0], "").trim();
                                      return (
                                        <div style={{display: "flex", flexDirection: "column", gap: "6px"}}>
                                          {quoteBlock}
                                          <audio controls src={audioUrl} style={{width: "100%", maxWidth: "260px", height: "36px"}} />
                                          {textPart && <p style={{margin: 0, fontSize: "14px", lineHeight: "1.5", whiteSpace: "pre-wrap"}}>{renderHighlightedText(textPart, searchQ)}</p>}
                                        </div>
                                      );
                                    }
                                    const imageMatch = trimmed.match(/(https?:\/\/[^\s]+\.(?:jpg|jpeg|png|webp|gif)(?:\?[^\s]*)?)/i) ||
                                                       trimmed.match(/^\[(?:Imagem|Image)\]\s*(https?:\/\/[^\s]+)/i);
                                    if (imageMatch) {
                                      const imgUrl = imageMatch[1];
                                      const textPart = trimmed.replace(imageMatch[0], "").trim();
                                      return (
                                        <div style={{display: "flex", flexDirection: "column", gap: "6px"}}>
                                          {quoteBlock}
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setLightboxZoom(1);
                                              setLightboxImage({ url: imgUrl, alt: textPart || "Imagem do atendimento" });
                                            }}
                                            title="Clique para abrir em tela cheia com zoom e download"
                                            style={{padding: 0, border: "none", background: "transparent", cursor: "zoom-in", textAlign: "left"}}
                                          >
                                            <img src={imgUrl} alt="Mídia recebida" style={{maxWidth: "100%", maxHeight: "240px", borderRadius: "8px", objectFit: "cover", border: "1px solid var(--crm-border)", display: "block"}} />
                                          </button>
                                          {textPart && <p style={{margin: 0, fontSize: "14px", lineHeight: "1.5", whiteSpace: "pre-wrap"}}>{renderHighlightedText(textPart, searchQ)}</p>}
                                        </div>
                                      );
                                    }
                                    return (
                                      <>
                                        {quoteBlock}
                                        <p style={{margin: 0, fontSize: "14px", lineHeight: "1.5", whiteSpace: "pre-wrap"}}>{renderHighlightedText(trimmed, searchQ)}</p>
                                      </>
                                    );
                                  })()}
                                  <small style={{display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "4px", fontSize: "10px", color: m.direction === "outbound" ? "rgba(255,255,255,0.78)" : "var(--crm-muted)", marginTop: "6px", fontVariantNumeric: "tabular-nums"}}>
                                    <span>{dateTime(m.created_at)}</span>
                                    {m.direction === "outbound" && (
                                      deliveryStatus === "failed" ? (
                                        <span
                                          title="O WhatsApp recusou a entrega desta mensagem"
                                          style={{display: "inline-flex", alignItems: "center", gap: "3px", color: "#fca5a5", fontWeight: 700}}
                                        >
                                          <AlertTriangle size={12} />
                                          <span>Não entregue</span>
                                        </span>
                                      ) : (
                                        <span
                                          title={deliveryStatus === "read" ? "Lida pelo cliente" : deliveryStatus === "delivered" ? "Entregue no WhatsApp" : "Enviada"}
                                          style={{display: "inline-flex", alignItems: "center", color: deliveryStatus === "read" ? "#38bdf8" : "rgba(255, 255, 255, 0.72)"}}
                                        >
                                          {deliveryStatus === "read" || deliveryStatus === "delivered" ? (
                                            <CheckCheck size={13} />
                                          ) : (
                                            <Check size={12} />
                                          )}
                                        </span>
                                      )
                                    )}
                                  </small>
                                </div>
                              </div>
                            );
                          }) : (
                            <CrmEmptyState
                              icon={<MessageCircle size={24} />}
                              title="Conversa sem mensagens registradas"
                              description="Envie a primeira mensagem, imagem ou áudio abaixo para iniciar o atendimento pelo WhatsApp."
                            />
                          )}
                          <div ref={messagesEndRef} />
                        </div>

                        {/* CAMPO DE RESPOSTA DIRETA DO ATENDENTE HUMANO + NOTA INTERNA + REPLY + MÍDIAS */}
                        <form
                          onSubmit={e => {
                            e.preventDefault();
                            void handleSendHumanMessage();
                          }}
                          style={{
                            borderTop: "1px solid var(--crm-border)",
                            paddingTop: "10px",
                            marginTop: "8px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "8px"
                          }}
                        >
                          {/* SELETOR: RESPONDER NO WHATSAPP vs NOTA INTERNA PRIVADA */}
                          <div style={{display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap"}}>
                            <button
                              type="button"
                              onClick={() => setComposerMode("whatsapp")}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "6px",
                                padding: "5px 11px",
                                borderRadius: "8px",
                                fontSize: "12px",
                                fontWeight: 700,
                                cursor: "pointer",
                                background: composerMode === "whatsapp" ? "rgba(236, 72, 153, 0.2)" : "rgba(255, 255, 255, 0.04)",
                                border: composerMode === "whatsapp" ? "1px solid rgba(236, 72, 153, 0.55)" : "1px solid rgba(255, 255, 255, 0.1)",
                                color: composerMode === "whatsapp" ? "#fff" : "#94a3b8"
                              }}
                            >
                              <MessageCircle size={13} /> Responder no WhatsApp
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setComposerMode("note");
                                setReplyingTo(null);
                              }}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "6px",
                                padding: "5px 11px",
                                borderRadius: "8px",
                                fontSize: "12px",
                                fontWeight: 700,
                                cursor: "pointer",
                                background: composerMode === "note" ? "rgba(245, 158, 11, 0.22)" : "rgba(255, 255, 255, 0.04)",
                                border: composerMode === "note" ? "1px solid rgba(251, 191, 36, 0.6)" : "1px solid rgba(255, 255, 255, 0.1)",
                                color: composerMode === "note" ? "#fde68a" : "#94a3b8"
                              }}
                            >
                              <StickyNote size={13} /> Nota Interna (Equipe)
                            </button>
                            {composerMode === "note" && (
                              <span style={{fontSize: "11.5px", color: "var(--crm-warn)"}}>
                                🔒 Invisível para o cliente — salva apenas no histórico interno.
                              </span>
                            )}
                          </div>

                          {composerMode === "whatsapp" && (
                            <QuickRepliesSection
                              quickReplies={quickReplies}
                              allowed={canUseFeature("quick_replies")}
                              onSelectReply={bodyText => setHumanInput(bodyText)}
                              onSaveReply={handleSaveQuickReply}
                              onDeleteReply={handleDeleteQuickReply}
                              onRequestUpgrade={() => openUpgradeRequest("Profissional", "Ativar Respostas Rápidas")}
                            />
                          )}
                          {composerMode === "whatsapp" && current.mode === "ai" && (
                            <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12px", color: "var(--crm-ink-2)", background: "rgba(0, 219, 140, 0.08)", border: "1px solid rgba(0, 219, 140, 0.25)", padding: "7px 12px", borderRadius: "8px", flexWrap: "wrap", gap: "8px"}}>
                              <span>🤖 A IA está ativa nesta conversa. Ao enviar uma resposta abaixo ou clicar em <strong>Assumir Atendimento</strong>, a IA será pausada automaticamente.</span>
                            </div>
                          )}

                          {/* PRÉVIA DA MENSAGEM CITADA (REPLY) */}
                          {composerMode === "whatsapp" && replyingTo && (
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "10px",
                                padding: "8px 12px",
                                borderRadius: "10px",
                                background: "rgba(236, 72, 153, 0.1)",
                                borderLeft: "3px solid #ec4899",
                                border: "1px solid rgba(236, 72, 153, 0.3)"
                              }}
                            >
                              <div style={{minWidth: 0, flex: 1}}>
                                <strong style={{display: "flex", alignItems: "center", gap: "5px", fontSize: "11.5px", color: "#f9a8d4"}}>
                                  <Reply size={12} /> Respondendo a {replyingTo.senderLabel}
                                </strong>
                                <p style={{margin: "2px 0 0", fontSize: "12.5px", color: "var(--crm-ink-2)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
                                  {replyingTo.body}
                                </p>
                              </div>
                              <button
                                type="button"
                                aria-label="Cancelar resposta citada"
                                onClick={() => setReplyingTo(null)}
                                style={{background: "transparent", border: "none", color: "var(--crm-ink-2)", cursor: "pointer", padding: "4px", display: "grid", placeItems: "center"}}
                              >
                                <X size={15} />
                              </button>
                            </div>
                          )}

                          {/* PRÉVIA DE MÍDIA ANEXADA (IMAGEM, ÁUDIO OU DOCUMENTO) */}
                          {pendingMedia && (
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: "8px",
                                padding: "10px 12px",
                                borderRadius: "12px",
                                background: "rgba(236, 72, 153, 0.08)",
                                border: "1px solid rgba(236, 72, 153, 0.35)"
                              }}
                            >
                              <div style={{display: "flex", alignItems: "center", gap: "12px"}}>
                                {pendingMedia.mediatype === "image" ? (
                                  <img
                                    src={pendingMedia.previewUrl}
                                    alt="Prévia da imagem selecionada"
                                    style={{width: "56px", height: "56px", borderRadius: "8px", objectFit: "cover", border: "1px solid var(--crm-border)", flexShrink: 0}}
                                  />
                                ) : pendingMedia.mediatype === "audio" ? (
                                  <div style={{display: "flex", alignItems: "center", gap: "8px", flex: 1, minWidth: 0}}>
                                    <FileAudio size={20} color="var(--crm-accent)" style={{flexShrink: 0}} />
                                    <audio controls src={pendingMedia.previewUrl} style={{height: "34px", maxWidth: "240px", width: "100%"}} />
                                  </div>
                                ) : (
                                  <div style={{width: "42px", height: "42px", borderRadius: "10px", background: "var(--crm-card-soft)", display: "grid", placeItems: "center", flexShrink: 0}}>
                                    <FileText size={20} color="var(--crm-accent)" />
                                  </div>
                                )}
                                <div style={{flex: 1, minWidth: 0}}>
                                  <strong style={{display: "block", fontSize: "13px", color: "var(--crm-ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
                                    {pendingMedia.fileName}
                                  </strong>
                                  <small style={{color: "var(--crm-ink-2)", fontSize: "11.5px"}}>
                                    {pendingMedia.mediatype === "image" ? "Imagem pronta para envio" : pendingMedia.mediatype === "audio" ? "Áudio pronto para envio" : "Documento pronto para envio"} · {(pendingMedia.sizeBytes / 1024).toFixed(0)} KB
                                  </small>
                                </div>
                                <button
                                  type="button"
                                  onClick={clearPendingMedia}
                                  disabled={sendingHumanMsg}
                                  aria-label="Remover mídia anexada"
                                  style={{
                                    width: "36px",
                                    height: "36px",
                                    borderRadius: "8px",
                                    background: "var(--crm-card-soft)",
                                    border: "1px solid var(--crm-border)",
                                    color: "var(--crm-danger)",
                                    display: "grid",
                                    placeItems: "center",
                                    cursor: "pointer",
                                    flexShrink: 0
                                  }}
                                >
                                  <X size={16} />
                                </button>
                              </div>
                              {uploadProgress !== null && (
                                <div style={{display: "flex", flexDirection: "column", gap: "4px"}}>
                                  <div style={{display: "flex", justifyContent: "space-between", fontSize: "11.5px", color: "#f5d0fe", fontWeight: 700}}>
                                    <span>Enviando arquivo para o WhatsApp...</span>
                                    <span>{uploadProgress}%</span>
                                  </div>
                                  <div className="nw-upload-progress" role="progressbar" aria-valuenow={uploadProgress} aria-valuemin={0} aria-valuemax={100}>
                                    <div className="nw-upload-progress-bar" style={{width: `${uploadProgress}%`}} />
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          <div style={{display: "flex", gap: "8px", alignItems: "flex-end"}}>
                            {composerMode === "whatsapp" && (
                              <>
                                <input
                                  ref={mediaFileInputRef}
                                  type="file"
                                  accept="image/*,audio/*,.pdf,.doc,.docx,.txt"
                                  onChange={handleSelectMediaFile}
                                  style={{display: "none"}}
                                  aria-hidden="true"
                                />
                                <button
                                  type="button"
                                  onClick={() => mediaFileInputRef.current?.click()}
                                  disabled={sendingHumanMsg || !hasConnectedWhatsapp}
                                  aria-label="Anexar imagem, áudio ou documento"
                                  title="Anexar imagem, áudio ou documento (até 6 MB)"
                                  className="nw-btn nw-btn-secondary"
                                  style={{
                                    minWidth: "44px",
                                    width: "44px",
                                    height: "44px",
                                    padding: 0,
                                    borderRadius: "10px",
                                    flexShrink: 0
                                  }}
                                >
                                  <Paperclip size={18} />
                                </button>
                              </>
                            )}
                            <textarea
                              rows={2}
                              aria-label={composerMode === "note" ? "Nota interna privada da equipe" : "Mensagem de resposta para o cliente"}
                              placeholder={
                                composerMode === "note"
                                  ? "Escreva uma nota interna amarela para sua equipe... (Enter salva · o cliente NÃO vê)"
                                  : pendingMedia
                                    ? "Adicione uma legenda opcional e pressione Enter..."
                                    : "Digite sua resposta para o cliente no WhatsApp... (Enter envia, Shift+Enter quebra linha)"
                              }
                              value={humanInput}
                              onChange={e => setHumanInput(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                  e.preventDefault();
                                  if (composerMode === "note") {
                                    if (!savingNote && humanInput.trim()) void handleSendHumanMessage();
                                  } else if (!sendingHumanMsg && hasConnectedWhatsapp && (humanInput.trim() || pendingMedia)) {
                                    void handleSendHumanMessage();
                                  }
                                }
                              }}
                              disabled={composerMode === "note" ? savingNote : (sendingHumanMsg || !hasConnectedWhatsapp)}
                              style={{
                                flex: 1,
                                padding: "10px 14px",
                                borderRadius: "10px",
                                background: composerMode === "note" ? "var(--crm-warn-soft)" : "var(--crm-field)",
                                border: composerMode === "note" ? "1px solid var(--crm-warn-border)" : "1px solid var(--crm-border-strong)",
                                color: composerMode === "note" ? "#fef3c7" : "#fff",
                                fontSize: "14px",
                                lineHeight: "1.4",
                                resize: "none",
                                fontFamily: "inherit",
                                minHeight: "44px",
                                maxHeight: "120px"
                              }}
                            />
                            <button
                              type="submit"
                              className="nw-btn nw-btn-primary"
                              aria-label={composerMode === "note" ? "Salvar nota interna" : "Enviar resposta no WhatsApp"}
                              disabled={
                                composerMode === "note"
                                  ? (savingNote || !humanInput.trim())
                                  : (sendingHumanMsg || !hasConnectedWhatsapp || (!humanInput.trim() && !pendingMedia))
                              }
                              style={{
                                padding: "0 18px",
                                borderRadius: "10px",
                                flexShrink: 0,
                                height: "44px",
                                background: composerMode === "note" ? "linear-gradient(135deg, #d97706, #b45309)" : undefined
                              }}
                            >
                              {composerMode === "note" ? (
                                <>
                                  <StickyNote size={15}/> <span>{savingNote ? "Salvando..." : "Salvar Nota"}</span>
                                </>
                              ) : (
                                <>
                                  <Send size={15}/> <span>{sendingHumanMsg ? (uploadProgress !== null ? `${uploadProgress}%` : "Enviando...") : "Enviar"}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </form>
                      </>
                    ) : (
                      <div style={{margin: "auto", width: "100%", padding: "24px"}}>
                        <CrmEmptyState
                          icon={<MessageSquare size={26} />}
                          title="Selecione uma conversa na fila"
                          description="Clique em um contato à esquerda para visualizar o histórico completo, ouvir áudios, enviar mídias ou assumir o atendimento da IA."
                          secondaryHint={!hasConnectedWhatsapp ? "Dica: conecte seu WhatsApp na aba WhatsApp para começar a receber clientes." : undefined}
                          actionLabel={!hasConnectedWhatsapp ? "Ir para Conexão WhatsApp" : undefined}
                          onAction={!hasConnectedWhatsapp ? () => setActiveTab("whatsapp") : undefined}
                        />
                      </div>
                    )}
                  </article>
                </section>
                )}
              </>
              )
            )}

            {/* SEÇÃO FUNIL DE VENDAS (PÁGINA COMPLETA KANBAN) */}
            {activeTab === "funil" && tenant && (
              <SalesFunnelBoard
                tenantId={tenant}
                onOpenConversation={(convId) => {
                  setSelected(convId);
                  setChatViewMode("list");
                  setActiveTab("atendimentos");
                }}
              />
            )}

            {/* SEÇÃO DISPAROS NO WHATSAPP (PROFISSIONAL E EMPRESARIAL) */}
            {activeTab === "disparos" && tenant && (
              <WhatsappBroadcastSection
                mode="client"
                tenantId={tenant}
                onUpgradePlan={() => setActiveTab("plano")}
              />
            )}

            {/* SEÇÃO EQUIPE & OPERADORES (ETAPA 7) */}
            {activeTab === "equipe" && (
              <TeamOperatorsSection
                operators={teamOperators}
                maxOperators={data?.plan?.maxOperators ?? 3}
                planName={data?.plan?.name || (data?.plan?.isTrial ? "Teste Grátis" : "Profissional")}
                isSuspended={isSuspended}
                ownerEmail={(data?.viewer?.role === "owner" || data?.viewer?.role === "admin") ? data.viewer.email : undefined}
                ownerName={currentTenantObj?.name ? `${currentTenantObj.name} (Administrador)` : "Proprietário / Titular"}
                onAddOperator={handleAddOperator}
                onUpdateOperatorRole={handleUpdateOperatorRole}
                onRevokeOperator={handleRevokeOperator}
                onRequestUpgrade={(targetPlan, reason) => openUpgradeRequest(targetPlan, reason)}
              />
            )}

            {/* SEÇÃO INDICADORES & RELATÓRIOS (ETAPA 7) */}
            {activeTab === "relatorios" && (
              <ReportsAndIndicatorsSection
                reports={reportsData}
                featureStates={featureStates}
                loadingReports={loadingReports}
                onRefresh={() => { if (tenant) void fetchReports(tenant); }}
                onRequestUpgrade={(targetPlan, reason) => openUpgradeRequest(targetPlan, reason)}
              />
            )}

            {/* SEÇÃO 4: CONTATOS */}
            {activeTab === "contatos" && (!viewerAllowedTabs || viewerAllowedTabs.includes("contatos")) && (
              <ContactsSection
                contacts={contacts}
                contactName={contactName}
                contactPhone={contactPhone}
                contactNotice={contactNotice}
                newContactOpen={newContactOpen}
                onContactNameChange={setContactName}
                onContactPhoneChange={setContactPhone}
                onToggleNewContact={setNewContactOpen}
                onRegisterContact={registerContact}
                reengageOpen={reengageOpen}
                reengageDays={reengageDays}
                reengageCoupon={reengageCoupon}
                reengageMessage={reengageMessage}
                reengageNotice={reengageNotice}
                reengageLoading={reengageLoading}
                onReengageDaysChange={setReengageDays}
                onReengageCouponChange={setReengageCoupon}
                onReengageMessageChange={setReengageMessage}
                onExecuteReengagement={() => handleExecuteReengagement({ preventDefault: () => {} } as React.FormEvent)}
                dateTime={(iso) => dateTime(iso ?? null)}
                loading={loading}              />
            )}
            {/* SEÇÃO 5: MEU PLANO & ASSINATURA */}
            {activeTab === "plano" && (
              <section style={{display: "flex", flexDirection: "column", gap: "24px"}}>
                {/* Alerta de Consumo Visual (80%, 90%, 100%) */}
                <ConsumptionAlertBanner
                  quotaUsed={quotaData.quotaUsed}
                  quotaLimit={quotaData.quotaLimit}
                  rechargeBalance={localRechargeBalance ?? data?.plan?.rechargeCreditsBalance ?? 0}
                  onBuyRecharge={() => setRechargeModalOpen(true)}
                />

                {/* Header da Seção */}
                <div className="op-card" style={{display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px"}}>
                  <div style={{display: "flex", alignItems: "center", gap: "14px"}}>
                    <div className={styles.sectionIcon}>
                      <CreditCard size={24} color="#fff"/>
                    </div>
                    <div>
                      <h2 style={{fontSize: "22px", fontWeight: 800, margin: 0, color: "var(--crm-ink)"}}>
                        Meu Plano &amp; Nível de IA
                      </h2>
                      <p style={{color: "var(--crm-muted)", margin: "4px 0 0", fontSize: "14px"}}>
                        Acompanhe o nível de inteligência da sua IA, estrutura de WhatsApps, operadores e recursos liberados.
                      </p>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => setRechargeModalOpen(true)}
                      style={{
                        padding: "10px 18px",
                        borderRadius: "10px",
                        background: "var(--grad-primary)",
                        color: "#fff",
                        border: "none",
                        fontWeight: 800,
                        fontSize: "14px",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        cursor: "pointer",
                        boxShadow: "0 4px 18px rgba(236, 72, 153, 0.4)"
                      }}
                    >
                      <Sparkles size={16}/> Comprar mais mensagens
                    </button>

                    {data?.plan?.isTrial && (
                      <button
                        type="button"
                        onClick={() => {
                          document.getElementById("asaas-checkout-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                        style={{
                          padding: "10px 18px",
                          borderRadius: "10px",
                          background: "var(--crm-card-soft)",
                          border: "1px solid var(--crm-accent-border)",
                          color: "var(--crm-ink)",
                          fontWeight: 700,
                          fontSize: "14px",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          cursor: "pointer"
                        }}
                      >
                        <Crown size={16} color="var(--crm-accent)"/> Assinar Plano Online (PIX / Cartão)
                      </button>
                    )}
                  </div>
                </div>

                {/* Card de Resumo do Plano Atual + Barra de Consumo + Saldo de Recargas */}
                <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px"}}>
                  {/* Detalhes do Plano Contratado */}
                  <div className="op-card" style={{display: "flex", flexDirection: "column", gap: "16px"}}>
                    <div style={{display: "flex", justifyContent: "space-between", alignItems: "flex-start"}}>
                      <div>
                        <span style={{fontSize: "12px", textTransform: "uppercase", letterSpacing: "1px", color: "var(--crm-accent)", fontWeight: 800}}>
                          Plano em Operação
                        </span>
                        <h3 style={{fontSize: "24px", fontWeight: 900, margin: "4px 0 0", color: "var(--crm-ink)"}}>
                          {data?.plan?.isTrial ? "Teste Grátis (7 Dias)" : (data?.plan?.name || "Plano indisponível")}
                        </h3>
                      </div>
                      <span style={{
                        padding: "6px 14px",
                        borderRadius: "999px",
                        fontSize: "12px",
                        fontWeight: 800,
                        background: data?.plan?.isTrial
                          ? "rgba(236, 72, 153, 0.2)"
                          : data?.plan?.status === "paid" ? "rgba(0, 219, 140, 0.15)" : "rgba(244, 63, 94, 0.15)",
                        color: data?.plan?.isTrial
                          ? "#f472b6"
                          : data?.plan?.status === "paid" ? "#00db8c" : "#f43f5e",
                        border: `1px solid ${data?.plan?.isTrial ? "rgba(236, 72, 153, 0.4)" : data?.plan?.status === "paid" ? "rgba(0, 219, 140, 0.4)" : "rgba(244, 63, 94, 0.4)"}`
                      }}>
                        {data?.plan?.isTrial ? "⚡ Período de Teste" : data?.plan?.status === "paid" ? "✅ Assinatura Ativa" : "⚠️ Pendente"}
                      </span>
                    </div>

                    <div style={{display: "flex", alignItems: "baseline", gap: "6px", margin: "6px 0"}}>
                      <span style={{fontSize: "32px", fontWeight: 900, color: "var(--crm-ink)"}}>
                        {data?.plan?.isTrial ? "Grátis" : data?.plan?.price ? `R$ ${data.plan.price}` : "Valor indisponível"}
                      </span>
                      <span style={{fontSize: "14px", color: "var(--crm-muted)"}}>
                        {data?.plan?.isTrial ? "por 7 dias corridos" : "/mês"}
                      </span>
                    </div>

                    <div style={{background: "var(--crm-card-soft)", border: "1px solid var(--crm-border)", borderRadius: "10px", padding: "12px 14px", fontSize: "13px", color: "var(--crm-ink-2)", display: "flex", flexDirection: "column", gap: "6px"}}>
                      {(() => {
                        const tierKey = resolvePlanAiTier({ id: data?.plan?.planId, name: data?.plan?.name, aiTier: data?.plan?.aiTier });
                        const tierMeta = AI_INTELLIGENCE_TIERS[tierKey];
                        const setupFee = resolvePlanSetupFee({ id: data?.plan?.planId, name: data?.plan?.name, setupFee: data?.plan?.setupFee });
                        const fairUse = isPlanFairUseUnlimited({ id: data?.plan?.planId, fairUseUnlimited: data?.plan?.fairUseUnlimited });
                        const numericSetup = Number(setupFee.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""));
                        return (
                          <>
                            <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "6px"}}>
                              <strong>Nível de Inteligência:</strong>
                              <span style={{padding: "2px 9px", borderRadius: "999px", fontSize: "11.5px", fontWeight: 700, background: tierMeta.badgeBg, color: tierMeta.badgeColor, border: `1px solid ${tierMeta.badgeBorder}`}}>
                                {tierMeta.label}
                              </span>
                            </div>
                            {!data?.plan?.isTrial && Number.isFinite(numericSetup) && numericSetup > 0 && (
                              <div>
                                <strong>Taxa de Implantação:</strong>{" "}
                                <span style={{color: "var(--crm-ink)"}}>R$ {setupFee} (pagamento único na contratação)</span>
                              </div>
                            )}
                            {!data?.plan?.isTrial && fairUse && (
                              <div>
                                <strong>Política de IA:</strong>{" "}
                                <span style={{color: "var(--crm-accent)", fontWeight: 700}}>IA Ilimitada (Uso Justo)</span>
                              </div>
                            )}
                          </>
                        );
                      })()}
                      <div>
                        <strong>Vencimento / Renovação:</strong>{" "}
                        <span style={{color: "var(--crm-ink)"}}>
                          {data?.plan?.isTrial
                            ? (data.plan.trialDaysLeft !== undefined ? `${data.plan.trialDaysLeft} dias restantes (expira em ${data.plan.trialExpiresAt?.slice(0, 10) || "7 dias"})` : "7 dias corridos")
                            : (data?.plan?.dueDate || "Renovação mensal")}
                        </span>
                      </div>
                      <div>
                        <strong>Cobrança:</strong>{" "}
                        <span style={{color: "var(--crm-success)"}}>
                          {data?.plan?.isTrial ? "Sem cartão de crédito · Sem cobrança surpresa" : "Mensalidade fixa via Pix / Boleto"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Medidor de Atendimentos com IA */}
                  <div className="op-card" style={{display: "flex", flexDirection: "column", gap: "16px"}}>
                    <span style={{fontSize: "12px", textTransform: "uppercase", letterSpacing: "1px", color: "#8b5cf6", fontWeight: 800}}>
                      Consumo de Mensagens IA
                    </span>
                    <div style={{display: "flex", justifyContent: "space-between", alignItems: "baseline"}}>
                      <span style={{fontSize: "32px", fontWeight: 900, color: "var(--crm-ink)"}}>
                        {quotaData.quotaUsed} <span style={{fontSize: "18px", color: "var(--crm-muted)", fontWeight: 500}}>/ {quotaData.quotaLimit}</span>
                      </span>
                      <span style={{
                        fontSize: "14px",
                        fontWeight: 800,
                        color: quotaPercent > 90 ? "#f43f5e" : quotaPercent > 70 ? "#f59e0b" : "#00db8c"
                      }}>
                        {quotaPercent}% consumido
                      </span>
                    </div>

                    {/* Barra de Progresso de Cota */}
                    <div style={{width: "100%", height: "12px", background: "var(--crm-card-soft)", borderRadius: "6px", overflow: "hidden", position: "relative"}}>
                      <div style={{
                        width: `${quotaPercent}%`,
                        height: "100%",
                        background: quotaPercent > 90
                          ? "#f43f5e"
                          : quotaPercent > 70
                            ? "#f59e0b"
                            : "var(--grad-primary)",
                        transition: "width 0.4s ease"
                      }}/>
                    </div>

                    <p style={{fontSize: "12px", color: "var(--crm-muted)", margin: 0, lineHeight: 1.5}}>
                      Cada mensagem enviada com sucesso pela IA consome 1 unidade da franquia. Mensagens de atendentes humanos e falhas de envio não consomem saldo.
                    </p>
                  </div>

                  {/* Saldo de Recargas Adicionais (Créditos Separados) */}
                  <div className="op-card" style={{display: "flex", flexDirection: "column", gap: "16px"}}>
                    <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                      <span style={{fontSize: "12px", textTransform: "uppercase", letterSpacing: "1px", color: "var(--crm-success)", fontWeight: 800}}>
                        Créditos Adicionais de Recarga
                      </span>
                      <span style={{fontSize: "11px", fontWeight: 800, color: "var(--crm-muted)", background: "rgba(139, 92, 246, 0.15)", padding: "3px 8px", borderRadius: "6px"}}>
                        R$ 20 = 100 msgs
                      </span>
                    </div>

                    <div style={{display: "flex", justifyContent: "space-between", alignItems: "baseline"}}>
                      <span style={{fontSize: "32px", fontWeight: 900, color: "var(--crm-success)"}}>
                        {localRechargeBalance ?? data?.plan?.rechargeCreditsBalance ?? 0}
                        <span style={{fontSize: "16px", color: "var(--crm-muted)", fontWeight: 500}}> msgs disponíveis</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setRechargeModalOpen(true)}
                      style={{
                        background: "rgba(0, 219, 140, 0.12)",
                        border: "1px solid rgba(0, 219, 140, 0.35)",
                        color: "var(--crm-success)",
                        borderRadius: "10px",
                        padding: "10px",
                        fontWeight: 700,
                        fontSize: "13px",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "8px",
                        marginTop: "auto"
                      }}
                    >
                      <Plus size={16}/> Comprar Recarga Adicional
                    </button>

                    <p style={{fontSize: "12px", color: "var(--crm-muted)", margin: 0, lineHeight: 1.5}}>
                      As recargas não possuem data de expiração precoce e não alteram o valor da mensalidade fixa.
                    </p>
                  </div>
                </div>

                {/* Grid de Limites Técnicos da Conta */}
                <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px"}}>
                  <div className="op-card" style={{padding: "16px", display: "flex", alignItems: "center", gap: "14px", minHeight: "76px", background: "var(--crm-card-soft)", border: "1px solid var(--crm-border)", borderRadius: "14px", boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)"}}>
                    <div style={{width: "40px", height: "40px", borderRadius: "10px", background: "rgba(236, 72, 153, 0.15)", display: "grid", placeItems: "center", flexShrink: 0}}>
                      <Smartphone size={20} color="var(--crm-accent)"/>
                    </div>
                    <div>
                      <span style={{fontSize: "11px", color: "var(--crm-ink-2)", display: "block", fontWeight: 600}}>WhatsApps Permitidos</span>
                      <strong style={{color: "var(--crm-ink)", fontSize: "16px"}}>
                        {data?.plan?.maxWhatsappConnections ?? 3} conexões de WhatsApp
                      </strong>
                    </div>
                  </div>

                  <div className="op-card" style={{padding: "16px", display: "flex", alignItems: "center", gap: "14px", minHeight: "76px", background: "var(--crm-card-soft)", border: "1px solid var(--crm-border)", borderRadius: "14px", boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)"}}>
                    <div style={{width: "40px", height: "40px", borderRadius: "10px", background: "rgba(139, 92, 246, 0.15)", display: "grid", placeItems: "center", flexShrink: 0}}>
                      <Users size={20} color="#8b5cf6"/>
                    </div>
                    <div>
                      <span style={{fontSize: "11px", color: "var(--crm-ink-2)", display: "block", fontWeight: 600}}>Operadores Humanos</span>
                      <strong style={{color: "var(--crm-ink)", fontSize: "16px"}}>
                        Até {data?.plan?.maxOperators ?? 2} atendente(s)
                      </strong>
                    </div>
                  </div>

                  <div className="op-card" style={{padding: "16px", display: "flex", alignItems: "center", gap: "14px", minHeight: "76px", background: "var(--crm-card-soft)", border: "1px solid var(--crm-border)", borderRadius: "14px", boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)"}}>
                    <div style={{width: "40px", height: "40px", borderRadius: "10px", background: "rgba(0, 219, 140, 0.15)", display: "grid", placeItems: "center", flexShrink: 0}}>
                      <Bot size={20} color="var(--crm-success)"/>
                    </div>
                    <div>
                      <span style={{fontSize: "11px", color: "var(--crm-ink-2)", display: "block", fontWeight: 600}}>NovaesWeb IA</span>
                      <strong style={{color: "var(--crm-ink)", fontSize: "16px"}}>{savedForTenant ? savedForTenant.enabled ? "Habilitada nas configurações" : "Pausada nas configurações" : "Ativação não confirmada"}</strong>
                    </div>
                  </div>

                  <div className="op-card" style={{padding: "16px", display: "flex", alignItems: "center", gap: "14px", minHeight: "76px", background: "var(--crm-card-soft)", border: "1px solid var(--crm-border)", borderRadius: "14px", boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)"}}>
                    <div style={{width: "40px", height: "40px", borderRadius: "10px", background: "rgba(59, 130, 246, 0.15)", display: "grid", placeItems: "center", flexShrink: 0}}>
                      <ShieldCheck size={20} color="#3b82f6"/>
                    </div>
                    <div>
                      <span style={{fontSize: "11px", color: "var(--crm-ink-2)", display: "block", fontWeight: 600}}>Histórico & Conversas</span>
                      <strong style={{color: "var(--crm-ink)", fontSize: "16px"}}>Histórico da empresa</strong>
                    </div>
                  </div>
                </div>

                {/* Pagamento Online Asaas (somente checkout — faturas e histórico ficam na aba Financeiro & Faturas) */}
                {!embedded && tenant && (
                  <AsaasCheckoutPanel
                    tenantId={tenant}
                    mode="checkout"
                    onOpenFinanceTab={() => setActiveTab("financeiro")}
                    initialPlanId={
                      checkoutTargetPlan ||
                      (typeof window !== "undefined"
                        ? new URLSearchParams(window.location.search).get("checkout") || undefined
                        : undefined)
                    }
                    highlightTrialPaywall={Boolean(data?.plan?.isTrial || isSuspended)}
                    onActivated={() => { void fetchData(tenant, false); }}
                  />
                )}

                {/* Matriz Completa de Recursos do CRM (recolhível por padrão) */}
                <FeatureGovernanceMatrix
                  featureStates={featureStates}
                  onRequestUpgrade={(p, r) => openUpgradeRequest(p, r)}
                />

                {/* Comparativo Detalhado dos Planos (recolhível por padrão) */}
                <CommercialPlansComparison
                  plans={data?.commercialPlans ?? []}
                  featureStates={featureStates}
                  currentPlanId={data?.plan?.planId}
                  onRequestUpgrade={openUpgradeRequest}
                />
              </section>
            )}

            {/* SEÇÃO DEDICADA: FINANCEIRO, FATURAS & HISTÓRICO DE RECARGAS */}
            {activeTab === "financeiro" && (
              <section style={{display: "flex", flexDirection: "column", gap: "20px"}}>
                <div className="op-card" style={{display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px"}}>
                  <div style={{display: "flex", alignItems: "center", gap: "14px"}}>
                    <div className={styles.sectionIcon}>
                      <FileText size={24} color="#fff"/>
                    </div>
                    <div>
                      <h2 style={{fontSize: "21px", fontWeight: 800, margin: 0, color: "#0f172a"}}>
                        Financeiro, Faturas &amp; Recargas
                      </h2>
                      <p style={{color: "#475569", margin: "4px 0 0", fontSize: "13.5px"}}>
                        Consulte seus recibos online, mensalidades, assinatura recorrente e histórico completo de recargas.
                      </p>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => setActiveTab("plano")}
                      style={{
                        padding: "9px 15px",
                        borderRadius: "10px",
                        background: "#f8fafc",
                        color: "#0f172a",
                        border: "1px solid #cbd5e1",
                        fontWeight: 700,
                        fontSize: "13px",
                        cursor: "pointer",
                      }}
                    >
                      Ir para Meu Plano
                    </button>
                    <button
                      type="button"
                      onClick={() => setRechargeModalOpen(true)}
                      style={{
                        padding: "9px 16px",
                        borderRadius: "10px",
                        background: "var(--grad-primary)",
                        color: "#fff",
                        border: "none",
                        fontWeight: 800,
                        fontSize: "13px",
                        display: "flex",
                        alignItems: "center",
                        gap: "7px",
                        cursor: "pointer",
                      }}
                    >
                      <Sparkles size={15}/> Comprar Recarga
                    </button>
                  </div>
                </div>

                {/* Cobranças & Recibos Online Asaas + Assinatura Recorrente */}
                {!embedded && tenant && (
                  <AsaasCheckoutPanel
                    tenantId={tenant}
                    mode="history"
                    onActivated={() => { void fetchData(tenant, false); }}
                  />
                )}

                {/* Histórico de Recargas Adicionais */}
                <RechargeHistoryTable recharges={data?.plan?.rechargesHistory} />

                {/* HISTÓRICO LEGADO DE MENSALIDADES — exibido apenas se houver registros manuais anteriores */}
                {(data?.plan?.paymentHistory || []).length > 0 && (
                <div className="op-card" style={{padding: "24px", borderRadius: "16px"}}>
                  <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px"}}>
                    <div>
                      <h3 style={{margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a"}}>
                        Histórico de Mensalidades Anteriores
                      </h3>
                      <p style={{margin: "4px 0 0", fontSize: "13px", color: "#475569"}}>
                        Ciclos registrados manualmente antes do faturamento online.
                      </p>
                    </div>
                  </div>

                  <div style={{overflowX: "auto"}}>
                    <table style={{width: "100%", borderCollapse: "collapse", fontSize: "13px", color: "#334155"}}>
                      <thead>
                        <tr style={{borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#64748b", fontSize: "11px", textTransform: "uppercase"}}>
                          <th style={{padding: "10px"}}>Fatura / Ciclo</th>
                          <th style={{padding: "10px"}}>Plano</th>
                          <th style={{padding: "10px"}}>Valor</th>
                          <th style={{padding: "10px"}}>Vencimento</th>
                          <th style={{padding: "10px"}}>Situação</th>
                          <th style={{padding: "10px"}}>Data do Pagamento</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(data?.plan?.paymentHistory || []).map((pay: Record<string, unknown>, idx: number) => (
                          <tr key={idx} style={{borderBottom: "1px solid #f1f5f9"}}>
                            <td style={{padding: "10px", color: "#0f172a", fontWeight: 600}}>
                              #{String(pay.id || `fat-${idx + 1}`)}
                            </td>
                            <td style={{padding: "10px"}}>{String(pay.planName || data?.plan?.name || "CRM")}</td>
                            <td style={{padding: "10px", color: "#047857", fontWeight: 700}}>R$ {String(pay.amount || "0,00")}</td>
                            <td style={{padding: "10px"}}>{String(pay.dueDate || "—")}</td>
                            <td style={{padding: "10px"}}>
                              <span style={{
                                padding: "3px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700,
                                background: pay.status === "paid" ? "#ecfdf5" : "#fff1f2",
                                color: pay.status === "paid" ? "#047857" : "#be123c"
                              }}>
                                {pay.status === "paid" ? "Pago" : "Pendente"}
                              </span>
                            </td>
                            <td style={{padding: "10px", color: "#64748b"}}>
                              {pay.paidAt ? new Date(String(pay.paidAt)).toLocaleDateString("pt-BR") : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                )}

                {/* Explicação da franquia em um único lugar (recolhível por padrão) */}
                <QuotaExplainer audience="client" defaultExpanded={false} />
              </section>
            )}

            {embedded && activeTab === "artigos" && <KnowledgeWorkspace embedded tenantId={tenant} />}

            {/* SEÇÃO SEGURANÇA & RECUPERAÇÃO DE SENHA */}
            {activeTab === "seguranca" && (
              <section className="op-section animate-fade-in" style={{ display: "grid", gap: "24px" }}>
                {/* LINKS & URLs DE ACESSO DA EMPRESA (TITULAR E OPERADORES — SEM ADMIN) */}
                {!embedded && <ClientAccessUrlsCard tenantId={tenant} />}

                {/* CARDS DE STATUS RÁPIDO */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px" }}>
                  <div className="op-card" style={{ padding: "20px", borderRadius: "16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(168, 85, 247, 0.15)", display: "grid", placeItems: "center" }}>
                        <Smartphone size={20} color="#c084fc" />
                      </div>
                      <div>
                        <span style={{ fontSize: "11px", color: "var(--crm-accent)", fontWeight: 800, textTransform: "uppercase" }}>WhatsApp Cadastrado</span>
                        <strong style={{ display: "block", fontSize: "18px", color: "var(--crm-ink)", marginTop: "2px" }}>
                          {clientRecoveryMasked || "Nenhum número cadastrado"}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="op-card" style={{ padding: "20px", borderRadius: "16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: clientRecoveryVerified ? "rgba(16, 185, 129, 0.15)" : "rgba(245, 158, 11, 0.15)", display: "grid", placeItems: "center" }}>
                        {clientRecoveryVerified ? <ShieldCheck size={20} color="#34d399" /> : <AlertTriangle size={20} color="#f59e0b" />}
                      </div>
                      <div>
                        <span style={{ fontSize: "11px", color: clientRecoveryVerified ? "#34d399" : "#f59e0b", fontWeight: 800, textTransform: "uppercase" }}>Status da Verificação</span>
                        <strong style={{ display: "block", fontSize: "18px", color: clientRecoveryVerified ? "#34d399" : "#f59e0b", marginTop: "2px" }}>
                          {clientRecoveryVerified ? "WhatsApp Verificado ✅" : "Pendente de Validação ⚠️"}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="op-card" style={{ padding: "20px", borderRadius: "16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(236, 72, 153, 0.15)", display: "grid", placeItems: "center" }}>
                        <KeyRound size={20} color="var(--crm-accent)" />
                      </div>
                      <div>
                        <span style={{ fontSize: "11px", color: "var(--crm-accent)", fontWeight: 800, textTransform: "uppercase" }}>Proteção da Conta</span>
                        <strong style={{ display: "block", fontSize: "18px", color: "var(--crm-ink)", marginTop: "2px" }}>
                          Código OTP em 3 tentativas
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* CARD PRINCIPAL */}
                <div className="op-card" style={{
                  padding: "28px",
                  borderRadius: "20px",
                  background: "var(--crm-card)",
                  border: "1px solid var(--crm-border)",
                  boxShadow: "0 4px 20px rgba(15, 23, 42, 0.06)"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", marginBottom: "20px" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <KeyRound size={22} color="var(--crm-accent)" />
                        <h3 style={{ margin: 0, fontSize: "20px", fontWeight: 800, color: "var(--crm-ink)" }}>
                          Recuperação de Senha por WhatsApp
                        </h3>
                      </div>
                      <p style={{ margin: "6px 0 0", fontSize: "13px", color: "var(--crm-ink-2)", maxWidth: "680px", lineHeight: "1.5" }}>
                        Vincule seu número pessoal ou corporativo de WhatsApp para recuperar o acesso à sua conta e definir uma nova senha definitiva caso esqueça suas credenciais ou o acesso seja bloqueado.
                      </p>
                    </div>

                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => {
                          setNewClientPhoneInput("");
                          setClientVerificationCode("");
                          setClientSecurityStep(1);
                          setClientSecurityErr("");
                          setClientSecurityMsg("");
                          setClientSecurityModalOpen(true);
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
                        {clientRecoveryPhone ? "Alterar Número de WhatsApp" : "Cadastrar WhatsApp"}
                      </button>

                      {clientRecoveryVerified && (
                        <button
                          type="button"
                          disabled={clientSecurityLoading}
                          onClick={() => void handleTestClientRecoveryOtp()}
                          className="op-refresh"
                          style={{
                            padding: "10px 18px",
                            borderRadius: "10px",
                            fontWeight: 700,
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            border: "1px solid var(--crm-border)",
                            background: "var(--crm-card-soft)",
                            color: "var(--crm-ink)"
                          }}
                        >
                          <RefreshCw size={15} className={clientSecurityLoading ? "animate-spin" : ""} />
                          {clientSecurityLoading ? "Enviando..." : "Testar Envio no WhatsApp"}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* MENSAGENS DE FEEDBACK */}
                  {clientSecurityMsg && (
                    <div style={{
                      padding: "12px 16px",
                      borderRadius: "10px",
                      background: "rgba(16, 185, 129, 0.15)",
                      border: "1px solid rgba(16, 185, 129, 0.4)",
                      color: "var(--crm-success)",
                      fontSize: "13px",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "16px"
                    }}>
                      <CheckCircle2 size={16} />
                      <span>{clientSecurityMsg}</span>
                    </div>
                  )}

                  {clientSecurityErr && (
                    <div style={{
                      padding: "12px 16px",
                      borderRadius: "10px",
                      background: "rgba(244, 63, 94, 0.15)",
                      border: "1px solid rgba(244, 63, 94, 0.4)",
                      color: "#f87171",
                      fontSize: "13px",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "16px"
                    }}>
                      <AlertTriangle size={16} />
                      <span>{clientSecurityErr}</span>
                    </div>
                  )}

                  {/* QUADRO DE POLÍTICA DE SEGURANÇA */}
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                    gap: "14px",
                    padding: "18px",
                    borderRadius: "14px",
                    background: "var(--crm-card-soft)",
                    border: "1px solid var(--crm-border)"
                  }}>
                    <div>
                      <strong style={{ fontSize: "13px", color: "var(--crm-ink)", display: "flex", alignItems: "center", gap: "6px" }}>
                        <ShieldCheck size={15} color="var(--crm-accent)" /> Isolamento Multi-Empresa
                      </strong>
                      <p style={{ margin: "4px 0 0", fontSize: "12px", color: "var(--crm-muted)", lineHeight: "1.4" }}>
                        Seu WhatsApp fica vinculado estritamente à sua conta autorizada. Nenhuma outra empresa tem acesso ao seu número.
                      </p>
                    </div>
                    <div>
                      <strong style={{ fontSize: "13px", color: "var(--crm-ink)", display: "flex", alignItems: "center", gap: "6px" }}>
                        <Lock size={15} color="var(--crm-accent)" /> Validade &amp; Uso Único
                      </strong>
                      <p style={{ margin: "4px 0 0", fontSize: "12px", color: "var(--crm-muted)", lineHeight: "1.4" }}>
                        Código de 6 dígitos válido por 10 minutos com proteção anti-replay e bloqueio por tentativas excessivas.
                      </p>
                    </div>
                    <div>
                      <strong style={{ fontSize: "13px", color: "var(--crm-ink)", display: "flex", alignItems: "center", gap: "6px" }}>
                        <Check size={15} color="var(--crm-success)" /> Nova Senha Definitiva
                      </strong>
                      <p style={{ margin: "4px 0 0", fontSize: "12px", color: "var(--crm-muted)", lineHeight: "1.4" }}>
                        A nova senha cadastrada é definitiva e permanente, gravada com segurança no Supabase.
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            )}

            </fieldset>
            <RechargeMessagesModal
              open={rechargeModalOpen}
              onClose={() => setRechargeModalOpen(false)}
              tenantId={tenant}
              currentBalance={localRechargeBalance ?? data?.plan?.rechargeCreditsBalance ?? 0}
              pixConfig={(data?.plan as unknown as Record<string, unknown> | undefined)?.pixConfig as Parameters<typeof RechargeMessagesModal>[0]["pixConfig"]}
              onRechargeSubmitted={() => {
                if (tenant) {
                  void fetchReports(tenant);
                  void fetchData(tenant, true);
                }
              }}
            />
            <UpgradeRequestModal
              open={upgradeModal.open}
              initialPlan={upgradeModal.targetPlan}
              initialNotes={upgradeModal.reason}
              currentPlanName={data?.plan?.name || "Plano indisponível"}
              plans={data?.commercialPlans ?? []}
              pixConfig={(data?.plan as unknown as Record<string, unknown> | undefined)?.pixConfig as Parameters<typeof UpgradeRequestModal>[0]["pixConfig"]}
              onClose={() => setUpgradeModal(prev => ({ ...prev, open: false }))}
              onSubmitUpgrade={handleSubmitUpgradeRequest}
            />

            {/* MODAL CONFIGURAR WHATSAPP DE RECUPERAÇÃO CLIENTE */}
            {clientSecurityModalOpen && (
              <div style={{
                position: "fixed", inset: 0, background: "rgba(9, 7, 20, 0.82)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
                display: "grid", placeItems: "center", zIndex: 120, padding: "20px"
              }}>
                <div className="op-card" style={{
                  width: "100%", maxWidth: "480px", padding: "28px",
                  borderColor: "#ec4899", borderRadius: "20px",
                  boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7)"
                }}>
                  <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px"}}>
                    <div style={{display: "flex", alignItems: "center", gap: "10px"}}>
                      <div style={{width: "36px", height: "36px", borderRadius: "10px", background: "rgba(236,72,153,0.15)", display: "grid", placeItems: "center"}}>
                        <KeyRound size={20} color="var(--crm-accent)"/>
                      </div>
                      <div>
                        <h3 style={{margin: 0, fontSize: "18px", fontWeight: 800, color: "var(--crm-ink)"}}>
                          {clientSecurityStep === 1 ? "WhatsApp de Recuperação" : "Confirmar Código de Segurança"}
                        </h3>
                        <span style={{fontSize: "12px", color: "var(--crm-ink-2)"}}>
                          {clientSecurityStep === 1 ? "Passo 1 de 2: Informe o número" : "Passo 2 de 2: Validação por OTP"}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClientSecurityModalOpen(false)}
                      style={{background: "none", border: "none", color: "var(--crm-muted)", cursor: "pointer", padding: "4px"}}
                    >
                      <X size={20} />
                    </button>
                  </div>

                  {clientSecurityMsg && (
                    <div style={{
                      padding: "10px 14px", borderRadius: "8px",
                      background: "rgba(16, 185, 129, 0.15)", border: "1px solid rgba(16, 185, 129, 0.4)",
                      color: "var(--crm-success)", fontSize: "12px", marginBottom: "14px"
                    }}>
                      {clientSecurityMsg}
                    </div>
                  )}

                  {clientSecurityErr && (
                    <div style={{
                      padding: "10px 14px", borderRadius: "8px",
                      background: "rgba(244, 63, 94, 0.15)", border: "1px solid rgba(244, 63, 94, 0.4)",
                      color: "#f87171", fontSize: "12px", marginBottom: "14px"
                    }}>
                      {clientSecurityErr}
                    </div>
                  )}

                  {clientSecurityStep === 1 ? (
                    <form onSubmit={handleRequestClientPhoneChange} style={{display: "flex", flexDirection: "column", gap: "14px"}}>
                      <p style={{margin: 0, fontSize: "13px", color: "var(--crm-ink-2)", lineHeight: "1.5"}}>
                        Digite seu número de WhatsApp com DDD para vincular à sua conta. Enviaremos um código de 6 dígitos via WhatsApp para validar a linha.
                      </p>
                      <div>
                        <label style={{fontSize: "12px", color: "var(--crm-muted)", display: "block", marginBottom: "6px", fontWeight: 700}}>
                          Número de WhatsApp (com DDD)
                        </label>
                        <input
                          type="tel"
                          required
                          value={newClientPhoneInput}
                          onChange={e => setNewClientPhoneInput(e.target.value)}
                          placeholder="(51) 99118-9293"
                          style={{
                            width: "100%", padding: "12px", borderRadius: "10px",
                            background: "#ffffff", border: "1px solid var(--crm-border)",
                            color: "var(--crm-ink)", fontSize: "15px", letterSpacing: "0.5px"
                          }}
                        />
                      </div>

                      <div style={{display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "8px"}}>
                        <button
                          type="button"
                          className="op-refresh"
                          onClick={() => setClientSecurityModalOpen(false)}
                          style={{padding: "10px 16px", borderRadius: "10px"}}
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={clientSecurityLoading || !newClientPhoneInput.trim()}
                          className="op-primary"
                          style={{
                            padding: "10px 20px", borderRadius: "10px", fontWeight: 800,
                            background: "linear-gradient(135deg, #a855f7, #ec4899)",
                            color: "#fff", display: "flex", alignItems: "center", gap: "8px"
                          }}
                        >
                          {clientSecurityLoading ? (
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
                    <form onSubmit={handleConfirmClientPhoneCode} style={{display: "flex", flexDirection: "column", gap: "14px"}}>
                      <p style={{margin: 0, fontSize: "13px", color: "var(--crm-ink-2)", lineHeight: "1.5"}}>
                        Insira o código de 6 dígitos que enviamos no WhatsApp <strong>{newClientPhoneInput}</strong> para concluir a vinculação.
                      </p>
                      <div>
                        <label style={{fontSize: "12px", color: "var(--crm-muted)", display: "block", marginBottom: "6px", fontWeight: 700}}>
                          Código de 6 dígitos
                        </label>
                        <input
                          type="text"
                          maxLength={6}
                          required
                          autoFocus
                          value={clientVerificationCode}
                          onChange={e => setClientVerificationCode(e.target.value.replace(/\D/g, ""))}
                          placeholder="123456"
                          style={{
                            width: "100%", padding: "14px", borderRadius: "10px",
                            background: "#ffffff", border: "1px solid #a855f7",
                            color: "var(--crm-ink)", fontSize: "24px", letterSpacing: "8px",
                            textAlign: "center", fontWeight: 800
                          }}
                        />
                      </div>

                      <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", marginTop: "8px"}}>
                        <div style={{display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap"}}>
                          <button
                            type="button"
                            disabled={clientSecurityLoading || clientResendCooldown > 0}
                            onClick={() => void handleResendClientPhoneCode()}
                            style={{background: "none", border: "none", color: clientResendCooldown > 0 ? "var(--crm-muted)" : "var(--crm-accent)", fontSize: "12px", fontWeight: 700, cursor: clientResendCooldown > 0 ? "not-allowed" : "pointer", textDecoration: "underline"}}
                          >
                            {clientResendCooldown > 0 ? `Reenviar (${clientResendCooldown}s)` : "Enviar novamente"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setClientSecurityStep(1);
                              setClientVerificationCode("");
                            }}
                            style={{background: "none", border: "none", color: "var(--crm-muted)", fontSize: "12px", cursor: "pointer", textDecoration: "underline"}}
                          >
                            Trocar número
                          </button>
                        </div>

                        <div style={{display: "flex", gap: "10px"}}>
                          <button
                            type="button"
                            className="op-refresh"
                            onClick={() => setClientSecurityModalOpen(false)}
                            style={{padding: "10px 16px", borderRadius: "10px"}}
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={clientSecurityLoading || clientVerificationCode.length < 6}
                            className="op-primary"
                            style={{
                              padding: "10px 20px", borderRadius: "10px", fontWeight: 800,
                              background: "linear-gradient(135deg, #10b981, #059669)",
                              color: "#fff", display: "flex", alignItems: "center", gap: "8px"
                            }}
                          >
                            {clientSecurityLoading ? (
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

                <DangerZoneSection tenantId={tenant} />
              </div>
            )}
          </Content>
        </>
      )}

      {/* Modal Visual de Confirmação de Exclusão (Chat e Conversas) */}
      {deleteConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(10, 8, 20, 0.78)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "20px"
          }}
          onClick={() => !isDeletingChat && setDeleteConfirmModal(null)}
        >
          <div
            style={{
              background: "var(--crm-card)",
              border: "1px solid rgba(239, 68, 68, 0.4)",
              boxShadow: "0 12px 36px rgba(0, 0, 0, 0.6), 0 0 20px rgba(239, 68, 68, 0.15)",
              borderRadius: "16px",
              padding: "24px",
              maxWidth: "440px",
              width: "100%",
              display: "flex",
              flexDirection: "column",
              gap: "16px"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: "rgba(239, 68, 68, 0.18)",
                border: "1px solid #ef4444",
                display: "grid",
                placeItems: "center",
                color: "var(--crm-danger)",
                flexShrink: 0
              }}>
                <Trash2 size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, color: "var(--crm-ink)", fontSize: "16px", fontWeight: 700 }}>
                  {deleteConfirmModal.title}
                </h3>
                <span style={{ fontSize: "11px", color: "var(--crm-danger)", fontWeight: 600 }}>
                  Ação Irreversível
                </span>
              </div>
            </div>
            <p style={{ margin: 0, color: "var(--crm-ink-2)", fontSize: "13px", lineHeight: "1.6" }}>
              {deleteConfirmModal.description}
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
              <button
                type="button"
                disabled={isDeletingChat}
                onClick={() => setDeleteConfirmModal(null)}
                style={{
                  padding: "8px 16px",
                  borderRadius: "8px",
                  background: "var(--crm-card-soft)",
                  border: "1px solid var(--crm-border)",
                  color: "var(--crm-ink-2)",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeletingChat}
                onClick={() => void executeConfirmDelete()}
                style={{
                  padding: "8px 18px",
                  borderRadius: "8px",
                  background: "linear-gradient(135deg, #ef4444, #b91c1c)",
                  border: "none",
                  color: "#fff",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: isDeletingChat ? "wait" : "pointer",
                  boxShadow: "0 4px 12px rgba(239, 68, 68, 0.35)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <Trash2 size={14} />
                {isDeletingChat ? "Excluindo..." : "Sim, Excluir"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VISUALIZADOR DE FOTOS EM TELA CHEIA (LIGHTBOX COM ZOOM E DOWNLOAD) */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visualizador de imagem em tela cheia"
          onClick={e => {
            if (e.target === e.currentTarget) setLightboxImage(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 2300,
            background: "rgba(5, 3, 12, 0.9)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            display: "flex",
            flexDirection: "column",
            padding: "18px"
          }}
        >
          <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", paddingBottom: "14px", borderBottom: "1px solid rgba(255,255,255,0.1)"}}>
            <span style={{fontSize: "13.5px", fontWeight: 700, color: "var(--crm-ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "45vw"}}>
              {lightboxImage.alt || "Imagem do atendimento"}
            </span>
            <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
              <button
                type="button"
                className="nw-btn nw-btn-secondary"
                aria-label="Diminuir zoom"
                onClick={() => setLightboxZoom(z => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                style={{minHeight: "36px", padding: "6px 10px"}}
              >
                <ZoomOut size={16} />
              </button>
              <button
                type="button"
                className="nw-btn nw-btn-secondary"
                onClick={() => setLightboxZoom(1)}
                title="Redefinir zoom para 100%"
                style={{minHeight: "36px", padding: "6px 10px", fontVariantNumeric: "tabular-nums"}}
              >
                {Math.round(lightboxZoom * 100)}%
              </button>
              <button
                type="button"
                className="nw-btn nw-btn-secondary"
                aria-label="Aumentar zoom"
                onClick={() => setLightboxZoom(z => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                style={{minHeight: "36px", padding: "6px 10px"}}
              >
                <ZoomIn size={16} />
              </button>
              <a
                href={lightboxImage.url}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="nw-btn nw-btn-primary"
                style={{minHeight: "36px", padding: "6px 14px"}}
              >
                <Download size={15} /> Baixar
              </a>
              <button
                type="button"
                className="nw-btn nw-btn-secondary"
                aria-label="Fechar visualizador"
                onClick={() => setLightboxImage(null)}
                style={{minHeight: "36px", padding: "6px 10px"}}
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <div
            onClick={e => {
              if (e.target === e.currentTarget) setLightboxImage(null);
            }}
            style={{
              flex: 1,
              overflow: "auto",
              display: "grid",
              placeItems: "center",
              padding: "20px"
            }}
          >
            <img
              src={lightboxImage.url}
              alt={lightboxImage.alt || "Imagem ampliada"}
              style={{
                maxWidth: lightboxZoom === 1 ? "92vw" : "none",
                maxHeight: lightboxZoom === 1 ? "78vh" : "none",
                transform: `scale(${lightboxZoom})`,
                transformOrigin: "center center",
                transition: "transform 0.15s ease",
                borderRadius: "12px",
                boxShadow: "0 20px 60px rgba(0, 0, 0, 0.7)"
              }}
            />
          </div>
        </div>
      )}

      <CrmToastStack toasts={clientToasts} onDismiss={dismissClientToast} />
    </div>
  );
}
