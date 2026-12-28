"use client";
import { AI_USAGE_DESCRIPTION, RECHARGE_DESCRIPTION } from "@/lib/crm/commercial-catalog";
import { OPERATOR_DEPARTMENTS, getDepartmentLabel } from "@/lib/crm/department-routing";
import React, { useState } from "react";
import { Copy,
  Smartphone, LockKeyhole, CheckCircle2, Sparkles, Users, UserPlus, Trash2,
  BarChart3, Star, Zap, Plus, ShieldAlert, Wrench, Ban, Check, Send, Filter, Tag,
  Eye, EyeOff, Edit3, HelpCircle, Headphones, MessageSquare, Bot, ArrowRight, Clock, ShieldCheck, Crown,
  ChevronDown, ChevronUp, RefreshCw
} from "lucide-react";

export type WhatsappSlotItem = {
  slot: number;
  label: string;
  customName?: string;
  instanceName: string;
  unlocked: boolean;
  minPlanId: string;
  minPlanName: string;
  status: "connected" | "connecting" | "disconnected" | "paused" | "locked";
  phoneNumber?: string | null;
  profileName?: string | null;
  channelId: string | null;
  pausedByDowngrade: boolean;
  lockedReason?: string;
};

export type QuickReplyItem = {
  id: string;
  shortcut: string;
  title: string;
  body: string;
  category?: string;
};

export const OPERATOR_AREA_OPTIONS: Array<{ id: string; label: string; description: string }> = [
  { id: "atendimentos", label: "WhatsApp Atendimento", description: "Conversas ao vivo, tags, fila e prioridades" },
  { id: "contatos", label: "Contatos da Loja", description: "Lista de clientes e reengajamento" },
  { id: "simulador", label: "Chat de Teste (Simulador)", description: "Simular e testar respostas da IA" },
  { id: "whatsapp", label: "Conectar WhatsApp", description: "QR Code e conexões de números" },
  { id: "conhecimento", label: "Minha IA (Cérebro)", description: "Prompt, instruções e base de conhecimento" },
  { id: "horarios", label: "Horários de Atendimento", description: "Expediente e encerramento automático" },
  { id: "relatorios", label: "Indicadores & Relatórios", description: "Métricas de desempenho e avaliações" },
  { id: "plano", label: "Meu Plano & Recargas", description: "Franquia, recargas e upgrades" },
  { id: "equipe", label: "Equipe & Operadores", description: "Convidar e gerenciar atendentes" },
  { id: "seguranca", label: "Recuperação de Senha", description: "Segurança e recuperação da conta" },
];

function expandAllowedTabsForSubmit(mode: "whatsapp_only" | "custom", tabs: string[]): string[] {
  if (mode === "whatsapp_only") return ["atendimentos"];
  const unique = Array.from(new Set(tabs.length > 0 ? tabs : ["atendimentos"]));
  if (unique.includes("conhecimento") && !unique.includes("artigos")) {
    unique.push("artigos");
  }
  return unique;
}

export type TeamOperatorItem = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "agent" | "viewer";
  department?: string;
  departmentLabel?: string;
  allowedTabs?: string[] | null;
  status: "active" | "revoked";
  createdAt: string;
};

export type SatisfactionSurveyItem = {
  id: string;
  conversationId: string;
  contactId?: string;
  rating: number;
  comment: string;
  operatorId?: string;
  createdAt: string;
};

export type FeatureStateItem = {
  id: string; name: string; description: string; category?: string;
  minPlanId: string; minPlanName: string;
  state: "allowed" | "locked_by_plan" | "maintenance" | "suspended";
  reason?: string;
};

export type CommercialPlanItem = {
  id: string; name: string; price: string; quotaLimit: number;
  maxOperators: number; maxWhatsappConnections: number; features: string[];
  isTrial?: boolean;
};

export function CommercialPlansComparison({plans,featureStates,currentPlanId,onRequestUpgrade}: {
  plans: CommercialPlanItem[]; featureStates: Record<string,FeatureStateItem>; currentPlanId?: string;
  onRequestUpgrade: (plan:string,reason:string)=>void;
}) {
  const [expanded, setExpanded] = useState(false);

  return <section className="op-card" aria-labelledby="commercial-plans-heading" style={{color:"#0f172a"}}>
    <button
      type="button"
      onClick={() => setExpanded((prev) => !prev)}
      aria-expanded={expanded}
      style={{
        width: "100%",
        background: "transparent",
        border: "none",
        padding: 0,
        textAlign: "left",
        cursor: "pointer",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px",
      }}
    >
      <div>
        <h3 id="commercial-plans-heading" style={{color:"#0f172a",fontSize:18,fontWeight:900,margin:"0 0 4px"}}>Escolha seu plano · Comparativo completo</h3>
        <p style={{color:"#1e293b",fontSize:13.5,margin:0,fontWeight:500}}>Grátis 7 dias, Essencial, Profissional e Empresarial. Pague somente a mensalidade, sem taxa de implantação.</p>
      </div>
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          padding: "8px 14px",
          borderRadius: "10px",
          border: "1px solid #cbd5e1",
          background: "#f8fafc",
          color: "#0f172a",
          fontSize: "13px",
          fontWeight: 700,
        }}
      >
        {expanded ? (
          <>Recolher <ChevronUp size={16} /></>
        ) : (
          <>Ver comparativo ({plans.length || 4} planos) <ChevronDown size={16} /></>
        )}
      </span>
    </button>

    {expanded && (
      <div style={{marginTop:18,paddingTop:16,borderTop:"1px solid #e2e8f0"}}>
        {!plans.length ? <p role="status" style={{color:"#0f172a"}}>O catálogo está indisponível. Tente novamente antes de solicitar uma mudança.</p> :
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,235px),1fr))",gap:16}}>
            {plans.map(plan => <article key={plan.id} data-testid={`commercial-plan-${plan.id}`} style={{padding:20,border:plan.id === "crm-professional" ? "2px solid #7c3aed" : "1px solid #cbd5e1",borderRadius:14,display:"flex",flexDirection:"column",gap:12,background:plan.id === "crm-professional" ? "#faf5ff" : "#ffffff",color:"#0f172a"}}>
              {plan.id === "crm-professional" && <span style={{color:"#6d28d9",fontWeight:800,fontSize:11.5,letterSpacing:"0.4px"}}>MAIS POPULAR</span>}
              <h4 style={{fontSize:19,margin:0,color:"#0f172a",fontWeight:900}}>{plan.name}</h4>
              <strong style={{fontSize:28,color:"#0f172a",fontWeight:900}}>R$ {plan.price}<small style={{fontSize:13,fontWeight:600,color:"#1e293b"}}>{plan.isTrial ? " /7 dias" : "/mês"}</small></strong>
              <p style={{margin:0,fontSize:13,color:"#0f172a",fontWeight:600,lineHeight:1.45}}>{plan.quotaLimit.toLocaleString("pt-BR")} respostas da IA {plan.isTrial ? "no teste" : "por mês"}<br />{plan.maxWhatsappConnections} WhatsApp(s) · {plan.maxOperators} acesso(s), incluindo o titular</p>
              <ul style={{paddingLeft:16,margin:0,fontSize:12.5,lineHeight:1.75,listStyle:"none"}}>{Object.values(featureStates).map(feature => {
                const included = plan.features.includes(feature.id);
                return <li key={feature.id} style={{color:included ? "#0f172a" : "#475569",fontWeight:included ? 700 : 400,textDecoration:included ? "none" : "line-through",opacity:included ? 1 : 0.78}}><span style={{color:included ? "#059669" : "#94a3b8",fontWeight:900,marginRight:6}}>{included ? "✓" : "✕"}</span>{feature.name}</li>;
              })}</ul>
              <p style={{fontSize:12.5,color:"#0f172a",fontWeight:600,margin:0}}>{plan.id === "crm-enterprise" ? "Suporte prioritário + auxílio na configuração" : plan.id === "crm-professional" ? "Suporte prioritário" : "Suporte padrão"}</p>
              {currentPlanId === plan.id ? <strong style={{marginTop:"auto",color:"#047857",fontSize:13.5}}>✓ Seu plano atual</strong> : plan.isTrial ? <p style={{fontSize:12.5,marginTop:"auto",color:"#1e293b",fontWeight:600}}>Teste inicial de 7 dias, sem cartão de crédito.</p> : <button type="button" className="op-primary" style={{marginTop:"auto",...(plan.id === "crm-professional" ? {background:"linear-gradient(110deg,#7c3aed,#2563eb)"} : {})}} onClick={()=>onRequestUpgrade(plan.id,`Interesse no plano ${plan.name}`)}>Escolher {plan.name}</button>}
            </article>)}
          </div>}
        <p style={{marginTop:20,color:"#0f172a"}}><strong>{RECHARGE_DESCRIPTION}</strong></p>
        <p style={{fontSize:12.5,color:"#1e293b",fontWeight:500}}>{AI_USAGE_DESCRIPTION} Os limites de operadores incluem o titular.</p>
      </div>
    )}
  </section>;
}

// Matches the published operator/features response. No invented UI-only envelope.
export type ReportsPayload = {
  basicIndicators: {quotaUsed:number;quotaLimit:number;quotaPercent:number;totalConversations:number;activeConversations:number;aiConversations:number;humanConversations:number;totalContacts:number} | null;
  commercialIndicators: {tagBreakdown:Record<string,number>;priorityBreakdown:Record<string,number>;handoffCount:number;handoffRate:number;totalSurveys:number;avgSatisfaction:number} | null;
  premiumAnalytics: {starDistribution:Record<string,number>;csatPercent:number;aiAvgRating:number|null;humanAvgRating:number|null;detractors:SatisfactionSurveyItem[];operatorMetrics:Array<{operatorId:string;name:string;role:string;conversationsHandled:number;surveysCount:number;avgRating:number|null}>;channelsSummary:Array<{id:string;instanceName:string;status:string;conversationsCount:number}>} | null;
};

export function featureAvailable(states: Record<string, FeatureStateItem>, id: string, suspended = false): boolean {
  return !suspended && states[id]?.state === "allowed";
}

export function commercialPlanId(value: string): string {
  const aliases: Record<string,string> = {"Essencial":"crm-essential","Profissional":"crm-professional","Empresarial":"crm-enterprise"};
  return aliases[value] || value;
}

export function FeatureUnavailable({feature, onUpgrade}: {feature?:FeatureStateItem;onUpgrade?:(plan:string,reason:string)=>void}) {
  const locked = feature?.state === "locked_by_plan";
  return <div role="status" className="op-card" style={{padding:"16px",border:"1.5px dashed #7c3aed",background:"#faf5ff",color:"#0f172a"}}>
    <strong style={{color:"#0f172a",display:"block",marginBottom:4}}>{feature?.state === "maintenance" ? "Recurso em manutenção" : feature?.state === "suspended" ? "Recurso suspenso" : locked ? "🔒 Recurso bloqueado pelo plano" : "Permissão indisponível"}</strong>
    <p style={{color:"#1e293b",margin:"0 0 10px",fontSize:13.5}}>{feature?.reason || (locked ? `Disponível a partir do plano ${feature.minPlanName}.` : "Não foi possível confirmar a permissão para este recurso.")}</p>
    {locked && onUpgrade && <button type="button" className="op-primary" onClick={()=>onUpgrade(feature.minPlanId,feature.name)}>Fazer upgrade para {feature.minPlanName}</button>}
  </div>;
}

