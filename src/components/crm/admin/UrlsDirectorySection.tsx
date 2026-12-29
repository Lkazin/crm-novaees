"use client";

import { useMemo, useState } from "react";
import {
  Copy,
  Check,
  ExternalLink,
  Globe,
  Link2,
  Lock,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Webhook,
} from "lucide-react";
import { PUBLIC_CLIENT_WORKSPACE_PATH } from "@/lib/crm/surface";

type UrlClientItem = {
  id: string;
  name: string;
  email?: string;
  ownerName?: string;
  isMasterOwnTenant?: boolean;
  businessDetails?: {
    ownerName?: string;
    businessWhatsapp?: string;
    privateAccessSlug?: string;
  };
  plan: {
    name: string;
    isTrial?: boolean;
  };
};

type Props<T extends UrlClientItem> = {
  clients: T[];
  onNavigateSection: (section: string) => void;
  onSendWhatsappDirect: (params: {
    client: T;
    message: string;
    label: string;
  }) => Promise<void>;
  sendingKey: string | null;
};

const PUBLIC_DOMAIN_ORIGIN = "https://crm.novaesweb.site";
const CLIENT_APP_ORIGIN = "https://app.novaesweb.site";

export function UrlsDirectorySection<T extends UrlClientItem>({
  clients,
  onNavigateSection,
  onSendWhatsappDirect,
  sendingKey,
}: Props<T>) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const currentOrigin =
    typeof window !== "undefined" ? window.location.origin : "https://crm-ai-app-production.up.railway.app";

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const systemLinks = useMemo(
    () => [
      {
        id: "public_site",
        group: "Site Público & Captação",
        title: "Site Público de Vendas (Teste Grátis 7 Dias)",
        description: "Página principal onde novos clientes conhecem o CRM, testam o simulador e criam conta grátis.",
        url: `${PUBLIC_DOMAIN_ORIGIN}/`,
        badge: "Público",
        badgeBg: "#ecfdf5",
        badgeColor: "#047857",
        icon: <Globe size={18} color="#059669" />,
      },
      {
        id: "client_app_subdomain",
        group: "Área do Cliente",
        title: "Painel Oficial do Cliente (Subdomínio Exclusivo app.novaesweb.site)",
        description: "Endereço limpo e profissional para clientes e operadores entrarem direto no CRM (bloqueia /admin com 404 e não entra no Google).",
        url: `${CLIENT_APP_ORIGIN}/`,
        badge: "Oficial",
        badgeBg: "#ecfdf5",
        badgeColor: "#047857",
        icon: <Sparkles size={18} color="#059669" />,
      },
      {
        id: "client_login",
        group: "Área do Cliente",
        title: "Portal de Login do Cliente (Recuperar Senha / Entrar)",
        description: "Tela de entrada para clientes com e-mail, senha e recuperação de senha via E-mail ou WhatsApp.",
        url: `${CLIENT_APP_ORIGIN}/entrar`,
        badge: "Clientes",
        badgeBg: "#f5f3ff",
        badgeColor: "#6d28d9",
        icon: <Users size={18} color="#7c3aed" />,
      },
      {
        id: "client_panel_public",
        group: "Área do Cliente",
        title: "Área do Cliente — Link Compatível Antigo (crm.novaesweb.site)",
        description: "Mantido 100% compatível para clientes que já salvaram o link antigo nos favoritos.",
        url: `${PUBLIC_DOMAIN_ORIGIN}${PUBLIC_CLIENT_WORKSPACE_PATH}`,
        badge: "Compatível",
        badgeBg: "#eff6ff",
        badgeColor: "#1d4ed8",
        icon: <Lock size={18} color="#2563eb" />,
      },
      {
        id: "client_panel_internal",
        group: "Área do Cliente",
        title: "Área do Cliente (Acesso Direto pelo Servidor Railway)",
        description: "Acesso interno ao painel de cliente / operador para testes rápidos pela equipe NovaesWeb.",
        url: `${currentOrigin}/cliente`,
        badge: "Interno",
        badgeBg: "#f8fafc",
        badgeColor: "#475569",
        icon: <Sparkles size={18} color="#6366f1" />,
      },
      {
        id: "master_admin",
        group: "Área Administrativa (Restrita)",
        title: "Painel Master Administrativo (Sua Área Privada)",
        description: "Acesso exclusivo do administrador NovaesWeb. Nunca divulgue este link para clientes.",
        url: `${currentOrigin}/admin`,
        badge: "Só Master",
        badgeBg: "#fef2f2",
        badgeColor: "#b91c1c",
        icon: <ShieldCheck size={18} color="#dc2626" />,
      },
      {
        id: "master_login",
        group: "Área Administrativa (Restrita)",
        title: "Tela de Login Exclusiva do Master",
        description: "Endereço de autenticação exclusiva do Painel Master (bloqueado com 404 no domínio público).",
        url: `${currentOrigin}/novaescrmadm`,
        badge: "Só Master",
        badgeBg: "#fef2f2",
        badgeColor: "#b91c1c",
        icon: <ShieldCheck size={18} color="#dc2626" />,
      },
      {
        id: "webhook_asaas",
        group: "Integrações & Webhooks",
        title: "Webhook Oficial do Asaas (Pagamentos Automáticos)",
        description: "Endpoint que recebe confirmações de PIX, Cartão e Assinaturas em tempo real.",
        url: `${PUBLIC_DOMAIN_ORIGIN}/api/crm/billing/webhook`,
        badge: "API",
        badgeBg: "#f1f5f9",
        badgeColor: "#334155",
        icon: <Webhook size={18} color="#475569" />,
      },
      {
        id: "webhook_evolution",
        group: "Integrações & Webhooks",
        title: "Webhook da Evolution API (Mensagens WhatsApp)",
        description: "Endpoint que conecta as mensagens do WhatsApp à IA do CRM.",
        url: `${currentOrigin}/api/evolution/webhook`,
        badge: "API",
        badgeBg: "#f1f5f9",
        badgeColor: "#334155",
        icon: <Webhook size={18} color="#475569" />,
      },
    ],
    [currentOrigin]
  );

  const quickInternalAreas = [
    { id: "clients", label: "🏢 Empresas & Clientes" },
    { id: "kpis", label: "💰 Faturamento & Métricas" },
    { id: "receipts", label: "🧾 Comprovantes & Pagamentos" },
    { id: "plans", label: "💳 Planos & Níveis de IA" },
    { id: "recharges", label: "🪙 Recargas & PIX" },
    { id: "providers", label: "🧠 Provedores de IA" },
    { id: "security", label: "🔑 Recuperação de Senha" },
    { id: "crm", label: "💬 CRM NovaesWeb (WhatsApp & IA)" },
  ];

  const clientLinks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients
      .filter((c) => !c.isMasterOwnTenant)
      .filter((c) => {
        if (!q) return true;
        const hay = [c.name, c.ownerName, c.businessDetails?.ownerName, c.email, c.businessDetails?.businessWhatsapp]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .map((client) => {
        const slug = client.businessDetails?.privateAccessSlug?.trim();
        const url = slug
          ? `${PUBLIC_DOMAIN_ORIGIN}/acesso-${slug}`
          : `${PUBLIC_DOMAIN_ORIGIN}${PUBLIC_CLIENT_WORKSPACE_PATH}`;
        return {
          client,
          url,
          isUniqueSlug: Boolean(slug),
        };
      });
  }, [clients, search]);

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
      {/* ATALHOS RÁPIDOS INTERNOS DO PAINEL */}
      <div className="op-card" style={{ padding: "18px 20px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 800, color: "#0f172a" }}>
              Ir direto para qualquer área do Painel Master
            </h3>
            <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
              Atalhos de 1 clique para navegar rapidamente entre todas as áreas do sistema.
            </p>
          </div>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {quickInternalAreas.map((area) => (
            <button
              key={area.id}
              type="button"
              onClick={() => onNavigateSection(area.id)}
              style={{
                padding: "8px 13px",
                borderRadius: "10px",
                border: "1px solid #ddd6fe",
                background: "#f5f3ff",
                color: "#5b21b6",
                fontSize: "12.5px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {area.label}
            </button>
          ))}
        </div>
      </div>

      {/* TODOS OS URLS OFICIAIS DO SISTEMA */}
      <div className="op-card" style={{ padding: "22px" }}>
        <div style={{ marginBottom: "16px" }}>
          <h3 style={{ margin: "0 0 4px", fontSize: "17px", fontWeight: 800, color: "#0f172a", display: "flex", alignItems: "center", gap: "8px" }}>
            <Link2 size={18} color="#7c3aed" /> URLs Oficiais da Plataforma NovaesWeb
          </h3>
          <p style={{ margin: 0, fontSize: "12.5px", color: "#64748b" }}>
            Todos os endereços importantes reunidos em um só lugar para abrir ou copiar com segurança.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: "12px" }}>
          {systemLinks.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <div
                key={item.id}
                style={{
                  padding: "14px 16px",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  background: "#f8fafc",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "4px" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", fontWeight: 800, fontSize: "13.5px", color: "#0f172a" }}>
                      {item.icon} {item.title}
                    </span>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "999px",
                        fontSize: "10.5px",
                        fontWeight: 800,
                        background: item.badgeBg,
                        color: item.badgeColor,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#64748b", lineHeight: 1.45 }}>
                    {item.description}
                  </p>
                  <div
                    style={{
                      padding: "8px 10px",
                      borderRadius: "8px",
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      fontFamily: "monospace",
                      fontSize: "11.5px",
                      color: "#334155",
                      wordBreak: "break-all",
                    }}
                  >
                    {item.url}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "4px" }}>
                  <button
                    type="button"
                    onClick={() => void copyText(item.id, item.url)}
                    style={{
                      flex: 1,
                      minWidth: "110px",
                      padding: "7px 10px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      background: isCopied ? "#ecfdf5" : "#ffffff",
                      color: isCopied ? "#047857" : "#334155",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "5px",
                    }}
                  >
                    {isCopied ? <Check size={13} /> : <Copy size={13} />}
                    {isCopied ? "Copiado!" : "Copiar URL"}
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      flex: 1,
                      minWidth: "110px",
                      padding: "7px 10px",
                      borderRadius: "8px",
                      background: "#6d28d9",
                      color: "#ffffff",
                      fontSize: "12px",
                      fontWeight: 700,
                      textDecoration: "none",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "5px",
                    }}
                  >
                    <ExternalLink size={13} /> Abrir Área
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* LINKS EXCLUSIVOS POR EMPRESA / CLIENTE */}
      <div className="op-card" style={{ padding: "22px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
              Links Exclusivos de Cada Empresa (Suporte Rápido)
            </h3>
            <p style={{ margin: 0, fontSize: "12.5px", color: "#64748b" }}>
              Se algum cliente perder o link exclusivo do painel, copie aqui ou reenvie diretamente no WhatsApp dele em 1 clique.
            </p>
          </div>
          <div style={{ position: "relative", minWidth: "240px" }}>
            <Search
              size={15}
              color="#94a3b8"
              style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar empresa..."
              style={{
                width: "100%",
                padding: "9px 12px 9px 34px",
                borderRadius: "9px",
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                color: "#0f172a",
                fontSize: "13px",
              }}
            />
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {clientLinks.length === 0 ? (
            <p style={{ margin: 0, fontSize: "13px", color: "#64748b", padding: "16px", background: "#f8fafc", borderRadius: "10px", textAlign: "center" }}>
              Nenhuma empresa encontrada.
            </p>
          ) : (
            clientLinks.map(({ client, url, isUniqueSlug }) => {
              const copyKey = `client_url_${client.id}`;
              const sendKey = `send_url_${client.id}`;
              const isCopied = copiedId === copyKey;
              const isSending = sendingKey === sendKey;
              return (
                <div
                  key={client.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "12px",
                    padding: "12px 14px",
                    borderRadius: "11px",
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                  }}
                >
                  <div style={{ minWidth: "240px", flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                      <strong style={{ color: "#0f172a", fontSize: "14px" }}>{client.name}</strong>
                      <span
                        style={{
                          padding: "2px 8px",
                          borderRadius: "999px",
                          fontSize: "10.5px",
                          fontWeight: 700,
                          background: isUniqueSlug ? "#ecfdf5" : "#f5f3ff",
                          color: isUniqueSlug ? "#047857" : "#6d28d9",
                        }}
                      >
                        {isUniqueSlug ? "🔒 Link Exclusivo Individual" : "Link Protegido Padrão"}
                      </span>
                      <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                        {client.businessDetails?.ownerName || client.ownerName || client.email || ""}
                      </span>
                    </div>
                    <code style={{ fontSize: "11.5px", color: "#475569", wordBreak: "break-all" }}>{url}</code>
                  </div>

                  <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => void copyText(copyKey, url)}
                      style={{
                        padding: "7px 11px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        background: isCopied ? "#ecfdf5" : "#ffffff",
                        color: isCopied ? "#047857" : "#334155",
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                      }}
                    >
                      {isCopied ? <Check size={13} /> : <Copy size={13} />}
                      {isCopied ? "Copiado" : "Copiar"}
                    </button>

                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        padding: "7px 11px",
                        borderRadius: "8px",
                        background: "#6d28d9",
                        color: "#ffffff",
                        fontSize: "12px",
                        fontWeight: 700,
                        textDecoration: "none",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                      }}
                    >
                      <ExternalLink size={13} /> Abrir
                    </a>

                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => {
                        const owner = client.businessDetails?.ownerName || client.ownerName || client.name;
                        const msg =
                          `🔐 *Link de Acesso ao seu Painel — NovaesWeb CRM AI*\n\n` +
                          `Olá, *${owner}*! Conforme solicitado, segue o link privado de acesso ao painel da *${client.name}*:\n\n` +
                          `🔗 ${url}\n\n` +
                          `Guarde esse link nos favoritos do navegador. Qualquer dúvida, estamos à disposição!`;
                        void onSendWhatsappDirect({ client, message: msg, label: sendKey });
                      }}
                      style={{
                        padding: "7px 11px",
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
                        gap: "5px",
                      }}
                    >
                      <MessageCircle size={13} /> {isSending ? "Enviando..." : "Enviar no WhatsApp"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
