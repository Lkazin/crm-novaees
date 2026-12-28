import Link from "next/link";
import {
  NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY,
  buildNovaesSupportWhatsappUrl,
} from "@/lib/crm/support-contact";

export function LegalPageShell({
  badge,
  title,
  subtitle,
  activePage,
  children,
}: {
  badge: string;
  title: string;
  subtitle: string;
  activePage: "termos" | "privacidade" | "cobranca";
  children: React.ReactNode;
}) {
  const supportHref = buildNovaesSupportWhatsappUrl(
    `Olá! Tenho uma dúvida sobre ${title} do Novaes CRM IA.`
  );

  const navItems = [
    { id: "termos" as const, href: "/termos", label: "Termos de Uso" },
    { id: "privacidade" as const, href: "/privacidade", label: "Privacidade (LGPD)" },
    { id: "cobranca" as const, href: "/cobranca", label: "Cobrança & Cancelamento" },
  ];

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f8fafc",
        color: "#0f172a",
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      }}
    >
      <header
        style={{
          background: "linear-gradient(135deg, #1b0a33 0%, #3b0764 55%, #6d28d9 100%)",
          color: "#ffffff",
          padding: "28px 20px 36px",
        }}
      >
        <div style={{ maxWidth: "880px", margin: "0 auto" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "22px",
            }}
          >
            <Link
              href="/"
              style={{
                color: "#ffffff",
                textDecoration: "none",
                fontWeight: 800,
                fontSize: "16px",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              ← Voltar ao Novaes CRM IA
            </Link>

            <nav aria-label="Documentos legais" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {navItems.map((item) => {
                const isActive = item.id === activePage;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    style={{
                      padding: "7px 13px",
                      borderRadius: "999px",
                      fontSize: "12.5px",
                      fontWeight: 700,
                      textDecoration: "none",
                      background: isActive ? "#ffffff" : "rgba(255,255,255,0.14)",
                      color: isActive ? "#4c1d95" : "#f8fafc",
                      border: isActive ? "1px solid #ffffff" : "1px solid rgba(255,255,255,0.22)",
                    }}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <span
            style={{
              display: "inline-block",
              padding: "4px 11px",
              borderRadius: "999px",
              background: "rgba(236, 64, 132, 0.28)",
              border: "1px solid rgba(244, 114, 182, 0.55)",
              fontSize: "11.5px",
              fontWeight: 800,
              letterSpacing: "0.4px",
              marginBottom: "10px",
            }}
          >
            {badge}
          </span>
          <h1 style={{ margin: "0 0 8px", fontSize: "30px", fontWeight: 900, letterSpacing: "-0.5px" }}>
            {title}
          </h1>
          <p style={{ margin: 0, fontSize: "15px", color: "#e9d5ff", maxWidth: "700px", lineHeight: 1.55 }}>
            {subtitle}
          </p>
        </div>
      </header>

      <article
        style={{
          maxWidth: "880px",
          margin: "-18px auto 48px",
          padding: "32px 28px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "18px",
          boxShadow: "0 12px 34px rgba(15, 23, 42, 0.06)",
          display: "flex",
          flexDirection: "column",
          gap: "22px",
          fontSize: "14.5px",
          lineHeight: 1.72,
          color: "#1e293b",
        }}
      >
        {children}

        <section
          style={{
            marginTop: "10px",
            padding: "18px 20px",
            borderRadius: "14px",
            background: "#f5f3ff",
            border: "1px solid #ddd6fe",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div>
            <strong style={{ display: "block", color: "#0f172a", fontSize: "15px" }}>
              Canal Oficial de Suporte e Atendimento (NovaesWeb)
            </strong>
            <span style={{ fontSize: "13px", color: "#334155" }}>
              Dúvidas, solicitações LGPD ou suporte comercial: WhatsApp{" "}
              <strong>{NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}</strong>
            </span>
          </div>
          <a
            href={supportHref}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: "10px 16px",
              borderRadius: "10px",
              background: "#16a34a",
              color: "#ffffff",
              fontWeight: 800,
              fontSize: "13px",
              textDecoration: "none",
            }}
          >
            Falar no WhatsApp {NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}
          </a>
        </section>

        <footer
          style={{
            borderTop: "1px solid #e2e8f0",
            paddingTop: "16px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
            fontSize: "12.5px",
            color: "#475569",
          }}
        >
          <span>Última atualização: Dezembro de 2026 · Novaes CRM IA (NovaesWeb)</span>
          <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
            <Link href="/termos" style={{ color: "#5b21b6", fontWeight: 700 }}>Termos de Uso</Link>
            <Link href="/privacidade" style={{ color: "#5b21b6", fontWeight: 700 }}>Privacidade (LGPD)</Link>
            <Link href="/cobranca" style={{ color: "#5b21b6", fontWeight: 700 }}>Cobrança &amp; Cancelamento</Link>
          </div>
        </footer>
      </article>
    </main>
  );
}