// ============================================================================
// 1. BARRA DE 5 ESPAÇOS DE WHATSAPP (CENTRAL MULTI-WHATSAPP COMERCIAL)
// ============================================================================
export function WhatsappFiveSlotsGrid({
  slots,
  selectedSlot,
  maxConnections,
  onSelectSlot,
  onRequestUpgrade,
  onSaveSlotLabel,
  blockedState,
}: {
  blockedState?: FeatureStateItem;
  slots: WhatsappSlotItem[];
  selectedSlot: number;
  maxConnections: number;
  onSelectSlot: (slot: WhatsappSlotItem) => void;
  onRequestUpgrade: (targetPlan: string, reason: string) => void;
  onSaveSlotLabel?: (slot: number, label: string) => void;
}) {
  const connectedCount = slots.filter(s => s.status === "connected" && s.unlocked).length;
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [editingLabel, setEditingLabel] = useState("");

  const handleStartEdit = (slot: number, currentName?: string) => {
    setEditingSlot(slot);
    setEditingLabel(currentName || "");
  };

  const handleSaveEdit = (slot: number) => {
    onSaveSlotLabel?.(slot, editingLabel.trim());
    setEditingSlot(null);
  };

  const displaySlots = slots.filter(s => {
    if (s.slot <= maxConnections || s.status === "connected" || s.pausedByDowngrade) return true;
    if (maxConnections < 3 && s.slot <= 3) return true;
    return false;
  });

  return (
    <div className="op-card" style={{ marginBottom: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", borderBottom: "1px solid var(--crm-border)", paddingBottom: "12px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "var(--crm-ink)", display: "flex", alignItems: "center", gap: "8px" }}>
            <Smartphone size={20} color="var(--crm-accent)" /> Meus WhatsApps — Números Comerciais da Empresa
          </h3>
          <small style={{ color: "var(--crm-ink-2)", fontSize: "13px", marginTop: "2px", display: "block" }}>
            Aqui ficam os números oficiais por onde seus clientes enviam mensagens. Seu plano libera <strong>{maxConnections} número(s) de WhatsApp</strong>.
          </small>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{
            padding: "6px 14px",
            borderRadius: "999px",
            fontSize: "12px",
            fontWeight: 800,
            background: "rgba(236, 72, 153, 0.16)",
            border: "1px solid rgba(236, 72, 153, 0.45)",
            color: "var(--crm-accent)"
          }}>
            {connectedCount} de {maxConnections} conectado(s) · {maxConnections} liberado(s)
          </span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "14px" }}>
        {displaySlots.map(s => {
          const isSelected = selectedSlot === s.slot;
          const isLocked = !s.unlocked || s.slot > maxConnections || (blockedState && blockedState.state !== "allowed");
          const planLocked = isLocked && (!blockedState || blockedState.state === "allowed" || blockedState.state === "locked_by_plan") && (s.slot > maxConnections || s.pausedByDowngrade || s.status === "locked");
          const isPausedDowngrade = s.pausedByDowngrade;

          const statusColor = isLocked
            ? "#9ca3af"
            : isPausedDowngrade
            ? "#f59e0b"
            : (s.status === "connected")
            ? "#00db8c"
            : s.status === "connecting"
            ? "#c084fc"
            : "#9ca3af";

          const statusText = isLocked
            ? `🔒 Bloqueado no plano (${s.minPlanName})`
            : isPausedDowngrade
            ? "⏸️ Pausado por downgrade"
            : (s.status === "connected")
            ? "● Conectado e Ativo"
            : s.status === "connecting"
            ? "◐ Aguardando Leitura do QR Code"
            : "○ Pronto para Conectar";

          const displayName = s.customName || (s.slot === 1 ? "Atendimento Geral" : `Departamento ${s.slot}`);

          return (
            <div
              key={s.slot}
              data-testid={`whatsapp-slot-${s.slot}`}
              data-locked={Boolean(isLocked)}
              role="group"
              aria-label={`${s.label}: ${isLocked ? "bloqueado" : "liberado"}`}
              onClick={() => {
                if (!isLocked) onSelectSlot(s);
              }}
              style={{
                padding: "16px",
                borderRadius: "16px",
                background: isSelected
                  ? "linear-gradient(135deg, rgba(236, 72, 153, 0.22), rgba(139, 92, 246, 0.2))"
                  : isLocked
                  ? "rgba(15, 13, 26, 0.65)"
                  : "rgba(255, 255, 255, 0.03)",
                border: isSelected
                  ? "2px solid #ec4899"
                  : isLocked
                  ? "1px dashed rgba(107, 114, 128, 0.45)"
                  : (s.status === "connected")
                  ? "1px solid rgba(0, 219, 140, 0.45)"
                  : "1px solid var(--crm-border)",
                cursor: isLocked ? "default" : "pointer",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "12px",
                opacity: isLocked ? 0.72 : 1,
                transition: "all 0.2s ease",
                boxShadow: isSelected ? "0 0 20px rgba(236, 72, 153, 0.25)" : "none"
              }}
            >
              <div>
                {/* Top Badge: WhatsApp X */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", marginBottom: "8px" }}>
                  <span style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    padding: "3px 10px",
                    borderRadius: "999px",
                    background: isLocked ? "rgba(107,114,128,0.2)" : "rgba(236,72,153,0.2)",
                    color: isLocked ? "#9ca3af" : "#f472b6"
                  }}>
                    WhatsApp {s.slot}
                  </span>
                  {isLocked ? (
                    <LockKeyhole size={16} color="#f59e0b" />
                  ) : (s.status === "connected") ? (
                    <CheckCircle2 size={17} color="var(--crm-success)" />
                  ) : (
                    <Smartphone size={16} color="#aba8bf" />
                  )}
                </div>

                {/* Nome do Departamento / Setor */}
                {editingSlot === s.slot ? (
                  <div style={{ display: "flex", gap: "6px", marginBottom: "6px" }} onClick={e => e.stopPropagation()}>
                    <input
                      type="text"
                      value={editingLabel}
                      autoFocus
                      placeholder="Ex: Vendas, Suporte..."
                      onChange={e => setEditingLabel(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") handleSaveEdit(s.slot); }}
                      style={{
                        padding: "4px 8px",
                        borderRadius: "6px",
                        background: "var(--crm-card)",
                        border: "1px solid #8b5cf6",
                        color: "var(--crm-ink)",
                        fontSize: "13px",
                        width: "100%"
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(s.slot)}
                      style={{
                        padding: "4px 8px",
                        borderRadius: "6px",
                        background: "#ec4899",
                        border: "none",
                        color: "#fff",
                        fontSize: "11px",
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                    >
                      Salvar
                    </button>
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4px", marginBottom: "2px" }}>
                    <strong style={{ color: "var(--crm-ink)", fontSize: "15px", display: "block" }}>
                      {displayName}
                    </strong>
                    {!isLocked && onSaveSlotLabel && (
                      <button
                        type="button"
                        title="Editar nome deste WhatsApp"
                        onClick={e => {
                          e.stopPropagation();
                          handleStartEdit(s.slot, s.customName);
                        }}
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--crm-muted)",
                          cursor: "pointer",
                          padding: "2px"
                        }}
                      >
                        <Edit3 size={13} />
                      </button>
                    )}
                  </div>
                )}

                {/* Número de Telefone Conectado */}
                <div style={{ marginTop: "4px" }}>
                  {s.phoneNumber ? (
                    <span style={{ color: "#a7f3d0", fontSize: "12px", fontWeight: 700, display: "flex", alignItems: "center", gap: "4px" }}>
                      <Smartphone size={13} color="var(--crm-success)" /> +{s.phoneNumber}
                    </span>
                  ) : (
                    <small style={{ color: "var(--crm-muted)", fontSize: "12px", display: "block" }}>
                      Nenhum número conectado
                    </small>
                  )}
                  {s.profileName && (
                    <small style={{ color: "var(--crm-ink-2)", fontSize: "11px", display: "block", marginTop: "1px" }}>
                      {s.profileName}
                    </small>
                  )}
                </div>
              </div>

              {/* Status e Ação */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "6px" }}>
                <span style={{ fontSize: "11px", fontWeight: 800, color: statusColor }}>
                  {statusText}
                </span>

                {isPausedDowngrade && (
                  <small style={{ fontSize: "11px", color: "var(--crm-warn)", lineHeight: 1.3 }}>
                    Histórico 100% preservado. Faça upgrade para reativar este número.
                  </small>
                )}

                {isLocked ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <button
                      type="button"
                      className="op-refresh"
                      disabled
                      style={{ opacity: 0.5, cursor: "not-allowed", fontSize: "12px" }}
                    >
                      🔒 Espaço Bloqueado
                    </button>
                    {planLocked && (
                      maxConnections >= 5 ? (
                        <span style={{ fontSize: "11px", color: "var(--crm-muted)", textAlign: "center", padding: "4px" }}>
                          Seu plano inclui até 5 WhatsApps simultâneos ativos.
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            onRequestUpgrade(s.slot <= 3 ? "crm-professional" : "crm-enterprise", `Desbloquear WhatsApp ${s.slot}`);
                          }}
                          className="op-primary"
                          style={{
                            padding: "8px 12px",
                            borderRadius: "10px",
                            fontSize: "12px",
                            fontWeight: 800,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "6px"
                          }}
                        >
                          🔓 Assinar Profissional
                        </button>
                      )
                    )}
                  </div>
                ) : s.status === "connected" ? (
                  <button
                    type="button"
                    className="op-refresh"
                    aria-label={`Gerenciar WhatsApp ${s.slot}`}
                    onClick={e => {
                      e.stopPropagation();
                      onSelectSlot(s);
                    }}
                    style={{ fontSize: "12px", fontWeight: 700 }}
                  >
                    Gerenciar Conexão
                  </button>
                ) : (
                  <button
                    type="button"
                    className="op-primary"
                    aria-label={`Conectar WhatsApp ${s.slot}`}
                    onClick={e => {
                      e.stopPropagation();
                      onSelectSlot(s);
                    }}
                    style={{ fontSize: "12px", fontWeight: 800, padding: "8px 14px" }}
                  >
                    Conectar WhatsApp
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 2. BARRA E MODAL DE RESPOSTAS RÁPIDAS (ETAPA 7)
// ============================================================================
export function QuickRepliesSection({
  quickReplies,
  allowed,
  onSelectReply,
  onSaveReply,
  onDeleteReply,
  onRequestUpgrade,
}: {
  quickReplies: QuickReplyItem[];
  allowed: boolean;
  onSelectReply: (body: string) => void;
  onSaveReply: (shortcut: string, title: string, body: string) => Promise<void>;
  onDeleteReply: (id: string) => Promise<void>;
  onRequestUpgrade: () => void;
}) {
  const [manageOpen, setManageOpen] = useState(false);
  const [shortcut, setShortcut] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  if (!allowed) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--crm-card-soft)", border: "1px dashed rgba(245,158,11,0.4)", padding: "8px 12px", borderRadius: "10px", fontSize: "12px" }}>
        <span style={{ color: "var(--crm-warn)", display: "flex", alignItems: "center", gap: "6px" }}>
          <LockKeyhole size={14} color="#f59e0b" /> Respostas Rápidas bloqueadas no plano atual.
        </span>
        <button type="button" onClick={onRequestUpgrade} style={{ background: "none", border: "none", color: "var(--crm-accent)", fontWeight: 800, cursor: "pointer", fontSize: "12px" }}>
          Solicitar Upgrade
        </button>
      </div>
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      await onSaveReply(shortcut.trim() || "/atalho", title.trim(), body.trim());
      setShortcut("");
      setTitle("");
      setBody("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
        <span style={{ fontSize: "11px", color: "var(--crm-accent)", fontWeight: 800, display: "inline-flex", alignItems: "center", gap: "4px" }}>
          <Zap size={12} color="var(--crm-accent)" /> Respostas Rápidas:
        </span>
        {quickReplies.map(qr => (
          <button
            key={qr.id}
            type="button"
            onClick={() => onSelectReply(qr.body)}
            title={qr.body}
            style={{
              padding: "4px 10px",
              borderRadius: "999px",
              background: "rgba(139, 92, 246, 0.16)",
              border: "1px solid rgba(139, 92, 246, 0.4)",
              color: "var(--crm-ink-2)",
              fontSize: "11px",
              fontWeight: 700,
              cursor: "pointer"
            }}
          >
            {qr.shortcut} · {qr.title}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setManageOpen(v => !v)}
          style={{
            padding: "4px 10px",
            borderRadius: "999px",
            background: "rgba(236, 72, 153, 0.14)",
            border: "1px solid rgba(236, 72, 153, 0.4)",
            color: "var(--crm-accent)",
            fontSize: "11px",
            fontWeight: 700,
            cursor: "pointer"
          }}
        >
          {manageOpen ? "Fechar" : "+ Gerenciar Atalhos"}
        </button>
      </div>

      {manageOpen && (
        <div style={{ background: "#161226", border: "1px solid #3d345c", borderRadius: "12px", padding: "12px", display: "flex", flexDirection: "column", gap: "10px" }}>
          <strong style={{ fontSize: "12px", color: "var(--crm-ink)" }}>Gerenciar Respostas Rápidas da Loja</strong>
          <div style={{ display: "grid", gridTemplateColumns: "110px 160px 1fr auto", gap: "8px", alignItems: "center" }}>
            <input
              type="text"
              placeholder="/pix"
              value={shortcut}
              onChange={e => setShortcut(e.target.value)}
              style={{ padding: "7px 10px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "12px" }}
            />
            <input
              type="text"
              placeholder="Título (ex: Chave Pix)"
              value={title}
              onChange={e => setTitle(e.target.value)}
              style={{ padding: "7px 10px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "12px" }}
            />
            <input
              type="text"
              placeholder="Texto completo da resposta rápida..."
              value={body}
              onChange={e => setBody(e.target.value)}
              style={{ padding: "7px 10px", borderRadius: "8px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "12px" }}
            />
            <button
              type="button"
              disabled={saving || !title.trim() || !body.trim()}
              onClick={e => void handleAdd(e)}
              className="op-primary"
              style={{ padding: "7px 12px", borderRadius: "8px", fontSize: "12px", fontWeight: 700 }}
            >
              {saving ? "..." : "Salvar"}
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "150px", overflowY: "auto" }}>
            {quickReplies.map(qr => (
              <div key={qr.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", background: "var(--crm-card-soft)", padding: "6px 10px", borderRadius: "8px", fontSize: "12px" }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ color: "var(--crm-accent)" }}>{qr.shortcut}</strong> — <strong style={{ color: "var(--crm-ink)" }}>{qr.title}:</strong>{" "}
                  <span style={{ color: "var(--crm-muted)" }}>{qr.body}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteReply(qr.id)}
                  style={{ background: "none", border: "none", color: "var(--crm-danger)", cursor: "pointer", padding: "2px 6px" }}
                  title="Excluir resposta rápida"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. ABA DE EQUIPE E OPERADORES (MINHA EQUIPE)
// ============================================================================
export function TeamOperatorsSection({
  operators,
  maxOperators,
  planName,
  isSuspended,
  ownerEmail,
  ownerName,
  onAddOperator,
  onUpdateOperatorRole,
  onRevokeOperator,
  onRequestUpgrade,
}: {
  operators: TeamOperatorItem[];
  maxOperators: number;
  planName: string;
  isSuspended: boolean;
  ownerEmail?: string;
  ownerName?: string;
  onAddOperator: (
    name: string,
    email: string,
    role: string,
    password?: string,
    allowedTabs?: string[] | null,
    department?: string,
    departmentLabel?: string
  ) => Promise<{ ok: boolean; message?: string }>;
  onUpdateOperatorRole?: (
    operatorId: string,
    role: string,
    allowedTabs?: string[] | null,
    name?: string,
    department?: string,
    departmentLabel?: string
  ) => Promise<{ ok: boolean; message?: string }>;
  onRevokeOperator: (operatorId: string) => Promise<void>;
  onRequestUpgrade: (targetPlan: string, reason: string) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState("agent");
  const [department, setDepartment] = useState("geral");
  const [customDepartment, setCustomDepartment] = useState("");
  const [accessMode, setAccessMode] = useState<"whatsapp_only" | "custom">("whatsapp_only");
  const [customTabs, setCustomTabs] = useState<string[]>(["atendimentos"]);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [err, setErr] = useState("");

  // Edit Operator Modal state (Name + Department + Role + Permissions)
  const [editRoleModalOpen, setEditRoleModalOpen] = useState(false);
  const [selectedOpToEdit, setSelectedOpToEdit] = useState<TeamOperatorItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDepartment, setEditDepartment] = useState("geral");
  const [editCustomDepartment, setEditCustomDepartment] = useState("");
  const [newRole, setNewRole] = useState("agent");
  const [editAccessMode, setEditAccessMode] = useState<"whatsapp_only" | "custom">("whatsapp_only");
  const [editCustomTabs, setEditCustomTabs] = useState<string[]>(["atendimentos"]);
  const [updatingRole, setUpdatingRole] = useState(false);

  // Separa atendentes convidados do titular (considera titular um usuário 'owner' explícito ou o admin principal quando não há 'owner')
  const hasExplicitOwner = operators.some(o => (o.role as string) === "owner");
  const fallbackPrimaryAdminId = !hasExplicitOwner
    ? operators.find(o => o.status === "active" && o.role === "admin")?.id
    : undefined;
  const employeeOperators = operators.filter(o => (o.role as string) !== "owner" && o.id !== fallbackPrimaryAdminId);
  const activeEmployeeOperators = employeeOperators.filter(o => o.status === "active");
  // Total de vagas de equipe: 1 acesso para o titular + demais vagas para atendentes.
  const teamLimit = Math.max(0, maxOperators - 1);
  const totalUsed = activeEmployeeOperators.length;
  const limitReached = totalUsed >= teamLimit;

  const toggleTabInList = (setter: React.Dispatch<React.SetStateAction<string[]>>, tabId: string) => {
    setter(prev => prev.includes(tabId) ? prev.filter(id => id !== tabId) : [...prev, tabId]);
  };

  const handleGeneratePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%";
    let gen = "";
    for (let i = 0; i < 10; i++) {
      gen += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(gen);
    setShowPassword(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice("");
    setErr("");
    if (limitReached) {
      setErr(`Limite de ${teamLimit} operador(es) da equipe atingido no plano ${planName}.`);
      return;
    }
    if (password.length < 6) {
      setErr("Defina uma senha com no mínimo 6 caracteres para o atendente.");
      return;
    }
    if (accessMode === "custom" && customTabs.length === 0) {
      setErr("Selecione pelo menos uma área de acesso para o atendente.");
      return;
    }
    const allowedTabsToSend = expandAllowedTabsForSubmit(accessMode, customTabs);
    const chosenDept = department === "__custom__" ? customDepartment.trim() || "geral" : department;
    const chosenDeptLabel =
      department === "__custom__"
        ? customDepartment.trim() || "Atendimento Geral"
        : getDepartmentLabel(department);
    setSubmitting(true);
    try {
      const res = await onAddOperator(
        name.trim(),
        email.trim(),
        role,
        password,
        allowedTabsToSend,
        chosenDept,
        chosenDeptLabel
      );
      if (res.ok) {
        setName("");
        setEmail("");
        setPassword("");
        setRole("agent");
        setDepartment("geral");
        setCustomDepartment("");
        setAccessMode("whatsapp_only");
        setCustomTabs(["atendimentos"]);
        setModalOpen(false);
        setNotice("Atendente convidado com sucesso! O acesso exclusivo e o setor foram salvos.");
      } else {
        setErr(res.message || "Não foi possível cadastrar o atendente.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRole = async () => {
    if (!selectedOpToEdit || !onUpdateOperatorRole) return;
    if (!editName.trim()) {
      setErr("Informe o nome do operador.");
      return;
    }
    if (editAccessMode === "custom" && editCustomTabs.length === 0) {
      setErr("Selecione pelo menos uma área de acesso para o atendente.");
      return;
    }
    const allowedTabsToSend = expandAllowedTabsForSubmit(editAccessMode, editCustomTabs);
    const chosenDept = editDepartment === "__custom__" ? editCustomDepartment.trim() || "geral" : editDepartment;
    const chosenDeptLabel =
      editDepartment === "__custom__"
        ? editCustomDepartment.trim() || "Atendimento Geral"
        : getDepartmentLabel(editDepartment);
    setUpdatingRole(true);
    try {
      const res = await onUpdateOperatorRole(
        selectedOpToEdit.id,
        newRole,
        allowedTabsToSend,
        editName.trim(),
        chosenDept,
        chosenDeptLabel
      );
      if (res.ok) {
        setEditRoleModalOpen(false);
        setSelectedOpToEdit(null);
        setNotice("Nome, setor e permissões do operador atualizados com sucesso!");
      } else {
        setErr(res.message || "Falha ao atualizar dados do atendente.");
      }
    } finally {
      setUpdatingRole(false);
    }
  };

  return (
    <section className="op-card" style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
      {/* Cabeçalho Minha Equipe */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", borderBottom: "1px solid var(--crm-border)", paddingBottom: "16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div style={{ width: "46px", height: "46px", borderRadius: "14px", background: "var(--grad-primary)", display: "grid", placeItems: "center", boxShadow: "0 0 16px rgba(236, 72, 153, 0.35)" }}>
            <Users size={24} color="#fff" />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800, color: "var(--crm-ink)" }}>
              Minha Equipe — {totalUsed} de {teamLimit} operadores utilizados
            </h2>
            <small style={{ color: "var(--crm-ink-2)", fontSize: "13px", display: "block", marginTop: "2px" }}>
              Gerencie quem pode atender clientes e assumir conversas na sua empresa.
            </small>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <span style={{
            padding: "6px 14px",
            borderRadius: "999px",
            fontSize: "12px",
            fontWeight: 800,
            background: limitReached ? "rgba(245, 158, 11, 0.16)" : "rgba(0, 219, 140, 0.16)",
            color: limitReached ? "#fcd34d" : "#00db8c",
            border: `1px solid ${limitReached ? "#f59e0b" : "#00db8c"}`
          }}>
            {totalUsed} / {teamLimit} vagas de operadores ocupadas ({planName})
          </span>

          <button
            type="button"
            disabled={limitReached || isSuspended}
            onClick={() => {
              setNotice("");
              setErr("");
              setModalOpen(true);
            }}
            className="op-primary"
            style={{
              padding: "10px 18px",
              borderRadius: "10px",
              fontWeight: 800,
              fontSize: "13px",
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              opacity: limitReached ? 0.6 : 1,
              cursor: limitReached ? "not-allowed" : "pointer"
            }}
          >
            <UserPlus size={16} /> Convidar Atendente
          </button>
        </div>
      </div>

      {/* Explicação Clara da Equipe */}
      <div style={{
        padding: "14px 18px",
        borderRadius: "14px",
        background: "rgba(139, 92, 246, 0.1)",
        border: "1px solid rgba(139, 92, 246, 0.3)",
        display: "flex",
        alignItems: "center",
        gap: "12px"
      }}>
        <HelpCircle size={22} color="#c084fc" style={{ flexShrink: 0 }} />
        <span style={{ fontSize: "13px", color: "var(--crm-ink-2)", lineHeight: 1.5 }}>
          <strong>O que são operadores?</strong> Os operadores são pessoas da sua empresa que podem acessar o painel e atender clientes. <strong>Eles não precisam conectar o WhatsApp pessoal.</strong> Todas as respostas são enviadas pelo WhatsApp comercial da sua empresa de forma centralizada.
        </span>
      </div>

      {notice && (
        <div style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(0, 219, 140, 0.14)", border: "1px solid #00db8c", color: "var(--crm-success)", fontSize: "13px" }}>
          {notice}
        </div>
      )}
      {err && (
        <div style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.16)", border: "1px solid #f43f5e", color: "var(--crm-danger)", fontSize: "13px" }}>
          {err}
        </div>
      )}

      {/* Alerta de Limite de Plano Atingido */}
      {limitReached && (
        <div style={{
          padding: "18px 22px",
          borderRadius: "14px",
          background: "linear-gradient(135deg, rgba(60, 20, 80, 0.5), rgba(30, 12, 45, 0.7))",
          border: "1px dashed #ec4899",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "14px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <LockKeyhole size={26} color="var(--crm-accent)" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ color: "var(--crm-ink)", fontSize: "15px", display: "block" }}>
                Limite de {teamLimit} operador(es) da equipe atingido ({planName})
              </strong>
              <span style={{ color: "#d1c8e6", fontSize: "13px" }}>
                {`O plano ${planName} permite ${maxOperators} acesso(s) no total, incluindo o titular.`}
              </span>
            </div>
          </div>
          {planName !== "Empresarial" && (
            <button
              type="button"
              onClick={() => onRequestUpgrade(maxOperators < 10 ? "Profissional" : "Empresarial", "Expandir limite de operadores da equipe")}
              className="op-primary"
              style={{ padding: "10px 18px", borderRadius: "10px", fontWeight: 800, fontSize: "13px" }}
            >
              🔓 Solicitar Upgrade de Equipe
            </button>
          )}
        </div>
      )}

      {/* Grid de Membros da Equipe */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <h4 style={{ margin: "4px 0 0", fontSize: "15px", color: "var(--crm-ink)", display: "flex", alignItems: "center", gap: "8px" }}>
          <Users size={16} color="var(--crm-accent)" /> Membros com Acesso ({totalUsed})
        </h4>

        {/* 1. CARTÃO DO ADMINISTRADOR PRINCIPAL (PROPRIETÁRIO) */}
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "16px 20px",
          borderRadius: "14px",
          background: "var(--crm-accent-soft)",
          border: "1px solid rgba(236, 72, 153, 0.4)",
          flexWrap: "wrap",
          gap: "12px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div style={{
              width: "42px", height: "42px", borderRadius: "50%",
              background: "var(--grad-primary)",
              display: "grid", placeItems: "center", color: "#fff", fontWeight: 800, fontSize: "15px"
            }}>
              👑
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <strong style={{ color: "var(--crm-ink)", fontSize: "15px" }}>
                  {ownerName || "Administrador Principal"}
                </strong>
                <span style={{
                  background: "var(--grad-primary)",
                  color: "#fff",
                  fontSize: "11px",
                  fontWeight: 800,
                  padding: "2px 8px",
                  borderRadius: "999px"
                }}>
                  👑 Administrador Principal / Titular
                </span>
              </div>
              <small style={{ color: "var(--crm-ink-2)", fontSize: "12px", display: "block", marginTop: "2px" }}>
                {ownerEmail || "Acesso titular com gerenciamento total de WhatsApps, equipe e cobrança"}
              </small>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{
              fontSize: "11px",
              padding: "4px 10px",
              borderRadius: "999px",
              fontWeight: 800,
              background: "rgba(0, 219, 140, 0.15)",
              color: "var(--crm-success)",
              border: "1px solid rgba(0, 219, 140, 0.3)"
            }}>
              ● Acesso Total (Ativo)
            </span>
          </div>
        </div>

        {/* 2. CARTÕES DOS ATENDENTES CONVIDADOS */}
        {employeeOperators.length === 0 ? (
          <div style={{
            padding: "30px 20px",
            textAlign: "center",
            background: "var(--crm-card-soft)",
            borderRadius: "14px",
            border: "1px dashed var(--crm-border)",
            color: "var(--crm-muted)",
            fontSize: "13px"
          }}>
            Nenhum atendente adicional convidado. Você opera atualmente com o acesso titular ({teamLimit - totalUsed} vaga(s) disponível(eis) no plano {planName}).
          </div>
        ) : (
          employeeOperators.map(op => {
            const initials = op.name ? op.name.slice(0, 2).toUpperCase() : "AT";
            const roleLabel = op.role === "admin"
              ? "Supervisor / Administrador"
              : op.role === "viewer"
              ? "Visualizador (Somente Leitura)"
              : "Atendente Comercial";
            const effectiveTabs = op.allowedTabs === undefined
              ? (op.role === "admin" ? null : ["atendimentos"])
              : op.allowedTabs;
            const visibleTabLabels = effectiveTabs === null
              ? []
              : OPERATOR_AREA_OPTIONS.filter(opt => effectiveTabs.includes(opt.id)).map(opt => opt.label);
            const accessSummary = effectiveTabs === null
              ? "Acesso completo ao painel"
              : visibleTabLabels.length === 1 && effectiveTabs.includes("atendimentos")
                ? "Somente WhatsApp Atendimento"
                : `${visibleTabLabels.length} área(s): ${visibleTabLabels.join(", ")}`;

            return (
              <div
                key={op.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "14px 18px",
                  borderRadius: "14px",
                  background: op.status === "active" ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.3)",
                  border: `1px solid ${op.status === "active" ? "var(--crm-border)" : "#262138"}`,
                  opacity: op.status === "active" ? 1 : 0.65,
                  flexWrap: "wrap",
                  gap: "12px",
                  transition: "all 0.2s ease"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                  <div style={{
                    width: "40px", height: "40px", borderRadius: "50%",
                    background: op.status === "active" ? "rgba(139, 92, 246, 0.25)" : "rgba(107, 114, 128, 0.2)",
                    color: op.status === "active" ? "#c4b5fd" : "#9ca3af",
                    display: "grid", placeItems: "center", fontWeight: 800, fontSize: "14px"
                  }}>
                    {initials}
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <strong style={{ color: "var(--crm-ink)", fontSize: "15px" }}>
                        {op.name}
                      </strong>
                      <span style={{
                        fontSize: "11px",
                        color: "#5b21b6",
                        background: "#f5f3ff",
                        border: "1px solid #ddd6fe",
                        padding: "2px 9px",
                        borderRadius: "999px",
                        fontWeight: 800
                      }}>
                        🏷️ Setor: {getDepartmentLabel(op.department, op.departmentLabel)}
                      </span>
                      <span style={{
                        fontSize: "11px",
                        color: op.role === "admin" ? "#be185d" : op.role === "viewer" ? "#475569" : "#6d28d9",
                        background: "var(--crm-card-soft)",
                        padding: "2px 8px",
                        borderRadius: "6px",
                        fontWeight: 700
                      }}>
                        {roleLabel}
                      </span>
                    </div>
                    <small style={{ color: "var(--crm-muted)", fontSize: "12px", display: "block", marginTop: "2px" }}>
                      {op.email}
                    </small>
                    <small style={{ color: "var(--crm-muted)", fontSize: "11px", display: "block", marginTop: "4px" }}>
                      Áreas: {accessSummary}
                    </small>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{
                    fontSize: "11px",
                    padding: "3px 10px",
                    borderRadius: "999px",
                    fontWeight: 700,
                    background: op.status === "active" ? "rgba(0,219,140,0.15)" : "rgba(239,68,68,0.15)",
                    color: op.status === "active" ? "#00db8c" : "#f87171"
                  }}>
                    {op.status === "active" ? "● Ativo" : "Acesso Revogado"}
                  </span>

                  {op.status === "active" && onUpdateOperatorRole && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOpToEdit(op);
                        setEditName(op.name || "");
                        const knownDept = OPERATOR_DEPARTMENTS.find(d => d.key === op.department);
                        if (knownDept) {
                          setEditDepartment(knownDept.key);
                          setEditCustomDepartment("");
                        } else if (op.departmentLabel || op.department) {
                          setEditDepartment("__custom__");
                          setEditCustomDepartment(op.departmentLabel || op.department || "");
                        } else {
                          setEditDepartment("geral");
                          setEditCustomDepartment("");
                        }
                        setNewRole(op.role);
                        if (effectiveTabs === null) {
                          setEditAccessMode("custom");
                          setEditCustomTabs(OPERATOR_AREA_OPTIONS.map(opt => opt.id));
                        } else if (effectiveTabs.length === 1 && effectiveTabs[0] === "atendimentos") {
                          setEditAccessMode("whatsapp_only");
                          setEditCustomTabs(["atendimentos"]);
                        } else {
                          setEditAccessMode("custom");
                          setEditCustomTabs(effectiveTabs.filter(id => id !== "artigos"));
                        }
                        setEditRoleModalOpen(true);
                      }}
                      className="op-refresh"
                      style={{ padding: "6px 12px", fontSize: "12px", fontWeight: 700 }}
                    >
                      ✏️ Editar Operador
                    </button>
                  )}

                  {op.status === "active" && (
                    <button
                      type="button"
                      onClick={() => void onRevokeOperator(op.id)}
                      className="op-refresh"
                      style={{ padding: "6px 12px", fontSize: "12px", color: "var(--crm-danger)", borderColor: "#ef4444" }}
                    >
                      Revogar Acesso
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL: CONVIDAR ATENDENTE */}
      {modalOpen && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(8, 6, 18, 0.82)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
          display: "grid", placeItems: "center", zIndex: 9999, padding: "20px"
        }}>
          <div className="op-card" style={{ maxWidth: "540px", width: "100%", maxHeight: "90vh", overflowY: "auto", background: "var(--crm-card)", border: "1px solid rgba(139, 92, 246, 0.35)", borderRadius: "20px", padding: "26px", display: "flex", flexDirection: "column", gap: "18px", boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", borderBottom: "1px solid var(--crm-border)", paddingBottom: "14px" }}>
              <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--grad-primary)", display: "grid", placeItems: "center" }}>
                <UserPlus size={20} color="#fff" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: "18px", color: "var(--crm-ink)" }}>Convidar Atendente para a Equipe</h3>
                <small style={{ color: "var(--crm-ink-2)" }}>Crie um login seguro para o funcionário acessar o CRM.</small>
              </div>
            </div>

            <div style={{
              padding: "12px 14px",
              borderRadius: "10px",
              background: "rgba(139, 92, 246, 0.12)",
              border: "1px solid rgba(139, 92, 246, 0.3)",
              fontSize: "12px",
              color: "var(--crm-ink-2)",
              lineHeight: 1.4
            }}>
              🔒 <strong>Segurança do Acesso:</strong> O funcionário terá seu próprio login autenticado para atender no CRM da sua empresa. Ele não terá acesso à sua conta de administrador nem precisará de WhatsApp pessoal.
            </div>

            <form onSubmit={e => void handleSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)", marginBottom: "4px" }}>
                  Nome Completo do Atendente
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: João da Silva"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)", marginBottom: "4px" }}>
                  E-mail de Acesso do Atendente
                </label>
                <input
                  type="email"
                  required
                  placeholder="joao@suaempresa.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
                />
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                  <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)" }}>
                    Senha Inicial de Acesso
                  </label>
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    style={{ background: "none", border: "none", color: "var(--crm-accent)", fontSize: "11px", fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}
                  >
                    ⚡ Gerar Senha Segura
                  </button>
                </div>
                <div style={{ position: "relative" }}>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    placeholder="Mínimo 6 caracteres"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    style={{ width: "100%", padding: "10px 40px 10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "var(--crm-muted)", cursor: "pointer" }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <small style={{ color: "var(--crm-muted)", fontSize: "11px", marginTop: "4px", display: "block" }}>
                  O atendente poderá alterar esta senha posteriormente no painel dele.
                </small>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)", marginBottom: "4px" }}>
                  Setor / Departamento (para a IA transferir automaticamente)
                </label>
                <select
                  value={department}
                  onChange={e => setDepartment(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
                >
                  {OPERATOR_DEPARTMENTS.map(dep => (
                    <option key={dep.key} value={dep.key}>
                      {dep.label} — {dep.description}
                    </option>
                  ))}
                  <option value="__custom__">Outro setor personalizado...</option>
                </select>
                {department === "__custom__" && (
                  <input
                    type="text"
                    placeholder="Digite o nome do setor (Ex: Cozinha, Ortopedia, Cobrança)"
                    value={customDepartment}
                    onChange={e => setCustomDepartment(e.target.value)}
                    style={{ width: "100%", marginTop: "8px", padding: "10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
                  />
                )}
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)", marginBottom: "4px" }}>
                  Função no Atendimento
                </label>
                <select
                  value={role}
                  onChange={e => setRole(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
                >
                  <option value="agent">Atendente Comercial (Atende conversas e assume clientes)</option>
                  <option value="admin">Supervisor (Pode visualizar todas as conversas e relatórios)</option>
                  <option value="viewer">Visualizador (Somente leitura, não envia mensagens)</option>
                </select>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px", borderRadius: "12px", background: "var(--crm-card-soft)", border: "1px solid var(--crm-border)" }}>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)" }}>
                  Áreas que este atendente poderá acessar no painel
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={() => {
                      setAccessMode("whatsapp_only");
                      setCustomTabs(["atendimentos"]);
                    }}
                    style={{
                      padding: "9px 10px",
                      borderRadius: "9px",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                      textAlign: "left",
                      background: accessMode === "whatsapp_only" ? "rgba(139, 92, 246, 0.25)" : "#120e20",
                      border: `1px solid ${accessMode === "whatsapp_only" ? "#a855f7" : "var(--crm-border)"}`,
                      color: accessMode === "whatsapp_only" ? "#f3e8ff" : "#c2bed4"
                    }}
                  >
                    💬 Somente WhatsApp (Recomendado)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccessMode("custom")}
                    style={{
                      padding: "9px 10px",
                      borderRadius: "9px",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                      textAlign: "left",
                      background: accessMode === "custom" ? "rgba(236, 72, 153, 0.2)" : "#120e20",
                      border: `1px solid ${accessMode === "custom" ? "#ec4899" : "var(--crm-border)"}`,
                      color: accessMode === "custom" ? "#fce7f3" : "#c2bed4"
                    }}
                  >
                    ⚙️ Personalizar áreas
                  </button>
                </div>

                {accessMode === "whatsapp_only" ? (
                  <small style={{ color: "#a5b4fc", fontSize: "11px" }}>
                    O operador entrará direto em <strong>Atendimentos ao Vivo</strong> para responder clientes no WhatsApp, sem acesso a configurações da loja, IA ou financeiro.
                  </small>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "4px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <small style={{ color: "var(--crm-muted)", fontSize: "11px" }}>Marque as seções liberadas:</small>
                      <button
                        type="button"
                        onClick={() => setCustomTabs(OPERATOR_AREA_OPTIONS.map(o => o.id))}
                        style={{ background: "none", border: "none", color: "var(--crm-accent)", fontSize: "11px", fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}
                      >
                        Selecionar todas
                      </button>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", maxHeight: "170px", overflowY: "auto" }}>
                      {OPERATOR_AREA_OPTIONS.map(opt => {
                        const checked = customTabs.includes(opt.id);
                        return (
                          <label
                            key={opt.id}
                            style={{
                              display: "flex",
                              alignItems: "flex-start",
                              gap: "8px",
                              padding: "7px 9px",
                              borderRadius: "8px",
                              background: checked ? "rgba(139, 92, 246, 0.14)" : "#120e20",
                              border: `1px solid ${checked ? "rgba(168, 85, 247, 0.5)" : "#2f2847"}`,
                              cursor: "pointer",
                              fontSize: "11px",
                              color: "var(--crm-ink-2)"
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTabInList(setCustomTabs, opt.id)}
                              style={{ marginTop: "2px", accentColor: "#ec4899" }}
                            />
                            <span>
                              <strong style={{ display: "block", color: "var(--crm-ink)" }}>{opt.label}</strong>
                              <span style={{ color: "var(--crm-muted)", fontSize: "10px" }}>{opt.description}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="op-refresh"
                  style={{ padding: "10px 18px", borderRadius: "10px", fontSize: "13px" }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="op-primary"
                  style={{ padding: "10px 22px", borderRadius: "10px", fontWeight: 800, fontSize: "13px" }}
                >
                  {submitting ? "Criando Acesso..." : "Confirmar e Convidar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR FUNÇÃO DO ATENDENTE */}
      {editRoleModalOpen && selectedOpToEdit && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(8, 6, 18, 0.82)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
          display: "grid", placeItems: "center", zIndex: 9999, padding: "20px"
        }}>
          <div className="op-card" style={{ maxWidth: "520px", width: "100%", maxHeight: "90vh", overflowY: "auto", background: "var(--crm-card)", border: "1px solid rgba(139, 92, 246, 0.35)", borderRadius: "20px", padding: "24px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7)" }}>
            <h3 style={{ margin: 0, fontSize: "17px", color: "var(--crm-ink)" }}>
              Editar Operador — {selectedOpToEdit.name}
            </h3>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--crm-ink-2)" }}>
              Edite o nome, o setor para roteamento automático da IA, a função e as áreas liberadas:
            </p>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)", marginBottom: "4px" }}>
                Nome do Operador
              </label>
              <input
                type="text"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                placeholder="Ex: Julia"
                style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)", marginBottom: "4px" }}>
                Setor / Departamento (IA transfere para esta pessoa)
              </label>
              <select
                value={editDepartment}
                onChange={e => setEditDepartment(e.target.value)}
                style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
              >
                {OPERATOR_DEPARTMENTS.map(dep => (
                  <option key={dep.key} value={dep.key}>
                    {dep.label} — {dep.description}
                  </option>
                ))}
                <option value="__custom__">Outro setor personalizado...</option>
              </select>
              {editDepartment === "__custom__" && (
                <input
                  type="text"
                  placeholder="Digite o nome do setor (Ex: Cozinha, RH, Estoque)"
                  value={editCustomDepartment}
                  onChange={e => setEditCustomDepartment(e.target.value)}
                  style={{ width: "100%", marginTop: "8px", padding: "10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
                />
              )}
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)", marginBottom: "4px" }}>
                Função no Atendimento
              </label>
              <select
                value={newRole}
                onChange={e => setNewRole(e.target.value)}
                style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", background: "var(--crm-card)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
              >
                <option value="agent">Atendente Comercial (Atende conversas e assume clientes)</option>
                <option value="admin">Supervisor (Pode visualizar todas as conversas e relatórios)</option>
                <option value="viewer">Visualizador (Somente leitura)</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px", borderRadius: "12px", background: "var(--crm-card-soft)", border: "1px solid var(--crm-border)" }}>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--crm-ink-2)" }}>
                Áreas permitidas no painel
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => {
                    setEditAccessMode("whatsapp_only");
                    setEditCustomTabs(["atendimentos"]);
                  }}
                  style={{
                    padding: "9px 10px",
                    borderRadius: "9px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                    textAlign: "left",
                    background: editAccessMode === "whatsapp_only" ? "rgba(139, 92, 246, 0.25)" : "#120e20",
                    border: `1px solid ${editAccessMode === "whatsapp_only" ? "#a855f7" : "var(--crm-border)"}`,
                    color: editAccessMode === "whatsapp_only" ? "#f3e8ff" : "#c2bed4"
                  }}
                >
                  💬 Somente WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => setEditAccessMode("custom")}
                  style={{
                    padding: "9px 10px",
                    borderRadius: "9px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                    textAlign: "left",
                    background: editAccessMode === "custom" ? "rgba(236, 72, 153, 0.2)" : "#120e20",
                    border: `1px solid ${editAccessMode === "custom" ? "#ec4899" : "var(--crm-border)"}`,
                    color: editAccessMode === "custom" ? "#fce7f3" : "#c2bed4"
                  }}
                >
                  ⚙️ Personalizar áreas
                </button>
              </div>

              {editAccessMode === "custom" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "4px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <small style={{ color: "var(--crm-muted)", fontSize: "11px" }}>Marque as seções liberadas:</small>
                    <button
                      type="button"
                      onClick={() => setEditCustomTabs(OPERATOR_AREA_OPTIONS.map(o => o.id))}
                      style={{ background: "none", border: "none", color: "var(--crm-accent)", fontSize: "11px", fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}
                    >
                      Selecionar todas
                    </button>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", maxHeight: "170px", overflowY: "auto" }}>
                    {OPERATOR_AREA_OPTIONS.map(opt => {
                      const checked = editCustomTabs.includes(opt.id);
                      return (
                        <label
                          key={opt.id}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "8px",
                            padding: "7px 9px",
                            borderRadius: "8px",
                            background: checked ? "rgba(139, 92, 246, 0.14)" : "#120e20",
                            border: `1px solid ${checked ? "rgba(168, 85, 247, 0.5)" : "#2f2847"}`,
                            cursor: "pointer",
                            fontSize: "11px",
                            color: "var(--crm-ink-2)"
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTabInList(setEditCustomTabs, opt.id)}
                            style={{ marginTop: "2px", accentColor: "#ec4899" }}
                          />
                          <span>
                            <strong style={{ display: "block", color: "var(--crm-ink)" }}>{opt.label}</strong>
                            <span style={{ color: "var(--crm-muted)", fontSize: "10px" }}>{opt.description}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
              <button
                type="button"
                onClick={() => setEditRoleModalOpen(false)}
                className="op-refresh"
                style={{ padding: "8px 16px", borderRadius: "8px", fontSize: "13px" }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={updatingRole}
                onClick={handleSaveRole}
                className="op-primary"
                style={{ padding: "8px 18px", borderRadius: "8px", fontWeight: 800, fontSize: "13px" }}
              >
                {updatingRole ? "Salvando..." : "Salvar Alteração"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 3.B. PAINEL EDUCATIVO: COMO FUNCIONA O ATENDIMENTO
// ============================================================================
export function HowAttendanceWorksPanel() {
  return (
    <div className="op-card" style={{
      background: "linear-gradient(135deg, rgba(30, 20, 50, 0.75), rgba(16, 12, 30, 0.95))",
      border: "1px solid rgba(139, 92, 246, 0.3)",
      borderRadius: "18px",
      padding: "22px 24px",
      display: "flex",
      flexDirection: "column",
      gap: "18px",
      marginBottom: "20px"
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", borderBottom: "1px solid var(--crm-border)", paddingBottom: "12px" }}>
        <Sparkles size={20} color="#c084fc" />
        <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "var(--crm-ink)" }}>
          Como Funciona o Atendimento no Novaes CRM IA
        </h3>
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        gap: "14px"
      }}>
        {/* Etapa 1 */}
        <div style={{
          padding: "16px",
          borderRadius: "14px",
          background: "var(--crm-card-soft)",
          border: "1px solid var(--crm-border)",
          display: "flex",
          flexDirection: "column",
          gap: "8px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{
              width: "28px", height: "28px", borderRadius: "50%",
              background: "rgba(236, 72, 153, 0.2)", color: "#ec4899",
              display: "grid", placeItems: "center", fontWeight: 800, fontSize: "13px"
            }}>1</span>
            <strong style={{ color: "var(--crm-ink)", fontSize: "14px" }}>Cliente envia mensagem</strong>
          </div>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--crm-muted)", lineHeight: 1.5 }}>
            A mensagem chega em qualquer um dos números de <strong>WhatsApp comercial</strong> da sua empresa conectados ao painel.
          </p>
        </div>

        {/* Etapa 2 */}
        <div style={{
          padding: "16px",
          borderRadius: "14px",
          background: "var(--crm-card-soft)",
          border: "1px solid var(--crm-border)",
          display: "flex",
          flexDirection: "column",
          gap: "8px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{
              width: "28px", height: "28px", borderRadius: "50%",
              background: "rgba(0, 219, 140, 0.2)", color: "#00db8c",
              display: "grid", placeItems: "center", fontWeight: 800, fontSize: "13px"
            }}>2</span>
            <strong style={{ color: "var(--crm-ink)", fontSize: "14px" }}>IA da NovaesWeb atende</strong>
          </div>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--crm-muted)", lineHeight: 1.5 }}>
            A IA responde na hora com as informações, catálogo e horários do seu negócio 24 horas por dia.
          </p>
        </div>

        {/* Etapa 3 */}
        <div style={{
          padding: "16px",
          borderRadius: "14px",
          background: "var(--crm-card-soft)",
          border: "1px solid var(--crm-border)",
          display: "flex",
          flexDirection: "column",
          gap: "8px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{
              width: "28px", height: "28px", borderRadius: "50%",
              background: "rgba(139, 92, 246, 0.2)", color: "#c4b5fd",
              display: "grid", placeItems: "center", fontWeight: 800, fontSize: "13px"
            }}>3</span>
            <strong style={{ color: "var(--crm-ink)", fontSize: "14px" }}>Funcionário assume</strong>
          </div>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--crm-muted)", lineHeight: 1.5 }}>
            Se o cliente solicitar humano ou houver assunto delicado, a IA pausa e notifica sua equipe no painel.
          </p>
        </div>

        {/* Etapa 4 */}
        <div style={{
          padding: "16px",
          borderRadius: "14px",
          background: "var(--crm-card-soft)",
          border: "1px solid var(--crm-border)",
          display: "flex",
          flexDirection: "column",
          gap: "8px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{
              width: "28px", height: "28px", borderRadius: "50%",
              background: "rgba(245, 158, 11, 0.2)", color: "#fcd34d",
              display: "grid", placeItems: "center", fontWeight: 800, fontSize: "13px"
            }}>4</span>
            <strong style={{ color: "var(--crm-ink)", fontSize: "14px" }}>Responde pelo WhatsApp da loja</strong>
          </div>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--crm-muted)", lineHeight: 1.5 }}>
            O atendente conversa pelo painel usando o WhatsApp oficial da empresa, sem precisar do celular pessoal!
          </p>
        </div>
      </div>

      <div style={{
        padding: "12px 18px",
        borderRadius: "12px",
        background: "rgba(139, 92, 246, 0.12)",
        border: "1px solid rgba(139, 92, 246, 0.3)",
        display: "flex",
        alignItems: "center",
        gap: "12px"
      }}>
        <Smartphone size={18} color="#c084fc" style={{ flexShrink: 0 }} />
        <span style={{ fontSize: "13px", color: "var(--crm-ink-2)", lineHeight: 1.5 }}>
          <strong>Acesso Flexível e Centralizado:</strong> Um atendente pode trabalhar com conversas de diferentes números de WhatsApp da mesma empresa. Os operadores <strong>não precisam</strong> de um chip ou celular exclusivo.
        </span>
      </div>
    </div>
  );
}

// ============================================================================
// 4. ABA DE INDICADORES E RELATÓRIOS EM 3 NÍVEIS (ETAPA 7)
// ============================================================================
export function ReportsAndIndicatorsSection({reports,loadingReports,onRefresh,onRequestUpgrade,featureStates}: {
  reports:ReportsPayload|null;loadingReports:boolean;onRefresh:()=>void;onRequestUpgrade:(plan:string,reason:string)=>void;featureStates:Record<string,FeatureStateItem>;
}) {
  const basic = reports?.basicIndicators;
  const comm = reports?.commercialIndicators;
  const adv = reports?.premiumAnalytics;

  const priorityMeta: Record<string, { label: string; color: string; bg: string }> = {
    urgent: { label: "Urgente", color: "#be123c", bg: "#ffe4e6" },
    high: { label: "Alta", color: "#c2410c", bg: "#ffedd5" },
    normal: { label: "Normal", color: "#6d28d9", bg: "#f5f3ff" },
    low: { label: "Baixa", color: "#475569", bg: "#f1f5f9" },
  };

  const priorityEntries = comm ? Object.entries(comm.priorityBreakdown || {}) : [];
  const priorityTotal = priorityEntries.reduce((acc, [, v]) => acc + Number(v || 0), 0) || 1;
  const tagEntries = comm ? Object.entries(comm.tagBreakdown || {}) : [];
  const tagTotal = tagEntries.reduce((acc, [, v]) => acc + Number(v || 0), 0) || 1;
  const starEntries = adv
    ? ["5", "4", "3", "2", "1"].map((k) => [k, Number(adv.starDistribution?.[k] ?? 0)] as const)
    : [];
  const starTotal = starEntries.reduce((acc, [, v]) => acc + v, 0) || 1;

  const kpiItems = basic
    ? [
        {
          label: "Total de Conversas",
          value: basic.totalConversations,
          sub: "Histórico geral",
          icon: <MessageSquare size={18} color="#6d28d9" />,
          iconBg: "#f5f3ff",
          border: "#ddd6fe",
        },
        {
          label: "Em Andamento",
          value: basic.activeConversations,
          sub: "Conversas abertas",
          icon: <Zap size={18} color="#2563eb" />,
          iconBg: "#eff6ff",
          border: "#bfdbfe",
        },
        {
          label: "Atendidas pela IA",
          value: basic.aiConversations,
          sub: "Automação 24h",
          icon: <Bot size={18} color="#7c3aed" />,
          iconBg: "#f3e8ff",
          border: "#d8b4fe",
        },
        {
          label: "Atendimento Humano",
          value: basic.humanConversations,
          sub: "Equipe da loja",
          icon: <Headphones size={18} color="#059669" />,
          iconBg: "#ecfdf5",
          border: "#a7f3d0",
        },
        {
          label: "Contatos Cadastrados",
          value: basic.totalContacts,
          sub: "Base de clientes",
          icon: <Users size={18} color="#db2777" />,
          iconBg: "#fdf2f8",
          border: "#fbcfe8",
        },
        {
          label: "Franquia Consumida",
          value: `${basic.quotaUsed} / ${basic.quotaLimit}`,
          sub: `${Math.min(100, Math.round(basic.quotaPercent ?? 0))}% do ciclo`,
          icon: <BarChart3 size={18} color="#d97706" />,
          iconBg: "#fffbeb",
          border: "#fde68a",
          progress: Math.min(100, Math.round(basic.quotaPercent ?? 0)),
        },
      ]
    : [];

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* Header moderno */}
      <header
        className="op-card"
        style={{
          padding: "22px 24px",
          borderRadius: "18px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "14px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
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
            <BarChart3 size={22} color="#ffffff" />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "21px", fontWeight: 900, color: "#0f172a" }}>
              Indicadores &amp; Relatórios Comerciais
            </h2>
            <p style={{ margin: "3px 0 0", fontSize: "13.5px", color: "#475569", fontWeight: 500 }}>
              Acompanhe em tempo real o volume de atendimentos da IA, desempenho da equipe e satisfação dos clientes.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loadingReports}
          onClick={onRefresh}
          style={{
            padding: "10px 16px",
            borderRadius: "11px",
            border: "1px solid #cbd5e1",
            background: "#f8fafc",
            color: "#0f172a",
            fontWeight: 700,
            fontSize: "13px",
            cursor: loadingReports ? "wait" : "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <RefreshCw size={15} className={loadingReports ? "animate-spin" : ""} />
          {loadingReports ? "Atualizando..." : "Atualizar Indicadores"}
        </button>
      </header>

      {/* Bloco 1: Indicadores Básicos */}
      <section
        className="op-card"
        style={{
          padding: "22px 24px",
          borderRadius: "18px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
              Indicadores Básicos de Operação
            </h3>
            <span style={{ fontSize: "12.5px", color: "#64748b" }}>
              Resumo operacional do seu WhatsApp e da IA no mês atual.
            </span>
          </div>
          <span style={{ fontSize: "11px", fontWeight: 800, padding: "4px 10px", borderRadius: "999px", background: "#f5f3ff", color: "#6d28d9", border: "1px solid #ddd6fe" }}>
            ESSENCIAL+
          </span>
        </div>

        {!featureAvailable(featureStates, "basic_indicators") || !basic ? (
          <FeatureUnavailable feature={featureStates.basic_indicators} onUpgrade={onRequestUpgrade} />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 195px), 1fr))", gap: "14px" }}>
            {kpiItems.map((item) => (
              <div
                key={item.label}
                style={{
                  padding: "16px",
                  borderRadius: "14px",
                  background: "#f8fafc",
                  border: `1px solid ${item.border}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                  <span style={{ fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>{item.label}</span>
                  <div style={{ width: "32px", height: "32px", borderRadius: "9px", background: item.iconBg, display: "grid", placeItems: "center", flexShrink: 0 }}>
                    {item.icon}
                  </div>
                </div>
                <strong style={{ fontSize: "26px", fontWeight: 900, color: "#0f172a", lineHeight: 1.1 }}>
                  {item.value}
                </strong>
                {typeof item.progress === "number" ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div style={{ height: "6px", borderRadius: "999px", background: "#e2e8f0", overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${item.progress}%`,
                          height: "100%",
                          borderRadius: "999px",
                          background: item.progress >= 90 ? "#dc2626" : item.progress >= 75 ? "#d97706" : "linear-gradient(90deg, #7c3aed, #ec4899)",
                        }}
                      />
                    </div>
                    <span style={{ fontSize: "11.5px", color: "#64748b", fontWeight: 600 }}>{item.sub}</span>
                  </div>
                ) : (
                  <span style={{ fontSize: "11.5px", color: "#64748b", fontWeight: 600 }}>{item.sub}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bloco 2: Indicadores Comerciais */}
      <section
        className="op-card"
        style={{
          padding: "22px 24px",
          borderRadius: "18px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          display: "flex",
          flexDirection: "column",
          gap: "18px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
              Indicadores Comerciais &amp; Funil
            </h3>
            <span style={{ fontSize: "12.5px", color: "#64748b" }}>
              Prioridades, etiquetas de vendas, taxa de transferência para humanos e nota média.
            </span>
          </div>
          <span style={{ fontSize: "11px", fontWeight: 800, padding: "4px 10px", borderRadius: "999px", background: "#ede9fe", color: "#6d28d9", border: "1px solid #c4b5fd" }}>
            PROFISSIONAL+
          </span>
        </div>

        {!featureAvailable(featureStates, "commercial_indicators") || !comm ? (
          <FeatureUnavailable feature={featureStates.commercial_indicators} onUpgrade={onRequestUpgrade} />
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))", gap: "12px" }}>
              <div style={{ padding: "14px 16px", borderRadius: "12px", background: "#faf5ff", border: "1px solid #ddd6fe" }}>
                <span style={{ fontSize: "12px", color: "#5b21b6", fontWeight: 700, display: "block" }}>Transferências IA → Humano</span>
                <strong style={{ fontSize: "24px", fontWeight: 900, color: "#0f172a" }}>{comm.handoffCount}</strong>
              </div>
              <div style={{ padding: "14px 16px", borderRadius: "12px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "12px", color: "#475569", fontWeight: 700, display: "block" }}>Taxa de Transferência</span>
                <strong style={{ fontSize: "24px", fontWeight: 900, color: "#0f172a" }}>{comm.handoffRate}%</strong>
              </div>
              <div style={{ padding: "14px 16px", borderRadius: "12px", background: "#fffbeb", border: "1px solid #fde68a" }}>
                <span style={{ fontSize: "12px", color: "#b45309", fontWeight: 700, display: "block" }}>Pesquisas &amp; Nota Média</span>
                <strong style={{ fontSize: "24px", fontWeight: 900, color: "#0f172a", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Star size={20} color="#f59e0b" fill="#f59e0b" /> {comm.avgSatisfaction}
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>({comm.totalSurveys} resp.)</span>
                </strong>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "16px" }}>
              {/* Prioridade */}
              <div style={{ padding: "16px", borderRadius: "14px", background: "#f8fafc", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "10px" }}>
                <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 800, color: "#0f172a" }}>Distribuição por Prioridade</h4>
                {priorityEntries.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "12.5px", color: "#64748b" }}>Sem conversas classificadas ainda.</p>
                ) : (
                  priorityEntries.map(([key, count]) => {
                    const meta = priorityMeta[key.toLowerCase()] || { label: key, color: "#334155", bg: "#e2e8f0" };
                    const pct = Math.round((Number(count || 0) / priorityTotal) * 100);
                    return (
                      <div key={key} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12.5px" }}>
                          <span style={{ padding: "2px 8px", borderRadius: "999px", background: meta.bg, color: meta.color, fontWeight: 700 }}>
                            {meta.label}
                          </span>
                          <strong style={{ color: "#0f172a" }}>{count} <span style={{ color: "#64748b", fontWeight: 600 }}>({pct}%)</span></strong>
                        </div>
                        <div style={{ height: "6px", borderRadius: "999px", background: "#e2e8f0", overflow: "hidden" }}>
                          <div style={{ width: `${pct}%`, height: "100%", borderRadius: "999px", background: meta.color }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Etiquetas */}
              <div style={{ padding: "16px", borderRadius: "14px", background: "#f8fafc", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "10px" }}>
                <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 800, color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Tag size={15} color="#7c3aed" /> Distribuição por Etiqueta
                </h4>
                {tagEntries.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "12.5px", color: "#64748b" }}>Nenhuma etiqueta aplicada nas conversas ainda.</p>
                ) : (
                  tagEntries.map(([label, count]) => {
                    const pct = Math.round((Number(count || 0) / tagTotal) * 100);
                    return (
                      <div key={label} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12.5px" }}>
                          <span style={{ color: "#1e293b", fontWeight: 700 }}>{label}</span>
                          <strong style={{ color: "#0f172a" }}>{count} <span style={{ color: "#64748b", fontWeight: 600 }}>({pct}%)</span></strong>
                        </div>
                        <div style={{ height: "6px", borderRadius: "999px", background: "#e2e8f0", overflow: "hidden" }}>
                          <div style={{ width: `${pct}%`, height: "100%", borderRadius: "999px", background: "linear-gradient(90deg, #7c3aed, #ec4899)" }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}
      </section>

      {/* Bloco 3: Relatórios Avançados */}
      <section
        className="op-card"
        style={{
          padding: "22px 24px",
          borderRadius: "18px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          display: "flex",
          flexDirection: "column",
          gap: "18px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
              Relatórios Avançados &amp; Gestão de Equipe
            </h3>
            <span style={{ fontSize: "12.5px", color: "#64748b" }}>
              CSAT detalhado por estrelas e produtividade individual de cada operador.
            </span>
          </div>
          <span style={{ fontSize: "11px", fontWeight: 800, padding: "4px 10px", borderRadius: "999px", background: "#fdf2f8", color: "#9d174d", border: "1px solid #fbcfe8" }}>
            EMPRESARIAL
          </span>
        </div>

        {!featureAvailable(featureStates, "advanced_reports") || !adv ? (
          <FeatureUnavailable feature={featureStates.advanced_reports} onUpgrade={onRequestUpgrade} />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 290px), 1fr))", gap: "16px" }}>
            {/* Análise de Satisfação */}
            {featureAvailable(featureStates, "satisfaction_analytics") ? (
              <div style={{ padding: "18px", borderRadius: "14px", background: "#f8fafc", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h4 style={{ margin: 0, fontSize: "14.5px", fontWeight: 800, color: "#0f172a" }}>Análise de Satisfação (CSAT)</h4>
                  <span style={{ padding: "4px 10px", borderRadius: "999px", background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0", fontSize: "13px", fontWeight: 900 }}>
                    {adv.csatPercent}%
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
                  {starEntries.map(([rating, count]) => {
                    const pct = Math.round((count / starTotal) * 100);
                    return (
                      <div key={rating} style={{ display: "grid", gridTemplateColumns: "68px 1fr 44px", alignItems: "center", gap: "8px", fontSize: "12.5px" }}>
                        <span style={{ fontWeight: 700, color: "#334155" }}>{rating} ★</span>
                        <div style={{ height: "7px", borderRadius: "999px", background: "#e2e8f0", overflow: "hidden" }}>
                          <div style={{ width: `${pct}%`, height: "100%", borderRadius: "999px", background: Number(rating) >= 4 ? "#10b981" : Number(rating) === 3 ? "#f59e0b" : "#ef4444" }} />
                        </div>
                        <strong style={{ textAlign: "right", color: "#0f172a" }}>{count}</strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <FeatureUnavailable feature={featureStates.satisfaction_analytics} onUpgrade={onRequestUpgrade} />
            )}

            {/* Indicadores por Atendente */}
            {featureAvailable(featureStates, "operator_indicators") ? (
              <div style={{ padding: "18px", borderRadius: "14px", background: "#f8fafc", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "10px" }}>
                <h4 style={{ margin: 0, fontSize: "14.5px", fontWeight: 800, color: "#0f172a" }}>Indicadores por Atendente</h4>
                {adv.operatorMetrics.length ? (
                  adv.operatorMetrics.map((op) => (
                    <div
                      key={op.operatorId}
                      style={{
                        padding: "12px 14px",
                        borderRadius: "12px",
                        background: "#ffffff",
                        border: "1px solid #e2e8f0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <div style={{ width: "34px", height: "34px", borderRadius: "10px", background: "#f5f3ff", color: "#6d28d9", fontWeight: 900, fontSize: "14px", display: "grid", placeItems: "center", flexShrink: 0 }}>
                          {(op.name || "A").slice(0, 1).toUpperCase()}
                        </div>
                        <div>
                          <strong style={{ display: "block", fontSize: "13.5px", color: "#0f172a" }}>{op.name}</strong>
                          <span style={{ fontSize: "12px", color: "#64748b" }}>
                            {op.conversationsHandled} conversas · {op.surveysCount} avaliações
                          </span>
                        </div>
                      </div>
                      <span style={{ padding: "4px 9px", borderRadius: "8px", background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a", fontWeight: 800, fontSize: "12px" }}>
                        ★ {op.avgRating ?? "—"}
                      </span>
                    </div>
                  ))
                ) : (
                  <p style={{ margin: 0, fontSize: "12.5px", color: "#64748b" }}>Nenhum atendente com atendimentos registrados ainda.</p>
                )}
              </div>
            ) : (
              <FeatureUnavailable feature={featureStates.operator_indicators} onUpgrade={onRequestUpgrade} />
            )}
          </div>
        )}
      </section>
    </section>
  );
}

// ============================================================================
// 5. MATRIZ DE GOVERNANÇA DE 4 ESTADOS (ETAPA 4)
// ============================================================================
export function FeatureGovernanceMatrix({
  featureStates,
  onRequestUpgrade,
}: {
  featureStates: Record<string, FeatureStateItem>;
  onRequestUpgrade: (targetPlan: string, reason: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const list = Object.values(featureStates || {});
  if (list.length === 0) return null;

  const allowedCount = list.filter((i) => i.state === "allowed").length;
  const lockedCount = list.filter((i) => i.state === "locked_by_plan").length;
  const otherCount = list.length - allowedCount - lockedCount;

  const badgeForState = (item: FeatureStateItem) => {
    if (item.state === "allowed") {
      return { bg: "#ecfdf5", border: "#10b981", color: "#047857", label: "✓ Liberado pelo plano", icon: <Check size={13} /> };
    }
    if (item.state === "locked_by_plan") {
      return { bg: "#fffbeb", border: "#f59e0b", color: "#b45309", label: `🔒 Bloqueado (${item.minPlanName})`, icon: <LockKeyhole size={13} /> };
    }
    if (item.state === "maintenance") {
      return { bg: "#eff6ff", border: "#3b82f6", color: "#1d4ed8", label: "🛠️ Indisponível (Manutenção)", icon: <Wrench size={13} /> };
    }
    return { bg: "#fff1f2", border: "#f43f5e", color: "#be123c", label: "⛔ Suspenso administrativamente", icon: <Ban size={13} /> };
  };

  return (
    <div className="op-card" style={{ display: "flex", flexDirection: "column", gap: expanded ? "16px" : "0px" }}>
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        style={{
          width: "100%",
          background: "transparent",
          border: "none",
          padding: 0,
          textAlign: "left",
          cursor: "pointer",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
            Central de Funcionalidades &amp; Direitos do Plano
          </h3>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "6px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, padding: "2px 9px", borderRadius: "999px", background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0" }}>
              ✓ {allowedCount} liberado{allowedCount === 1 ? "" : "s"}
            </span>
            {lockedCount > 0 && (
              <span style={{ fontSize: "12px", fontWeight: 700, padding: "2px 9px", borderRadius: "999px", background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a" }}>
                🔒 {lockedCount} bloqueado{lockedCount === 1 ? "" : "s"} pelo plano
              </span>
            )}
            {otherCount > 0 && (
              <span style={{ fontSize: "12px", fontWeight: 700, padding: "2px 9px", borderRadius: "999px", background: "#f1f5f9", color: "#334155", border: "1px solid #cbd5e1" }}>
                {otherCount} em manutenção/suspenso
              </span>
            )}
          </div>
        </div>

        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 14px",
            borderRadius: "10px",
            border: "1px solid #cbd5e1",
            background: "#f8fafc",
            color: "#0f172a",
            fontSize: "13px",
            fontWeight: 700,
          }}
        >
          {expanded ? (
            <>
              Recolher <ChevronUp size={16} />
            </>
          ) : (
            <>
              Ver todos ({list.length}) <ChevronDown size={16} />
            </>
          )}
        </span>
      </button>

      {expanded && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "12px", paddingTop: "6px", borderTop: "1px solid #e2e8f0" }}>
          {list.map(item => {
            const b = badgeForState(item);
            return (
              <div
                key={item.id}
                style={{
                  padding: "14px",
                  borderRadius: "12px",
                  background: item.state === "allowed" ? "#ffffff" : "#f8fafc",
                  border: `1px solid ${item.state === "allowed" ? "#e2e8f0" : b.border}`,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "10px"
                }}
              >
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", marginBottom: "6px" }}>
                    <strong style={{ color: "#0f172a", fontSize: "14px" }}>{item.name}</strong>
                  </div>
                  <p style={{ margin: 0, fontSize: "12.5px", color: "#334155", lineHeight: 1.45 }}>{item.description}</p>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginTop: "4px", flexWrap: "wrap" }}>
                  <span style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    fontSize: "11px",
                    fontWeight: 800,
                    padding: "3px 9px",
                    borderRadius: "999px",
                    background: b.bg,
                    color: b.color,
                    border: `1px solid ${b.border}`
                  }}>
                    {b.icon} {b.label}
                  </span>

                  {item.state === "locked_by_plan" && (
                    <button
                      type="button"
                      onClick={() => onRequestUpgrade(item.minPlanId, `Liberar recurso: ${item.name}`)}
                      style={{
                        padding: "5px 10px",
                        borderRadius: "8px",
                        background: "var(--grad-primary)",
                        border: "none",
                        color: "#fff",
                        fontSize: "11px",
                        fontWeight: 800,
                        cursor: "pointer"
                      }}
                    >
                      Solicitar Upgrade
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. MODAL INTERNO DE SOLICITAÇÃO DE UPGRADE (ETAPA 4 & ETAPA 8)
// ============================================================================
export function UpgradeRequestModal({
  open,
  initialPlan,
  initialNotes,
  currentPlanName,
  plans,
  pixConfig,
  onClose,
  onSubmitUpgrade,
}: {
  open: boolean;
  initialPlan: string;
  initialNotes: string;
  currentPlanName: string;
  plans: CommercialPlanItem[];
  pixConfig?: {
    keyType?: string;
    pixKey?: string;
    beneficiaryName?: string;
    bankName?: string;
    instructions?: string;
  };
  onClose: () => void;
  onSubmitUpgrade: (requestedPlan: string, notes: string) => Promise<{ ok: boolean; message?: string }>;
}) {
  const [selectedPlan, setSelectedPlan] = useState(commercialPlanId(initialPlan || "Profissional"));
  const [notes, setNotes] = useState(initialNotes || "");
  const [sending, setSending] = useState(false);
  const [doneMsg, setDoneMsg] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [copiedPix, setCopiedPix] = useState(false);
  const [wantsVipOnboarding, setWantsVipOnboarding] = useState(false);

  React.useEffect(() => {
    if (open) {
      setSelectedPlan(commercialPlanId(initialPlan || "Profissional"));
      setNotes(initialNotes || "");
      setDoneMsg("");
      setCopiedPix(false);
    }
  }, [open, initialPlan, initialNotes]);

  if (!open) return null;

  const chosenPlan = plans.find(p => p.id === selectedPlan) || plans.find(p => !p.isTrial);
  const activePixKey = pixConfig?.pixKey || "58.742.894/0001-40";
  const activeBeneficiary = pixConfig?.beneficiaryName || "NovaesWeb Soluções Digitais";
  const activeBank = pixConfig?.bankName || "Banco Inter / NuBank";

  const handleCopyPix = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(activePixKey).then(() => {
        setCopiedPix(true);
        setTimeout(() => setCopiedPix(false), 2500);
      }).catch(() => {});
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setSubmitError("");
    try {
      const basePrice = chosenPlan?.price || "139,90";
    const basePriceNum = parseFloat(basePrice.replace(",", "."));
    const finalTotalDisplay = wantsVipOnboarding
      ? (basePriceNum + 197).toFixed(2).replace(".", ",")
      : basePrice;
    const finalNotes = wantsVipOnboarding
      ? `[IMPLANTAÇÃO VIP SOLICITADA (+R$ 197,00)] Total PIX: R$ ${finalTotalDisplay} | ${notes}`
      : notes;
    const res = await onSubmitUpgrade(selectedPlan, finalNotes);
      if (res.ok) {
        setDoneMsg(res.message || "Solicitação de upgrade registrada com sucesso! Aguarde a conferência do PIX pelo administrador Master para ativação.");
      } else setSubmitError(res.message || "Não foi possível enviar a solicitação.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{
      position: "fixed",
      inset: 0,
      background: "rgba(8, 6, 18, 0.82)",
      backdropFilter: "blur(12px)",
      WebkitBackdropFilter: "blur(12px)",
      zIndex: 9999,
      display: "grid",
      placeItems: "center",
      padding: "16px"
    }}>
      <div role="dialog" aria-modal="true" aria-label="Solicitar upgrade de plano" className="op-card" style={{ maxWidth: "520px", width: "100%", background: "var(--crm-card)", border: "1px solid rgba(236, 72, 153, 0.4)", borderRadius: "20px", padding: "24px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0, fontSize: "18px", color: "var(--crm-ink)", display: "flex", alignItems: "center", gap: "8px" }}>
            <Sparkles size={20} color="var(--crm-accent)" /> Escolher plano mensal
          </h3>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", color: "var(--crm-muted)", fontSize: "18px", cursor: "pointer" }}>✕</button>
        </div>

        {submitError && <p role="alert">{submitError}</p>}
        {doneMsg ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ padding: "16px", borderRadius: "12px", background: "rgba(0,219,140,0.15)", border: "1px solid #00db8c", color: "var(--crm-success)", fontSize: "14px", lineHeight: 1.5 }}>
              ✅ <strong>{doneMsg}</strong>
              <p style={{ margin: "8px 0 0", fontSize: "12.5px", color: "#a7f3d0" }}>
                Seus dados continuam 100% preservados. O administrador Master verificará o comprovante e ativará o plano escolhido no painel.
              </p>
            </div>
            <button type="button" onClick={onClose} className="op-primary" style={{ padding: "10px", borderRadius: "10px", fontWeight: 700 }}>
              Fechar
            </button>
          </div>
        ) : (
          <form onSubmit={e => void handleConfirm(e)} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--crm-ink-2)" }}>
              Plano atual: <strong>{currentPlanName}</strong>. Faça o upgrade para continuar atendendo e vendendo no WhatsApp com inteligência artificial:
            </p>

            <label style={{ fontSize: "13px", color: "var(--crm-ink)", fontWeight: 700 }}>
              Plano Desejado
              <select
                value={selectedPlan}
                onChange={e => setSelectedPlan(e.target.value)}
                style={{ width: "100%", marginTop: "6px", padding: "11px 12px", borderRadius: "10px", background: "var(--crm-field)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "14px" }}
              >
                <option value="" disabled>Selecione um plano publicado</option>
                {plans.filter(plan => !plan.isTrial && plan.name !== currentPlanName).map(plan => <option key={plan.id} value={plan.id}>{plan.name} — R$ {plan.price}/mês ({plan.quotaLimit.toLocaleString("pt-BR")} mensagens IA · {plan.maxWhatsappConnections} WhatsApp(s) · {plan.maxOperators} operador(es))</option>)}
              </select>
            </label>

                        {/* Opção de Implantação VIP */}
            <div
              onClick={() => setWantsVipOnboarding(!wantsVipOnboarding)}
              style={{
                background: wantsVipOnboarding ? "linear-gradient(135deg, rgba(234, 179, 8, 0.15), rgba(168, 85, 247, 0.15))" : "rgba(255, 255, 255, 0.03)",
                border: wantsVipOnboarding ? "1px solid #facc15" : "1px solid var(--crm-border)",
                borderRadius: "12px",
                padding: "12px 14px",
                cursor: "pointer",
                display: "flex",
                alignItems: "flex-start",
                gap: "12px",
                transition: "all 0.2s ease"
              }}
            >
              <input
                type="checkbox"
                checked={wantsVipOnboarding}
                onChange={e => setWantsVipOnboarding(e.target.checked)}
                style={{ marginTop: "3px", width: "16px", height: "16px", accentColor: "#facc15", cursor: "pointer" }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
                  <strong style={{ color: wantsVipOnboarding ? "#fef08a" : "#fff", fontSize: "13px" }}>
                    ⭐ Quero Implantação VIP da equipe NovaesWeb
                  </strong>
                  <span style={{ fontSize: "12px", fontWeight: 800, color: "#facc15" }}>+ R$ 197,00 (taxa única)</span>
                </div>
                <small style={{ color: "var(--crm-ink-2)", fontSize: "11.5px", display: "block", marginTop: "4px", lineHeight: 1.35 }}>
                  Nossos especialistas cadastram todo seu cardápio/tabela de serviços, configuram a persona da sua IA e entregam seu WhatsApp pronto para atender em até 24h úteis.
                </small>
              </div>
            </div>

            {/* Box de Pagamento PIX e Instruções do Master */}
            <div style={{
              background: "rgba(139, 92, 246, 0.08)",
              border: "1px solid rgba(139, 92, 246, 0.35)",
              borderRadius: "14px",
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "10px"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--crm-ink)" }}>
                  Valor do Pagamento PIX: <strong style={{ color: "var(--crm-accent)", fontSize: "16px" }}>R$ {wantsVipOnboarding ? ((Number(String(chosenPlan?.price || "139,90").replace(/\./g, "").replace(",", ".")) || 139.9) + 197).toFixed(2).replace(".", ",") : (chosenPlan?.price || "139,90")}</strong>{wantsVipOnboarding ? " (Plano + Implantação VIP)" : "/mês"}
                </span>
                <span style={{ fontSize: "11px", padding: "3px 8px", borderRadius: "6px", background: "rgba(236,72,153,0.2)", color: "var(--crm-accent)", fontWeight: 700 }}>
                  Aprovação pelo Master
                </span>
              </div>

              <div style={{ background: "#110e1e", borderRadius: "10px", padding: "10px 14px", border: "1px dashed var(--crm-border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                <div>
                  <small style={{ color: "var(--crm-muted)", fontSize: "11px", display: "block" }}>Chave PIX (Oficial):</small>
                  <strong style={{ color: "var(--crm-ink-2)", fontSize: "13px", letterSpacing: "0.5px" }}>{activePixKey}</strong>
                  <small style={{ color: "#857f9d", fontSize: "11px", display: "block", marginTop: "2px" }}>{activeBeneficiary} · {activeBank}</small>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPix}
                  style={{
                    background: copiedPix ? "#00db8c" : "var(--grad-primary)",
                    color: "#fff",
                    border: "none",
                    borderRadius: "8px",
                    padding: "8px 12px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    transition: "all 0.2s ease"
                  }}
                >
                  <Copy size={13} /> {copiedPix ? "Copiado!" : "Copiar Chave"}
                </button>
              </div>

              <p style={{ margin: 0, fontSize: "12px", color: "#b9b4cc", lineHeight: 1.4 }}>
                ℹ️ <strong>Como funciona a liberação:</strong> Realize o PIX de R$ {chosenPlan?.price || "139,90"} e confirme a solicitação abaixo. O administrador Master irá conferir o recebimento no banco e ativar o plano escolhido após a confirmação.
              </p>
            </div>

            <label style={{ fontSize: "13px", color: "var(--crm-ink)", fontWeight: 700 }}>
              Nome de quem realizou o PIX ou comprovante (opcional)
              <textarea
                rows={2}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Ex.: PIX realizado por João Silva / Comprovante enviado via WhatsApp"
                style={{ width: "100%", marginTop: "6px", padding: "10px 12px", borderRadius: "10px", background: "var(--crm-field)", border: "1px solid var(--crm-border)", color: "var(--crm-ink)", fontSize: "13px" }}
              />
            </label>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button type="button" onClick={onClose} className="op-refresh">Cancelar</button>
              <button type="submit" disabled={sending || !plans.some(plan => !plan.isTrial && plan.id === selectedPlan && plan.name !== currentPlanName)} className="op-primary" style={{ padding: "10px 20px", borderRadius: "10px", fontWeight: 800 }}>
                {sending ? "Enviando..." : "Confirmar Pagamento e Solicitar Ativação"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}


// ============================================================================
// RECARGA DE MENSAGENS E ALERTAS DE CONSUMO (80%, 90%, 100%)
// ============================================================================

export type RechargePackage = {
  packagesCount: number;
  messages: number;
  price: string;
  priceValue: number;
  label: string;
};

export const DEFAULT_RECHARGE_PACKAGES: RechargePackage[] = [
  { packagesCount: 1, messages: 100, price: "20,00", priceValue: 20, label: "100 mensagens adicionais" },
  { packagesCount: 2, messages: 200, price: "40,00", priceValue: 40, label: "200 mensagens adicionais" },
  { packagesCount: 5, messages: 500, price: "90,00", priceValue: 90, label: "500 mensagens (Combo especial)" },
];

export function ConsumptionAlertBanner({
  quotaUsed,
  quotaLimit,
  rechargeBalance = 0,
  onBuyRecharge
}: {
  quotaUsed: number;
  quotaLimit: number;
  rechargeBalance?: number;
  onBuyRecharge: () => void;
}) {
  const effectiveTotal = quotaLimit + rechargeBalance;
  const percent = effectiveTotal > 0 ? Math.min(100, Math.round((quotaUsed / effectiveTotal) * 100)) : 0;

  if (percent < 80) return null;

  const isExhausted = percent >= 100;
  const isCritical = percent >= 90 && !isExhausted;

  const bgColor = isExhausted ? "rgba(239, 68, 68, 0.15)" : isCritical ? "rgba(249, 115, 22, 0.15)" : "rgba(234, 179, 8, 0.15)";
  const borderColor = isExhausted ? "rgba(239, 68, 68, 0.4)" : isCritical ? "rgba(249, 115, 22, 0.4)" : "rgba(234, 179, 8, 0.4)";
  const textColor = isExhausted ? "#fca5a5" : isCritical ? "#fdba74" : "#fde047";
  const title = isExhausted
    ? "⚠️ Franquia de Mensagens Esgotada (100%)"
    : isCritical
      ? "⚡ Atenção: 90% das Mensagens Consumidas"
      : "ℹ️ Alerta de Consumo: 80% das Mensagens Utilizadas";

  const message = isExhausted
    ? "Você consumiu todas as mensagens da sua franquia. Novos envios automáticos da IA estão pausados para proteger sua conta. Compre uma recarga para reativar o atendimento imediatamente."
    : isCritical
      ? "Restam menos de 10% da sua franquia de mensagens. Compre uma recarga adicional para não interromper os atendimentos automáticos da IA."
      : "Você já utilizou 80% da sua franquia mensal. Seus atendimentos continuam ativos normalmente.";

  return (
    <div style={{
      background: bgColor,
      border: `1px solid ${borderColor}`,
      borderRadius: "14px",
      padding: "16px 20px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "16px",
      flexWrap: "wrap",
      marginBottom: "20px"
    }}>
      <div style={{ flex: "1 1 300px" }}>
        <strong style={{ color: textColor, fontSize: "15px", display: "block", marginBottom: "4px" }}>
          {title}
        </strong>
        <p style={{ margin: 0, fontSize: "13px", color: "var(--crm-ink-2)", lineHeight: 1.5 }}>
          {message}
        </p>
      </div>
      <button
        type="button"
        onClick={onBuyRecharge}
        style={{
          background: "var(--grad-primary)",
          color: "#fff",
          border: "none",
          borderRadius: "10px",
          padding: "10px 18px",
          fontWeight: 700,
          fontSize: "13px",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: "8px",
          boxShadow: "0 4px 14px rgba(236, 72, 153, 0.4)"
        }}
      >
        <Sparkles size={16} /> Comprar mais mensagens
      </button>
    </div>
  );
}

export function RechargeMessagesModal({
  open,
  onClose,
  tenantId,
  currentBalance = 0,
  pixConfig,
  onRechargeSubmitted
}: {
  open: boolean;
  onClose: () => void;
  tenantId: string;
  currentBalance?: number;
  pixConfig?: {
    keyType?: string;
    pixKey?: string;
    beneficiaryName?: string;
    bankName?: string;
    instructions?: string;
  };
  onRechargeSubmitted?: () => void;
}) {
  const [selectedPackages, setSelectedPackages] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clientNotes, setClientNotes] = useState<string>("");
  const [copiedKey, setCopiedKey] = useState<boolean>(false);

  if (!open) return null;

  const currentPkg = DEFAULT_RECHARGE_PACKAGES.find(p => p.packagesCount === selectedPackages) || DEFAULT_RECHARGE_PACKAGES[0];

  const activePixKey = pixConfig?.pixKey || "58.742.894/0001-40";
  const activeBeneficiary = pixConfig?.beneficiaryName || "NovaesWeb Soluções Digitais";
  const activeBank = pixConfig?.bankName || "Banco Inter / NuBank";
  const activeInstructions = pixConfig?.instructions || "Após realizar o PIX, clique no botão abaixo para registrar o pedido. O administrador Master confirmará o recebimento e liberará seus créditos imediatamente.";

  const handleCopyPix = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(activePixKey).then(() => {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2500);
      }).catch(() => {});
    }
  };

  const handleConfirmRecharge = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const txId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const res = await fetch("/api/crm/operator/features", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          action: "buy_recharge",
          packagesCount: currentPkg.packagesCount,
          txId,
          paymentMethod: "pix",
          clientNotes
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "Erro ao solicitar recarga.");
      }

      setSuccessMsg(data.message || `Solicitação de recarga de ${currentPkg.messages} mensagens registrada com sucesso! Aguarde a conferência do PIX pelo administrador Master.`);
      onRechargeSubmitted?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Falha ao solicitar recarga.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: "fixed",
      inset: 0,
      background: "rgba(8, 6, 18, 0.82)",
      backdropFilter: "blur(12px)",
      WebkitBackdropFilter: "blur(12px)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 9999,
      padding: "16px"
    }}>
      <div style={{
        background: "var(--crm-card)",
        border: "1px solid rgba(139, 92, 246, 0.35)",
        borderRadius: "20px",
        padding: "24px",
        maxWidth: "540px",
        width: "100%",
        maxHeight: "92vh",
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        gap: "18px",
        boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7)"
      }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{
              width: "42px",
              height: "42px",
              borderRadius: "12px",
              background: "var(--grad-primary)",
              display: "grid",
              placeItems: "center"
            }}>
              <Sparkles size={22} color="#fff" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: "19px", fontWeight: 800, color: "var(--crm-ink)" }}>
                Comprar Recarga de Mensagens
              </h3>
              <span style={{ fontSize: "12px", color: "var(--crm-muted)" }}>
                Mensagens adicionais de IA aprovadas manualmente pelo Master
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--crm-muted)",
              fontSize: "20px",
              cursor: "pointer",
              padding: "4px 8px"
            }}
          >
            ✕
          </button>
        </div>

        {/* Saldo Atual */}
        <div style={{
          background: "var(--crm-card-soft)",
          border: "1px solid var(--crm-border)",
          borderRadius: "12px",
          padding: "12px 16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}>
          <span style={{ fontSize: "13px", color: "#c9bede" }}>Saldo de Recargas Vigente:</span>
          <strong style={{ fontSize: "16px", color: "var(--crm-success)" }}>{currentBalance} mensagens</strong>
        </div>

        {successMsg ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px", padding: "12px 0" }}>
            <div style={{
              background: "rgba(0, 219, 140, 0.15)",
              border: "1px solid #00db8c",
              borderRadius: "14px",
              padding: "18px",
              color: "var(--crm-success)",
              fontSize: "14px",
              display: "flex",
              alignItems: "flex-start",
              gap: "12px",
              lineHeight: 1.5
            }}>
              <CheckCircle2 size={24} color="var(--crm-success)" style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <strong style={{ display: "block", color: "var(--crm-ink)", fontSize: "15px", marginBottom: "4px" }}>
                  Solicitação Registrada com Sucesso!
                </strong>
                <span>{successMsg}</span>
              </div>
            </div>

            <div style={{
              background: "rgba(245, 158, 11, 0.12)",
              border: "1px solid rgba(245, 158, 11, 0.3)",
              borderRadius: "12px",
              padding: "14px",
              fontSize: "12px",
              color: "var(--crm-warn)",
              lineHeight: 1.5
            }}>
              ⏳ <strong>Como funciona a liberação:</strong> O administrador do Painel Master foi notificado. Assim que ele conferir o comprovante PIX no extrato, os créditos serão ativados automaticamente na sua conta.
            </div>

            <button
              type="button"
              onClick={onClose}
              style={{
                background: "var(--grad-primary)",
                color: "#fff",
                border: "none",
                borderRadius: "10px",
                padding: "12px",
                fontWeight: 700,
                cursor: "pointer",
                marginTop: "6px"
              }}
            >
              Concluir e Voltar
            </button>
          </div>
        ) : (
          <>
            {/* 1. Escolha do Pacote */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <span style={{ fontSize: "13px", color: "var(--crm-ink)", fontWeight: 700 }}>1. Escolha a quantidade de créditos:</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "8px" }}>
                {DEFAULT_RECHARGE_PACKAGES.map(pkg => (
                  <div
                    key={pkg.packagesCount}
                    onClick={() => setSelectedPackages(pkg.packagesCount)}
                    style={{
                      border: selectedPackages === pkg.packagesCount ? "2px solid #ec4899" : "1px solid rgba(255, 255, 255, 0.1)",
                      background: selectedPackages === pkg.packagesCount ? "rgba(236, 72, 153, 0.14)" : "rgba(255, 255, 255, 0.02)",
                      borderRadius: "12px",
                      padding: "12px 16px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      cursor: "pointer",
                      transition: "all 0.15s"
                    }}
                  >
                    <div>
                      <strong style={{ color: "var(--crm-ink)", fontSize: "14px", display: "block" }}>
                        {pkg.messages} mensagens da IA
                      </strong>
                      <span style={{ fontSize: "12px", color: "var(--crm-ink-2)" }}>
                        {pkg.packagesCount === 1 ? "1 recarga avulsa" : `${pkg.packagesCount} recargas combinadas`}
                      </span>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <strong style={{ color: "var(--crm-success)", fontSize: "17px", display: "block" }}>
                        R$ {pkg.price}
                      </strong>
                      <span style={{ fontSize: "11px", color: "var(--crm-muted)" }}>Pagamento PIX</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 2. Caixa Oficial de Pagamento PIX */}
            <div style={{
              background: "rgba(139, 92, 246, 0.08)",
              border: "1px solid rgba(139, 92, 246, 0.28)",
              borderRadius: "14px",
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "12px"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "13px", fontWeight: 800, color: "var(--crm-ink)" }}>
                  2. Dados para Transferência PIX:
                </span>
                <span style={{
                  background: "rgba(0, 219, 140, 0.18)",
                  border: "1px solid #00db8c",
                  color: "var(--crm-success)",
                  padding: "2px 8px",
                  borderRadius: "6px",
                  fontSize: "12px",
                  fontWeight: 800
                }}>
                  Valor: R$ {currentPkg.price}
                </span>
              </div>

              {/* Chave PIX com botão Copiar */}
              <div style={{
                background: "var(--crm-card-soft)",
                border: "1px solid var(--crm-border)",
                borderRadius: "10px",
                padding: "10px 14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px"
              }}>
                <div style={{ overflow: "hidden" }}>
                  <span style={{ fontSize: "11px", color: "var(--crm-muted)", display: "block" }}>
                    Chave PIX Oficial ({pixConfig?.keyType?.toUpperCase() || "CNPJ"}):
                  </span>
                  <strong style={{ color: "var(--crm-ink)", fontSize: "14px", wordBreak: "break-all" }}>
                    {activePixKey}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPix}
                  style={{
                    background: copiedKey ? "rgba(0, 219, 140, 0.2)" : "rgba(236, 72, 153, 0.2)",
                    border: `1px solid ${copiedKey ? "#00db8c" : "#ec4899"}`,
                    color: copiedKey ? "#00db8c" : "#f472b6",
                    padding: "6px 12px",
                    borderRadius: "8px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    whiteSpace: "nowrap"
                  }}
                >
                  {copiedKey ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedKey ? "Copiado!" : "Copiar"}</span>
                </button>
              </div>

              <div style={{ fontSize: "12px", color: "var(--crm-ink-2)", display: "flex", flexDirection: "column", gap: "3px" }}>
                <span><strong>Favorecido:</strong> {activeBeneficiary}</span>
                {activeBank && <span><strong>Instituição:</strong> {activeBank}</span>}
              </div>

              <p style={{ margin: 0, fontSize: "11px", color: "var(--crm-muted)", lineHeight: 1.4 }}>
                {activeInstructions}
              </p>
            </div>

            {/* 3. Identificação do Pagamento */}
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "12px", color: "var(--crm-ink-2)", fontWeight: 700 }}>
                Nome do titular do PIX ou observação (opcional):
              </label>
              <input
                type="text"
                value={clientNotes}
                onChange={e => setClientNotes(e.target.value)}
                placeholder="Ex.: PIX feito por João / Final 4567"
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  background: "var(--crm-card)",
                  border: "1px solid var(--crm-border)",
                  color: "var(--crm-ink)",
                  fontSize: "13px"
                }}
              />
            </div>

            {errorMsg && (
              <div style={{
                background: "rgba(239, 68, 68, 0.15)",
                border: "1px solid #ef4444",
                borderRadius: "10px",
                padding: "10px 14px",
                color: "var(--crm-danger)",
                fontSize: "13px"
              }}>
                {errorMsg}
              </div>
            )}

            {/* Ações */}
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "4px" }}>
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                style={{
                  background: "var(--crm-card-soft)",
                  border: "1px solid var(--crm-border)",
                  color: "var(--crm-ink)",
                  borderRadius: "10px",
                  padding: "10px 18px",
                  fontWeight: 600,
                  fontSize: "13px",
                  cursor: "pointer"
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmRecharge}
                disabled={loading}
                style={{
                  background: "var(--grad-primary)",
                  border: "none",
                  color: "#fff",
                  borderRadius: "10px",
                  padding: "10px 22px",
                  fontWeight: 800,
                  fontSize: "14px",
                  cursor: loading ? "wait" : "pointer",
                  boxShadow: "0 4px 16px rgba(236, 72, 153, 0.4)"
                }}
              >
                {loading ? "Registrando..." : `Já Fiz o PIX / Solicitar Créditos`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function RechargeHistoryTable({
  recharges = []
}: {
  recharges?: Array<{
    id: string;
    packagesCount: number;
    messagesAdded: number;
    pricePaid: number;
    purchasedAt: string;
    status: string;
    paymentMethod?: string;
    txId?: string;
  }>;
}) {
  return (
    <div className="op-card" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
        <div>
          <h4 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "var(--crm-ink)" }}>
            Histórico de Recargas Adicionais
          </h4>
          <span style={{ fontSize: "12px", color: "var(--crm-muted)" }}>
            Registro auditado de pacotes extras de mensagens contratados
          </span>
        </div>
      </div>

      {recharges.length === 0 ? (
        <div style={{
          textAlign: "center",
          padding: "28px 16px",
          color: "var(--crm-muted)",
          fontSize: "13px",
          background: "var(--crm-card-soft)",
          borderRadius: "12px",
          border: "1px dashed var(--crm-border)"
        }}>
          Nenhuma recarga adicional realizada até o momento. As recargas de mensagens (R$ 20 = 100 msgs) aparecem aqui assim que confirmadas.
        </div>
      ) : (
        <div className="op-table-wrapper" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.1)", color: "var(--crm-muted)" }}>
                <th style={{ padding: "10px 12px" }}>Data / Hora</th>
                <th style={{ padding: "10px 12px" }}>Mensagens</th>
                <th style={{ padding: "10px 12px" }}>Valor Pago</th>
                <th style={{ padding: "10px 12px" }}>Método</th>
                <th style={{ padding: "10px 12px" }}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {recharges.map(rec => (
                <tr key={rec.id} style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.04)", color: "var(--crm-ink)" }}>
                  <td style={{ padding: "10px 12px", color: "#c9bede" }}>
                    {rec.purchasedAt ? new Date(rec.purchasedAt).toLocaleString("pt-BR") : "—"}
                  </td>
                  <td style={{ padding: "10px 12px", fontWeight: 700, color: "var(--crm-accent)" }}>
                    +{rec.messagesAdded} mensagens
                  </td>
                  <td style={{ padding: "10px 12px", fontWeight: 700, color: "var(--crm-success)" }}>
                    R$ {Number(rec.pricePaid || 0).toFixed(2).replace(".", ",")}
                  </td>
                  <td style={{ padding: "10px 12px", textTransform: "uppercase", fontSize: "11px", color: "var(--crm-muted)" }}>
                    {rec.paymentMethod || "Pix"}
                  </td>
                  <td style={{ padding: "10px 12px" }}>
                    <span style={{
                      padding: "3px 8px",
                      borderRadius: "6px",
                      fontSize: "11px",
                      fontWeight: 700,
                      background: rec.status === "paid" ? "rgba(0, 219, 140, 0.15)" : rec.status === "rejected" ? "rgba(239, 68, 68, 0.15)" : "rgba(245, 158, 11, 0.15)",
                      color: rec.status === "paid" ? "#00db8c" : rec.status === "rejected" ? "#fca5a5" : "#fcd34d",
                      border: `1px solid ${rec.status === "paid" ? "rgba(0, 219, 140, 0.3)" : rec.status === "rejected" ? "rgba(239, 68, 68, 0.3)" : "rgba(245, 158, 11, 0.3)"}`
                    }}>
                      {rec.status === "paid" ? "✅ Aprovado" : rec.status === "rejected" ? "❌ Recusado" : "⏳ Aguardando Aprovação (PIX)"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
