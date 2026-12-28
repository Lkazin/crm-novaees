"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, AlertCircle, MailX, RefreshCw } from "lucide-react";

type UnsubState = {
  status: "loading" | "unsubscribed" | "resubscribed" | "error";
  storeName?: string;
  emailMasked?: string;
  message: string;
};

function UnsubscribeContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [state, setState] = useState<UnsubState>({
    status: "loading",
    message: "Confirmando seu pedido de cancelamento...",
  });
  const [busy, setBusy] = useState(false);
  const ranOnceRef = useRef(false);

  useEffect(() => {
    if (ranOnceRef.current) return;
    ranOnceRef.current = true;

    if (!token) {
      setState({
        status: "error",
        message: "Link de descadastro inválido ou incompleto.",
      });
      return;
    }

    void (async () => {
      try {
        const res = await fetch("/api/crm/public/marketing-unsubscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, action: "unsubscribe" }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          storeName?: string;
          emailMasked?: string;
          message?: string;
        };
        if (!res.ok || !data.ok) {
          setState({
            status: "error",
            message: data.message || "Link de descadastro inválido ou expirado.",
          });
          return;
        }
        setState({
          status: "unsubscribed",
          storeName: data.storeName,
          emailMasked: data.emailMasked,
          message:
            data.message ||
            "Pronto! Você não receberá mais e-mails de novidades e ofertas do Novaes CRM IA.",
        });
      } catch {
        setState({
          status: "error",
          message: "Falha de conexão ao processar seu cancelamento. Tente atualizar a página.",
        });
      }
    })();
  }, [token]);

  async function handleToggle(action: "unsubscribe" | "resubscribe") {
    if (!token || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/crm/public/marketing-unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        storeName?: string;
        emailMasked?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setState({
          status: "error",
          message: data.message || "Não foi possível atualizar sua preferência.",
        });
        return;
      }
      setState({
        status: action === "resubscribe" ? "resubscribed" : "unsubscribed",
        storeName: data.storeName,
        emailMasked: data.emailMasked,
        message: data.message || "Preferência atualizada com sucesso.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "linear-gradient(180deg, #f8fafc 0%, #ede9fe 100%)",
        display: "grid",
        placeItems: "center",
        padding: "24px 16px",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div
        style={{
          maxWidth: "520px",
          width: "100%",
          background: "#ffffff",
          borderRadius: "20px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 20px 50px rgba(15, 23, 42, 0.08)",
          padding: "32px 28px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: "56px",
            height: "56px",
            borderRadius: "16px",
            margin: "0 auto 16px",
            display: "grid",
            placeItems: "center",
            background:
              state.status === "error"
                ? "#fff1f2"
                : state.status === "resubscribed"
                  ? "#ecfdf5"
                  : "#f5f3ff",
            color:
              state.status === "error"
                ? "#be123c"
                : state.status === "resubscribed"
                  ? "#047857"
                  : "#6d28d9",
          }}
        >
          {state.status === "error" ? (
            <AlertCircle size={28} />
          ) : state.status === "resubscribed" ? (
            <CheckCircle2 size={28} />
          ) : (
            <MailX size={28} />
          )}
        </div>

        <span
          style={{
            display: "inline-block",
            fontSize: "11px",
            fontWeight: 800,
            letterSpacing: "0.7px",
            textTransform: "uppercase",
            color: "#6d28d9",
            background: "#f5f3ff",
            border: "1px solid #ddd6fe",
            padding: "4px 10px",
            borderRadius: "999px",
          }}
        >
          Novaes CRM IA · Preferências de E-mail (LGPD)
        </span>

        <h1 style={{ margin: "14px 0 8px", fontSize: "22px", fontWeight: 900, color: "#0f172a" }}>
          {state.status === "loading"
            ? "Atualizando sua preferência..."
            : state.status === "unsubscribed"
              ? "Recebimento de novidades cancelado"
              : state.status === "resubscribed"
                ? "Novidades reativadas!"
                : "Link inválido"}
        </h1>

        {state.storeName && (
          <p style={{ margin: "0 0 10px", fontSize: "13.5px", color: "#475569", fontWeight: 600 }}>
            {state.storeName} {state.emailMasked ? `(${state.emailMasked})` : ""}
          </p>
        )}

        <p style={{ margin: "0 0 18px", fontSize: "14.5px", color: "#334155", lineHeight: 1.6 }}>
          {state.message}
        </p>

        {state.status === "unsubscribed" && (
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              padding: "12px 14px",
              fontSize: "12.5px",
              color: "#475569",
              lineHeight: 1.55,
              marginBottom: "20px",
            }}
          >
            Avisos importantes da sua conta (como comprovantes de pagamento, vencimento e recuperação de senha) continuam funcionando normalmente.
          </div>
        )}

        <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
          {state.status === "unsubscribed" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggle("resubscribe")}
              style={{
                padding: "10px 16px",
                borderRadius: "10px",
                border: "1px solid #c4b5fd",
                background: "#f5f3ff",
                color: "#5b21b6",
                fontWeight: 700,
                fontSize: "13px",
                cursor: busy ? "wait" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <RefreshCw size={14} /> Cliquei sem querer · Voltar a receber novidades
            </button>
          )}
          {state.status === "resubscribed" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggle("unsubscribe")}
              style={{
                padding: "10px 16px",
                borderRadius: "10px",
                border: "1px solid #fecdd3",
                background: "#fff1f2",
                color: "#be123c",
                fontWeight: 700,
                fontSize: "13px",
                cursor: busy ? "wait" : "pointer",
              }}
            >
              Cancelar novamente
            </button>
          )}
          <a
            href="/"
            style={{
              padding: "10px 18px",
              borderRadius: "10px",
              background: "#0f172a",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: "13px",
              textDecoration: "none",
            }}
          >
            Voltar ao site Novaes CRM IA
          </a>
        </div>
      </div>
    </main>
  );
}

export default function DescadastrarPage() {
  return (
    <Suspense
      fallback={
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f8fafc" }}>
          <p style={{ color: "#475569", fontSize: "14px" }}>Carregando...</p>
        </main>
      }
    >
      <UnsubscribeContent />
    </Suspense>
  );
}
