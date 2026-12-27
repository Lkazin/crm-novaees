"use client";

// Secao "Planos Comerciais & Franquias de IA" do Painel Master.
//
// Extraida de src/app/admin/page.tsx (bloco `currentNav === "plans"`) para
// reduzir o arquivo de 7.294 linhas. A marcacao e os estilos sao os mesmos do
// bloco original; a unica mudanca e que os dados e callbacks chegam por props
// em vez de fecharem sobre o escopo do componente AdminCRM.

import { PlanPricing } from "../PlanPricing";
import { Check, Copy, Eye, Trash2, Edit3, Zap } from "lucide-react";
import type { PlanItem, MasterClient } from "./master-types";

export type PlansSectionProps = {
  plans: PlanItem[];
  clients: MasterClient[];
  clientCountsMap: Record<string, number>;
  planDistribution: Record<string, number>;
  onViewEnrolledStores: (plan: PlanItem) => void;
  onOpenEditPlan: (plan: PlanItem) => void;
  onOpenDuplicate: (plan: PlanItem) => void;
  onTogglePlanStatus: (plan: PlanItem) => void;
  onDeletePlan: (plan: PlanItem) => void;
  onDiscardDraft: (planId: string) => void;
  onOpenAssignModal: (client: MasterClient) => void;
};

