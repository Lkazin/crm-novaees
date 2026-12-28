"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  DollarSign,
  Edit3,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import {
  computeFunnelSummary,
  formatCentsToBrlCurrency,
  parseBrlToCentsSafe,
  SALES_FUNNEL_STAGES,
  type FunnelBoardDeal,
  type SalesFunnelStageId,
} from "@/lib/crm/sales-funnel";

type OperatorOption = {
  id: string;
  name: string;
  departmentLabel?: string;
};

type FunnelApiResponse = {
  locked?: boolean;
  deals: FunnelBoardDeal[];
  operators?: OperatorOption[];
};

function formatCentsInput(cents: number): string {
  if (!cents || cents <= 0) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

function formatTimeAgo(iso?: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export function SalesFunnelBoard({
  tenantId,
  onOpenConversation,
}: {
  tenantId: string;
  onOpenConversation?: (conversationId: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deals, setDeals] = useState<FunnelBoardDeal[]>([]);
  const [operators, setOperators] = useState<OperatorOption[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [operatorFilter, setOperatorFilter] = useState("all");
  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<SalesFunnelStageId | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Create / Edit Deal Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<FunnelBoardDeal | null>(null);
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formValue, setFormValue] = useState("");
  const [formStage, setFormStage] = useState<SalesFunnelStageId>("novo_lead");
  const [formNotes, setFormNotes] = useState("");
  const [formOperator, setFormOperator] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadFunnel = useCallback(
    async (silent = false) => {
      if (!tenantId) return;
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await fetch(`/api/crm/operator/funnel?tenant=${encodeURIComponent(tenantId)}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        const json = (await res.json().catch(() => ({}))) as FunnelApiResponse & { message?: string };
        if (!res.ok) {
          setFeedback({ type: "err", text: json.message || "Não foi possível carregar o funil de vendas." });
          return;
        }
        setDeals(Array.isArray(json.deals) ? json.deals : []);
        setOperators(Array.isArray(json.operators) ? json.operators : []);
      } catch {
        setFeedback({ type: "err", text: "Falha de conexão ao carregar o funil de vendas." });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tenantId]
  );

  useEffect(() => {
    void loadFunnel(false);
  }, [loadFunnel]);

  const showToast = (type: "ok" | "err", text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3600);
  };

  const filteredDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deals.filter((d) => {
      if (operatorFilter !== "all") {
        if (operatorFilter === "__unassigned__" && d.assignedOperatorName) return false;
        if (operatorFilter !== "__unassigned__" && d.assignedOperatorName !== operatorFilter) return false;
      }
      if (!q) return true;
      return (
        (d.contactName || "").toLowerCase().includes(q) ||
        (d.contactPhone || "").toLowerCase().includes(q) ||
        (d.title || "").toLowerCase().includes(q) ||
        (d.notes || "").toLowerCase().includes(q) ||
        (d.lastMessagePreview || "").toLowerCase().includes(q)
      );
    });
  }, [deals, searchQuery, operatorFilter]);

  const summary = useMemo(() => computeFunnelSummary(filteredDeals), [filteredDeals]);

  const uniqueOperatorNames = useMemo(() => {
    const set = new Set<string>();
    for (const op of operators) {
      if (op.name) set.add(op.name);
    }
    for (const d of deals) {
      if (d.assignedOperatorName) set.add(d.assignedOperatorName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [operators, deals]);

  async function moveDealToStage(deal: FunnelBoardDeal, targetStage: SalesFunnelStageId) {
    if (deal.stage === targetStage || savingId === deal.id) return;

    // Optimistic UI update for instant drag-and-drop feel
    const previousDeals = deals;
    setDeals((prev) =>
      prev.map((item) =>
        item.id === deal.id
          ? { ...item, stage: targetStage, movedBy: "operator", updatedAt: new Date().toISOString() }
          : item
      )
    );
    setSavingId(deal.id);

    try {
      const res = await fetch("/api/crm/operator/funnel", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          id: deal.id,
          conversationId: deal.conversationId || undefined,
          contactName: deal.contactName,
          contactPhone: deal.contactPhone,
          title: deal.title,
          valueCents: deal.valueCents,
          notes: deal.notes,
          assignedOperatorName: deal.assignedOperatorName,
          assignedDepartment: deal.assignedDepartment,
          stage: targetStage,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setDeals(previousDeals);
        showToast("err", data.message || "Não foi possível mover a oportunidade.");
        return;
      }
      const stageLabel = SALES_FUNNEL_STAGES.find((s) => s.id === targetStage)?.label || targetStage;
      showToast("ok", `${deal.contactName} movido para "${stageLabel}".`);
    } catch {
      setDeals(previousDeals);
      showToast("err", "Falha de conexão ao mover oportunidade.");
    } finally {
      setSavingId(null);
    }
  }

  function openNewModal(defaultStage: SalesFunnelStageId = "novo_lead") {
    setEditingDeal(null);
    setFormName("");
    setFormPhone("");
    setFormTitle("");
    setFormValue("");
    setFormStage(defaultStage);
    setFormNotes("");
    setFormOperator("");
    setModalOpen(true);
  }

  function openEditModal(deal: FunnelBoardDeal) {
    setEditingDeal(deal);
    setFormName(deal.contactName || "");
    setFormPhone(deal.contactPhone || "");
    setFormTitle(deal.title || "");
    setFormValue(formatCentsInput(deal.valueCents));
    setFormStage(deal.stage);
    setFormNotes(deal.notes || "");
    setFormOperator(deal.assignedOperatorName || "");
    setModalOpen(true);
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || !formName.trim()) return;
    setSubmitting(true);
    try {
      const matchedOp = operators.find((o) => o.name === formOperator);
      const res = await fetch("/api/crm/operator/funnel", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          id: editingDeal?.id || undefined,
          conversationId: editingDeal?.conversationId || undefined,
          contactName: formName.trim(),
          contactPhone: formPhone.trim(),
          title: formTitle.trim(),
          valueCents: parseBrlToCentsSafe(formValue),
          stage: formStage,
          notes: formNotes.trim(),
          assignedOperatorName: formOperator.trim() || null,
          assignedDepartment: matchedOp?.departmentLabel || editingDeal?.assignedDepartment || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", json.message || "Erro ao salvar oportunidade.");
        return;
      }
      setModalOpen(false);
      showToast("ok", editingDeal ? "Oportunidade atualizada com sucesso!" : "Nova oportunidade criada no funil!");
      await loadFunnel(true);
    } catch {
      showToast("err", "Falha de conexão ao salvar oportunidade.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteDeal(deal: FunnelBoardDeal) {
    const confirmMsg =
      deal.source === "whatsapp"
        ? `Ocultar "${deal.contactName}" do funil de vendas? (A conversa no WhatsApp continua salva normalmente.)`
        : `Excluir a oportunidade "${deal.contactName}" do funil de vendas?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await fetch("/api/crm/operator/funnel", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, id: deal.id }),
      });
      if (!res.ok) {
        showToast("err", "Não foi possível remover do funil.");
        return;
      }
      setDeals((prev) => prev.filter((item) => item.id !== deal.id));
      setModalOpen(false);
      showToast("ok", "Removido do funil de vendas.");
    } catch {
      showToast("err", "Falha de conexão ao remover.");
    }
  }

  return (
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "18px",
        width: "100%",
        minHeight: "calc(100vh - 90px)",
      }}
    >
      {/* CABEÇALHO COMPLETO DO FUNIL DE VENDAS */}
      <header
        className="op-card"
        style={{
          padding: "20px 24px",
          borderRadius: "18px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "14px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            style={{
              width: "46px",
              height: "46px",
              borderRadius: "14px",
              background: "linear-gradient(135deg, #7c3aed, #ec4899)",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
              boxShadow: "0 8px 20px rgba(124, 58, 237, 0.24)",
            }}
          >
            <TrendingUp size={22} color="#ffffff" />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "21px", fontWeight: 900, color: "#0f172a" }}>
              Funil de Vendas
            </h2>
            <p style={{ margin: "3px 0 0", fontSize: "13.5px", color: "#475569", fontWeight: 500 }}>
              Acompanhe seus leads do WhatsApp, valores em negociação e vendas fechadas. Arraste os cards ou mova com 1 clique.
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadFunnel(true)}
            style={{
              padding: "10px 14px",
              borderRadius: "11px",
              border: "1px solid #cbd5e1",
              background: "#f8fafc",
              color: "#0f172a",
              fontWeight: 700,
              fontSize: "13px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
            }}
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() => openNewModal("novo_lead")}
            style={{
              padding: "10px 18px",
              borderRadius: "11px",
              border: "none",
              background: "linear-gradient(135deg, #7c3aed, #ec4899)",
              color: "#ffffff",
              fontWeight: 800,
              fontSize: "13px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
              boxShadow: "0 6px 18px rgba(124, 58, 237, 0.28)",
            }}
          >
            <Plus size={16} /> Nova Oportunidade
          </button>
        </div>
      </header>

      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          style={{
            padding: "11px 16px",
            borderRadius: "12px",
            background: feedback.type === "ok" ? "#ecfdf5" : "#fff1f2",
            border: `1px solid ${feedback.type === "ok" ? "#6ee7b7" : "#fecdd3"}`,
            color: feedback.type === "ok" ? "#065f46" : "#be123c",
            fontSize: "13px",
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <CheckCircle2 size={16} />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 4 CARDS KPI DO FUNIL */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", gap: "12px" }}>
        <div style={{ padding: "16px 18px", borderRadius: "14px", background: "#ffffff", border: "1px solid #ddd6fe", display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "12px", fontWeight: 700, color: "#6d28d9", display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <DollarSign size={14} /> Em Aberto no Funil
          </span>
          <strong style={{ fontSize: "24px", fontWeight: 900, color: "#0f172a" }}>
            {formatCentsToBrlCurrency(summary.openValueCents)}
          </strong>
          <span style={{ fontSize: "11.5px", color: "#64748b", fontWeight: 600 }}>
            {summary.openCount} oportunidade{summary.openCount === 1 ? "" : "s"} ativa{summary.openCount === 1 ? "" : "s"}
          </span>
        </div>

        <div style={{ padding: "16px 18px", borderRadius: "14px", background: "#ecfdf5", border: "1px solid #a7f3d0", display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "12px", fontWeight: 700, color: "#047857", display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <Sparkles size={14} /> Vendas Fechadas
          </span>
          <strong style={{ fontSize: "24px", fontWeight: 900, color: "#065f46" }}>
            {formatCentsToBrlCurrency(summary.wonValueCents)}
          </strong>
          <span style={{ fontSize: "11.5px", color: "#047857", fontWeight: 600 }}>
            {summary.wonCount} venda{summary.wonCount === 1 ? "" : "s"} concluída{summary.wonCount === 1 ? "" : "s"}
          </span>
        </div>

        <div style={{ padding: "16px 18px", borderRadius: "14px", background: "#ffffff", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "12px", fontWeight: 700, color: "#475569", display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <TrendingUp size={14} /> Taxa de Conversão
          </span>
          <strong style={{ fontSize: "24px", fontWeight: 900, color: "#0f172a" }}>
            {summary.conversionRatePercent}%
          </strong>
          <span style={{ fontSize: "11.5px", color: "#64748b", fontWeight: 600 }}>
            {summary.wonCount} ganho{summary.wonCount === 1 ? "" : "s"} · {summary.lostCount} perdido{summary.lostCount === 1 ? "" : "s"}
          </span>
        </div>

        <div style={{ padding: "16px 18px", borderRadius: "14px", background: "#ffffff", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "12px", fontWeight: 700, color: "#475569", display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <Bot size={14} color="#7c3aed" /> Total no Funil
          </span>
          <strong style={{ fontSize: "24px", fontWeight: 900, color: "#0f172a" }}>
            {summary.totalDeals}
          </strong>
          <span style={{ fontSize: "11.5px", color: "#64748b", fontWeight: 600 }}>
            Leads do WhatsApp + manuais
          </span>
        </div>
      </div>

      {/* BARRA DE BUSCA E FILTRO */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            flex: "1 1 260px",
            maxWidth: "420px",
            position: "relative",
            display: "flex",
            alignItems: "center",
          }}
        >
          <Search size={15} color="#64748b" style={{ position: "absolute", left: "12px", pointerEvents: "none" }} />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar cliente, WhatsApp, produto ou observação..."
            style={{
              width: "100%",
              padding: "10px 12px 10px 36px",
              borderRadius: "11px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#0f172a",
              fontSize: "13px",
            }}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <select
            value={operatorFilter}
            onChange={(e) => setOperatorFilter(e.target.value)}
            aria-label="Filtrar por responsável"
            style={{
              padding: "10px 12px",
              borderRadius: "11px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#0f172a",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            <option value="all">Todos os responsáveis</option>
            <option value="__unassigned__">Sem responsável atribuído</option>
            {uniqueOperatorNames.map((name) => (
              <option key={name} value={name}>
                👤 {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* QUADRO KANBAN COMPLETO (6 COLUNAS COM DRAG & DROP + MOVIMENTO RÁPIDO) */}
      {loading ? (
        <div className="op-card" style={{ padding: "40px", textAlign: "center", color: "#475569", fontSize: "14px" }}>
          Carregando seu Funil de Vendas...
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(6, minmax(255px, 1fr))",
            gap: "14px",
            overflowX: "auto",
            paddingBottom: "18px",
            alignItems: "start",
            flex: 1,
          }}
        >
          {SALES_FUNNEL_STAGES.map((stage, stageIndex) => {
            const stageDeals = filteredDeals.filter((d) => d.stage === stage.id);
            const stageTotals = summary.byStage[stage.id];
            const isDropTarget = dragOverStage === stage.id;
            const prevStage = stageIndex > 0 ? SALES_FUNNEL_STAGES[stageIndex - 1] : null;
            const nextStage = stageIndex < SALES_FUNNEL_STAGES.length - 1 ? SALES_FUNNEL_STAGES[stageIndex + 1] : null;

            return (
              <div
                key={stage.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverStage !== stage.id) setDragOverStage(stage.id);
                }}
                onDragLeave={() => {
                  if (dragOverStage === stage.id) setDragOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStage(null);
                  const id = e.dataTransfer.getData("text/plain") || draggedDealId;
                  setDraggedDealId(null);
                  const deal = deals.find((d) => d.id === id);
                  if (deal) void moveDealToStage(deal, stage.id);
                }}
                style={{
                  background: isDropTarget ? stage.bg : "#f8fafc",
                  border: isDropTarget ? `2px dashed ${stage.accent}` : `1px solid ${stage.border}`,
                  borderRadius: "16px",
                  padding: "12px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                  minHeight: "540px",
                  transition: "background 0.15s ease, border-color 0.15s ease",
                }}
              >
                {/* Topo da Coluna */}
                <div
                  style={{
                    paddingBottom: "10px",
                    borderBottom: `2px solid ${stage.border}`,
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span
                        style={{
                          width: "10px",
                          height: "10px",
                          borderRadius: "50%",
                          background: stage.accent,
                          flexShrink: 0,
                        }}
                      />
                      <strong style={{ fontSize: "13.5px", fontWeight: 800, color: "#0f172a" }}>
                        {stage.label}
                      </strong>
                    </div>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "999px",
                        background: stage.badgeBg,
                        color: stage.badgeColor,
                        fontSize: "11.5px",
                        fontWeight: 800,
                      }}
                    >
                      {stageTotals.count}
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <strong style={{ fontSize: "12.5px", color: stage.badgeColor, fontWeight: 800 }}>
                      {formatCentsToBrlCurrency(stageTotals.valueCents)}
                    </strong>
                    <button
                      type="button"
                      onClick={() => openNewModal(stage.id)}
                      title={`Adicionar oportunidade em ${stage.label}`}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#64748b",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "3px",
                        padding: "2px 4px",
                      }}
                    >
                      <Plus size={13} /> Novo
                    </button>
                  </div>
                </div>

                {/* Lista de Cards */}
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", flex: 1 }}>
                  {stageDeals.length === 0 ? (
                    <div
                      style={{
                        padding: "28px 12px",
                        borderRadius: "12px",
                        border: "1px dashed #cbd5e1",
                        textAlign: "center",
                        color: "#64748b",
                        fontSize: "12px",
                        background: "#ffffff88",
                      }}
                    >
                      Arraste um card para cá ou clique em <strong>+ Novo</strong>.
                    </div>
                  ) : (
                    stageDeals.map((deal) => (
                      <article
                        key={deal.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedDealId(deal.id);
                          e.dataTransfer.setData("text/plain", deal.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDraggedDealId(null);
                          setDragOverStage(null);
                        }}
                        style={{
                          background: "#ffffff",
                          border: draggedDealId === deal.id ? `1.5px solid ${stage.accent}` : "1px solid #e2e8f0",
                          borderRadius: "12px",
                          padding: "12px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                          cursor: "grab",
                          boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
                          opacity: savingId === deal.id ? 0.65 : 1,
                        }}
                      >
                        {/* Nome + Hora */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "6px" }}>
                          <div style={{ minWidth: 0 }}>
                            <strong
                              style={{
                                display: "block",
                                fontSize: "13.5px",
                                fontWeight: 800,
                                color: "#0f172a",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {deal.contactName}
                            </strong>
                            {deal.contactPhone && (
                              <span style={{ fontSize: "11px", color: "#64748b", fontVariantNumeric: "tabular-nums" }}>
                                {deal.contactPhone.startsWith("+") ? deal.contactPhone : `+${deal.contactPhone}`}
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: "10.5px", color: "#64748b", whiteSpace: "nowrap", flexShrink: 0 }}>
                            {formatTimeAgo(deal.lastMessageAt || deal.updatedAt)}
                          </span>
                        </div>

                        {/* Título ou prévia da conversa */}
                        {deal.title ? (
                          <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#1e293b", lineHeight: 1.35 }}>
                            {deal.title}
                          </div>
                        ) : null}

                        {deal.notes || deal.lastMessagePreview ? (
                          <p
                            style={{
                              margin: 0,
                              fontSize: "11.5px",
                              color: "#475569",
                              lineHeight: 1.4,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                            }}
                          >
                            {deal.notes || deal.lastMessagePreview}
                          </p>
                        ) : null}

                        {/* Valor em R$ + Badges */}
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            onClick={() => openEditModal(deal)}
                            title="Clique para editar valor ou detalhes"
                            style={{
                              padding: "3px 9px",
                              borderRadius: "8px",
                              border: deal.valueCents > 0 ? "1px solid #a7f3d0" : "1px dashed #cbd5e1",
                              background: deal.valueCents > 0 ? "#ecfdf5" : "#f8fafc",
                              color: deal.valueCents > 0 ? "#047857" : "#475569",
                              fontSize: "12px",
                              fontWeight: 800,
                              cursor: "pointer",
                            }}
                          >
                            {deal.valueCents > 0 ? formatCentsToBrlCurrency(deal.valueCents) : "+ Informar R$"}
                          </button>

                          {deal.movedBy === "ai" && (
                            <span
                              style={{
                                fontSize: "10.5px",
                                fontWeight: 700,
                                padding: "2px 7px",
                                borderRadius: "999px",
                                background: "#f5f3ff",
                                color: "#6d28d9",
                                border: "1px solid #ddd6fe",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "3px",
                              }}
                            >
                              <Bot size={11} /> IA
                            </span>
                          )}
                        </div>

                        {/* Operador / Setor responsável */}
                        {deal.assignedOperatorName && (
                          <div
                            style={{
                              fontSize: "11px",
                              fontWeight: 700,
                              color: "#5b21b6",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <User size={12} />
                            <span>
                              {deal.assignedOperatorName}
                              {deal.assignedDepartment ? ` · ${deal.assignedDepartment}` : ""}
                            </span>
                          </div>
                        )}

                        {/* Rodapé de Ações Rápidas */}
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "6px",
                            paddingTop: "8px",
                            borderTop: "1px solid #f1f5f9",
                          }}
                        >
                          <div style={{ display: "inline-flex", gap: "4px" }}>
                            {prevStage && (
                              <button
                                type="button"
                                onClick={() => void moveDealToStage(deal, prevStage.id)}
                                title={`Voltar para ${prevStage.label}`}
                                style={{
                                  width: "26px",
                                  height: "26px",
                                  borderRadius: "7px",
                                  border: "1px solid #e2e8f0",
                                  background: "#f8fafc",
                                  color: "#334155",
                                  display: "grid",
                                  placeItems: "center",
                                  cursor: "pointer",
                                }}
                              >
                                <ArrowLeft size={13} />
                              </button>
                            )}
                            {nextStage && (
                              <button
                                type="button"
                                onClick={() => void moveDealToStage(deal, nextStage.id)}
                                title={`Avançar para ${nextStage.label}`}
                                style={{
                                  width: "26px",
                                  height: "26px",
                                  borderRadius: "7px",
                                  border: "1px solid #ddd6fe",
                                  background: "#f5f3ff",
                                  color: "#6d28d9",
                                  display: "grid",
                                  placeItems: "center",
                                  cursor: "pointer",
                                }}
                              >
                                <ArrowRight size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(deal)}
                              title="Editar oportunidade"
                              style={{
                                width: "26px",
                                height: "26px",
                                borderRadius: "7px",
                                border: "1px solid #e2e8f0",
                                background: "#f8fafc",
                                color: "#334155",
                                display: "grid",
                                placeItems: "center",
                                cursor: "pointer",
                              }}
                            >
                              <Edit3 size={12} />
                            </button>
                          </div>

                          {deal.conversationId && onOpenConversation && (
                            <button
                              type="button"
                              onClick={() => onOpenConversation(deal.conversationId!)}
                              style={{
                                padding: "4px 9px",
                                borderRadius: "7px",
                                border: "1px solid #a7f3d0",
                                background: "#ecfdf5",
                                color: "#047857",
                                fontSize: "11px",
                                fontWeight: 800,
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              <MessageCircle size={12} /> Chat
                            </button>
                          )}
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL CRIAR / EDITAR OPORTUNIDADE */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingDeal ? "Editar oportunidade do funil" : "Nova oportunidade no funil"}
          onClick={() => setModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.58)",
            backdropFilter: "blur(4px)",
            zIndex: 9999,
            display: "grid",
            placeItems: "center",
            padding: "16px",
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSaveModal(e)}
            style={{
              background: "#ffffff",
              color: "#0f172a",
              borderRadius: "18px",
              maxWidth: "500px",
              width: "100%",
              padding: "22px",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.25)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: "17px", fontWeight: 900, color: "#0f172a" }}>
                {editingDeal ? "Editar Oportunidade" : "Nova Oportunidade de Venda"}
              </strong>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
                Nome do Cliente *
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex.: Maria Silva"
                  style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
                WhatsApp / Telefone
                <input
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="Ex.: (21) 99999-0000"
                  style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a" }}
                />
              </label>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
              Produto / Serviço / Pedido
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Ex.: 2 Pizzas Grandes + Refrigerante ou Orçamento Plano"
                style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a" }}
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
                Valor Estimado (R$)
                <input
                  type="text"
                  value={formValue}
                  onChange={(e) => setFormValue(e.target.value)}
                  placeholder="Ex.: 149,90"
                  style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
                Etapa do Funil
                <select
                  value={formStage}
                  onChange={(e) => setFormStage(e.target.value as SalesFunnelStageId)}
                  style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a", background: "#fff" }}
                >
                  {SALES_FUNNEL_STAGES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {uniqueOperatorNames.length > 0 && (
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
                Responsável (opcional)
                <select
                  value={formOperator}
                  onChange={(e) => setFormOperator(e.target.value)}
                  style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", color: "#0f172a", background: "#fff" }}
                >
                  <option value="">Sem responsável específico</option>
                  {uniqueOperatorNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
              Observações da Negociação
              <textarea
                rows={3}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Ex.: Cliente pediu retorno às 18h para confirmar pagamento via PIX."
                style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px", color: "#0f172a", resize: "vertical" }}
              />
            </label>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", paddingTop: "6px" }}>
              {editingDeal ? (
                <button
                  type="button"
                  onClick={() => void handleDeleteDeal(editingDeal)}
                  style={{
                    padding: "9px 12px",
                    borderRadius: "10px",
                    border: "1px solid #fecdd3",
                    background: "#fff1f2",
                    color: "#be123c",
                    fontWeight: 700,
                    fontSize: "12.5px",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                  }}
                >
                  <Trash2 size={14} /> {editingDeal.source === "whatsapp" ? "Ocultar do funil" : "Excluir"}
                </button>
              ) : (
                <span />
              )}

              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{
                    padding: "9px 14px",
                    borderRadius: "10px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#334155",
                    fontWeight: 700,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    padding: "9px 18px",
                    borderRadius: "10px",
                    border: "none",
                    background: "linear-gradient(135deg, #7c3aed, #ec4899)",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "13px",
                    cursor: submitting ? "wait" : "pointer",
                  }}
                >
                  {submitting ? "Salvando..." : "Salvar no Funil"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
