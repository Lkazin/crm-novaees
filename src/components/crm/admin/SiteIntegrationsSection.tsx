"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  History,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Plug,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Store,
  XCircle,
} from "lucide-react";
import {
  buildStoreIntegrationPrompts,
  type SiteDeliveryMode,
  type SiteIntegrationStatus,
  type SiteOrderEventType,
  type SiteOrderTemplates,
} from "@/lib/crm/site-integrations-prompts";

type SiteOrderEventItem = {
  id: string;
  order_id: string;
  event_type: SiteOrderEventType;
  delivery_mode: SiteDeliveryMode;
  source: string;
  customer_phone_masked: string;
  store_whatsapp_reported: string | null;
  whatsapp_mismatch: boolean;
  delivery_status: string;
  error_detail: string | null;
  created_at: string;
};

type SiteIntegrationItem = {
  id: string;
  site_code: string;
  status: SiteIntegrationStatus;
  tenant_id: string | null;
  store_name: string;
  store_whatsapp: string;
  store_address: string;
  store_url: string;
  store_segment: string;
  owner_name: string;
  owner_email: string;
  channel_instance_name: string | null;
  api_key_prefix: string;
  templates: SiteOrderTemplates;
  mismatch_alert_whatsapp: string | null;
  mismatch_alert_at: string | null;
  approved_at: string | null;
  last_event_at: string | null;
  created_at: string;
  whatsappConnected: boolean;
  whatsappStatus: string;
  hasQrLink: boolean;
  recentEvents: SiteOrderEventItem[];
};

type SiteInviteItem = {
  id: string;
  code_prefix: string;
  label: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
};

const EVENT_LABELS: Record<SiteOrderEventType, string> = {
  order_received: "1️⃣ Pedido recebido / sendo feito",
  out_for_delivery: "2️⃣ Saiu para entrega / retirada",
  delivered: "3️⃣ Pedido entregue",
};

const DELIVERY_STATUS_BADGE: Record<string, { label: string; bg: string; color: string }> = {
  sent: { label: "Enviado", bg: "#ecfdf5", color: "#047857" },
  skipped_duplicate: { label: "Duplicado evitado", bg: "#f1f5f9", color: "#475569" },
  blocked_not_approved: { label: "Bloqueado (não aprovada)", bg: "#fef3c7", color: "#b45309" },
  failed_disconnected: { label: "WhatsApp desconectado", bg: "#fef2f2", color: "#b91c1c" },
  failed_invalid_phone: { label: "Número inválido", bg: "#fef2f2", color: "#b91c1c" },
  failed_provider: { label: "Falha no envio", bg: "#fef2f2", color: "#b91c1c" },
};