export function PlansSection({
  plans,
  clients,
  clientCountsMap,
  planDistribution,
  onViewEnrolledStores,
  onOpenEditPlan,
  onOpenDuplicate,
  onTogglePlanStatus,
  onDeletePlan,
  onDiscardDraft,
  onOpenAssignModal,
}: PlansSectionProps) {
  return (
    <section>
      <div style={{
        background: "linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)",
        border: "1px solid #ddd6fe",
        borderRadius: "14px",
        padding: "16px 20px",
        marginBottom: "24px",
        display: "flex",
        alignItems: "center",
        gap: "12px"
      }}>
        <Zap size={22} color="#7c3aed"/>
        <div style={{fontSize: "14px", color: "#334155", lineHeight: "1.5"}}>
          <strong style={{color: "#4c1d95"}}>Sincronização Automática Master:</strong> Ao editar um plano e confirmar a aplicação, as novas cotas e recursos são refletidos automaticamente em todas as lojas vinculadas elegíveis, preservando com segurança as exceções contratuais individuais.
        </div>
      </div>

      <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: "20px", marginBottom: "28px"}}>
        {plans.map(p => {
          const enrolled = clientCountsMap[p.id] ?? planDistribution[p.name] ?? 0;
          const isActive = p.isActive !== false;
          return (
            <div key={p.id} className="op-card" style={{
              padding: "20px",
              borderRadius: "16px",
              border: p.isPopular ? "2px solid #7c3aed" : "1px solid #e2e8f0",
              background: p.isPopular ? "linear-gradient(180deg, #faf8ff 0%, #ffffff 42%)" : "#ffffff",
              position: "relative"
            }}>
              <div style={{display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px", gap: "8px"}}>
                <div>
                  <div style={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                    <strong style={{fontSize: "17px", color: "#0f172a"}}>{p.name}</strong>
                    {p.isPopular && (
                      <span style={{fontSize: "10px", fontWeight: 800, color: "#6d28d9", background: "#f5f3ff", border: "1px solid #ddd6fe", padding: "2px 7px", borderRadius: "999px"}}>RECOMENDADO</span>
                    )}
                  </div>
                  <div style={{fontSize: "12px", color: "#64748b", marginTop: "2px"}}>ID: {p.id}</div>
                </div>
                <span style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  padding: "3px 9px",
                  borderRadius: "999px",
                  color: isActive ? "#047857" : "#be123c",
                  border: `1px solid ${isActive ? "#a7f3d0" : "#fecdd3"}`,
                  background: isActive ? "#ecfdf5" : "#fff1f2"
                }}>{isActive ? "ATIVO" : "INATIVO"}</span>
              </div>

              <PlanPricing price={p.price} trial={p.id === "crm-trial"} />

              <p style={{fontSize: "13px", color: "#475569", lineHeight: "1.5", marginBottom: "14px", minHeight: "54px"}}>{p.description}</p>

              <div style={{display: "grid", gap: "6px", marginBottom: "16px", fontSize: "12.5px", color: "#0f172a"}}>
                <div style={{display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px"}}>
                  <span style={{color: "#64748b"}}>{p.id === "crm-trial" ? "Respostas IA / 7 dias" : "Respostas IA / mês"}</span>
                  <strong>{p.quotaLimit.toLocaleString("pt-BR")}</strong>
                </div>
                <div style={{display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px"}}>
                  <span style={{color: "#64748b"}}>WhatsApp conectados</span>
                  <strong>{p.maxWhatsAppConnections ?? 1}</strong>
                </div>
                <div style={{display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px"}}>
                  <span style={{color: "#64748b"}}>Operadores</span>
                  <strong>{p.maxOperators ?? 1}</strong>
                </div>
                <div style={{display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px"}}>
                  <span style={{color: "#64748b"}}>Recursos técnicos</span>
                  <strong>{(p.allowedFeatures ?? p.features).length} de 18</strong>
                </div>
                <div style={{display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px"}}>
                  <span style={{color: "#64748b"}}>Lojas neste plano</span>
                  <strong>{enrolled}</strong>
                </div>
              </div>

              {p.hasDraft && (
                <div style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#b45309",
                  background: "#fffbeb",
                  border: "1px dashed #f59e0b",
                  borderRadius: "8px",
                  padding: "6px 10px",
                  marginBottom: "12px",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px"
                }}>
                  RASCUNHO PENDENTE
                </div>
              )}

              <div style={{display: "flex", flexWrap: "wrap", gap: "8px"}}>
                <button
                  type="button"
                  className="op-btn op-btn-ghost"
                  onClick={() => onViewEnrolledStores(p)}
                  style={{fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px"}}
                >
                  <Eye size={13}/> Ver Lojas ({enrolled})
                </button>
                <button
                  type="button"
                  className="op-btn op-btn-primary"
                  onClick={() => onOpenEditPlan(p)}
                  style={{fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px"}}
                >
                  <Edit3 size={13}/> Editar
                </button>
                <button
                  type="button"
                  className="op-btn op-btn-ghost"
                  onClick={() => onOpenDuplicate(p)}
                  style={{fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px"}}
                >
                  <Copy size={13}/> Duplicar
                </button>
                <button
                  type="button"
                  className="op-btn op-btn-ghost"
                  onClick={() => onTogglePlanStatus(p)}
                  style={{fontSize: "12px", padding: "7px 10px"}}
                >
                  {isActive ? "Desativar" : "Ativar"}
                </button>
                {p.hasDraft && (
                  <button
                    type="button"
                    className="op-btn op-btn-ghost"
                    onClick={() => onDiscardDraft(p.id)}
                    style={{fontSize: "12px", padding: "7px 10px"}}
                  >
                    Descartar rascunho
                  </button>
                )}
                <button
                  type="button"
                  className="op-btn op-btn-ghost"
                  onClick={() => onDeletePlan(p)}
                  style={{fontSize: "12px", padding: "7px 10px", color: "#dc2626", borderColor: "#fecaca", background: "#fef2f2", display: "flex", alignItems: "center", gap: "5px"}}
                >
                  <Trash2 size={13}/> Excluir
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="op-card" style={{padding: "20px", borderRadius: "16px"}}>
        <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px"}}>
          <div>
            <strong style={{fontSize: "15px", color: "#0f172a"}}>Tabela de Exceções Contratuais</strong>
            <p style={{fontSize: "12px", color: "#64748b", margin: "2px 0 0"}}>Lojas com contrato personalizado, fora do padrão do plano.</p>
          </div>
        </div>
        {clients.filter(c => Boolean(c.plan.customQuotaOverride)).length === 0 ? (
          <p style={{fontSize: "13px", color: "#64748b", margin: 0}}>Nenhuma exceção contratual registrada.</p>
        ) : (
          <div style={{display: "grid", gap: "10px"}}>
            {clients.filter(c => Boolean(c.plan.customQuotaOverride)).map(c => {
              const hasException = Boolean(c.plan.customQuotaOverride);
              return (
                <div key={c.id} style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  background: "#f8fafc"
                }}>
                  <div>
                    <strong style={{fontSize: "13px", color: "#0f172a"}}>{c.name}</strong>
                    <div style={{fontSize: "11.5px", color: "#475569"}}>
                      Plano {c.plan.name} · Franquia personalizada: {c.plan.customQuotaOverride} mensagens
                    </div>
                    {c.plan.exceptionReason && (
                      <div style={{fontSize: "11.5px", color: "#b45309", marginTop: "2px"}}>Motivo: {c.plan.exceptionReason}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="op-btn op-btn-ghost"
                    onClick={() => onOpenAssignModal(c)}
                    style={{fontSize: "12px", padding: "7px 10px", flexShrink: 0, display: "inline-flex", alignItems: "center", gap: "5px"}}
                  >
                    {hasException ? <><Check size={13}/> Alterar Plano</> : "Alterar Plano"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
