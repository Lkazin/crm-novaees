"use client";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Play, ShieldCheck, AlertCircle, Sparkles, Zap, ExternalLink } from "lucide-react";

type ModelItem = {
  id: string;
  name: string;
  provider: string;
  speed: string;
  isDefaultPrimary?: boolean;
  isDefaultFallback?: boolean;
};

type TestResult = {
  answer: string;
  requestedModel: string;
  reportedModel: string | null;
  latencyMs?: number;
  tokens: { input: number | null; output: number | null } | null;
  whatsappSent: boolean;
};

const OMNIROUTE_DASHBOARD_URL =
  process.env.NEXT_PUBLIC_OMNIROUTE_URL?.trim() || "https://omniroute-production-89560b25.up.railway.app";

export default function ProvidersWorkspace() {
  const [models, setModels] = useState<ModelItem[]>([]);
  const [primaryModel, setPrimaryModel] = useState("auto/best-chat");
  const [fallbackModel, setFallbackModel] = useState("auto/best-fast");
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [applySuccess, setApplySuccess] = useState("");
  const [error, setError] = useState("");

  // Test form state
  const [testModel, setTestModel] = useState("auto/best-chat");
  const [question, setQuestion] = useState("Olá! Gostaria de saber mais informações sobre os serviços, metodologia e prazos de entrega.");
  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<TestResult | null>(null);

  const fetchAiModels = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/crm/admin/ai-lab/models", { cache: "no-store", credentials: "same-origin" });
      if (res.status === 401 || res.status === 403) {
        setError("Sessão administrativa não autorizada. Recarregue a página ou entre novamente no Painel Master.");
        return;
      }
      if (!res.ok) {
        setError("Não foi possível carregar os modelos da Central de IAs.");
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.models)) {
        setModels(data.models);
      }
      if (data.currentDefaults) {
        if (data.currentDefaults.primaryModel) {
          setPrimaryModel(data.currentDefaults.primaryModel);
          setTestModel(data.currentDefaults.primaryModel);
        }
        if (data.currentDefaults.fallbackModel) {
          setFallbackModel(data.currentDefaults.fallbackModel);
        }
      }
    } catch {
      setError("Falha de comunicação com o servidor de IA.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAiModels();
  }, [fetchAiModels]);

  const handleApplyToAll = async () => {
    if (!window.confirm(`Tem certeza que deseja aplicar:\n\n• Modelo Principal: ${primaryModel}\n• Modelo Reserva: ${fallbackModel}\n\npara TODAS as lojas cadastradas? Esta ação atualizará imediatamente o atendimento dos clientes.`)) {
      return;
    }

    setApplying(true);
    setApplySuccess("");
    setError("");
    try {
      const res = await fetch("/api/crm/admin/ai-lab/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          primaryModel,
          fallbackModel,
          applyToAll: true
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Falha ao aplicar modelos em massa.");
        return;
      }
      setApplySuccess(`Modelos aplicados com sucesso para todas as ${data.updatedStoresCount || "suas"} lojas ativas!`);
      setTimeout(() => setApplySuccess(""), 8000);
    } catch {
      setError("Erro ao comunicar com o servidor.");
    } finally {
      setApplying(false);
    }
  };

  const handleTestChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setTesting(true);
    setError("");
    setTestOutput(null);

    const startTime = Date.now();
    try {
      const res = await fetch("/api/crm/admin/ai-lab/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: testModel, question })
      });
      const data = await res.json();
      const latencyMs = Date.now() - startTime;
      if (!res.ok) {
        setError(data.error || "Falha no teste da IA.");
        return;
      }
      setTestOutput({
        answer: data.answer,
        requestedModel: data.requestedModel || testModel,
        reportedModel: data.reportedModel,
        latencyMs,
        tokens: data.tokens,
        whatsappSent: false
      });
    } catch {
      setError("Erro ao executar teste de IA.");
    } finally {
      setTesting(false);
    }
  };

  return (
    <section aria-label="Provedores de inteligência artificial">
      {/* FEEDBACK BANNERS */}
      {applySuccess && (
        <div style={{
          background: "#ecfdf5",
          border: "1px solid #a7f3d0",
          borderRadius: "14px",
          padding: "16px 20px",
          marginBottom: "24px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          color: "#047857",
          fontSize: "14px",
          fontWeight: 700
        }}>
          <CheckCircle2 size={22} />
          <span>{applySuccess}</span>
        </div>
      )}

      {error && (
        <div style={{
          background: "#fef2f2",
          border: "1px solid #fecaca",
          borderRadius: "14px",
          padding: "14px 18px",
          marginBottom: "24px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          color: "#b91c1c",
          fontSize: "14px"
        }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {/* CARD PRINCIPAL: DEFINIR E APLICAR MODELO PARA TODOS OS CLIENTES */}
      <section className="op-card" style={{
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "16px",
        padding: "26px",
        marginBottom: "24px"
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "14px", marginBottom: "14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{
              width: "44px",
              height: "44px",
              borderRadius: "12px",
              background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
              display: "grid",
              placeItems: "center",
              boxShadow: "0 4px 14px rgba(124, 58, 237, 0.25)"
            }}>
              <Sparkles size={22} color="#ffffff" />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
                Atribuição de IAs para os Clientes
              </h2>
              <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: "13px" }}>
                O cliente final no WhatsApp vê apenas a marca <strong style={{ color: "#4c1d95" }}>NovaesWeb IA</strong>. O Master decide quais motores processam as mensagens.
              </p>
            </div>
          </div>

          <a
            href={OMNIROUTE_DASHBOARD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="op-refresh"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 16px",
              borderRadius: "10px",
              textDecoration: "none",
              fontWeight: 700,
              fontSize: "13px",
              color: "#6d28d9",
              border: "1px solid #ddd6fe",
              background: "#f5f3ff"
            }}
          >
            <ExternalLink size={15} />
            <span>Gerenciar Chaves no OmniRoute</span>
          </a>
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "18px",
          marginTop: "22px",
          marginBottom: "22px"
        }}>
          {/* Modelo Principal */}
          <div style={{
            background: "#f8fafc",
            border: "1px solid #ddd6fe",
            borderRadius: "14px",
            padding: "18px"
          }}>
            <label style={{ display: "block", fontSize: "14px", fontWeight: 800, color: "#6d28d9", marginBottom: "6px" }}>
              ⚡ Modelo Principal (Primeira Escolha)
            </label>
            <p style={{ fontSize: "12px", color: "#64748b", margin: "0 0 10px", lineHeight: "1.45" }}>
              Processa todas as mensagens normais enviadas pelos clientes no WhatsApp.
            </p>
            <select
              value={primaryModel}
              onChange={e => setPrimaryModel(e.target.value)}
              style={{
                width: "100%",
                padding: "11px 14px",
                borderRadius: "10px",
                background: "#ffffff",
                border: "1px solid #cbd5e1",
                color: "#0f172a",
                fontSize: "14px",
                fontWeight: 600
              }}
            >
              {models.map(m => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.speed})
                </option>
              ))}
            </select>
          </div>

          {/* Modelo Reserva */}
          <div style={{
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "14px",
            padding: "18px"
          }}>
            <label style={{ display: "block", fontSize: "14px", fontWeight: 800, color: "#5b21b6", marginBottom: "6px" }}>
              🛡️ Modelo Reserva (Fallback Automático)
            </label>
            <p style={{ fontSize: "12px", color: "#64748b", margin: "0 0 10px", lineHeight: "1.45" }}>
              Assume instantaneamente se o modelo principal sofrer lentidão ou atingir limite (HTTP 429).
            </p>
            <select
              value={fallbackModel}
              onChange={e => setFallbackModel(e.target.value)}
              style={{
                width: "100%",
                padding: "11px 14px",
                borderRadius: "10px",
                background: "#ffffff",
                border: "1px solid #cbd5e1",
                color: "#0f172a",
                fontSize: "14px",
                fontWeight: 600
              }}
            >
              {models.map(m => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.speed})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Botão de Aplicação em Massa */}
        <div style={{ display: "flex", gap: "14px", alignItems: "center", flexWrap: "wrap", borderTop: "1px solid #e2e8f0", paddingTop: "18px" }}>
          <button
            type="button"
            className="op-primary"
            disabled={applying || loading}
            onClick={handleApplyToAll}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "10px",
              padding: "13px 24px",
              fontWeight: 700,
              fontSize: "14px",
              borderRadius: "12px",
              cursor: "pointer"
            }}
          >
            <Zap size={17} />
            {applying ? "Aplicando para todas as lojas..." : "Aplicar estes modelos para TODOS os Clientes"}
          </button>

          <span style={{ fontSize: "12.5px", color: "#64748b", display: "flex", alignItems: "center", gap: "6px" }}>
            <ShieldCheck size={16} color="#7c3aed" />
            Configuração multi-tenant sincronizada. As lojas não sofrem interrupção.
          </span>
        </div>
      </section>

      {/* SEÇÃO DE TESTE CONTROLADO DE RESPOSTA */}
      <section className="op-card lab-console" style={{
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "16px",
        padding: "26px",
        marginBottom: "28px"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
          <Play size={19} color="#7c3aed" />
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
            Simulador de Teste Rápido (Sem Envio ao WhatsApp)
          </h2>
        </div>
        <p style={{ color: "#64748b", fontSize: "13px", marginTop: 0, marginBottom: "18px" }}>
          Teste diretamente a velocidade de resposta e a naturalidade de qualquer modelo aprovado antes de aplicar para os clientes.
        </p>

        <form onSubmit={handleTestChat} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 240px" }}>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                Modelo a Testar:
              </label>
              <select
                value={testModel}
                onChange={e => setTestModel(e.target.value)}
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: "10px",
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  color: "#0f172a",
                  fontSize: "13.5px"
                }}
              >
                {models.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
              Mensagem de Teste:
            </label>
            <textarea
              rows={3}
              value={question}
              onChange={e => setQuestion(e.target.value)}
              placeholder="Digite uma dúvida comum de cliente..."
              style={{
                width: "100%",
                padding: "12px 14px",
                borderRadius: "10px",
                background: "#ffffff",
                border: "1px solid #cbd5e1",
                color: "#0f172a",
                fontSize: "14px"
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="submit"
              className="op-primary"
              disabled={testing || !question.trim()}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "11px 22px",
                fontWeight: 700,
                borderRadius: "10px"
              }}
            >
              <Play size={16} />
              {testing ? "Consultando modelo..." : "Executar Teste"}
            </button>
            <small style={{ color: "#64748b" }}>Nenhuma mensagem real de WhatsApp é enviada por este teste.</small>
          </div>
        </form>

        {testOutput && (
          <div style={{
            marginTop: "20px",
            background: "#f8fafc",
            border: "1px solid #ddd6fe",
            borderRadius: "12px",
            padding: "16px 18px"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
              <strong style={{ color: "#6d28d9", fontSize: "13px" }}>Resposta do Modelo:</strong>
              {testOutput.latencyMs && (
                <span style={{ background: "#f5f3ff", color: "#6d28d9", border: "1px solid #ddd6fe", padding: "2px 9px", borderRadius: "999px", fontSize: "11px", fontWeight: 800 }}>
                  Latência: {testOutput.latencyMs}ms
                </span>
              )}
            </div>
            <p style={{ margin: "0 0 10px", color: "#0f172a", fontSize: "14px", lineHeight: "1.55", whiteSpace: "pre-wrap" }}>
              {testOutput.answer}
            </p>
            <small style={{ color: "#64748b", fontSize: "11.5px" }}>
              Modelo requisitado: {testOutput.requestedModel} · WhatsApp não enviado · Isolado no ambiente Master
            </small>
          </div>
        )}
      </section>
    </section>
  );
}