function formatDateBr(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function SiteIntegrationsSection({
  onNotice,
  onError,
  onTenantCreated,
}: {
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onTenantCreated?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<"prompts" | "approvals">("prompts");
  const [loading, setLoading] = useState(true);
  const [apiBaseUrl, setApiBaseUrl] = useState("https://app.novaesweb.site");
  const [integrations, setIntegrations] = useState<SiteIntegrationItem[]>([]);
  const [invites, setInvites] = useState<SiteInviteItem[]>([]);

  // Prompt workflow state
  const [inviteLabel, setInviteLabel] = useState("");
  const [generatingInvite, setGeneratingInvite] = useState(false);
  const [activeInvite, setActiveInvite] = useState<{
    inviteToken: string;
    codePrefix: string;
    expiresAt: string;
    label: string;
  } | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});
  const [expandedPromptStep, setExpandedPromptStep] = useState<number | null>(1);
  const [copiedStep, setCopiedStep] = useState<number | null>(null);

  // Per-store actions state
  const [busyId, setBusyId] = useState<string | null>(null);
  const [generatedQrLinks, setGeneratedQrLinks] = useState<Record<string, string>>({});
  const [rotatedKeys, setRotatedKeys] = useState<Record<string, string>>({});
  const [editingTemplatesId, setEditingTemplatesId] = useState<string | null>(null);
  const [templateDraft, setTemplateDraft] = useState<SiteOrderTemplates | null>(null);
  const [openLogsId, setOpenLogsId] = useState<string | null>(null);
  const [testBoxId, setTestBoxId] = useState<string | null>(null);
  const [testPhone, setTestPhone] = useState("");
  const [testEvent, setTestEvent] = useState<SiteOrderEventType>("order_received");
  const [testMode, setTestMode] = useState<SiteDeliveryMode>("delivery");
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);

  // Inline QR modal inside Master (uses existing /api/crm/whatsapp/connect)
  const [inlineQr, setInlineQr] = useState<{
    integrationId: string;
    storeName: string;
    instanceName: string;
    tenantId: string;
    qrCode: string | null;
    connected: boolean;
    loading: boolean;
    error: string | null;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/admin/site-integrations", { cache: "no-store" });
      if (!res.ok) throw new Error("Falha ao carregar integrações de lojas.");
      const data = await res.json();
      setIntegrations(Array.isArray(data.integrations) ? data.integrations : []);
      setInvites(Array.isArray(data.invites) ? data.invites : []);
      if (typeof data.apiBaseUrl === "string" && data.apiBaseUrl) {
        setApiBaseUrl(data.apiBaseUrl);
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : "Erro ao carregar Integração de Lojas.");
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Auto-poll connection state every 4s while inline QR modal is open
  useEffect(() => {
    if (!inlineQr || inlineQr.loading || inlineQr.connected || inlineQr.error) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/crm/whatsapp/status?instance=${encodeURIComponent(inlineQr.instanceName)}&tenantId=${encodeURIComponent(inlineQr.tenantId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (data.connected || data.state === "open") {
          setInlineQr((prev) => (prev ? { ...prev, connected: true, qrCode: null } : null));
          onNotice(`WhatsApp da loja ${inlineQr.storeName} conectado com sucesso!`);
          void loadData();
        }
      } catch {}
    }, 4000);
    return () => clearInterval(timer);
  }, [inlineQr, loadData, onNotice]);

  const prompts = useMemo(
    () =>
      buildStoreIntegrationPrompts({
        apiBaseUrl,
        inviteToken: activeInvite?.inviteToken,
        storeLabel: activeInvite?.label,
      }),
    [apiBaseUrl, activeInvite]
  );

  const pendingIntegrations = useMemo(
    () => integrations.filter((i) => i.status === "pending_approval"),
    [integrations]
  );
  const managedIntegrations = useMemo(
    () => integrations.filter((i) => i.status !== "pending_approval"),
    [integrations]
  );
  const connectedCount = useMemo(
    () => integrations.filter((i) => i.status === "approved" && i.whatsappConnected).length,
    [integrations]
  );
  const mismatchCount = useMemo(
    () => integrations.filter((i) => Boolean(i.mismatch_alert_whatsapp)).length,
    [integrations]
  );

  const copyText = async (text: string, key: string, noticeMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLinkKey(key);
      onNotice(noticeMsg);
      setTimeout(() => setCopiedLinkKey((prev) => (prev === key ? null : prev)), 2500);
    } catch {
      onError("Não foi possível copiar automaticamente. Selecione e copie manualmente.");
    }
  };

  const handleGenerateInvite = async () => {
    setGeneratingInvite(true);
    try {
      const res = await fetch("/api/crm/admin/site-integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_invite", label: inviteLabel.trim(), ttlHours: 48 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha ao gerar convite.");
      setActiveInvite({
        inviteToken: data.inviteToken,
        codePrefix: data.codePrefix,
        expiresAt: data.expiresAt,
        label: inviteLabel.trim(),
      });
      setCompletedSteps({});
      setExpandedPromptStep(1);
      onNotice(`Convite ${data.codePrefix} gerado e injetado automaticamente nos 6 prompts!`);
      void loadData();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Erro ao gerar convite.");
    } finally {
      setGeneratingInvite(false);
    }
  };

  const handleCopyPrompt = async (step: number, text: string) => {
    if (step === 2 && !activeInvite) {
      onError("Gere primeiro um Código de Convite no botão acima antes de copiar o Prompt 2!");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStep(step);
      onNotice(`Prompt ${step} de 6 copiado! Cole no chat da loja e aguarde finalizar.`);
      setTimeout(() => setCopiedStep((prev) => (prev === step ? null : prev)), 2500);
    } catch {
      onError("Não foi possível copiar automaticamente.");
    }
  };

  const handleApprove = async (item: SiteIntegrationItem) => {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/crm/admin/site-integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve", integrationId: item.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha ao aprovar loja.");
      if (data.qrLinkUrl) {
        setGeneratedQrLinks((prev) => ({ ...prev, [item.id]: data.qrLinkUrl }));
      }
      onNotice(
        `Loja ${item.store_name} (${item.site_code}) aprovada! Empresa de Site criada sem plano e sem cobrança.`
      );
      await loadData();
      onTenantCreated?.();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Erro ao aprovar loja.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSetStatus = async (item: SiteIntegrationItem, status: SiteIntegrationStatus) => {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/crm/admin/site-integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_status", integrationId: item.id, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha ao atualizar status.");
      onNotice(`Status da loja ${item.store_name} atualizado para "${status}".`);
      await loadData();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Erro ao atualizar status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateQrLink = async (item: SiteIntegrationItem) => {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/crm/admin/site-integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rotate_qr_link", integrationId: item.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha ao gerar link de QR Code.");
      setGeneratedQrLinks((prev) => ({ ...prev, [item.id]: data.qrLinkUrl }));
      onNotice("Link simples de QR Code gerado! Envie no WhatsApp para o dono da loja escanear.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Erro ao gerar link de QR Code.");
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenInlineQr = async (item: SiteIntegrationItem) => {
    if (!item.tenant_id || !item.channel_instance_name) {
      onError("Aprove a loja primeiro para criar a instância de WhatsApp.");
      return;
    }
    setInlineQr({
      integrationId: item.id,
      storeName: item.store_name,
      instanceName: item.channel_instance_name,
      tenantId: item.tenant_id,
      qrCode: null,
      connected: false,
      loading: true,
      error: null,
    });
    try {
      const res = await fetch("/api/crm/whatsapp/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: item.tenant_id,
          instanceName: item.channel_instance_name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInlineQr((prev) =>
          prev ? { ...prev, loading: false, error: data.message || data.error || "Falha ao obter QR Code." } : null
        );
        return;
      }
      setInlineQr((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              connected: Boolean(data.connected),
              qrCode: data.qrcode || data.qrCode || null,
              error: null,
            }
          : null
      );
      if (data.connected) {
        onNotice(`WhatsApp da loja ${item.store_name} já está conectado!`);
        void loadData();
      }
    } catch {
      setInlineQr((prev) => (prev ? { ...prev, loading: false, error: "Erro de rede ao buscar QR Code." } : null));
    }
  };

  const handleRotateApiKey = async (item: SiteIntegrationItem) => {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/crm/admin/site-integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rotate_api_key", integrationId: item.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha ao gerar nova chave.");
      setRotatedKeys((prev) => ({ ...prev, [item.id]: data.apiKey }));
      onNotice("Nova chave de integração gerada! Copie e atualize no servidor da loja.");
      void loadData();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Erro ao gerar nova chave.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveTemplates = async (integrationId: string) => {
    if (!templateDraft) return;
    setBusyId(integrationId);
    try {
      const res = await fetch("/api/crm/admin/site-integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_templates",
          integrationId,
          templates: templateDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha ao salvar textos.");
      onNotice("Textos das 3 etapas salvos com sucesso!");
      setEditingTemplatesId(null);
      await loadData();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Erro ao salvar textos.");
    } finally {
      setBusyId(null);
    }
  };

  const handleTestSend = async (item: SiteIntegrationItem) => {
    if (!testPhone.trim()) {
      onError("Digite o número de WhatsApp (com DDD) para receber o teste.");
      return;
    }
    setBusyId(item.id);
    try {
      const res = await fetch("/api/crm/admin/site-integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test_send",
          integrationId: item.id,
          testPhone: testPhone.trim(),
          eventType: testEvent,
          deliveryMode: testMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Falha no envio de teste.");
      onNotice(data.message || "Mensagem de teste enviada pelo WhatsApp da loja!");
      await loadData();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Erro ao testar envio.");
    } finally {
      setBusyId(null);
    }
  };

  const handleClearMismatch = async (integrationId: string) => {
    await fetch("/api/crm/admin/site-integrations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear_mismatch_alert", integrationId }),
    }).catch(() => {});
    void loadData();
  };

  return (
    <div style={{ display: "grid", gap: "20px" }}>
      {/* Top KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
        <div className="op-card" style={{ padding: "16px 18px", borderLeft: pendingIntegrations.length > 0 ? "4px solid #f59e0b" : "4px solid #e2e8f0" }}>
          <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Aguardando Aprovação
          </div>
          <div style={{ fontSize: "26px", fontWeight: 800, color: pendingIntegrations.length > 0 ? "#d97706" : "#0f172a", marginTop: "4px" }}>
            {pendingIntegrations.length}
          </div>
          <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px" }}>
            Lojas novas prontas para 1 clique
          </div>
        </div>

        <div className="op-card" style={{ padding: "16px 18px", borderLeft: "4px solid #7c3aed" }}>
          <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Empresas de Site Ativas
          </div>
          <div style={{ fontSize: "26px", fontWeight: 800, color: "#6d28d9", marginTop: "4px" }}>
            {integrations.filter((i) => i.status === "approved").length}
          </div>
          <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px" }}>
            Sem plano e sem cobrança no CRM
          </div>
        </div>

        <div className="op-card" style={{ padding: "16px 18px", borderLeft: "4px solid #10b981" }}>
          <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            WhatsApps Conectados
          </div>
          <div style={{ fontSize: "26px", fontWeight: 800, color: "#059669", marginTop: "4px" }}>
            {connectedCount}
          </div>
          <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px" }}>
            Enviando as 3 etapas de pedido
          </div>
        </div>

        <div className="op-card" style={{ padding: "16px 18px", borderLeft: mismatchCount > 0 ? "4px solid #ef4444" : "4px solid #cbd5e1" }}>
          <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Alertas de WhatsApp
          </div>
          <div style={{ fontSize: "26px", fontWeight: 800, color: mismatchCount > 0 ? "#dc2626" : "#0f172a", marginTop: "4px" }}>
            {mismatchCount}
          </div>
          <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px" }}>
            Número diferente do aprovado
          </div>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            className={`op-filter-chip ${activeTab === "prompts" ? "active" : ""}`}
            onClick={() => setActiveTab("prompts")}
            style={{ padding: "10px 16px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}
          >
            <Sparkles size={16} />
            1. Prompts Prontos (Passo a Passo)
          </button>
          <button
            type="button"
            className={`op-filter-chip ${activeTab === "approvals" ? "active" : ""}`}
            onClick={() => setActiveTab("approvals")}
            style={{ padding: "10px 16px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}
          >
            <Store size={16} />
            2. Aprovação &amp; Lojas Conectadas
            {pendingIntegrations.length > 0 && (
              <span
                style={{
                  background: "#f59e0b",
                  color: "#fff",
                  fontSize: "11px",
                  fontWeight: 800,
                  padding: "1px 7px",
                  borderRadius: "999px",
                }}
              >
                {pendingIntegrations.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          className="op-btn op-btn-outline"
          onClick={() => void loadData()}
          disabled={loading}
          style={{ display: "flex", alignItems: "center", gap: "6px" }}
        >
          <RefreshCw size={15} />
          Atualizar lista
        </button>
      </div>

      {/* TAB 1: PROMPTS PRONTOS */}
      {activeTab === "prompts" && (
        <div style={{ display: "grid", gap: "16px" }}>
          {/* Invite Generator Box */}
          <div
            className="op-card"
            style={{
              padding: "20px 22px",
              background: "linear-gradient(135deg, #f5f3ff 0%, #fdf2f8 100%)",
              border: "1px solid #ddd6fe",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
              <div style={{ maxWidth: "620px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 800, fontSize: "16px", color: "#4c1d95" }}>
                  <Plug size={18} /> Preparar Conexão para Nova Loja
                </div>
                <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#475569", lineHeight: 1.5 }}>
                  Clique no botão ao lado para gerar um <strong>Convite Único</strong> (válido por 48h). Ele já é preenchido automaticamente dentro do <strong>Prompt 2</strong> com a URL oficial da API (<code>{apiBaseUrl}</code>). A loja nova <strong>não acessa o banco de dados do CRM</strong> — ela só se registra via HTTPS e aparece na aba de Aprovação.
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                <input
                  type="text"
                  className="op-input"
                  placeholder="Nome da loja (opcional, ex: Pizzaria Bella)"
                  value={inviteLabel}
                  onChange={(e) => setInviteLabel(e.target.value)}
                  style={{ minWidth: "240px", background: "#fff" }}
                />
                <button
                  type="button"
                  className="op-btn op-btn-primary"
                  onClick={() => void handleGenerateInvite()}
                  disabled={generatingInvite}
                  style={{ display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" }}
                >
                  <KeyRound size={15} />
                  {generatingInvite ? "Gerando..." : activeInvite ? "Gerar Novo Convite" : "Gerar Convite & Preencher Prompts"}
                </button>
              </div>
            </div>

            {activeInvite && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  background: "#ffffff",
                  border: "1px solid #c4b5fd",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "10px",
                  fontSize: "13px",
                }}
              >
                <div>
                  <span style={{ color: "#059669", fontWeight: 800 }}>✅ Convite pronto nos prompts:</span>{" "}
                  <code>{activeInvite.codePrefix}</code>
                  {activeInvite.label ? ` • ${activeInvite.label}` : ""}
                  <span style={{ color: "#64748b", marginLeft: "8px" }}>
                    (expira em {formatDateBr(activeInvite.expiresAt)})
                  </span>
                </div>
                <span style={{ fontSize: "12px", color: "#6d28d9", fontWeight: 700 }}>
                  Comece copiando o Prompt 1 abaixo 👇
                </span>
              </div>
            )}
          </div>

          {/* 6 Numbered Prompts */}
          <div style={{ display: "grid", gap: "12px" }}>
            {prompts.map((p) => {
              const isDone = Boolean(completedSteps[p.step]);
              const isExpanded = expandedPromptStep === p.step;
              return (
                <div key={p.step} style={{ display: "grid", gap: "12px" }}>
                  <div
                    className="op-card"
                    style={{
                      padding: "16px 18px",
                      border: isDone ? "1px solid #86efac" : "1px solid #e2e8f0",
                      background: isDone ? "#f0fdf4" : "#ffffff",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: 1, minWidth: "240px" }}>
                        <button
                          type="button"
                          onClick={() =>
                            setCompletedSteps((prev) => ({ ...prev, [p.step]: !prev[p.step] }))
                          }
                          title="Marcar etapa como concluída"
                          style={{
                            border: "none",
                            background: "transparent",
                            cursor: "pointer",
                            color: isDone ? "#059669" : "#94a3b8",
                            padding: 0,
                            display: "flex",
                          }}
                        >
                          {isDone ? <CheckSquare size={22} /> : <Square size={22} />}
                        </button>
                        <div
                          style={{
                            minWidth: "46px",
                            height: "30px",
                            borderRadius: "8px",
                            background: isDone ? "#059669" : "#6d28d9",
                            color: "#fff",
                            fontWeight: 800,
                            fontSize: "12px",
                            display: "grid",
                            placeItems: "center",
                            padding: "0 8px",
                          }}
                        >
                          {p.step}/{p.total}
                        </div>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: "15px", color: "#0f172a" }}>
                            Prompt {p.step}: {p.title}
                          </div>
                          <div style={{ fontSize: "12.5px", color: "#64748b", marginTop: "2px" }}>
                            {p.subtitle}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <button
                          type="button"
                          className="op-btn op-btn-primary"
                          onClick={() => void handleCopyPrompt(p.step, p.prompt)}
                          style={{ display: "flex", alignItems: "center", gap: "6px" }}
                        >
                          {copiedStep === p.step ? <Check size={15} /> : <Copy size={15} />}
                          {copiedStep === p.step ? "Copiado!" : `Copiar Prompt ${p.step}`}
                        </button>
                        <button
                          type="button"
                          className="op-btn op-btn-outline"
                          onClick={() => setExpandedPromptStep(isExpanded ? null : p.step)}
                          style={{ display: "flex", alignItems: "center", gap: "4px" }}
                        >
                          {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          {isExpanded ? "Recolher" : "Ver texto"}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div style={{ marginTop: "14px", paddingTop: "12px", borderTop: "1px solid #e2e8f0" }}>
                        <div style={{ fontSize: "12px", color: "#475569", marginBottom: "8px" }}>
                          <strong>O que esperar antes de mandar o próximo:</strong> {p.expectedResult}
                        </div>
                        <pre
                          style={{
                            margin: 0,
                            padding: "14px",
                            borderRadius: "10px",
                            background: "#0f172a",
                            color: "#e2e8f0",
                            fontSize: "12px",
                            lineHeight: 1.55,
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                            maxHeight: "340px",
                            overflowY: "auto",
                          }}
                        >
                          {p.prompt}
                        </pre>
                      </div>
                    )}
                  </div>

                  {/* Highlighted approval pause banner right after Prompt 2 */}
                  {p.pauseAfterForApproval && (
                    <div
                      style={{
                        padding: "14px 18px",
                        borderRadius: "12px",
                        background: "#fffbeb",
                        border: "1px solid #fcd34d",
                        color: "#92400e",
                        fontSize: "13px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
                        <strong>⏸️ Pausa rápida após o Prompt 2:</strong> assim que a loja executar o registro do Prompt 2, vá na aba{" "}
                        <strong>Aprovação &amp; Lojas Conectadas</strong>, clique em <strong>APROVAR</strong> e conecte o QR Code do WhatsApp da loja. Só depois mande o Prompt 3!
                      </div>
                      <button
                        type="button"
                        className="op-btn op-btn-outline"
                        onClick={() => {
                          setActiveTab("approvals");
                          void loadData();
                        }}
                        style={{ background: "#fff", borderColor: "#f59e0b", color: "#92400e", fontWeight: 700 }}
                      >
                        Ir para Aprovação →
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Recent Invites History */}
          {invites.length > 0 && (
            <div className="op-card" style={{ padding: "16px 18px" }}>
              <div style={{ fontWeight: 800, fontSize: "14px", marginBottom: "10px", color: "#0f172a" }}>
                Convites recentes gerados
              </div>
              <div style={{ display: "grid", gap: "6px", fontSize: "12.5px" }}>
                {invites.slice(0, 6).map((inv) => {
                  const used = Boolean(inv.used_at);
                  const expired = !used && Date.parse(inv.expires_at) < Date.now();
                  return (
                    <div
                      key={inv.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        background: "#f8fafc",
                        border: "1px solid #e2e8f0",
                        flexWrap: "wrap",
                        gap: "8px",
                      }}
                    >
                      <div>
                        <strong>{inv.code_prefix}</strong>
                        {inv.label ? ` — ${inv.label}` : ""}
                      </div>
                      <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                        <span style={{ color: "#64748b" }}>Criado: {formatDateBr(inv.created_at)}</span>
                        <span
                          style={{
                            padding: "2px 8px",
                            borderRadius: "999px",
                            fontWeight: 700,
                            fontSize: "11px",
                            background: used ? "#ecfdf5" : expired ? "#fef2f2" : "#eff6ff",
                            color: used ? "#047857" : expired ? "#b91c1c" : "#1d4ed8",
                          }}
                        >
                          {used ? "Usado pela loja" : expired ? "Expirado" : "Disponível"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: APROVAÇÃO & LOJAS CONECTADAS */}
      {activeTab === "approvals" && (
        <div style={{ display: "grid", gap: "18px" }}>
          {/* Inline QR Modal Card inside Master */}
          {inlineQr && (
            <div
              className="op-card"
              style={{
                padding: "20px 22px",
                border: "2px solid #7c3aed",
                background: "#faf5ff",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <div style={{ fontWeight: 800, fontSize: "16px", color: "#4c1d95", display: "flex", alignItems: "center", gap: "8px" }}>
                  <QrCode size={18} /> Parear WhatsApp da Loja: {inlineQr.storeName}
                </div>
                <button
                  type="button"
                  className="op-btn op-btn-outline"
                  onClick={() => setInlineQr(null)}
                >
                  Fechar
                </button>
              </div>
              {inlineQr.loading ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#6d28d9" }}>
                  Gerando QR Code na instância <code>{inlineQr.instanceName}</code>...
                </div>
              ) : inlineQr.error ? (
                <div style={{ padding: "12px", borderRadius: "8px", background: "#fef2f2", color: "#b91c1c", fontSize: "13px" }}>
                  {inlineQr.error}
                </div>
              ) : inlineQr.connected ? (
                <div style={{ padding: "16px", borderRadius: "10px", background: "#ecfdf5", color: "#047857", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={20} /> WhatsApp da loja conectado com sucesso!
                </div>
              ) : inlineQr.qrCode ? (
                <div style={{ display: "flex", alignItems: "center", gap: "20px", flexWrap: "wrap" }}>
                  <div style={{ background: "#fff", padding: "12px", borderRadius: "12px", border: "1px solid #ddd6fe" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={inlineQr.qrCode} alt="QR Code WhatsApp" style={{ width: "220px", height: "220px" }} />
                  </div>
                  <div style={{ flex: 1, minWidth: "220px", fontSize: "13px", color: "#334155", lineHeight: 1.55 }}>
                    <p style={{ margin: "0 0 8px" }}>
                      <strong>Instância isolada:</strong> <code>{inlineQr.instanceName}</code>
                    </p>
                    <p style={{ margin: "0 0 12px" }}>
                      Escaneie com o WhatsApp da loja em <strong>Aparelhos conectados → Conectar aparelho</strong>, ou use o botão <strong>Gerar Link de QR Code</strong> para enviar ao dono escanear sozinho pelo celular dele.
                    </p>
                    <button
                      type="button"
                      className="op-btn op-btn-primary"
                      onClick={() => {
                        const found = integrations.find((x) => x.id === inlineQr.integrationId);
                        if (found) void handleOpenInlineQr(found);
                      }}
                    >
                      Atualizar QR / Checar Conexão
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: "13px", color: "#475569" }}>
                  QR Code ainda em preparação. Clique novamente em <strong>Conectar WhatsApp</strong> em 3 segundos.
                </div>
              )}
            </div>
          )}

          {/* Pending Approvals Queue */}
          <div className="op-card" style={{ padding: "18px 20px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
              <div style={{ fontWeight: 800, fontSize: "16px", color: "#0f172a" }}>
                🕒 Fila de Aprovação ({pendingIntegrations.length})
              </div>
              <span style={{ fontSize: "12px", color: "#64748b" }}>
                Ao aprovar, a &quot;Empresa de Site&quot; é criada automaticamente sem plano e sem cobrança.
              </span>
            </div>

            {pendingIntegrations.length === 0 ? (
              <div
                style={{
                  padding: "22px",
                  borderRadius: "12px",
                  background: "#f8fafc",
                  border: "1px dashed #cbd5e1",
                  textAlign: "center",
                  color: "#64748b",
                  fontSize: "13px",
                }}
              >
                Nenhuma loja aguardando aprovação no momento. Use a aba <strong>Prompts Prontos</strong> para conectar uma nova loja.
              </div>
            ) : (
              <div style={{ display: "grid", gap: "12px" }}>
                {pendingIntegrations.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      padding: "16px",
                      borderRadius: "12px",
                      background: "#fffbeb",
                      border: "1px solid #fcd34d",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "16px",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "grid", gap: "4px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span
                          style={{
                            background: "#7c3aed",
                            color: "#fff",
                            fontWeight: 800,
                            fontSize: "11.5px",
                            padding: "2px 8px",
                            borderRadius: "6px",
                          }}
                        >
                          {item.site_code}
                        </span>
                        <strong style={{ fontSize: "16px", color: "#0f172a" }}>{item.store_name}</strong>
                        <span style={{ fontSize: "11.5px", color: "#92400e", fontWeight: 700 }}>
                          • Aguardando aprovação
                        </span>
                      </div>
                      <div style={{ fontSize: "12.5px", color: "#334155" }}>
                        <strong>WhatsApp da Loja:</strong> {item.store_whatsapp}
                        {item.store_address ? ` • Endereço: ${item.store_address}` : ""}
                      </div>
                      <div style={{ fontSize: "12px", color: "#64748b" }}>
                        ID Supabase: <code>{item.id}</code>
                        {item.store_url ? ` • Site: ${item.store_url}` : ""}
                        {` • Solicitado em ${formatDateBr(item.created_at)}`}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="op-btn op-btn-primary"
                        disabled={busyId === item.id}
                        onClick={() => void handleApprove(item)}
                        style={{ background: "#059669", borderColor: "#059669", display: "flex", alignItems: "center", gap: "6px" }}
                      >
                        <CheckCircle2 size={16} />
                        {busyId === item.id ? "Aprovando..." : "APROVAR E ATIVAR"}
                      </button>
                      <button
                        type="button"
                        className="op-btn op-btn-outline"
                        disabled={busyId === item.id}
                        onClick={() => void handleSetStatus(item, "rejected")}
                        style={{ color: "#b91c1c", borderColor: "#fecaca", display: "flex", alignItems: "center", gap: "6px" }}
                      >
                        <XCircle size={15} /> Recusar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Approved / Managed Store Integrations */}
          <div className="op-card" style={{ padding: "18px 20px" }}>
            <div style={{ fontWeight: 800, fontSize: "16px", color: "#0f172a", marginBottom: "14px" }}>
              🛍️ Lojas Integradas ({managedIntegrations.length})
            </div>

            {managedIntegrations.length === 0 ? (
              <div style={{ padding: "20px", textAlign: "center", color: "#64748b", fontSize: "13px" }}>
                Nenhuma loja aprovada ainda.
              </div>
            ) : (
              <div style={{ display: "grid", gap: "14px" }}>
                {managedIntegrations.map((item) => {
                  const isApproved = item.status === "approved";
                  const qrLink = generatedQrLinks[item.id];
                  const rotatedKey = rotatedKeys[item.id];
                  return (
                    <div
                      key={item.id}
                      style={{
                        padding: "16px 18px",
                        borderRadius: "14px",
                        border: "1px solid #e2e8f0",
                        background: "#ffffff",
                        display: "grid",
                        gap: "12px",
                      }}
                    >
                      {/* Header Row */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
                        <div style={{ display: "grid", gap: "4px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <span style={{ background: "#eef2ff", color: "#4338ca", fontWeight: 800, fontSize: "11.5px", padding: "2px 8px", borderRadius: "6px" }}>
                              {item.site_code}
                            </span>
                            <strong style={{ fontSize: "16px", color: "#0f172a" }}>{item.store_name}</strong>
                            <span
                              style={{
                                fontSize: "11px",
                                fontWeight: 800,
                                padding: "2px 8px",
                                borderRadius: "999px",
                                background: isApproved ? "#ecfdf5" : item.status === "paused" ? "#fef3c7" : "#fef2f2",
                                color: isApproved ? "#047857" : item.status === "paused" ? "#b45309" : "#b91c1c",
                              }}
                            >
                              {isApproved ? "ATIVA • EMPRESA DE SITE" : item.status === "paused" ? "PAUSADA" : "RECUSADA"}
                            </span>
                            {isApproved && (
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 800,
                                  padding: "2px 8px",
                                  borderRadius: "999px",
                                  background: item.whatsappConnected ? "#dcfce7" : "#fef3c7",
                                  color: item.whatsappConnected ? "#15803d" : "#a16207",
                                }}
                              >
                                {item.whatsappConnected ? "🟢 WhatsApp Conectado" : "🟡 Aguardando QR Code"}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: "12.5px", color: "#334155" }}>
                            <strong>WhatsApp da Loja:</strong> {item.store_whatsapp}
                            {item.store_address ? ` • ${item.store_address}` : ""}
                            {item.store_url ? ` • ${item.store_url}` : ""}
                          </div>
                          <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                            Chave: <code>{item.api_key_prefix}</code>
                            {item.channel_instance_name ? ` • Instância: ${item.channel_instance_name}` : ""}
                            {item.last_event_at ? ` • Último aviso: ${formatDateBr(item.last_event_at)}` : " • Nenhum aviso disparado ainda"}
                          </div>
                        </div>

                        {/* Actions */}
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          {isApproved && (
                            <>
                              <button
                                type="button"
                                className="op-btn op-btn-primary"
                                onClick={() => void handleOpenInlineQr(item)}
                                style={{ fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px" }}
                              >
                                <QrCode size={14} /> QR no Master
                              </button>
                              <button
                                type="button"
                                className="op-btn op-btn-outline"
                                disabled={busyId === item.id}
                                onClick={() => void handleGenerateQrLink(item)}
                                style={{ fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px" }}
                              >
                                <ExternalLink size={14} /> Link QR p/ Dono
                              </button>
                              <button
                                type="button"
                                className="op-btn op-btn-outline"
                                onClick={() => {
                                  if (editingTemplatesId === item.id) {
                                    setEditingTemplatesId(null);
                                  } else {
                                    setEditingTemplatesId(item.id);
                                    setTemplateDraft({ ...item.templates });
                                  }
                                }}
                                style={{ fontSize: "12px", padding: "7px 10px" }}
                              >
                                ✏️ 3 Mensagens
                              </button>
                              <button
                                type="button"
                                className="op-btn op-btn-outline"
                                onClick={() => setTestBoxId(testBoxId === item.id ? null : item.id)}
                                style={{ fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px" }}
                              >
                                <Send size={13} /> Testar
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="op-btn op-btn-outline"
                            onClick={() => setOpenLogsId(openLogsId === item.id ? null : item.id)}
                            style={{ fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px" }}
                          >
                            <History size={13} /> Logs ({item.recentEvents.length})
                          </button>
                          {isApproved ? (
                            <button
                              type="button"
                              className="op-btn op-btn-outline"
                              disabled={busyId === item.id}
                              onClick={() => void handleSetStatus(item, "paused")}
                              style={{ fontSize: "12px", padding: "7px 10px", color: "#b45309", display: "flex", alignItems: "center", gap: "5px" }}
                            >
                              <PauseCircle size={14} /> Pausar
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="op-btn op-btn-outline"
                              disabled={busyId === item.id}
                              onClick={() => void handleApprove(item)}
                              style={{ fontSize: "12px", padding: "7px 10px", color: "#059669", display: "flex", alignItems: "center", gap: "5px" }}
                            >
                              <PlayCircle size={14} /> Ativar
                            </button>
                          )}
                          <button
                            type="button"
                            className="op-btn op-btn-outline"
                            disabled={busyId === item.id}
                            onClick={() => void handleRotateApiKey(item)}
                            title="Regenerar chave de integração da loja"
                            style={{ fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px" }}
                          >
                            <KeyRound size={13} /> Trocar Chave
                          </button>
                        </div>
                      </div>

                      {/* WhatsApp Mismatch Warning (Decision A3) */}
                      {item.mismatch_alert_whatsapp && (
                        <div
                          style={{
                            padding: "10px 14px",
                            borderRadius: "10px",
                            background: "#fef3c7",
                            border: "1px solid #f59e0b",
                            color: "#92400e",
                            fontSize: "12.5px",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "10px",
                            flexWrap: "wrap",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <AlertTriangle size={16} />
                            <span>
                              <strong>Alerta de número:</strong> o site enviou WhatsApp <code>{item.mismatch_alert_whatsapp}</code>, diferente do aprovado (<code>{item.store_whatsapp}</code>). Os envios continuaram normalmente pelo WhatsApp conectado.
                            </span>
                          </div>
                          <button
                            type="button"
                            className="op-btn op-btn-outline"
                            onClick={() => void handleClearMismatch(item.id)}
                            style={{ fontSize: "11.5px", padding: "4px 10px", background: "#fff" }}
                          >
                            Dispensar alerta
                          </button>
                        </div>
                      )}

                      {/* Shareable QR Link Box */}
                      {qrLink && (
                        <div
                          style={{
                            padding: "12px 14px",
                            borderRadius: "10px",
                            background: "#f5f3ff",
                            border: "1px solid #c4b5fd",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "10px",
                            flexWrap: "wrap",
                            fontSize: "12.5px",
                          }}
                        >
                          <div>
                            <strong style={{ color: "#4c1d95" }}>📱 Link simples de QR Code para enviar ao dono (sem login, válido 7 dias):</strong>
                            <div style={{ marginTop: "4px", wordBreak: "break-all" }}>
                              <code>{qrLink}</code>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="op-btn op-btn-primary"
                            onClick={() =>
                              void copyText(
                                qrLink,
                                `qr-${item.id}`,
                                "Link de QR Code copiado! Mande no WhatsApp do dono da loja."
                              )
                            }
                            style={{ display: "flex", alignItems: "center", gap: "6px" }}
                          >
                            {copiedLinkKey === `qr-${item.id}` ? <Check size={14} /> : <Copy size={14} />}
                            Copiar Link
                          </button>
                        </div>
                      )}

                      {/* Newly Rotated API Key Box */}
                      {rotatedKey && (
                        <div
                          style={{
                            padding: "12px 14px",
                            borderRadius: "10px",
                            background: "#ecfdf5",
                            border: "1px solid #6ee7b7",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "10px",
                            flexWrap: "wrap",
                            fontSize: "12.5px",
                          }}
                        >
                          <div>
                            <strong style={{ color: "#065f46" }}>🔑 Nova CRM_SITE_API_KEY (exibida apenas agora):</strong>
                            <div style={{ marginTop: "4px", wordBreak: "break-all" }}>
                              <code>{rotatedKey}</code>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="op-btn op-btn-primary"
                            onClick={() =>
                              void copyText(rotatedKey, `key-${item.id}`, "Nova chave copiada!")
                            }
                          >
                            Copiar Chave
                          </button>
                        </div>
                      )}

                      {/* Test Send Box */}
                      {testBoxId === item.id && (
                        <div
                          style={{
                            padding: "14px",
                            borderRadius: "10px",
                            background: "#f8fafc",
                            border: "1px solid #cbd5e1",
                            display: "flex",
                            gap: "8px",
                            flexWrap: "wrap",
                            alignItems: "center",
                          }}
                        >
                          <input
                            type="text"
                            className="op-input"
                            placeholder="Seu WhatsApp p/ teste (ex: 21981309575)"
                            value={testPhone}
                            onChange={(e) => setTestPhone(e.target.value)}
                            style={{ minWidth: "220px", background: "#fff" }}
                          />
                          <select
                            className="op-input"
                            value={testEvent}
                            onChange={(e) => setTestEvent(e.target.value as SiteOrderEventType)}
                            style={{ background: "#fff" }}
                          >
                            <option value="order_received">Etapa 1: Pedido recebido</option>
                            <option value="out_for_delivery">Etapa 2: Saiu p/ entrega</option>
                            <option value="delivered">Etapa 3: Entregue</option>
                          </select>
                          <select
                            className="op-input"
                            value={testMode}
                            onChange={(e) => setTestMode(e.target.value as SiteDeliveryMode)}
                            style={{ background: "#fff" }}
                          >
                            <option value="delivery">Entrega</option>
                            <option value="pickup">Retirada no balcão</option>
                          </select>
                          <button
                            type="button"
                            className="op-btn op-btn-primary"
                            disabled={busyId === item.id}
                            onClick={() => void handleTestSend(item)}
                          >
                            Enviar Teste Agora
                          </button>
                        </div>
                      )}

                      {/* Templates Editor */}
                      {editingTemplatesId === item.id && templateDraft && (
                        <div
                          style={{
                            padding: "16px",
                            borderRadius: "12px",
                            background: "#f8fafc",
                            border: "1px solid #cbd5e1",
                            display: "grid",
                            gap: "12px",
                          }}
                        >
                          <div style={{ fontSize: "12px", color: "#475569" }}>
                            <strong>Variáveis disponíveis:</strong>{" "}
                            <code>{"{{nome}}"}</code>, <code>{"{{loja}}"}</code>, <code>{"{{numero_pedido}}"}</code>,{" "}
                            <code>{"{{previsao_bloco}}"}</code>, <code>{"{{itens_bloco}}"}</code>, <code>{"{{entregador_bloco}}"}</code>
                          </div>
                          <div>
                            <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>
                              1️⃣ Pedido recebido / sendo feito
                            </label>
                            <textarea
                              className="op-input"
                              rows={3}
                              value={templateDraft.order_received}
                              onChange={(e) =>
                                setTemplateDraft({ ...templateDraft, order_received: e.target.value })
                              }
                              style={{ width: "100%", background: "#fff" }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>
                              2️⃣ Pedido saiu para entrega
                            </label>
                            <textarea
                              className="op-input"
                              rows={3}
                              value={templateDraft.out_for_delivery}
                              onChange={(e) =>
                                setTemplateDraft({ ...templateDraft, out_for_delivery: e.target.value })
                              }
                              style={{ width: "100%", background: "#fff" }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>
                              2️⃣b Variante Retirada no Balcão (quando o cliente escolhe retirar)
                            </label>
                            <textarea
                              className="op-input"
                              rows={2}
                              value={templateDraft.pickup_ready}
                              onChange={(e) =>
                                setTemplateDraft({ ...templateDraft, pickup_ready: e.target.value })
                              }
                              style={{ width: "100%", background: "#fff" }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>
                              3️⃣ Pedido entregue com sucesso
                            </label>
                            <textarea
                              className="op-input"
                              rows={3}
                              value={templateDraft.delivered}
                              onChange={(e) =>
                                setTemplateDraft({ ...templateDraft, delivered: e.target.value })
                              }
                              style={{ width: "100%", background: "#fff" }}
                            />
                          </div>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              type="button"
                              className="op-btn op-btn-primary"
                              disabled={busyId === item.id}
                              onClick={() => void handleSaveTemplates(item.id)}
                            >
                              Salvar 3 Mensagens
                            </button>
                            <button
                              type="button"
                              className="op-btn op-btn-outline"
                              onClick={() => setEditingTemplatesId(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Recent Events Logs */}
                      {openLogsId === item.id && (
                        <div
                          style={{
                            padding: "14px",
                            borderRadius: "10px",
                            background: "#f8fafc",
                            border: "1px solid #e2e8f0",
                          }}
                        >
                          <div style={{ fontWeight: 700, fontSize: "13px", marginBottom: "8px", display: "flex", alignItems: "center", gap: "6px" }}>
                            <ShieldCheck size={14} color="#6d28d9" />
                            Últimos avisos enviados (log mínimo mascarado — sem guardar base de clientes da loja)
                          </div>
                          {item.recentEvents.length === 0 ? (
                            <div style={{ fontSize: "12.5px", color: "#64748b" }}>
                              Nenhum disparo registrado ainda para esta loja.
                            </div>
                          ) : (
                            <div style={{ display: "grid", gap: "6px", maxHeight: "260px", overflowY: "auto" }}>
                              {item.recentEvents.map((ev) => {
                                const badge = DELIVERY_STATUS_BADGE[ev.delivery_status] || {
                                  label: ev.delivery_status,
                                  bg: "#f1f5f9",
                                  color: "#334155",
                                };
                                return (
                                  <div
                                    key={ev.id}
                                    style={{
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                      gap: "8px",
                                      flexWrap: "wrap",
                                      padding: "8px 10px",
                                      borderRadius: "8px",
                                      background: "#fff",
                                      border: "1px solid #e2e8f0",
                                      fontSize: "12px",
                                    }}
                                  >
                                    <div>
                                      <strong>Pedido #{ev.order_id}</strong> • {EVENT_LABELS[ev.event_type] || ev.event_type}
                                      {ev.delivery_mode === "pickup" ? " (Retirada)" : ""} • Cliente{" "}
                                      <code>{ev.customer_phone_masked}</code> • Origem:{" "}
                                      {ev.source === "courier_app" ? "App Motoboy" : ev.source === "master_test" ? "Teste Master" : "Painel Dono"}
                                      {ev.error_detail ? (
                                        <div style={{ color: "#b45309", marginTop: "2px" }}>{ev.error_detail}</div>
                                      ) : null}
                                    </div>
                                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                      <span style={{ color: "#64748b" }}>{formatDateBr(ev.created_at)}</span>
                                      <span
                                        style={{
                                          padding: "2px 8px",
                                          borderRadius: "999px",
                                          fontWeight: 700,
                                          fontSize: "11px",
                                          background: badge.bg,
                                          color: badge.color,
                                        }}
                                      >
                                        {badge.label}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
