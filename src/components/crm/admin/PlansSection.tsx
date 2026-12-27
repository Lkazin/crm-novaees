"use client";

import { PlanPricing } from "../PlanPricing";
import { Check, Copy, Eye, Trash2, Edit3, Zap, Bot, Sparkles, Crown, Wrench } from "lucide-react";
import {
  AI_INTELLIGENCE_TIERS,
  AI_INTELLIGENCE_TIER_LIST,
  resolvePlanAiTier,
  resolvePlanSetupFee,
  isPlanFairUseUnlimited,
} from "@/lib/crm/commercial-catalog";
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

function isZeroFee(fee: string): boolean {
  const numeric = Number(fee.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""));
  return !Number.isFinite(numeric) || numeric <= 0;
}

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
      {/* Banner explicativo do novo modelo estrutural + implantação */}
      <div style={{
        background: "linear-gradient(135deg, #f5f3ff 0%, #fdf2f8 100%)",
        border: "1px solid #ddd6fe",
        borderRadius: "14px",
        padding: "16px 20px",
        marginBottom: "22px",
        display: "flex",
        alignItems: "center",
        gap: "12px"
      }}>
        <Zap size={22} color="#7c3aed" style={{ flexShrink: 0 }} />
        <div style={{ fontSize: "13.5px", color: "#334155", lineHeight: "1.5" }}>
          <strong style={{ color: "#4c1d95" }}>Modelo Estrutural por Recursos + Nível de IA:</strong>{" "}
          Cada plano combina capacidade (WhatsApps e operadores), recursos liberados, nível de inteligência da IA, mensalidade fixa e <strong>taxa de implantação única editável</strong>. Clique em <strong>Editar</strong> em qualquer plano para ajustar o valor da implantação e da mensalidade quando desejar.
        </div>
      </div>

      {/* BLOCO 1: MATRIZ DOS 3 NÍVEIS DE INTELIGÊNCIA DA IA */}
      <div style={{ marginBottom: "26px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
          <Sparkles size={17} color="#7c3aed" />
          <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
            Níveis de Inteligência da IA
          </h2>
          <span style={{ fontSize: "12px", color: "#64748b" }}>
            · Vinculados aos planos estruturais abaixo
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px" }}>
          {AI_INTELLIGENCE_TIER_LIST.map(tier => {
            const TierIcon = tier.id === "completa" ? Crown : tier.id === "vendedora" ? Sparkles : Bot;
            return (
              <div
                key={tier.id}
                className="op-card"
                style={{
                  padding: "18px",
                  borderRadius: "14px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                  border: `1px solid ${tier.badgeBorder}`
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                  <span style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "4px 10px",
                    borderRadius: "999px",
                    fontSize: "12px",
                    fontWeight: 800,
                    background: tier.badgeBg,
                    color: tier.badgeColor,
                    border: `1px solid ${tier.badgeBorder}`
                  }}>
                    <TierIcon size={13} />
                    {tier.label}
                  </span>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#64748b" }}>
                    Plano {tier.recommendedPlanName}
                  </span>
                </div>

                <p style={{ margin: 0, fontSize: "12.5px", color: "#475569", lineHeight: 1.5 }}>
                  {tier.summary}
                </p>

                <ul style={{ margin: 0, paddingLeft: "16px", display: "grid", gap: "4px", fontSize: "12px", color: "#334155" }}>
                  {tier.capabilities.map(cap => (
                    <li key={cap}>{cap}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      {/* BLOCO 2: PLANOS ESTRUTURAIS (ESSENCIAL, PROFISSIONAL, EMPRESARIAL + TESTE) */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginBottom: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Wrench size={16} color="#7c3aed" />
          <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
            Planos Estruturais &amp; Taxa de Implantação
          </h2>
        </div>
        <span style={{ fontSize: "12px", color: "#64748b" }}>
          Todos os valores de mensalidade e implantação são editáveis
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: "20px", marginBottom: "28px" }}>
        {plans.map(p => {
          const enrolled = clientCountsMap[p.id] ?? planDistribution[p.name] ?? 0;
          const isActive = p.isActive !== false;
          const aiTierKey = resolvePlanAiTier(p);
          const aiTierMeta = AI_INTELLIGENCE_TIERS[aiTierKey];
          const setupFee = resolvePlanSetupFee(p);
          const fairUse = isPlanFairUseUnlimited(p);
          const isTrial = p.id === "crm-trial";

          return (
            <div key={p.id} className="op-card" style={{
              padding: "20px",
              borderRadius: "16px",
              border: p.isPopular ? "2px solid #7c3aed" : "1px solid #e2e8f0",
              background: p.isPopular ? "linear-gradient(180deg, #faf8ff 0%, #ffffff 42%)" : "#ffffff",
              position: "relative",
              display: "flex",
              flexDirection: "column"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "10px", gap: "8px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "17px", color: "#0f172a" }}>{p.name}</strong>
                    {p.isPopular && (
                      <span style={{ fontSize: "10px", fontWeight: 800, color: "#6d28d9", background: "#f5f3ff", border: "1px solid #ddd6fe", padding: "2px 7px", borderRadius: "999px" }}>RECOMENDADO</span>
                    )}
                  </div>
                  <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px" }}>ID: {p.id}</div>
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

              {/* Badge do Nível de Inteligência da IA */}
              <div style={{ marginBottom: "12px" }}>
                <span style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "8px",
                  fontSize: "11.5px",
                  fontWeight: 700,
                  background: aiTierMeta.badgeBg,
                  color: aiTierMeta.badgeColor,
                  border: `1px solid ${aiTierMeta.badgeBorder}`
                }}>
                  <Bot size={13} />
                  Nível: {aiTierMeta.label}
                </span>
              </div>

              <PlanPricing price={p.price} trial={isTrial} />

              {/* Taxa de Implantação (Setup Inicial editável) */}
              <div style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                padding: "9px 12px",
                borderRadius: "10px",
                marginBottom: "12px",
                background: isTrial || isZeroFee(setupFee) ? "#f8fafc" : "#f5f3ff",
                border: isTrial || isZeroFee(setupFee) ? "1px solid #e2e8f0" : "1px solid #ddd6fe",
                fontSize: "12px"
              }}>
                <span style={{ color: "#475569", fontWeight: 600 }}>Taxa de implantação</span>
                <strong style={{ color: isTrial || isZeroFee(setupFee) ? "#047857" : "#5b21b6" }}>
                  {isTrial || isZeroFee(setupFee) ? "Isento (R$ 0,00)" : `R$ ${setupFee} (única)`}
                </strong>
              </div>

              <p style={{ fontSize: "13px", color: "#475569", lineHeight: "1.5", marginBottom: "14px", minHeight: "42px" }}>{p.description}</p>

              <div style={{ display: "grid", gap: "6px", marginBottom: "16px", fontSize: "12.5px", color: "#0f172a" }}>
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px", gap: "8px" }}>
                  <span style={{ color: "#64748b" }}>Atendimento IA</span>
                  <strong style={{ textAlign: "right", color: fairUse ? "#6d28d9" : "#0f172a" }}>
                    {isTrial
                      ? `${p.quotaLimit.toLocaleString("pt-BR")} msgs / 7 dias`
                      : fairUse
                        ? "Ilimitado (Uso Justo)"
                        : `${p.quotaLimit.toLocaleString("pt-BR")} msgs/mês`}
                  </strong>
                </div>
                {!isTrial && fairUse && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#64748b" }}>
                    <span>Teto técnico de proteção</span>
                    <span>{p.quotaLimit.toLocaleString("pt-BR")} msgs/mês</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px" }}>
                  <span style={{ color: "#64748b" }}>WhatsApps conectados</span>
                  <strong>{p.maxWhatsAppConnections ?? 1}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px" }}>
                  <span style={{ color: "#64748b" }}>Operadores humanos</span>
                  <strong>{p.maxOperators ?? 1}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px" }}>
                  <span style={{ color: "#64748b" }}>Recursos técnicos</span>
                  <strong>{(p.allowedFeatures ?? p.features).length} de 18</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #f1f5f9", paddingTop: "6px" }}>
                  <span style={{ color: "#64748b" }}>Lojas neste plano</span>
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

              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "auto" }}>
                <button
                  type="button"
                  className="op-btn op-btn-ghost"
                  onClick={() => onViewEnrolledStores(p)}
                  style={{ fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px" }}
                >
                  <Eye size={13} /> Ver Lojas ({enrolled})
                </button>
                <button
                  type="button"
                  className="op-btn op-btn-primary"
                  onClick={() => onOpenEditPlan(p)}
                  style={{ fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px" }}
                >
                  <Edit3 size={13} /> Editar
                </button>
                <button
                  type="button"
                  className="op-btn op-btn-ghost"
                  onClick={() => onOpenDuplicate(p)}
                  style={{ fontSize: "12px", padding: "7px 10px", display: "flex", alignItems: "center", gap: "5px" }}
                >
                  <Copy size={13} /> Duplicar
                </button>
                <button
                  type="button"
                  className="op-btn op-btn-ghost"
                  onClick={() => onTogglePlanStatus(p)}
                  style={{ fontSize: "12px", padding: "7px 10px" }}
                >
                  {isActive ? "Desativar" : "Ativar"}
                </button>
                {p.hasDraft && (
                  <button
                    type="button"
                    className="op-btn op-btn-ghost"
                    onClick={() => onDiscardDraft(p.id)}
                    style={{ fontSize: "12px", padding: "7px 10px" }}
                  >
                    Descartar rascunho
                  </button>
                )}
                <button
                  type="button"
                  className="op-btn op-btn-ghost"
                  onClick={() => onDeletePlan(p)}
                  style={{ fontSize: "12px", padding: "7px 10px", color: "#dc2626", borderColor: "#fecaca", background: "#fef2f2", display: "flex", alignItems: "center", gap: "5px" }}
                >
                  <Trash2 size={13} /> Excluir
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* BLOCO 3: EXCEÇÕES CONTRATUAIS */}
      <div className="op-card" style={{ padding: "20px", borderRadius: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <div>
            <strong style={{ fontSize: "15px", color: "#0f172a" }}>Tabela de Exceções Contratuais</strong>
            <p style={{ fontSize: "12px", color: "#64748b", margin: "2px 0 0" }}>Lojas com contrato personalizado, fora do padrão do plano.</p>
          </div>
        </div>
        {clients.filter(c => Boolean(c.plan.customQuotaOverride)).length === 0 ? (
          <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>Nenhuma exceção contratual registrada.</p>
        ) : (
          <div style={{ display: "grid", gap: "10px" }}>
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
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{c.name}</strong>
                    <div style={{ fontSize: "11.5px", color: "#475569" }}>
                      Plano {c.plan.name} · Teto personalizado: {c.plan.customQuotaOverride} mensagens
                    </div>
                    {c.plan.exceptionReason && (
                      <div style={{ fontSize: "11.5px", color: "#b45309", marginTop: "2px" }}>Motivo: {c.plan.exceptionReason}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="op-btn op-btn-ghost"
                    onClick={() => onOpenAssignModal(c)}
                    style={{ fontSize: "12px", padding: "7px 10px", flexShrink: 0, display: "inline-flex", alignItems: "center", gap: "5px" }}
                  >
                    {hasException ? <><Check size={13} /> Alterar Plano</> : "Alterar Plano"}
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
