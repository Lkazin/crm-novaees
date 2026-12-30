"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, RefreshCw, ShieldCheck, Smartphone, AlertTriangle } from "lucide-react";

type ConnectState = {
  loading: boolean;
  error: string | null;
  storeName: string;
  siteCode: string;
  storeWhatsapp: string;
  connected: boolean;
  qrCode: string | null;
  message: string;
};

export default function ConnectStoreWhatsappPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : "";

  const [state, setState] = useState<ConnectState>({
    loading: true,
    error: null,
    storeName: "",
    siteCode: "",
    storeWhatsapp: "",
    connected: false,
    qrCode: null,
    message: "",
  });
  const [refreshing, setRefreshing] = useState(false);

  const requestQr = useCallback(async () => {
    if (!token) return;
    setRefreshing(true);
    try {
      const res = await fetch("/api/crm/public/site-whatsapp-connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: data.message || "Link de conexão inválido ou expirado.",
        }));
        return;
      }
      setState({
        loading: false,
        error: null,
        storeName: data.storeName || "",
        siteCode: data.siteCode || "",
        storeWhatsapp: data.storeWhatsapp || "",
        connected: Boolean(data.connected),
        qrCode: data.qrCode || null,
        message: data.message || "",
      });
    } catch {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: "Erro de conexão. Tente novamente em instantes.",
      }));
    } finally {
      setRefreshing(false);
    }
  }, [token]);

  const pollStatus = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`/api/crm/public/site-whatsapp-connect?token=${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (data.connected) {
        setState((prev) => ({
          ...prev,
          connected: true,
          qrCode: null,
          message: "WhatsApp conectado com sucesso!",
        }));
      }
    } catch {}
  }, [token]);

  useEffect(() => {
    void requestQr();
  }, [requestQr]);

  useEffect(() => {
    if (state.loading || state.error || state.connected) return;
    const timer = setInterval(() => {
      void pollStatus();
    }, 4000);
    return () => clearInterval(timer);
  }, [state.loading, state.error, state.connected, pollStatus]);

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "linear-gradient(155deg, #0b0517 0%, #160a2c 55%, #090312 100%)",
        color: "#f8fafc",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "460px",
          background: "rgba(255,255,255,0.05)",
          border: "1px solid rgba(255,255,255,0.12)",
          borderRadius: "20px",
          padding: "28px",
          boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
          backdropFilter: "blur(14px)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px" }}>
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "12px",
              background: "linear-gradient(135deg, #7c3aed, #ec4899)",
              display: "grid",
              placeItems: "center",
            }}
          >
            <Smartphone size={20} color="#fff" />
          </div>
          <div>
            <div style={{ fontSize: "12px", color: "#c4b5fd", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              NovaesWeb • Conexão Oficial de Avisos
            </div>
            <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
              {state.storeName || "Conectar WhatsApp da Loja"}
            </h1>
          </div>
        </div>

        {state.loading ? (
          <div style={{ textAlign: "center", padding: "36px 0", color: "#cbd5e1" }}>
            <RefreshCw size={28} style={{ animation: "spin 1s linear infinite", marginBottom: "10px" }} />
            <p style={{ margin: 0, fontSize: "14px" }}>Preparando conexão segura do WhatsApp...</p>
          </div>
        ) : state.error ? (
          <div
            style={{
              padding: "18px",
              borderRadius: "14px",
              background: "rgba(239,68,68,0.14)",
              border: "1px solid rgba(239,68,68,0.35)",
              color: "#fecaca",
              fontSize: "14px",
              lineHeight: 1.5,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, marginBottom: "6px" }}>
              <AlertTriangle size={18} /> Link indisponível
            </div>
            {state.error}
          </div>
        ) : state.connected ? (
          <div
            style={{
              textAlign: "center",
              padding: "24px 16px",
              borderRadius: "16px",
              background: "rgba(16,185,129,0.12)",
              border: "1px solid rgba(16,185,129,0.35)",
            }}
          >
            <CheckCircle2 size={48} color="#34d399" style={{ margin: "0 auto 12px" }} />
            <h2 style={{ margin: "0 0 8px", fontSize: "20px", color: "#ecfdf5" }}>
              WhatsApp Conectado!
            </h2>
            <p style={{ margin: 0, fontSize: "14px", color: "#a7f3d0", lineHeight: 1.55 }}>
              O número da loja <strong>{state.storeName}</strong> ({state.siteCode}) já está pareado e pronto para enviar os avisos automáticos de pedido nas 3 etapas. Pode fechar esta página.
            </p>
          </div>
        ) : (
          <div>
            <div
              style={{
                fontSize: "13px",
                color: "#e2e8f0",
                background: "rgba(255,255,255,0.06)",
                borderRadius: "12px",
                padding: "12px 14px",
                marginBottom: "18px",
                lineHeight: 1.5,
              }}
            >
              <strong>Código da Loja:</strong> {state.siteCode}
              {state.storeWhatsapp ? (
                <>
                  <br />
                  <strong>WhatsApp esperado:</strong> {state.storeWhatsapp}
                </>
              ) : null}
              <br />
              Abra o <strong>WhatsApp no celular da loja</strong> → <strong>Aparelhos conectados</strong> → <strong>Conectar aparelho</strong> e aponte a câmera para o QR Code abaixo.
            </div>

            {state.qrCode ? (
              <div
                style={{
                  background: "#ffffff",
                  padding: "16px",
                  borderRadius: "16px",
                  display: "flex",
                  justifyContent: "center",
                  marginBottom: "16px",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={state.qrCode}
                  alt="QR Code WhatsApp da Loja"
                  style={{ width: "260px", height: "260px", objectFit: "contain" }}
                />
              </div>
            ) : (
              <div
                style={{
                  padding: "28px 16px",
                  textAlign: "center",
                  borderRadius: "14px",
                  background: "rgba(255,255,255,0.05)",
                  marginBottom: "16px",
                  fontSize: "13.5px",
                  color: "#cbd5e1",
                }}
              >
                {state.message || "Clique no botão abaixo para gerar o QR Code."}
              </div>
            )}

            <button
              type="button"
              onClick={() => void requestQr()}
              disabled={refreshing}
              style={{
                width: "100%",
                padding: "12px 16px",
                borderRadius: "12px",
                border: "none",
                background: "linear-gradient(135deg, #7c3aed, #ec4899)",
                color: "#fff",
                fontWeight: 700,
                fontSize: "14px",
                cursor: refreshing ? "wait" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
              }}
            >
              <RefreshCw size={16} />
              {refreshing ? "Atualizando QR Code..." : "Gerar / Atualizar QR Code"}
            </button>

            <div
              style={{
                marginTop: "14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                fontSize: "12px",
                color: "#94a3b8",
              }}
            >
              <ShieldCheck size={14} color="#a78bfa" />
              Conexão exclusiva para avisos de pedido • Sem acesso a conversas
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
