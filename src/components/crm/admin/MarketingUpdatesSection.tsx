"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Mail,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  AlertTriangle,
} from "lucide-react";

type OptedInClientRow = {
  tenantId: string;
  storeName: string;
  ownerName: string;
  email: string;
  phone: string;
  planName: string;
  segment: "active" | "trial" | "suspended";
  marketingConsentAt: string | null;
  whatsappOptedOut: boolean;
};

type HistoryEntry = {
  id: string;
  sentAt: string;
  subject: string;
  headline: string;
  messagePreview: string;
  segment: "all" | "active" | "trial";
  channels: { email: boolean; whatsapp: boolean };
  totalTargeted: number;
  emailSent: number;
  emailFailed: number;
  whatsappQueued: number;
  whatsappCampaignId?: string | null;
};

type MarketingApiPayload = {
  ok: boolean;
  resendConfigured: boolean;
  masterEmail: string;
  fromEmail: string;
  connectedWhatsappInstances: string[];
  stats: {
    totalClients: number;
    optedInCount: number;
    optedInWithEmail: number;
    optedInWithWhatsapp: number;
    notOptedInCount: number;
    unsubscribedCount: number;
  };
  optedInClients: OptedInClientRow[];
  history: HistoryEntry[];
};

function formatDateBr(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MarketingUpdatesSection({
  onNotice,
  onError,
  onOpenWhatsappBroadcast,
}: {
  onNotice?: (msg: string) => void;
  onError?: (msg: string) => void;
  onOpenWhatsappBroadcast?: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<MarketingApiPayload | null>(null);

  const [subject, setSubject] = useState("");
  const [headline, setHeadline] = useState("");
  const [message, setMessage] = useState("");
  const [ctaLabel, setCtaLabel] = useState("Acessar meu Novaes CRM IA");
  const [ctaUrl, setCtaUrl] = useState("https://crm.novaesweb.site/entrar");
  const [segment, setSegment] = useState<"all" | "active" | "trial">("all");
  const [sendEmail, setSendEmail] = useState(true);
  const [sendWhatsapp, setSendWhatsapp] = useState(false);
  const [instanceName, setInstanceName] = useState("");

  const [sendingPreview, setSendingPreview] = useState(false);
  const [sendingLive, setSendingLive] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [localSuccess, setLocalSuccess] = useState("");
  const [localError, setLocalError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/admin/marketing-updates", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as MarketingApiPayload;
      setData(json);
      if (json.connectedWhatsappInstances?.[0]) {
        setInstanceName((prev) => prev || json.connectedWhatsappInstances[0]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const targetedClients = useMemo(() => {
    const list = data?.optedInClients || [];
    return list.filter((c) => {
      if (segment === "active") return c.segment === "active";
      if (segment === "trial") return c.segment === "trial";
      return true;
    });
  }, [data?.optedInClients, segment]);

  const targetEmailCount = useMemo(
    () => targetedClients.filter((c) => Boolean(c.email)).length,
    [targetedClients]
  );
  const targetWhatsappCount = useMemo(
    () => targetedClients.filter((c) => Boolean(c.phone) && !c.whatsappOptedOut).length,
    [targetedClients]
  );

  async function handlePreviewSelf() {
    if (sendingPreview || !subject.trim() || !message.trim()) return;
    setSendingPreview(true);
    setLocalError("");
    setLocalSuccess("");
    try {
      const res = await fetch("/api/crm/admin/marketing-updates", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview_self",
          subject: subject.trim(),
          headline: (headline || subject).trim(),
          message: message.trim(),
          ctaLabel: ctaLabel.trim(),
          ctaUrl: ctaUrl.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!res.ok || !json.ok) {
        const errMsg = json.message || "Não foi possível enviar a prévia.";
        setLocalError(errMsg);
        onError?.(errMsg);
        return;
      }
      const okMsg = json.message || "Prévia enviada para o seu e-mail!";
      setLocalSuccess(okMsg);
      onNotice?.(okMsg);
    } finally {
      setSendingPreview(false);
    }
  }

  async function handleSendLive() {
    if (sendingLive) return;
    setSendingLive(true);
    setLocalError("");
    setLocalSuccess("");
    try {
      const res = await fetch("/api/crm/admin/marketing-updates", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          subject: subject.trim(),
          headline: (headline || subject).trim(),
          message: message.trim(),
          ctaLabel: ctaLabel.trim(),
          ctaUrl: ctaUrl.trim(),
          segment,
          channels: { email: sendEmail, whatsapp: sendWhatsapp },
          instanceName: instanceName || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        whatsappWarning?: string | null;
      };
      if (!res.ok || !json.ok) {
        const errMsg = json.message || "Falha ao enviar novidade.";
        setLocalError(errMsg);
        onError?.(errMsg);
        return;
      }
      setConfirmOpen(false);
      const okMsg = json.message || "Novidade enviada com sucesso!";
      setLocalSuccess(okMsg);
      onNotice?.(okMsg);
      setSubject("");
      setHeadline("");
      setMessage("");
      void loadData();
    } finally {
      setSendingLive(false);
    }
  }

  function insertPlaceholder(token: string) {
    setMessage((prev) => (prev ? `${prev}${prev.endsWith(" ") ? "" : " "}${token}` : token));
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Faixa de Garantia LGPD */}
      <div
        className="op-card"
        style={{
          padding: "16px 20px",
          borderRadius: "14px",
          background: "linear-gradient(135deg, #f5f3ff 0%, #ffffff 100%)",
          border: "1px solid #ddd6fe",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", maxWidth: "780px" }}>
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "12px",
              background: "#ede9fe",
              color: "#6d28d9",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <ShieldCheck size={20} />
          </div>
          <div>
            <strong style={{ fontSize: "14.5px", color: "#0f172a", display: "block" }}>
              Envio 100% LGPD — Somente para clientes que marcaram &ldquo;Quero receber novidades&rdquo;
            </strong>
            <p style={{ margin: "3px 0 0", fontSize: "13px", color: "#475569", lineHeight: 1.5 }}>
              Cada e-mail já vai automaticamente com o botão exclusivo de{" "}
              <strong>Cancelar recebimento (1 clique)</strong> no rodapé (e cabeçalho oficial do Gmail/Outlook). No WhatsApp, quem responder <strong>SAIR</strong> também é removido automaticamente.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="op-refresh"
          style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "8px 14px", borderRadius: "10px" }}
        >
          <RefreshCw size={14} /> {loading ? "Atualizando..." : "Atualizar lista"}
        </button>
      </div>

      {/* KPIs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "12px" }}>
        <div className="op-card" style={{ padding: "16px", borderRadius: "14px" }}>
          <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Autorizaram Novidades
          </span>
          <strong style={{ display: "block", fontSize: "26px", fontWeight: 900, color: "#6d28d9", marginTop: "4px" }}>
            {data?.stats.optedInCount ?? 0}
          </strong>
          <span style={{ fontSize: "12px", color: "#475569" }}>
            de {data?.stats.totalClients ?? 0} loja(s) cadastrada(s)
          </span>
        </div>

        <div className="op-card" style={{ padding: "16px", borderRadius: "14px" }}>
          <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Com E-mail Válido
          </span>
          <strong style={{ display: "block", fontSize: "26px", fontWeight: 900, color: "#0f172a", marginTop: "4px" }}>
            {data?.stats.optedInWithEmail ?? 0}
          </strong>
          <span style={{ fontSize: "12px", color: data?.resendConfigured ? "#047857" : "#be123c", fontWeight: 600 }}>
            {data?.resendConfigured ? "Resend pronto para envio" : "Resend não configurado"}
          </span>
        </div>

        <div className="op-card" style={{ padding: "16px", borderRadius: "14px" }}>
          <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Com WhatsApp Liberado
          </span>
          <strong style={{ display: "block", fontSize: "26px", fontWeight: 900, color: "#047857", marginTop: "4px" }}>
            {data?.stats.optedInWithWhatsapp ?? 0}
          </strong>
          <span style={{ fontSize: "12px", color: "#475569" }}>
            {(data?.connectedWhatsappInstances.length ?? 0) > 0
              ? `${data?.connectedWhatsappInstances.length} WhatsApp Master ativo`
              : "Conecte o WhatsApp Master para enviar"}
          </span>
        </div>

        <div className="op-card" style={{ padding: "16px", borderRadius: "14px" }}>
          <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Não Optaram / Saíram
          </span>
          <strong style={{ display: "block", fontSize: "26px", fontWeight: 900, color: "#64748b", marginTop: "4px" }}>
            {data?.stats.notOptedInCount ?? 0}
          </strong>
          <span style={{ fontSize: "12px", color: "#64748b" }}>
            {data?.stats.unsubscribedCount ?? 0} cancelaram pelo link
          </span>
        </div>
      </div>

      {localSuccess && (
        <div
          role="status"
          style={{
            padding: "13px 16px",
            borderRadius: "12px",
            background: "#ecfdf5",
            border: "1px solid #6ee7b7",
            color: "#065f46",
            fontWeight: 700,
            fontSize: "13.5px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={18} /> {localSuccess}
          </span>
          {onOpenWhatsappBroadcast && sendWhatsapp && (
            <button
              type="button"
              onClick={onOpenWhatsappBroadcast}
              style={{
                padding: "6px 12px",
                borderRadius: "8px",
                border: "1px solid #10b981",
                background: "#fff",
                color: "#047857",
                fontWeight: 700,
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              Acompanhar fila em Disparos WhatsApp
            </button>
          )}
        </div>
      )}

      {localError && (
        <div
          role="alert"
          style={{
            padding: "13px 16px",
            borderRadius: "12px",
            background: "#fff1f2",
            border: "1px solid #fecdd3",
            color: "#be123c",
            fontWeight: 700,
            fontSize: "13.5px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <AlertTriangle size={18} /> {localError}
        </div>
      )}

      {/* Compositor de Novidades */}
      <div className="op-card" style={{ padding: "22px", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 900, color: "#0f172a", display: "inline-flex", alignItems: "center", gap: "8px" }}>
              <Megaphone size={18} color="#7c3aed" /> Escrever Nova Atualização ou Oferta
            </h3>
            <p style={{ margin: "3px 0 0", fontSize: "13px", color: "#475569" }}>
              Envie avisos de novos recursos, melhorias ou promoções com 1 clique. Sempre teste no seu e-mail antes!
            </p>
          </div>
        </div>

        {/* Canais e Público */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px" }}>
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "12px 14px" }}>
            <span style={{ display: "block", fontSize: "12px", fontWeight: 800, color: "#0f172a", marginBottom: "8px" }}>
              Canais de envio
            </span>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600, color: "#0f172a", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  style={{ width: "16px", height: "16px", accentColor: "#7c3aed" }}
                />
                <Mail size={15} color="#7c3aed" /> E-mail pelo Resend ({targetEmailCount} autorizado{targetEmailCount === 1 ? "" : "s"})
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600, color: "#0f172a", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={sendWhatsapp}
                  onChange={(e) => setSendWhatsapp(e.target.checked)}
                  style={{ width: "16px", height: "16px", accentColor: "#16a34a" }}
                />
                <MessageCircle size={15} color="#16a34a" /> WhatsApp em lote seguro ({targetWhatsappCount} autorizado{targetWhatsappCount === 1 ? "" : "s"})
              </label>
              {sendWhatsapp && (data?.connectedWhatsappInstances.length ?? 0) > 1 && (
                <select
                  value={instanceName}
                  onChange={(e) => setInstanceName(e.target.value)}
                  style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12.5px", background: "#fff" }}
                >
                  {data?.connectedWhatsappInstances.map((inst) => (
                    <option key={inst} value={inst}>
                      WhatsApp: {inst}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "12px 14px" }}>
            <span style={{ display: "block", fontSize: "12px", fontWeight: 800, color: "#0f172a", marginBottom: "8px" }}>
              Público (somente quem marcou &ldquo;Sim&rdquo;)
            </span>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {[
                { id: "all" as const, label: "Todos autorizados" },
                { id: "active" as const, label: "Só Pagantes" },
                { id: "trial" as const, label: "Só Teste 7 dias" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSegment(opt.id)}
                  style={{
                    padding: "7px 12px",
                    borderRadius: "9px",
                    border: segment === opt.id ? "1.5px solid #7c3aed" : "1px solid #cbd5e1",
                    background: segment === opt.id ? "#f5f3ff" : "#fff",
                    color: segment === opt.id ? "#5b21b6" : "#334155",
                    fontWeight: 700,
                    fontSize: "12.5px",
                    cursor: "pointer",
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p style={{ margin: "8px 0 0", fontSize: "12px", color: "#475569" }}>
              Alvo atual: <strong>{targetedClients.length}</strong> loja(s) autorizada(s).
            </p>
          </div>
        </div>

        {/* Campos do texto */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12.5px", fontWeight: 700, color: "#0f172a" }}>
            Assunto do E-mail (obrigatório)
            <input
              type="text"
              placeholder="Ex: Novidade no Novaes CRM IA: Funil de Vendas liberado!"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a" }}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12.5px", fontWeight: 700, color: "#0f172a" }}>
            Título grande dentro do e-mail (opcional)
            <input
              type="text"
              placeholder="Ex: Novo Funil de Vendas já disponível na {{loja}}"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a" }}
            />
          </label>
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12.5px", fontWeight: 700, color: "#0f172a" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
            <span>Mensagem da novidade (use linhas com &ldquo;- &rdquo; para criar lista com bolinhas)</span>
            <div style={{ display: "flex", gap: "6px" }}>
              <button
                type="button"
                onClick={() => insertPlaceholder("{{nome}}")}
                style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #ddd6fe", background: "#f5f3ff", color: "#6d28d9", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}
              >
                + {"{{nome}}"}
              </button>
              <button
                type="button"
                onClick={() => insertPlaceholder("{{loja}}")}
                style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #ddd6fe", background: "#f5f3ff", color: "#6d28d9", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}
              >
                + {"{{loja}}"}
              </button>
            </div>
          </div>
          <textarea
            rows={5}
            placeholder={"Acabamos de liberar novidades incríveis para a {{loja}}:\n- Funil de vendas completo para acompanhar cada cliente\n- Respostas ainda mais rápidas no WhatsApp\n\nEntre no seu painel agora mesmo para testar!"}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            style={{
              padding: "11px 12px",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              fontSize: "13.5px",
              color: "#0f172a",
              fontFamily: "inherit",
              resize: "vertical",
            }}
          />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12.5px", fontWeight: 700, color: "#0f172a" }}>
            Texto do botão no e-mail (opcional)
            <input
              type="text"
              placeholder="Ex: Acessar meu Novaes CRM IA"
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a" }}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12.5px", fontWeight: 700, color: "#0f172a" }}>
            Link do botão (opcional — https://...)
            <input
              type="url"
              placeholder="https://crm.novaesweb.site/entrar"
              value={ctaUrl}
              onChange={(e) => setCtaUrl(e.target.value)}
              style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a" }}
            />
          </label>
        </div>

        {/* Botões de ação */}
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center", paddingTop: "6px" }}>
          <button
            type="button"
            disabled={sendingPreview || !subject.trim() || !message.trim() || !data?.resendConfigured}
            onClick={() => void handlePreviewSelf()}
            style={{
              padding: "11px 16px",
              borderRadius: "10px",
              border: "1px solid #c4b5fd",
              background: "#f5f3ff",
              color: "#5b21b6",
              fontWeight: 800,
              fontSize: "13px",
              cursor: sendingPreview ? "wait" : "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
            }}
          >
            <Sparkles size={15} /> {sendingPreview ? "Enviando prévia..." : `Enviar prévia para ${data?.masterEmail || "meu e-mail"}`}
          </button>

          <button
            type="button"
            disabled={
              sendingLive ||
              !subject.trim() ||
              !message.trim() ||
              (!sendEmail && !sendWhatsapp) ||
              targetedClients.length === 0
            }
            onClick={() => setConfirmOpen(true)}
            style={{
              padding: "11px 20px",
              borderRadius: "10px",
              border: "none",
              background:
                targetedClients.length > 0 && subject.trim() && message.trim()
                  ? "linear-gradient(135deg, #7c3aed, #ec4899)"
                  : "#94a3b8",
              color: "#ffffff",
              fontWeight: 800,
              fontSize: "13.5px",
              cursor: targetedClients.length > 0 && subject.trim() && message.trim() ? "pointer" : "not-allowed",
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
            }}
          >
            <Send size={15} /> Enviar novidade para {targetedClients.length} cliente(s) autorizado(s)
          </button>
        </div>

        {confirmOpen && (
          <div
            style={{
              padding: "14px 16px",
              borderRadius: "12px",
              background: "#fffbeb",
              border: "1px solid #fcd34d",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div style={{ fontSize: "13px", color: "#92400e", lineHeight: 1.5 }}>
              <strong>Confirmar envio?</strong> Você está prestes a enviar{" "}
              <strong>&ldquo;{subject}&rdquo;</strong> para{" "}
              {sendEmail ? <strong>{targetEmailCount} e-mail(s)</strong> : null}
              {sendEmail && sendWhatsapp ? " e " : null}
              {sendWhatsapp ? <strong>{targetWhatsappCount} WhatsApp(s)</strong> : null}{" "}
              (somente quem marcou &ldquo;Sim&rdquo; para receber novidades).
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#fff", color: "#334155", fontWeight: 700, fontSize: "12.5px", cursor: "pointer" }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={sendingLive}
                onClick={() => void handleSendLive()}
                style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#6d28d9", color: "#fff", fontWeight: 800, fontSize: "12.5px", cursor: sendingLive ? "wait" : "pointer" }}
              >
                {sendingLive ? "Enviando..." : "Sim, enviar agora"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Lista de clientes autorizados + Histórico */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px" }}>
        <div className="op-card" style={{ padding: "18px", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
          <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#0f172a", display: "inline-flex", alignItems: "center", gap: "7px" }}>
            <Users size={16} color="#7c3aed" /> Clientes que autorizaram novidades ({data?.optedInClients.length ?? 0})
          </h4>
          {(data?.optedInClients.length ?? 0) === 0 ? (
            <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
              Ainda não há clientes com a caixinha de novidades marcada. Assim que alguém marcar no cadastro ou pagamento, aparecerá aqui automaticamente.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "340px", overflowY: "auto" }}>
              {data?.optedInClients.map((c) => (
                <div
                  key={c.tenantId}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    background: "#f8fafc",
                    display: "flex",
                    flexDirection: "column",
                    gap: "3px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                    <strong style={{ fontSize: "13.5px", color: "#0f172a" }}>{c.storeName}</strong>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: "999px",
                        background: c.segment === "active" ? "#ecfdf5" : "#f5f3ff",
                        color: c.segment === "active" ? "#047857" : "#6d28d9",
                      }}
                    >
                      {c.planName}
                    </span>
                  </div>
                  <span style={{ fontSize: "12px", color: "#334155" }}>
                    {c.ownerName} · {c.email || "Sem e-mail"} {c.phone ? `· ${c.phone}` : ""}
                  </span>
                  <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                    Autorizou em: {formatDateBr(c.marketingConsentAt)}
                    {c.whatsappOptedOut ? " · (Optou SAIR no WhatsApp)" : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="op-card" style={{ padding: "18px", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
          <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#0f172a", display: "inline-flex", alignItems: "center", gap: "7px" }}>
            <Mail size={16} color="#7c3aed" /> Histórico de Novidades Enviadas ({data?.history.length ?? 0})
          </h4>
          {(data?.history.length ?? 0) === 0 ? (
            <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
              Nenhum comunicado de novidade enviado ainda. Quando você disparar o primeiro, o resumo completo ficará salvo aqui.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "340px", overflowY: "auto" }}>
              {data?.history.map((h) => (
                <div
                  key={h.id}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    background: "#ffffff",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                    <strong style={{ fontSize: "13.5px", color: "#0f172a" }}>{h.subject}</strong>
                    <span style={{ fontSize: "11px", color: "#64748b" }}>{formatDateBr(h.sentAt)}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: "12px", color: "#475569" }}>{h.messagePreview}</p>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", fontSize: "11.5px", fontWeight: 700 }}>
                    {h.channels.email && (
                      <span style={{ color: "#6d28d9" }}>
                        📧 {h.emailSent} enviado(s){h.emailFailed > 0 ? ` · ${h.emailFailed} falha(s)` : ""}
                      </span>
                    )}
                    {h.channels.whatsapp && (
                      <span style={{ color: "#047857" }}>
                        💬 {h.whatsappQueued} na fila WhatsApp
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
