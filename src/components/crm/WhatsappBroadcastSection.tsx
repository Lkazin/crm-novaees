"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Users,
  XCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

type ConnectedInstance = {
  instanceName: string;
  label: string;
  phoneNumber?: string;
  connected: boolean;
};

type MasterClientItem = {
  tenantId: string;
  storeName: string;
  ownerName: string;
  phone: string;
  planId: string;
  planName: string;
  segment: "trial" | "active" | "suspended";
  optedOut: boolean;
};

type TenantContactItem = {
  id: string;
  name: string;
  phone: string;
  funnelStage: string;
  optedOut: boolean;
};

type FunnelStageItem = {
  id: string;
  label: string;
};

type RecipientLog = {
  phone: string;
  name: string;
  company?: string;
  plan?: string;
  status: "pending" | "sent" | "failed" | "skipped_optout";
  sentAt?: string;
  error?: string;
};

type CampaignItem = {
  id: string;
  title: string;
  messageTemplate: string;
  instanceName?: string;
  audienceLabel: string;
  minDelaySec: number;
  maxDelaySec: number;
  batchSize: number;
  batchPauseSec: number;
  status: "running" | "paused" | "completed" | "cancelled" | "failed";
  pauseReason?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  nextSendAt?: string;
  totalCount: number;
  sentCount: number;
  failedCount: number;
  skippedOptOutCount: number;
  recipients: RecipientLog[];
};

interface WhatsappBroadcastSectionProps {
  mode: "master" | "client";
  tenantId?: string;
  onUpgradePlan?: () => void;
  onNotice?: (msg: string) => void;
  onError?: (msg: string) => void;
}

function formatPhoneDisplay(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  const br = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  if (br.length === 11) return `(${br.slice(0, 2)}) ${br.slice(2, 7)}-${br.slice(7)}`;
  if (br.length === 10) return `(${br.slice(0, 2)}) ${br.slice(2, 6)}-${br.slice(6)}`;
  return raw;
}

function previewMessage(template: string, sample: { name: string; company: string; plan: string }): string {
  return (template || "")
    .replace(/\{\{\s*primeiro_nome\s*\}\}|\{\s*primeiro_nome\s*\}/gi, sample.name.split(" ")[0])
    .replace(/\{\{\s*nome\s*\}\}|\{\s*nome\s*\}/gi, sample.name.split(" ")[0])
    .replace(/\{\{\s*nome_completo\s*\}\}|\{\s*nome_completo\s*\}/gi, sample.name)
    .replace(/\{\{\s*empresa\s*\}\}|\{\s*empresa\s*\}/gi, sample.company)
    .replace(/\{\{\s*plano\s*\}\}|\{\s*plano\s*\}/gi, sample.plan);
}

