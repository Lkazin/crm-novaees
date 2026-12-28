"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Globe, Headphones, Link2, LockKeyhole, MessageCircle, RefreshCw, Users, X } from "lucide-react";
import {
  buildNovaesSupportWhatsappUrl,
  NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY,
} from "@/lib/crm/support-contact";

const DISMISS_KEY = "nw_private_panel_url_saved_v1";
const PUBLIC_CLIENT_BASE = "/acesso-9f4k2m8x7q3p6v1z5n0w4r2b9d6c";

function resolvePublicOrigin(): string {
  if (typeof window === "undefined") return "https://crm.novaesweb.site";
  const host = window.location.hostname.toLowerCase();
  // Never expose internal Railway hostnames as customer-facing URLs
  if (host.endsWith(".up.railway.app")) {
    return "https://crm.novaesweb.site";
  }
  return window.location.origin;
}

export function PrivateUrlBanner() {
  const [panelUrl, setPanelUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.location.pathname.startsWith("/acesso-")) return;
    const base = window.location.pathname.split("/").slice(0, 2).join("/");
    setPanelUrl(`${window.location.origin}${base}`);
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (!panelUrl || dismissed) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(panelUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {}
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  }

  return (
    <section
      aria-label="Endereço exclusivo do painel"
      style={{
        background: "#f5f3ff",
        border: "1.5px solid #c4b5fd",
        borderRadius: "14px",
        padding: "14px 18px",
        marginBottom: "18px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "12px",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", flex: "1 1 320px" }}>
        <div
          style={{
            width: "36px",
            height: "36px",
            borderRadius: "10px",
            background: "#ede9fe",
            border: "1px solid #c4b5fd",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
            marginTop: "2px",
          }}
        >
          <LockKeyhole size={18} color="#6d28d9" />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 }}>
          <strong style={{ fontSize: "14px", color: "#0f172a" }}>
            Copie e guarde o link exclusivo do seu painel
          </strong>
          <span style={{ fontSize: "12.5px", color: "#475569", lineHeight: 1.45 }}>
            Por segurança, este endereço é aleatório e não pode ser adivinhado. Salve nos favoritos ou no seu WhatsApp — se perder, fale com o{" "}
            <a
              href={buildNovaesSupportWhatsappUrl("Olá! Preciso receber novamente o link exclusivo de acesso ao meu painel Novaes CRM IA.")}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "#6d28d9", fontWeight: 700, textDecoration: "underline" }}
            >
              suporte da NovaesWeb ({NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY})
            </a>{" "}
            para receber novamente.
          </span>
          <code
            style={{
              marginTop: "4px",
              padding: "6px 10px",
              borderRadius: "8px",
              background: "#ffffff",
              border: "1px solid #ddd6fe",
              color: "#5b21b6",
              fontSize: "12px",
              fontWeight: 700,
              wordBreak: "break-all",
            }}
          >
            {panelUrl}
          </code>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() => void handleCopy()}
          style={{
            padding: "9px 14px",
            borderRadius: "10px",
            border: "none",
            background: copied ? "#059669" : "linear-gradient(135deg, #7c3aed, #6d28d9)",
            color: "#ffffff",
            fontWeight: 700,
            fontSize: "12.5px",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "Link copiado!" : "Copiar link e guardar"}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          title="Já salvei o link"
          style={{
            padding: "8px 10px",
            borderRadius: "9px",
            border: "1px solid #ddd6fe",
            background: "#ffffff",
            color: "#64748b",
            fontWeight: 600,
            fontSize: "12px",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <X size={14} /> Já salvei
        </button>
      </div>
    </section>
  );
}

/**
 * Customer-facing URLs card inside Account & Security tab.
 * Shows ONLY client/operator URLs — NEVER exposes Master/Admin URLs.
 */
export function ClientAccessUrlsCard({ tenantId }: { tenantId?: string }) {
  const [origin, setOrigin] = useState("https://crm.novaesweb.site");
  const [clientPanelUrl, setClientPanelUrl] = useState(`https://crm.novaesweb.site${PUBLIC_CLIENT_BASE}`);
  const [operatorLoginUrl, setOperatorLoginUrl] = useState("https://crm.novaesweb.site/entrar");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);
  const [rotateNotice, setRotateNotice] = useState("");

  useEffect(() => {
    const resolvedOrigin = resolvePublicOrigin();
    setOrigin(resolvedOrigin);
    setClientPanelUrl(`${resolvedOrigin}${PUBLIC_CLIENT_BASE}`);
    setOperatorLoginUrl(`${resolvedOrigin}/entrar`);
    if (!tenantId) return;

    void fetch(`/api/crm/operator/access-link?tenant=${encodeURIComponent(tenantId)}`, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.clientPanelUrl) setClientPanelUrl(data.clientPanelUrl);
        if (data?.operatorLoginUrl) setOperatorLoginUrl(data.operatorLoginUrl);
        if (data?.publicSiteUrl) setOrigin(data.publicSiteUrl);
      })
      .catch(() => {});
  }, [tenantId]);

  async function handleRotateLink() {
    if (!tenantId || rotating) return;
    if (!window.confirm("Deseja gerar um novo link exclusivo para sua empresa? Lembre-se de copiar e guardar o novo link após gerar.")) {
      return;
    }
    setRotating(true);
    setRotateNotice("");
    try {
      const res = await fetch("/api/crm/operator/access-link", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.clientPanelUrl) {
        setClientPanelUrl(data.clientPanelUrl);
        setRotateNotice("Novo link exclusivo gerado! Copie e salve nos seus favoritos.");
        if (typeof window !== "undefined" && window.location.pathname.startsWith("/acesso-") && data.clientPanelPath) {
          window.history.replaceState({}, "", data.clientPanelPath);
        }
      }
    } finally {
      setRotating(false);
    }
  }

  const links = [
    {
      id: "client_panel",
      title: "URL Exclusiva Individual da Sua Empresa",
      description: "Endereço privado e único gerado exclusivamente para a sua empresa. Guarde nos favoritos!",
      url: clientPanelUrl,
      icon: <LockKeyhole size={18} color="#6d28d9" />,
      badge: "Exclusivo",
      rotatable: true,
    },
    {
      id: "operator_login",
      title: "URL de Acesso para Operadores (Equipe)",
      description: "Envie este link aos atendentes cadastrados na aba Equipe para eles fazerem login com e-mail e senha.",
      url: operatorLoginUrl,
      icon: <Users size={18} color="#2563eb" />,
      badge: "Equipe",
      rotatable: false,
    },
    {
      id: "public_site",
      title: "Site Oficial Novaes CRM IA",
      description: "Página principal da plataforma com planos e central de dúvidas.",
      url: origin,
      icon: <Globe size={18} color="#059669" />,
      badge: "Site",
      rotatable: false,
    },
  ];

  async function copyLink(id: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2500);
    } catch {}
  }

  return (
    <div className="op-card" style={{ padding: "22px", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <div
          style={{
            width: "40px",
            height: "40px",
            borderRadius: "11px",
            background: "#f5f3ff",
            border: "1px solid #ddd6fe",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
          }}
        >
          <Link2 size={20} color="#6d28d9" />
        </div>
        <div>
          <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "var(--crm-ink)" }}>
            URLs &amp; Links de Acesso da Sua Empresa
          </h3>
          <p style={{ margin: "3px 0 0", fontSize: "13px", color: "var(--crm-muted)" }}>
            Copie e guarde seus links oficiais de acesso do titular e da sua equipe de operadores.
          </p>
        </div>
      </div>

      {rotateNotice && (
        <div style={{ padding: "10px 14px", borderRadius: "10px", background: "#ecfdf5", border: "1px solid #6ee7b7", color: "#065f46", fontSize: "12.5px", fontWeight: 700 }}>
          {rotateNotice}
        </div>
      )}

      <div style={{ display: "grid", gap: "12px" }}>
        {links.map((item) => {
          const isCopied = copiedId === item.id;
          return (
            <div
              key={item.id}
              style={{
                padding: "14px 16px",
                borderRadius: "12px",
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: "11px", flex: "1 1 300px", minWidth: 0 }}>
                <div style={{ marginTop: "2px", flexShrink: 0 }}>{item.icon}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "3px", minWidth: 0, width: "100%" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "14px", color: "#0f172a" }}>{item.title}</strong>
                    <span
                      style={{
                        fontSize: "10.5px",
                        fontWeight: 800,
                        padding: "2px 8px",
                        borderRadius: "999px",
                        background: "#ede9fe",
                        color: "#5b21b6",
                        textTransform: "uppercase",
                      }}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <span style={{ fontSize: "12.5px", color: "#64748b" }}>{item.description}</span>
                  <code
                    style={{
                      marginTop: "4px",
                      padding: "6px 10px",
                      borderRadius: "8px",
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      color: "#334155",
                      fontSize: "12px",
                      fontWeight: 700,
                      wordBreak: "break-all",
                    }}
                  >
                    {item.url}
                  </code>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", flexShrink: 0 }}>
                {item.rotatable && tenantId && (
                  <button
                    type="button"
                    disabled={rotating}
                    onClick={() => void handleRotateLink()}
                    style={{
                      padding: "9px 12px",
                      borderRadius: "10px",
                      border: "1px solid #cbd5e1",
                      background: "#ffffff",
                      color: "#334155",
                      fontWeight: 700,
                      fontSize: "12px",
                      cursor: rotating ? "not-allowed" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                    }}
                  >
                    <RefreshCw size={13} /> {rotating ? "Gerando..." : "Gerar novo link"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void copyLink(item.id, item.url)}
                  style={{
                    padding: "9px 14px",
                    borderRadius: "10px",
                    border: "none",
                    background: isCopied ? "#059669" : "linear-gradient(135deg, #7c3aed, #6d28d9)",
                    color: "#ffffff",
                    fontWeight: 700,
                    fontSize: "12.5px",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  {isCopied ? <Check size={14} /> : <Copy size={14} />}
                  {isCopied ? "Copiado!" : "Copiar URL"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* SUPORTE OFICIAL NOVAESWEB NO WHATSAPP */}
      <div
        style={{
          padding: "16px 18px",
          borderRadius: "13px",
          background: "linear-gradient(135deg, rgba(22, 163, 74, 0.08), rgba(124, 58, 237, 0.06))",
          border: "1px solid rgba(22, 163, 74, 0.28)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: "1 1 260px" }}>
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "11px",
              background: "#dcfce7",
              border: "1px solid #86efac",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <Headphones size={20} color="#15803d" />
          </div>
          <div>
            <strong style={{ display: "block", fontSize: "14.5px", color: "#0f172a" }}>
              Suporte Oficial NovaesWeb — WhatsApp {NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}
            </strong>
            <span style={{ fontSize: "12.5px", color: "#475569" }}>
              Precisa de ajuda com conexão do WhatsApp, IA, planos ou recuperação de link? Fale direto com nossa equipe.
            </span>
          </div>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => void copyLink("support_phone", NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY)}
            style={{
              padding: "9px 12px",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#334155",
              fontWeight: 700,
              fontSize: "12px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            {copiedId === "support_phone" ? <Check size={14} /> : <Copy size={14} />}
            {copiedId === "support_phone" ? "Número copiado!" : NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}
          </button>
          <a
            href={buildNovaesSupportWhatsappUrl("Olá! Sou cliente do NovaesWeb CRM IA e preciso de suporte.")}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: "9px 15px",
              borderRadius: "10px",
              background: "#16a34a",
              color: "#ffffff",
              fontWeight: 800,
              fontSize: "12.5px",
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <MessageCircle size={15} /> Chamar Suporte no WhatsApp
          </a>
        </div>
      </div>

      {/* DOCUMENTOS LEGAIS E TRANSPARÊNCIA */}
      <div
        style={{
          padding: "14px 16px",
          borderRadius: "12px",
          background: "#f8fafc",
          border: "1px solid #e2e8f0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <span style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a" }}>
          📄 Documentos Legais &amp; Transparência da Conta
        </span>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", fontSize: "12.5px", fontWeight: 700 }}>
          <a href="/termos" target="_blank" rel="noopener noreferrer" style={{ color: "#5b21b6", textDecoration: "underline" }}>
            Termos de Uso
          </a>
          <a href="/privacidade" target="_blank" rel="noopener noreferrer" style={{ color: "#5b21b6", textDecoration: "underline" }}>
            Política de Privacidade (LGPD)
          </a>
          <a href="/cobranca" target="_blank" rel="noopener noreferrer" style={{ color: "#5b21b6", textDecoration: "underline" }}>
            Regras de Cobrança &amp; Cancelamento
          </a>
        </div>
      </div>
    </div>
  );
}
