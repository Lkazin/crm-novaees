"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  MessageCircle,
  Search,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import {
  summarizeClientPayments,
  formatBrl,
  formatBrDate,
  buildStatementHtml,
  buildStatementWhatsappText,
  type ReceiptClientLike,
} from "@/lib/crm/receipt-generator";

type Props<T extends ReceiptClientLike> = {
  clients: T[];
  pixKey?: string;
  beneficiaryName?: string;
  onOpenClientReceipts: (client: T) => void;
  onSendWhatsappDirect: (params: {
    client: T;
    message: string;
    label: string;
  }) => Promise<void>;
  sendingKey: string | null;
};

type FilterKey = "all" | "with_receipts" | "pending" | "trial";

export function downloadHtmlFile(filename: string, htmlContent: string) {
  const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function openPrintableHtml(htmlContent: string) {
  const win = window.open("", "_blank", "noopener,noreferrer");
  if (!win) return false;
  win.document.open();
  win.document.write(htmlContent);
  win.document.close();
  return true;
}

export function ReceiptsAndPaymentsSection<T extends ReceiptClientLike>({
  clients,
  pixKey,
  beneficiaryName,
  onOpenClientReceipts,
  onSendWhatsappDirect,
  sendingKey,
}: Props<T>) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");

  const rows = useMemo(() => {
    return clients
      .filter((c) => !c.isMasterOwnTenant)
      .map((client) => ({
        client,
        summary: summarizeClientPayments(client),
      }));
  }, [clients]);

  const totals = useMemo(() => {
    let totalPaid = 0;
    let totalPending = 0;
    let totalReceipts = 0;
    let clientsWithPending = 0;
    let clientsWithReceipts = 0;
    let trialClients = 0;

    for (const r of rows) {
      totalPaid += r.summary.totalPaid;
      totalPending += r.summary.totalPending;
      totalReceipts += r.summary.paidItems.length;
      if (r.summary.totalPending > 0) clientsWithPending += 1;
      if (r.summary.paidItems.length > 0) clientsWithReceipts += 1;
      if (r.client.plan.isTrial) trialClients += 1;
    }

    return {
      totalPaid,
      totalPending,
      totalReceipts,
      clientsWithPending,
      clientsWithReceipts,
      trialClients,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(({ client, summary }) => {
      if (filter === "with_receipts" && summary.paidItems.length === 0) return false;
      if (filter === "pending" && summary.totalPending <= 0) return false;
      if (filter === "trial" && !client.plan.isTrial) return false;
      if (!q) return true;
      const hay = [
        client.name,
        client.ownerName,
        client.businessDetails?.ownerName,
        client.email,
        client.businessDetails?.businessWhatsapp,
        client.businessDetails?.document,
        client.plan.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rows, filter, search]);

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* KPI CARDS RESUMO */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "14px" }}>
        <div className="nw-metric-card" style={{ borderLeft: "4px solid #10b981" }}>
          <span style={{ fontSize: "11px", color: "#047857", textTransform: "uppercase", fontWeight: 800 }}>
            ✅ Total Já Recebido
          </span>
          <strong style={{ display: "block", fontSize: "25px", color: "#059669", marginTop: "6px", fontWeight: 800 }}>
            {formatBrl(totals.totalPaid)}
          </strong>
          <small style={{ color: "#64748b", fontSize: "12px" }}>
            {totals.totalReceipts} comprovante{totals.totalReceipts === 1 ? "" : "s"} confirmado{totals.totalReceipts === 1 ? "" : "s"}
          </small>
        </div>

        <div className="nw-metric-card" style={{ borderLeft: "4px solid #ef4444" }}>
          <span style={{ fontSize: "11px", color: "#b91c1c", textTransform: "uppercase", fontWeight: 800 }}>
            ⏳ Total Falta Pagar
          </span>
          <strong style={{ display: "block", fontSize: "25px", color: totals.totalPending > 0 ? "#dc2626" : "#0f172a", marginTop: "6px", fontWeight: 800 }}>
            {formatBrl(totals.totalPending)}
          </strong>
          <small style={{ color: "#64748b", fontSize: "12px" }}>
            {totals.clientsWithPending} empresa{totals.clientsWithPending === 1 ? "" : "s"} com saldo pendente
          </small>
        </div>

        <div className="nw-metric-card" style={{ borderLeft: "4px solid #7c3aed" }}>
          <span style={{ fontSize: "11px", color: "#6d28d9", textTransform: "uppercase", fontWeight: 800 }}>
            🧾 Clientes com Comprovantes
          </span>
          <strong style={{ display: "block", fontSize: "25px", color: "#0f172a", marginTop: "6px", fontWeight: 800 }}>
            {totals.clientsWithReceipts}
          </strong>
          <small style={{ color: "#64748b", fontSize: "12px" }}>
            Clique em qualquer empresa para ver, baixar ou enviar
          </small>
        </div>

        <div className="nw-metric-card" style={{ borderLeft: "4px solid #a855f7" }}>
          <span style={{ fontSize: "11px", color: "#7e22ce", textTransform: "uppercase", fontWeight: 800 }}>
            🌐 Empresas em Teste 7d
          </span>
          <strong style={{ display: "block", fontSize: "25px", color: "#0f172a", marginTop: "6px", fontWeight: 800 }}>
            {totals.trialClients}
          </strong>
          <small style={{ color: "#64748b", fontSize: "12px" }}>
            Aguardando primeira assinatura (Asaas)
          </small>
        </div>
      </div>

      {/* CARD PRINCIPAL: BUSCA, FILTROS E LISTA CLICÁVEL */}
      <div className="op-card" style={{ padding: "22px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            marginBottom: "16px",
          }}
        >
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
              Clientes — O que pagou, o que falta pagar e Comprovantes
            </h3>
            <p style={{ margin: 0, fontSize: "12.5px", color: "#64748b" }}>
              Clique em qualquer empresa abaixo para abrir todos os comprovantes, baixar recibo em PDF ou enviar direto no WhatsApp do cliente.
            </p>
          </div>
          <span style={{ fontSize: "11.5px", color: "#6d28d9", background: "#f5f3ff", border: "1px solid #ddd6fe", padding: "6px 11px", borderRadius: "999px", fontWeight: 700 }}>
            🔒 Sem dados de cartão (PCI-DSS / LGPD)
          </span>
        </div>

        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", marginBottom: "16px" }}>
          <div style={{ position: "relative", flex: 1, minWidth: "240px" }}>
            <Search
              size={16}
              color="#94a3b8"
              style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar empresa, responsável, WhatsApp ou CPF/CNPJ..."
              style={{
                width: "100%",
                padding: "10px 14px 10px 38px",
                borderRadius: "10px",
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                color: "#0f172a",
                fontSize: "13.5px",
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {(
              [
                { key: "all" as const, label: `Todos (${rows.length})` },
                { key: "with_receipts" as const, label: `✅ Com Comprovantes (${totals.clientsWithReceipts})` },
                { key: "pending" as const, label: `⏳ Falta Pagar (${totals.clientsWithPending})` },
                { key: "trial" as const, label: `🌐 Teste 7d (${totals.trialClients})` },
              ]
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                className={`op-filter-chip ${filter === chip.key ? "active" : ""}`}
                onClick={() => setFilter(chip.key)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#64748b", fontSize: "11px", textTransform: "uppercase" }}>
                <th style={{ padding: "11px 10px" }}>Empresa / Cliente</th>
                <th style={{ padding: "11px 10px" }}>Plano</th>
                <th style={{ padding: "11px 10px" }}>✅ Já Pagou</th>
                <th style={{ padding: "11px 10px" }}>⏳ Falta Pagar</th>
                <th style={{ padding: "11px 10px" }}>Próx. Vencimento</th>
                <th style={{ padding: "11px 10px", textAlign: "right" }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: "28px", textAlign: "center", color: "#64748b" }}>
                    Nenhuma empresa encontrada com esse filtro.
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ client, summary }) => {
                  const hasPending = summary.totalPending > 0;
                  const waSendId = `stmt_${client.id}`;
                  const isSending = sendingKey === waSendId;
                  return (
                    <tr
                      key={client.id}
                      onClick={() => onOpenClientReceipts(client)}
                      style={{
                        borderBottom: "1px solid #e2e8f0",
                        cursor: "pointer",
                        transition: "background 0.15s ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "#f8fafc";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                      }}
                    >
                      <td style={{ padding: "13px 10px" }}>
                        <strong style={{ display: "block", color: "#0f172a", fontSize: "14px" }}>
                          {client.name}
                        </strong>
                        <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                          {client.businessDetails?.ownerName || client.ownerName || client.email || "—"}
                          {client.businessDetails?.businessWhatsapp ? ` · ${client.businessDetails.businessWhatsapp}` : ""}
                        </span>
                      </td>
                      <td style={{ padding: "13px 10px" }}>
                        <span style={{ fontWeight: 700, color: "#6d28d9" }}>
                          {client.plan.isTrial ? "Teste Grátis 7d" : client.plan.name}
                        </span>
                        <span style={{ display: "block", fontSize: "11.5px", color: "#64748b" }}>
                          {client.plan.isTrial ? "Sem cobrança ativa" : `R$ ${client.plan.price}/mês`}
                        </span>
                      </td>
                      <td style={{ padding: "13px 10px" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#059669", fontWeight: 800, fontSize: "14px" }}>
                          <CheckCircle2 size={14} />
                          {formatBrl(summary.totalPaid)}
                        </div>
                        <span style={{ display: "block", fontSize: "11px", color: "#64748b" }}>
                          {summary.paidItems.length} comprovante{summary.paidItems.length === 1 ? "" : "s"}
                        </span>
                      </td>
                      <td style={{ padding: "13px 10px" }}>
                        {hasPending ? (
                          <div>
                            <div style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: client.plan.isOverdue ? "#dc2626" : "#d97706", fontWeight: 800, fontSize: "14px" }}>
                              {client.plan.isOverdue ? <AlertTriangle size={14} /> : <Clock size={14} />}
                              {formatBrl(summary.totalPending)}
                            </div>
                            <span style={{ display: "block", fontSize: "11px", color: client.plan.isOverdue ? "#b91c1c" : "#b45309", fontWeight: 700 }}>
                              {summary.pendingItems.length} pendência{summary.pendingItems.length === 1 ? "" : "s"}
                            </span>
                          </div>
                        ) : (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              padding: "4px 9px",
                              borderRadius: "999px",
                              background: client.plan.isTrial ? "#f5f3ff" : "#ecfdf5",
                              color: client.plan.isTrial ? "#7c3aed" : "#047857",
                              fontSize: "11.5px",
                              fontWeight: 700,
                            }}
                          >
                            {client.plan.isTrial ? <Sparkles size={12} /> : <CheckCircle2 size={12} />}
                            {client.plan.isTrial ? "Em teste" : "Nada pendente"}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: "13px 10px", color: "#334155", fontWeight: 600 }}>
                        {formatBrDate(summary.nextDueDate)}
                      </td>
                      <td style={{ padding: "13px 10px" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            onClick={() => onOpenClientReceipts(client)}
                            style={{
                              padding: "6px 11px",
                              borderRadius: "8px",
                              border: "1px solid #6d28d9",
                              background: "#6d28d9",
                              color: "#fff",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "5px",
                            }}
                          >
                            <FileText size={13} /> Comprovantes
                          </button>

                          <button
                            type="button"
                            title="Baixar extrato completo em HTML/PDF"
                            onClick={() => {
                              const html = buildStatementHtml({ client, summary, beneficiaryName });
                              const slug = client.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cliente";
                              downloadHtmlFile(`extrato-${slug}-${new Date().toISOString().slice(0, 10)}.html`, html);
                            }}
                            style={{
                              padding: "6px 9px",
                              borderRadius: "8px",
                              border: "1px solid #cbd5e1",
                              background: "#ffffff",
                              color: "#334155",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <Download size={13} /> Baixar
                          </button>

                          <button
                            type="button"
                            disabled={isSending}
                            title="Enviar resumo financeiro direto no WhatsApp do cliente"
                            onClick={() => {
                              const msg = buildStatementWhatsappText({
                                client,
                                summary,
                                pixKey,
                                beneficiaryName,
                              });
                              void onSendWhatsappDirect({
                                client,
                                message: msg,
                                label: waSendId,
                              });
                            }}
                            style={{
                              padding: "6px 9px",
                              borderRadius: "8px",
                              border: "1px solid #86efac",
                              background: "#ecfdf5",
                              color: "#15803d",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: isSending ? "wait" : "pointer",
                              opacity: isSending ? 0.65 : 1,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <MessageCircle size={13} /> {isSending ? "Enviando..." : "WhatsApp"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