export function WhatsappBroadcastSection({
  mode,
  tenantId,
  onUpgradePlan,
  onNotice,
  onError,
}: WhatsappBroadcastSectionProps) {
  const isMaster = mode === "master";
  const endpoint = isMaster
    ? "/api/crm/admin/whatsapp-broadcast"
    : `/api/crm/operator/whatsapp-broadcast?tenant=${encodeURIComponent(tenantId || "")}`;
  const postEndpoint = isMaster
    ? "/api/crm/admin/whatsapp-broadcast"
    : "/api/crm/operator/whatsapp-broadcast";

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [locked, setLocked] = useState(false);
  const [lockReason, setLockReason] = useState("");
  const [planName, setPlanName] = useState("");
  const [isTrial, setIsTrial] = useState(false);
  const [dailyLimit, setDailyLimit] = useState<number | null>(null);
  const [todaySent, setTodaySent] = useState(0);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const [businessHoursWarning, setBusinessHoursWarning] = useState<string | null>(null);

  const [instances, setInstances] = useState<ConnectedInstance[]>([]);
  const [selectedInstance, setSelectedInstance] = useState("");

  const [masterClients, setMasterClients] = useState<MasterClientItem[]>([]);
  const [masterCounts, setMasterCounts] = useState({ all: 0, trial: 0, active: 0, suspended: 0 });
  const [tenantContacts, setTenantContacts] = useState<TenantContactItem[]>([]);
  const [funnelStages, setFunnelStages] = useState<FunnelStageItem[]>([]);
  const [storeName, setStoreName] = useState("Sua Loja");

  const [optOutPhones, setOptOutPhones] = useState<string[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);

  // Form states
  const [audienceType, setAudienceType] = useState<string>("all");
  const [funnelStage, setFunnelStage] = useState<string>("orcamento");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [contactSearch, setContactSearch] = useState("");
  const [manualPhones, setManualPhones] = useState("");
  const [title, setTitle] = useState("");
  const [messageTemplate, setMessageTemplate] = useState(
    isMaster
      ? "Olá {nome}! Tudo bem? Passando aqui pela NovaesWeb para te avisar uma novidade importante sobre o {empresa} no Novaes CRM IA."
      : "Olá {nome}! Tudo bem? Passando para compartilhar uma novidade especial da {empresa} com você."
  );
  const [minDelaySec, setMinDelaySec] = useState(15);
  const [maxDelaySec, setMaxDelaySec] = useState(35);
  const [testPhone, setTestPhone] = useState("");
  const [riskAccepted, setRiskAccepted] = useState(false);

  const [sendingTest, setSendingTest] = useState(false);
  const [starting, setStarting] = useState(false);
  const [controllingId, setControllingId] = useState<string | null>(null);
  const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(null);
  const [showOptOuts, setShowOptOuts] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const notifyOk = (msg: string) => {
    setLocalFeedback({ kind: "ok", text: msg });
    onNotice?.(msg);
  };
  const notifyErr = (msg: string) => {
    setLocalFeedback({ kind: "err", text: msg });
    onError?.(msg);
  };

  const loadData = useCallback(
    async (silent = false) => {
      if (!isMaster && !tenantId) return;
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch(endpoint, { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!silent) notifyErr(data.message || "Não foi possível carregar o módulo de disparos.");
          return;
        }
        setLocked(Boolean(data.locked));
        setLockReason(data.featureState?.reason || "");
        setPlanName(data.planName || "");
        setIsTrial(Boolean(data.isTrial));
        setDailyLimit(isMaster || data.dailyLimit === null ? null : Number(data.dailyLimit || 0));
        setTodaySent(Number(data.todaySent || 0));
        setRemainingToday(isMaster || data.remainingToday === null ? null : Number(data.remainingToday || 0));
        setBusinessHoursWarning(data.businessHours?.warningMessage || null);

        const instList: ConnectedInstance[] = Array.isArray(data.instances) ? data.instances : [];
        setInstances(instList);
        setSelectedInstance((prev) => {
          if (prev && instList.some((i) => i.instanceName === prev && i.connected)) return prev;
          return instList.find((i) => i.connected)?.instanceName || instList[0]?.instanceName || "";
        });

        if (isMaster) {
          setMasterClients(Array.isArray(data.clients) ? data.clients : []);
          if (data.counts) setMasterCounts(data.counts);
        } else {
          setStoreName(data.storeName || "Sua Loja");
          setTenantContacts(Array.isArray(data.contacts) ? data.contacts : []);
          setFunnelStages(Array.isArray(data.funnelStages) ? data.funnelStages : []);
        }

        setOptOutPhones(Array.isArray(data.optOutPhones) ? data.optOutPhones : []);
        setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
      } catch {
        if (!silent) notifyErr("Erro de conexão ao carregar disparos no WhatsApp.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [endpoint, isMaster, tenantId]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const hasRunningCampaign = useMemo(
    () => campaigns.some((c) => c.status === "running"),
    [campaigns]
  );

  // Poll every 3s while a campaign is actively sending
  useEffect(() => {
    if (!hasRunningCampaign) return;
    const timer = setInterval(() => {
      void loadData(true);
    }, 3000);
    return () => clearInterval(timer);
  }, [hasRunningCampaign, loadData]);

  const connectedInstances = useMemo(
    () => instances.filter((i) => i.connected),
    [instances]
  );

  // Estimate target recipient count
  const estimatedAudience = useMemo(() => {
    if (audienceType === "manual") {
      const lines = manualPhones
        .split(/[\r\n;,]+/)
        .map((l) => l.replace(/\D/g, ""))
        .filter((d) => d.length >= 10);
      return { total: new Set(lines).size, optedOut: 0 };
    }
    if (isMaster) {
      const list =
        audienceType === "trial"
          ? masterClients.filter((c) => c.segment === "trial")
          : audienceType === "active"
          ? masterClients.filter((c) => c.segment === "active")
          : audienceType === "suspended"
          ? masterClients.filter((c) => c.segment === "suspended")
          : audienceType === "selected"
          ? masterClients.filter((c) => selectedIds.includes(c.tenantId))
          : masterClients;
      const opted = list.filter((c) => c.optedOut).length;
      return { total: list.length - opted, optedOut: opted };
    }
    const list =
      audienceType === "funnel_stage"
        ? tenantContacts.filter((c) => c.funnelStage === funnelStage)
        : audienceType === "selected"
        ? tenantContacts.filter((c) => selectedIds.includes(c.id))
        : tenantContacts;
    const opted = list.filter((c) => c.optedOut).length;
    return { total: list.length - opted, optedOut: opted };
  }, [audienceType, funnelStage, isMaster, manualPhones, masterClients, selectedIds, tenantContacts]);

  const insertVariable = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setMessageTemplate((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${token}`);
      return;
    }
    const start = el.selectionStart ?? messageTemplate.length;
    const end = el.selectionEnd ?? messageTemplate.length;
    const next = messageTemplate.slice(0, start) + token + messageTemplate.slice(end);
    setMessageTemplate(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    }, 20);
  };

  const handleSendTest = async () => {
    if (!testPhone.trim()) {
      notifyErr("Digite o seu WhatsApp com DDD para receber a mensagem de teste.");
      return;
    }
    setSendingTest(true);
    setLocalFeedback(null);
    try {
      const res = await fetch(postEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isMaster ? {} : { tenantId }),
          action: "send_test",
          testPhone,
          messageTemplate,
          instanceName: selectedInstance,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notifyErr(json.message || "Falha ao enviar teste.");
        return;
      }
      notifyOk(json.message || "Mensagem de teste enviada!");
    } catch {
      notifyErr("Erro de rede ao enviar mensagem de teste.");
    } finally {
      setSendingTest(false);
    }
  };

  const handleStartCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMaster && !riskAccepted) {
      notifyErr("Marque a caixa de ciência sobre o risco de bloqueio do WhatsApp antes de iniciar.");
      return;
    }
    setStarting(true);
    setLocalFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        ...(isMaster ? {} : { tenantId }),
        action: "start_campaign",
        title,
        messageTemplate,
        audienceType,
        instanceName: selectedInstance,
        minDelaySec,
        maxDelaySec,
        riskAccepted: isMaster ? true : riskAccepted,
      };
      if (audienceType === "manual") payload.manualPhones = manualPhones;
      if (audienceType === "selected") {
        if (isMaster) payload.selectedTenantIds = selectedIds;
        else payload.selectedContactIds = selectedIds;
      }
      if (!isMaster && audienceType === "funnel_stage") {
        payload.funnelStage = funnelStage;
      }

      const res = await fetch(postEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notifyErr(json.message || "Não foi possível iniciar o disparo.");
        return;
      }
      notifyOk(json.message || "Disparo iniciado com sucesso!");
      setTitle("");
      if (json.campaign?.id) setExpandedCampaignId(json.campaign.id);
      await loadData(true);
    } catch {
      notifyErr("Erro de conexão ao iniciar disparo.");
    } finally {
      setStarting(false);
    }
  };

  const handleControl = async (campaignId: string, control: "pause" | "resume" | "cancel") => {
    setControllingId(campaignId);
    setLocalFeedback(null);
    try {
      const res = await fetch(postEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isMaster ? {} : { tenantId }),
          action: control,
          campaignId,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notifyErr(json.message || "Falha ao atualizar a campanha.");
        return;
      }
      notifyOk(
        control === "pause"
          ? "Disparo pausado com segurança."
          : control === "resume"
          ? "Disparo retomado!"
          : "Disparo cancelado."
      );
      await loadData(true);
    } catch {
      notifyErr("Erro de conexão ao controlar campanha.");
    } finally {
      setControllingId(null);
    }
  };

  const handleRemoveOptOut = async (phone: string) => {
    try {
      const res = await fetch(postEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isMaster ? {} : { tenantId }),
          action: "remove_optout",
          phone,
        }),
      });
      if (res.ok) {
        notifyOk("Número removido da lista de descadastro.");
        await loadData(true);
      }
    } catch {}
  };

  // Light clean card styles matching ice-white + purple/violet design language
  const cardStyle: React.CSSProperties = {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "16px",
    padding: "20px 22px",
    boxShadow: "0 4px 18px rgba(15, 23, 42, 0.04)",
    color: "#0f172a",
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "10px",
    border: "1px solid #cbd5e1",
    background: "#f8fafc",
    color: "#0f172a",
    fontSize: "13.5px",
    outline: "none",
  };

  if (loading) {
    return (
      <div style={{ ...cardStyle, textAlign: "center", padding: "48px 20px", color: "#475569" }}>
        Carregando módulo de Disparos no WhatsApp...
      </div>
    );
  }

  // LOCKED STATE FOR TRIAL / ESSENCIAL
  if (!isMaster && locked) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "920px" }}>
        <div
          style={{
            ...cardStyle,
            background: "linear-gradient(135deg, #ffffff 0%, #f5f3ff 65%, #fdf2f8 100%)",
            border: "1.5px solid #c4b5fd",
            padding: "28px",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: "16px", flexWrap: "wrap" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                background: "linear-gradient(135deg, #7c3aed, #db2777)",
                color: "#ffffff",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <Lock size={24} />
            </div>
            <div style={{ flex: 1, minWidth: "240px" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "999px",
                  background: "#ede9fe",
                  color: "#5b21b6",
                  fontSize: "11.5px",
                  fontWeight: 800,
                  marginBottom: "8px",
                }}
              >
                <Sparkles size={13} /> EXCLUSIVO A PARTIR DO PLANO PROFISSIONAL
              </span>
              <h2 style={{ margin: "0 0 8px", fontSize: "21px", fontWeight: 800, color: "#0f172a" }}>
                Disparos no WhatsApp bloqueados no plano atual ({planName || (isTrial ? "Grátis 7 dias" : "Essencial")})
              </h2>
              <p style={{ margin: "0 0 16px", fontSize: "14px", lineHeight: 1.6, color: "#334155" }}>
                {lockReason ||
                  "Para proteger os números conectados e evitar spam, os Disparos no WhatsApp ficam liberados a partir do plano Profissional (R$ 139,90/mês)."}
              </p>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "12px",
                  marginBottom: "20px",
                }}
              >
                <div style={{ background: "#ffffff", border: "1px solid #ddd6fe", borderRadius: "12px", padding: "14px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#6d28d9", marginBottom: "4px" }}>
                    PLANO PROFISSIONAL — R$ 139,90/mês
                  </div>
                  <div style={{ fontSize: "13px", color: "#334155", lineHeight: 1.5 }}>
                    Até <strong>100 envios por dia</strong> com intervalos aleatórios de proteção, filtro por funil de vendas e descadastro automático (SAIR).
                  </div>
                </div>
                <div style={{ background: "#ffffff", border: "1px solid #fbcfe8", borderRadius: "12px", padding: "14px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#be185d", marginBottom: "4px" }}>
                    PLANO EMPRESARIAL — R$ 298,00/mês
                  </div>
                  <div style={{ fontSize: "13px", color: "#334155", lineHeight: 1.5 }}>
                    Até <strong>300 envios por dia</strong> podendo escolher entre múltiplos WhatsApps conectados da loja + todos os 19 recursos.
                  </div>
                </div>
              </div>

              {onUpgradePlan && (
                <button
                  type="button"
                  onClick={onUpgradePlan}
                  style={{
                    padding: "12px 22px",
                    borderRadius: "12px",
                    border: 0,
                    background: "linear-gradient(135deg, #7c3aed, #ec4899)",
                    color: "#ffffff",
                    fontSize: "14px",
                    fontWeight: 800,
                    cursor: "pointer",
                    boxShadow: "0 8px 20px rgba(124, 58, 237, 0.25)",
                  }}
                >
                  Ver Planos e Liberar Disparos →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const filteredMasterClients = masterClients.filter((c) => {
    if (!contactSearch.trim()) return true;
    const q = contactSearch.toLowerCase();
    return (
      c.storeName.toLowerCase().includes(q) ||
      c.ownerName.toLowerCase().includes(q) ||
      c.phone.includes(q.replace(/\D/g, ""))
    );
  });

  const filteredTenantContacts = tenantContacts.filter((c) => {
    if (!contactSearch.trim()) return true;
    const q = contactSearch.toLowerCase();
    return c.name.toLowerCase().includes(q) || c.phone.includes(q.replace(/\D/g, ""));
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "1180px" }}>
      {/* HEADER + KPI STRIP */}
      <div
        style={{
          ...cardStyle,
          background: "linear-gradient(135deg, #ffffff 0%, #f5f3ff 100%)",
          border: "1px solid #ddd6fe",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "12px",
                background: "linear-gradient(135deg, #7c3aed, #db2777)",
                color: "#fff",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <Send size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 800, color: "#0f172a" }}>
                {isMaster ? "Disparos no WhatsApp — Painel Master" : "Disparos no WhatsApp da Loja"}
              </h2>
              <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#475569" }}>
                {isMaster
                  ? "Envie avisos, novidades ou ofertas direto no WhatsApp dos clientes cadastrados com intervalos seguros."
                  : `Envie campanhas graduais para contatos da loja (Plano ${planName} · não desconta da franquia da IA).`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadData(false)}
            disabled={refreshing}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#0f172a",
              fontSize: "12.5px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <RefreshCw size={14} /> {refreshing ? "Atualizando..." : "Atualizar"}
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
          <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "12px 14px" }}>
            <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#64748b", display: "flex", alignItems: "center", gap: "6px" }}>
              <Smartphone size={14} color="#7c3aed" /> WhatsApp de Envio
            </div>
            {connectedInstances.length > 0 ? (
              <select
                value={selectedInstance}
                onChange={(e) => setSelectedInstance(e.target.value)}
                style={{ ...inputStyle, marginTop: "6px", padding: "6px 8px", fontSize: "12.5px", fontWeight: 700 }}
              >
                {connectedInstances.map((inst) => (
                  <option key={inst.instanceName} value={inst.instanceName}>
                    🟢 {inst.label}
                  </option>
                ))}
              </select>
            ) : (
              <div style={{ marginTop: "6px", fontSize: "12.5px", fontWeight: 700, color: "#b91c1c" }}>
                🔴 Nenhum WhatsApp conectado
              </div>
            )}
          </div>

          <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "12px 14px" }}>
            <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#64748b", display: "flex", alignItems: "center", gap: "6px" }}>
              <ShieldCheck size={14} color="#059669" /> Envios Hoje (Segurança)
            </div>
            <div style={{ marginTop: "6px", fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
              {isMaster || dailyLimit === null ? `${todaySent} enviado(s)` : `${todaySent} / ${dailyLimit}`}
            </div>
            <div style={{ fontSize: "11.5px", color: "#64748b" }}>
              {isMaster || dailyLimit === null
                ? "Painel Administrativo · intervalos automáticos ativos"
                : `Restam ${remainingToday ?? 0} envios hoje no seu plano`}
            </div>
          </div>

          <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "12px 14px" }}>
            <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#64748b", display: "flex", alignItems: "center", gap: "6px" }}>
              <Clock size={14} color="#7c3aed" /> Proteção Anti-Bloqueio
            </div>
            <div style={{ marginTop: "6px", fontSize: "14px", fontWeight: 800, color: "#0f172a" }}>
              {minDelaySec}s – {maxDelaySec}s aleatórios
            </div>
            <div style={{ fontSize: "11.5px", color: "#64748b" }}>
              Pausa automática de 2 min a cada 20 envios
            </div>
          </div>

          <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "12px 14px" }}>
            <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#64748b", display: "flex", alignItems: "center", gap: "6px" }}>
              <Users size={14} color="#db2777" /> Descadastros (&ldquo;SAIR&rdquo;)
            </div>
            <div style={{ marginTop: "6px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>{optOutPhones.length}</span>
              {optOutPhones.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOptOuts((v) => !v)}
                  style={{
                    border: "1px solid #ddd6fe",
                    background: "#f5f3ff",
                    color: "#6d28d9",
                    borderRadius: "8px",
                    padding: "4px 9px",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {showOptOuts ? "Ocultar" : "Ver lista"}
                </button>
              )}
            </div>
            <div style={{ fontSize: "11.5px", color: "#64748b" }}>
              Quem responde SAIR é pulado automaticamente
            </div>
          </div>
        </div>
      </div>

      {/* OFF-HOURS WARNING */}
      {businessHoursWarning && (
        <div
          style={{
            background: "#fffbeb",
            border: "1px solid #fcd34d",
            borderRadius: "12px",
            padding: "12px 16px",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            color: "#92400e",
            fontSize: "13px",
            fontWeight: 600,
          }}
        >
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <span>{businessHoursWarning}</span>
        </div>
      )}

      {/* OPT-OUT LIST DRAWER */}
      {showOptOuts && optOutPhones.length > 0 && (
        <div style={{ ...cardStyle, background: "#faf5ff", borderColor: "#ddd6fe" }}>
          <div style={{ fontSize: "13.5px", fontWeight: 800, color: "#0f172a", marginBottom: "10px" }}>
            Números bloqueados para disparos (responderam SAIR / PARAR)
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {optOutPhones.map((p) => (
              <span
                key={p}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "5px 10px",
                  borderRadius: "999px",
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#334155",
                }}
              >
                {formatPhoneDisplay(p)}
                <button
                  type="button"
                  onClick={() => void handleRemoveOptOut(p)}
                  title="Remover da lista de descadastro"
                  style={{ border: 0, background: "none", color: "#dc2626", cursor: "pointer", padding: 0, display: "inline-flex" }}
                >
                  <Trash2 size={13} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* FEEDBACK BANNER */}
      {localFeedback && (
        <div
          style={{
            borderRadius: "12px",
            padding: "12px 16px",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            fontSize: "13px",
            fontWeight: 700,
            background: localFeedback.kind === "ok" ? "#ecfdf5" : "#fef2f2",
            border: `1px solid ${localFeedback.kind === "ok" ? "#86efac" : "#fca5a5"}`,
            color: localFeedback.kind === "ok" ? "#065f46" : "#991b1b",
          }}
        >
          {localFeedback.kind === "ok" ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
          <span>{localFeedback.text}</span>
        </div>
      )}

      {/* COMPOSER FORM */}
      <form
        onSubmit={handleStartCampaign}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "18px",
          alignItems: "start",
        }}
      >
        {/* LEFT COLUMN: AUDIENCE & PACING */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "15.5px", fontWeight: 800, color: "#0f172a" }}>
              1. Escolha quem vai receber
            </h3>
            <p style={{ margin: 0, fontSize: "12.5px", color: "#64748b" }}>
              {isMaster
                ? "Filtre sua base de clientes cadastrados no Novaes CRM IA ou cole uma lista manual."
                : "Envie preferencialmente para clientes que já conversaram com sua loja."}
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {(isMaster
              ? [
                  { id: "all", label: `Todos (${masterCounts.all})` },
                  { id: "trial", label: `Teste 7 dias (${masterCounts.trial})` },
                  { id: "active", label: `Pagantes (${masterCounts.active})` },
                  { id: "suspended", label: `Vencidos (${masterCounts.suspended})` },
                  { id: "selected", label: "Selecionar clientes" },
                  { id: "manual", label: "Colar números" },
                ]
              : [
                  { id: "all", label: `Todos os contatos (${tenantContacts.length})` },
                  { id: "funnel_stage", label: "Por etapa do Funil" },
                  { id: "selected", label: "Selecionar contatos" },
                  { id: "manual", label: "Colar números" },
                ]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAudienceType(opt.id)}
                style={{
                  padding: "7px 12px",
                  borderRadius: "999px",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: "pointer",
                  border: audienceType === opt.id ? "1.5px solid #7c3aed" : "1px solid #cbd5e1",
                  background: audienceType === opt.id ? "#ede9fe" : "#f8fafc",
                  color: audienceType === opt.id ? "#5b21b6" : "#334155",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* FUNNEL STAGE SELECTOR (CLIENT) */}
          {!isMaster && audienceType === "funnel_stage" && (
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                Etapa do Funil de Vendas
              </label>
              <select
                value={funnelStage}
                onChange={(e) => setFunnelStage(e.target.value)}
                style={inputStyle}
              >
                {funnelStages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({tenantContacts.filter((c) => c.funnelStage === s.id).length})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* MANUAL SELECTION LIST */}
          {audienceType === "selected" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <input
                type="search"
                placeholder="Buscar por nome, loja ou telefone..."
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                style={inputStyle}
              />
              <div style={{ display: "flex", gap: "8px", fontSize: "12px" }}>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      isMaster
                        ? filteredMasterClients.filter((c) => !c.optedOut).map((c) => c.tenantId)
                        : filteredTenantContacts.filter((c) => !c.optedOut).map((c) => c.id)
                    )
                  }
                  style={{ border: 0, background: "none", color: "#6d28d9", fontWeight: 700, cursor: "pointer", padding: 0 }}
                >
                  Selecionar todos visíveis
                </button>
                <span style={{ color: "#cbd5e1" }}>|</span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  style={{ border: 0, background: "none", color: "#64748b", fontWeight: 700, cursor: "pointer", padding: 0 }}
                >
                  Limpar seleção
                </button>
              </div>
              <div
                style={{
                  maxHeight: "210px",
                  overflowY: "auto",
                  border: "1px solid #e2e8f0",
                  borderRadius: "10px",
                  background: "#f8fafc",
                  padding: "6px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                }}
              >
                {isMaster
                  ? filteredMasterClients.map((c) => {
                      const checked = selectedIds.includes(c.tenantId);
                      return (
                        <label
                          key={c.tenantId}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "6px 8px",
                            borderRadius: "8px",
                            background: checked ? "#ede9fe" : "#ffffff",
                            fontSize: "12.5px",
                            cursor: c.optedOut ? "not-allowed" : "pointer",
                            opacity: c.optedOut ? 0.55 : 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            disabled={c.optedOut}
                            checked={checked}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, c.tenantId]
                                  : prev.filter((id) => id !== c.tenantId)
                              )
                            }
                            style={{ accentColor: "#7c3aed" }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong style={{ color: "#0f172a" }}>{c.storeName}</strong>
                            <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                              {c.ownerName} · {formatPhoneDisplay(c.phone)} · {c.planName}
                              {c.optedOut ? " · [SAIR]" : ""}
                            </div>
                          </div>
                        </label>
                      );
                    })
                  : filteredTenantContacts.map((c) => {
                      const checked = selectedIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "6px 8px",
                            borderRadius: "8px",
                            background: checked ? "#ede9fe" : "#ffffff",
                            fontSize: "12.5px",
                            cursor: c.optedOut ? "not-allowed" : "pointer",
                            opacity: c.optedOut ? 0.55 : 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            disabled={c.optedOut}
                            checked={checked}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                              )
                            }
                            style={{ accentColor: "#7c3aed" }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong style={{ color: "#0f172a" }}>{c.name}</strong>
                            <span style={{ marginLeft: "6px", fontSize: "11.5px", color: "#64748b" }}>
                              {formatPhoneDisplay(c.phone)} {c.optedOut ? "· [SAIR]" : ""}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                {((isMaster && filteredMasterClients.length === 0) ||
                  (!isMaster && filteredTenantContacts.length === 0)) && (
                  <div style={{ padding: "14px", textAlign: "center", fontSize: "12.5px", color: "#64748b" }}>
                    Nenhum contato com WhatsApp válido encontrado.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MANUAL LIST TEXTAREA */}
          {audienceType === "manual" && (
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                Um número por linha (opcional: Nome, Telefone)
              </label>
              <textarea
                rows={5}
                value={manualPhones}
                onChange={(e) => setManualPhones(e.target.value)}
                placeholder={"Maria Silva, (21) 98130-9575\nJoão Santos, (11) 99999-8888"}
                style={{ ...inputStyle, fontFamily: "monospace", fontSize: "12.5px", resize: "vertical" }}
              />
            </div>
          )}

          {/* AUDIENCE SUMMARY PILL */}
          <div
            style={{
              background: "#f5f3ff",
              border: "1px solid #ddd6fe",
              borderRadius: "10px",
              padding: "10px 12px",
              fontSize: "12.5px",
              color: "#4c1d95",
              fontWeight: 700,
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "6px",
            }}
          >
            <span>Destinatários prontos: {estimatedAudience.total}</span>
            {estimatedAudience.optedOut > 0 && (
              <span style={{ color: "#9d174d" }}>
                {estimatedAudience.optedOut} pulado(s) por SAIR
              </span>
            )}
          </div>

          {/* DELAY INTERVALS */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>
                Intervalo mínimo (seg)
              </label>
              <input
                type="number"
                min={isMaster ? 10 : 15}
                max={90}
                value={minDelaySec}
                onChange={(e) => setMinDelaySec(Number(e.target.value))}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>
                Intervalo máximo (seg)
              </label>
              <input
                type="number"
                min={isMaster ? 15 : 25}
                max={120}
                value={maxDelaySec}
                onChange={(e) => setMaxDelaySec(Number(e.target.value))}
                style={inputStyle}
              />
            </div>
          </div>

          {/* BEST PRACTICES BOX */}
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              padding: "12px 14px",
              fontSize: "12px",
              color: "#334155",
              lineHeight: 1.55,
            }}
          >
            <strong style={{ color: "#0f172a", display: "block", marginBottom: "4px" }}>
              Boas práticas para proteger seu WhatsApp:
            </strong>
            • Envie para clientes que já conversaram com você ou autorizaram contato.<br />
            • Personalize usando <code>{"{nome}"}</code> para evitar texto 100% repetido.<br />
            • Em números novos, comece com 20 a 30 envios/dia na primeira semana.<br />
            • O sistema faz pausa automática de 2 min a cada 20 mensagens e respeita respostas &ldquo;SAIR&rdquo;.
          </div>
        </div>

        {/* RIGHT COLUMN: MESSAGE, TEST & LAUNCH */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "15.5px", fontWeight: 800, color: "#0f172a" }}>
              2. Mensagem, Teste e Envio
            </h3>
            <p style={{ margin: 0, fontSize: "12.5px", color: "#64748b" }}>
              Use variáveis para personalizar cada envio e teste no seu número antes de disparar.
            </p>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>
              Nome interno da campanha (opcional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isMaster ? "Ex.: Aviso de novidade para clientes em teste" : "Ex.: Promoção fim de semana"}
              maxLength={80}
              style={inputStyle}
            />
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px", flexWrap: "wrap", gap: "6px" }}>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "#334155" }}>
                Texto da mensagem
              </label>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {["{nome}", "{empresa}", ...(isMaster ? ["{plano}"] : [])].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertVariable(tok)}
                    style={{
                      padding: "3px 8px",
                      borderRadius: "6px",
                      border: "1px solid #c4b5fd",
                      background: "#f5f3ff",
                      color: "#5b21b6",
                      fontSize: "11px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    + {tok}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              ref={textareaRef}
              rows={5}
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              maxLength={1500}
              placeholder="Escreva sua mensagem aqui..."
              style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }}
            />
          </div>

          {/* LIVE WHATSAPP PREVIEW */}
          <div
            style={{
              background: "#efeae2",
              border: "1px solid #d6d3d1",
              borderRadius: "12px",
              padding: "12px",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 700, color: "#57534e", marginBottom: "6px" }}>
              Pré-visualização no WhatsApp:
            </div>
            <div
              style={{
                background: "#d9fdd3",
                color: "#111b21",
                padding: "9px 12px",
                borderRadius: "10px 10px 2px 10px",
                fontSize: "13px",
                lineHeight: 1.45,
                whiteSpace: "pre-wrap",
                maxWidth: "92%",
                marginLeft: "auto",
                boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
              }}
            >
              {previewMessage(messageTemplate, {
                name: "Maria Silva",
                company: isMaster ? "Pizzaria Bella Massa" : storeName,
                plan: "Profissional",
              }) || "Digite sua mensagem acima para pré-visualizar..."}
            </div>
          </div>

          {/* TEST SEND BOX */}
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #cbd5e1",
              borderRadius: "12px",
              padding: "12px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <span style={{ fontSize: "12px", fontWeight: 800, color: "#0f172a" }}>
              Enviar teste para o seu número antes de disparar
            </span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <input
                type="tel"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="(21) 98130-9575"
                style={{ ...inputStyle, flex: 1, minWidth: "170px", background: "#ffffff" }}
              />
              <button
                type="button"
                disabled={sendingTest || connectedInstances.length === 0}
                onClick={() => void handleSendTest()}
                style={{
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: "1px solid #7c3aed",
                  background: "#f5f3ff",
                  color: "#5b21b6",
                  fontSize: "12.5px",
                  fontWeight: 800,
                  cursor: sendingTest ? "wait" : "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {sendingTest ? "Enviando..." : "Enviar Teste"}
              </button>
            </div>
          </div>

          {/* MANDATORY RISK ACCEPTANCE CHECKBOX (CLIENT) */}
          {!isMaster && (
            <label
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "10px",
                padding: "12px 14px",
                borderRadius: "12px",
                background: "#fffbeb",
                border: "1.5px solid #f59e0b",
                fontSize: "12px",
                lineHeight: 1.5,
                color: "#78350f",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={riskAccepted}
                onChange={(e) => setRiskAccepted(e.target.checked)}
                style={{ width: "17px", height: "17px", marginTop: "2px", accentColor: "#7c3aed", flexShrink: 0 }}
              />
              <span>
                <strong style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "#92400e" }}>
                  <ShieldAlert size={14} /> Ciência obrigatória sobre bloqueio no WhatsApp:
                </strong>{" "}
                entendo que o disparo usa o meu número conectado, que enviar mensagens para listas frias ou em excesso pode causar{" "}
                <strong>restrição ou bloqueio definitivo pelo próprio WhatsApp</strong>, e assumo total responsabilidade pela lista e pelo conteúdo conforme os{" "}
                <a href="/termos" target="_blank" rel="noopener noreferrer" style={{ color: "#6d28d9", textDecoration: "underline", fontWeight: 700 }}>
                  Termos de Uso
                </a>.
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={
              starting ||
              hasRunningCampaign ||
              connectedInstances.length === 0 ||
              estimatedAudience.total === 0 ||
              messageTemplate.trim().length < 3 ||
              (!isMaster && !riskAccepted)
            }
            style={{
              padding: "13px 20px",
              borderRadius: "12px",
              border: 0,
              background:
                starting ||
                hasRunningCampaign ||
                connectedInstances.length === 0 ||
                estimatedAudience.total === 0 ||
                (!isMaster && !riskAccepted)
                  ? "#cbd5e1"
                  : "linear-gradient(135deg, #7c3aed, #db2777)",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 800,
              cursor:
                starting ||
                hasRunningCampaign ||
                connectedInstances.length === 0 ||
                estimatedAudience.total === 0 ||
                (!isMaster && !riskAccepted)
                  ? "not-allowed"
                  : "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
            }}
          >
            <Send size={16} />
            {starting
              ? "Iniciando disparo..."
              : hasRunningCampaign
              ? "Aguarde ou pause o disparo em andamento"
              : `Iniciar Disparo Seguro (${estimatedAudience.total} contato${estimatedAudience.total === 1 ? "" : "s"})`}
          </button>
        </div>
      </form>

      {/* CAMPAIGNS PROGRESS & HISTORY */}
      <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
            Campanhas &amp; Progresso ao Vivo ({campaigns.length})
          </h3>
          {hasRunningCampaign && (
            <span
              style={{
                padding: "4px 10px",
                borderRadius: "999px",
                background: "#ecfdf5",
                border: "1px solid #86efac",
                color: "#065f46",
                fontSize: "11.5px",
                fontWeight: 800,
              }}
            >
              ● Enviando gradualmente (atualiza a cada 3s)
            </span>
          )}
        </div>

        {campaigns.length === 0 ? (
          <div style={{ padding: "22px", textAlign: "center", color: "#64748b", fontSize: "13.5px", background: "#f8fafc", borderRadius: "12px" }}>
            Nenhum disparo realizado ainda. Monte sua primeira campanha acima e envie um teste para seu número!
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {campaigns.map((camp) => {
              const processed = camp.sentCount + camp.failedCount + camp.skippedOptOutCount;
              const pct = camp.totalCount > 0 ? Math.min(100, Math.round((processed / camp.totalCount) * 100)) : 0;
              const isExpanded = expandedCampaignId === camp.id;
              const badge =
                camp.status === "running"
                  ? { label: "Enviando", bg: "#ecfdf5", color: "#047857", border: "#6ee7b7" }
                  : camp.status === "paused"
                  ? { label: "Pausada", bg: "#fffbeb", color: "#b45309", border: "#fcd34d" }
                  : camp.status === "completed"
                  ? { label: "Concluída", bg: "#ede9fe", color: "#5b21b6", border: "#c4b5fd" }
                  : { label: "Cancelada", bg: "#f1f5f9", color: "#475569", border: "#cbd5e1" };

              return (
                <div
                  key={camp.id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: "12px",
                    padding: "14px 16px",
                    background: "#f8fafc",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "14.5px", color: "#0f172a" }}>{camp.title}</strong>
                        <span
                          style={{
                            padding: "2px 9px",
                            borderRadius: "999px",
                            fontSize: "11px",
                            fontWeight: 800,
                            background: badge.bg,
                            color: badge.color,
                            border: `1px solid ${badge.border}`,
                          }}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div style={{ fontSize: "12px", color: "#64748b", marginTop: "3px" }}>
                        {camp.audienceLabel} · {new Date(camp.createdAt).toLocaleString("pt-BR")} · Intervalo {camp.minDelaySec}–{camp.maxDelaySec}s
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      {camp.status === "running" && (
                        <button
                          type="button"
                          disabled={controllingId === camp.id}
                          onClick={() => void handleControl(camp.id, "pause")}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "6px 11px",
                            borderRadius: "8px",
                            border: "1px solid #f59e0b",
                            background: "#fffbeb",
                            color: "#b45309",
                            fontSize: "12px",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          <Pause size={13} /> Pausar
                        </button>
                      )}
                      {camp.status === "paused" && (
                        <button
                          type="button"
                          disabled={controllingId === camp.id || hasRunningCampaign}
                          onClick={() => void handleControl(camp.id, "resume")}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "6px 11px",
                            borderRadius: "8px",
                            border: "1px solid #10b981",
                            background: "#ecfdf5",
                            color: "#047857",
                            fontSize: "12px",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          <Play size={13} /> Retomar
                        </button>
                      )}
                      {(camp.status === "running" || camp.status === "paused") && (
                        <button
                          type="button"
                          disabled={controllingId === camp.id}
                          onClick={() => void handleControl(camp.id, "cancel")}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "6px 11px",
                            borderRadius: "8px",
                            border: "1px solid #fca5a5",
                            background: "#fef2f2",
                            color: "#b91c1c",
                            fontSize: "12px",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          <Square size={12} /> Cancelar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedCampaignId(isExpanded ? null : camp.id)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "6px 10px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          background: "#ffffff",
                          color: "#334155",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        Destinatários
                      </button>
                    </div>
                  </div>

                  {/* PROGRESS BAR */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                    <div style={{ height: "8px", borderRadius: "999px", background: "#e2e8f0", overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${pct}%`,
                          height: "100%",
                          background: "linear-gradient(90deg, #7c3aed, #ec4899)",
                          transition: "width 0.3s ease",
                        }}
                      />
                    </div>
                    <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", fontSize: "12px", fontWeight: 700, color: "#334155" }}>
                      <span>Progresso: {pct}% ({processed}/{camp.totalCount})</span>
                      <span style={{ color: "#047857" }}>Enviados: {camp.sentCount}</span>
                      <span style={{ color: "#b91c1c" }}>Falhos: {camp.failedCount}</span>
                      {camp.skippedOptOutCount > 0 && (
                        <span style={{ color: "#6d28d9" }}>Descadastrados (SAIR): {camp.skippedOptOutCount}</span>
                      )}
                    </div>
                  </div>

                  {camp.pauseReason && (
                    <div
                      style={{
                        background: "#fffbeb",
                        border: "1px solid #fde68a",
                        borderRadius: "8px",
                        padding: "8px 10px",
                        fontSize: "12px",
                        color: "#92400e",
                        fontWeight: 600,
                      }}
                    >
                      {camp.pauseReason}
                    </div>
                  )}

                  {isExpanded && (
                    <div
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e2e8f0",
                        borderRadius: "10px",
                        padding: "10px",
                        maxHeight: "220px",
                        overflowY: "auto",
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                      }}
                    >
                      {camp.recipients.map((rec, idx) => (
                        <div
                          key={`${rec.phone}-${idx}`}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "10px",
                            padding: "6px 8px",
                            borderBottom: idx < camp.recipients.length - 1 ? "1px solid #f1f5f9" : "none",
                            fontSize: "12px",
                          }}
                        >
                          <div>
                            <strong style={{ color: "#0f172a" }}>{rec.name}</strong>
                            {rec.company && <span style={{ color: "#64748b" }}> · {rec.company}</span>}
                            <div style={{ fontSize: "11px", color: "#64748b" }}>{formatPhoneDisplay(rec.phone)}</div>
                          </div>
                          <div style={{ textAlign: "right" }}>
                            {rec.status === "sent" && (
                              <span style={{ color: "#047857", fontWeight: 700 }}>✓ Enviado</span>
                            )}
                            {rec.status === "pending" && (
                              <span style={{ color: "#64748b", fontWeight: 700 }}>⏳ Aguardando</span>
                            )}
                            {rec.status === "skipped_optout" && (
                              <span style={{ color: "#6d28d9", fontWeight: 700 }}>Pulado (SAIR)</span>
                            )}
                            {rec.status === "failed" && (
                              <span style={{ color: "#b91c1c", fontWeight: 700 }}>✕ {rec.error || "Falhou"}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
