import type { Metadata } from "next";
import Link from "next/link";
import {
  NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY,
  buildNovaesSupportWhatsappUrl,
} from "@/lib/crm/support-contact";
import { SEO_LANDING_PAGES, type SeoPageConfig } from "@/lib/crm/seo-pages";

const SITE_BASE = "https://crm.novaesweb.site";

export function buildSeoPageMetadata(page: SeoPageConfig): Metadata {
  const canonicalUrl = `${SITE_BASE}${page.path}`;
  return {
    title: page.metaTitle,
    description: page.metaDescription,
    keywords: page.keywords,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: "Novaes CRM IA",
      url: canonicalUrl,
      title: page.metaTitle,
      description: page.metaDescription,
      images: [
        {
          url: `${SITE_BASE}/sitecrm/assets/logo-full.jpg`,
          width: 1024,
          height: 1024,
          alt: page.h1,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: page.metaTitle,
      description: page.metaDescription,
      images: [`${SITE_BASE}/sitecrm/assets/logo-full.jpg`],
    },
  };
}

export function SeoLandingPage({ page }: { page: SeoPageConfig }) {
  const whatsappHref = buildNovaesSupportWhatsappUrl(page.whatsappPrefill);
  const relatedPages = SEO_LANDING_PAGES.filter((p) => p.slug !== page.slug);
  const canonicalUrl = `${SITE_BASE}${page.path}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Novaes CRM IA",
            item: `${SITE_BASE}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: page.shortLabel,
            item: canonicalUrl,
          },
        ],
      },
      {
        "@type": "SoftwareApplication",
        name: "Novaes CRM IA",
        alternateName: page.shortLabel,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        url: canonicalUrl,
        image: `${SITE_BASE}/sitecrm/assets/logo-full.jpg`,
        description: page.metaDescription,
        offers: [
          { "@type": "Offer", name: "Plano Essencial", price: "79.80", priceCurrency: "BRL" },
          { "@type": "Offer", name: "Plano Profissional", price: "139.90", priceCurrency: "BRL" },
          { "@type": "Offer", name: "Plano Empresarial", price: "298.00", priceCurrency: "BRL" },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: page.faqs.map((f) => ({
          "@type": "Question",
          name: f.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: f.answer,
          },
        })),
      },
    ],
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#06020c",
        color: "#f8fafc",
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      }}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Top Navigation */}
      <header
        style={{
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          background: "rgba(6,2,12,0.92)",
          position: "sticky",
          top: 0,
          zIndex: 20,
          backdropFilter: "blur(10px)",
        }}
      >
        <div
          style={{
            maxWidth: "1080px",
            margin: "0 auto",
            padding: "14px 20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "14px",
            flexWrap: "wrap",
          }}
        >
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "10px",
              color: "#ffffff",
              textDecoration: "none",
              fontWeight: 900,
              fontSize: "17px",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/sitecrm/assets/logo-mark-sm.png"
              alt="Novaes CRM IA"
              width={32}
              height={32}
              style={{ borderRadius: "8px" }}
            />
            <span>Novaes CRM IA</span>
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <Link
              href="/#planos"
              style={{
                color: "#e2e8f0",
                textDecoration: "none",
                fontWeight: 700,
                fontSize: "13.5px",
                padding: "8px 12px",
              }}
            >
              Ver Planos
            </Link>
            <Link
              href="/?cadastro=1"
              style={{
                padding: "9px 18px",
                borderRadius: "999px",
                background: "linear-gradient(135deg, #7c3aed, #ec4899)",
                color: "#ffffff",
                textDecoration: "none",
                fontWeight: 800,
                fontSize: "13.5px",
                boxShadow: "0 6px 20px rgba(124, 58, 237, 0.35)",
              }}
            >
              Testar 7 Dias Grátis
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        style={{
          background:
            "radial-gradient(circle at 20% 20%, rgba(124, 58, 237, 0.28), transparent 55%), radial-gradient(circle at 80% 10%, rgba(236, 72, 153, 0.22), transparent 50%), #06020c",
          padding: "56px 20px 48px",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div style={{ maxWidth: "960px", margin: "0 auto" }}>
          <nav aria-label="Breadcrumb" style={{ fontSize: "12.5px", color: "#cbd5e1", marginBottom: "16px" }}>
            <Link href="/" style={{ color: "#c4b5fd", textDecoration: "none", fontWeight: 600 }}>
              Início
            </Link>{" "}
            / <span>{page.shortLabel}</span>
          </nav>

          <span
            style={{
              display: "inline-block",
              padding: "5px 12px",
              borderRadius: "999px",
              background: "rgba(124, 58, 237, 0.22)",
              border: "1px solid rgba(196, 181, 253, 0.4)",
              color: "#e9d5ff",
              fontSize: "11.5px",
              fontWeight: 800,
              letterSpacing: "0.6px",
              marginBottom: "16px",
            }}
          >
            {page.badge}
          </span>

          <h1
            style={{
              margin: "0 0 16px",
              fontSize: "clamp(28px, 4.4vw, 44px)",
              lineHeight: 1.15,
              fontWeight: 900,
              letterSpacing: "-0.6px",
              color: "#ffffff",
            }}
          >
            {page.h1}
          </h1>

          <p
            style={{
              margin: "0 0 28px",
              fontSize: "17px",
              lineHeight: 1.65,
              color: "#cbd5e1",
              maxWidth: "780px",
            }}
          >
            {page.heroSubtitle}
          </p>

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", marginBottom: "28px" }}>
            <Link
              href="/?cadastro=1"
              style={{
                padding: "14px 26px",
                borderRadius: "12px",
                background: "linear-gradient(135deg, #7c3aed, #ec4899)",
                color: "#ffffff",
                textDecoration: "none",
                fontWeight: 800,
                fontSize: "15.5px",
                boxShadow: "0 10px 28px rgba(124, 58, 237, 0.35)",
              }}
            >
              Criar Conta Grátis (7 Dias) →
            </Link>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: "14px 22px",
                borderRadius: "12px",
                border: "1px solid rgba(255,255,255,0.22)",
                background: "rgba(255,255,255,0.06)",
                color: "#ffffff",
                textDecoration: "none",
                fontWeight: 700,
                fontSize: "15px",
              }}
            >
              Falar no WhatsApp {NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}
            </a>
          </div>

          <div
            style={{
              display: "flex",
              gap: "16px",
              flexWrap: "wrap",
              fontSize: "13px",
              color: "#e2e8f0",
              fontWeight: 600,
            }}
          >
            <span>✓ 7 dias grátis sem cartão</span>
            <span>✓ Sem taxa de implantação</span>
            <span>✓ Planos a partir de R$ 79,80/mês</span>
            <span>✓ Funil de Vendas incluso</span>
          </div>
        </div>
      </section>

      {/* Content Container */}
      <div style={{ maxWidth: "960px", margin: "0 auto", padding: "44px 20px 64px", display: "flex", flexDirection: "column", gap: "40px" }}>
        {/* Intro */}
        <section
          style={{
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: "18px",
            padding: "28px",
          }}
        >
          <h2 style={{ margin: "0 0 14px", fontSize: "24px", fontWeight: 800, color: "#ffffff" }}>
            {page.introTitle}
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "15.5px", lineHeight: 1.7, color: "#cbd5e1" }}>
            {page.introParagraphs.map((paragraph, i) => (
              <p key={i} style={{ margin: 0 }}>
                {paragraph}
              </p>
            ))}
          </div>
        </section>

        {/* Benefits Grid */}
        <section>
          <h2 style={{ margin: "0 0 18px", fontSize: "24px", fontWeight: 800, color: "#ffffff" }}>
            {page.benefitsTitle}
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: "16px",
            }}
          >
            {page.benefits.map((b, i) => (
              <article
                key={i}
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(196, 181, 253, 0.2)",
                  borderRadius: "16px",
                  padding: "22px",
                }}
              >
                <h3 style={{ margin: "0 0 8px", fontSize: "17px", fontWeight: 800, color: "#e9d5ff" }}>
                  {b.title}
                </h3>
                <p style={{ margin: 0, fontSize: "14.5px", lineHeight: 1.65, color: "#cbd5e1" }}>
                  {b.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Use Cases */}
        <section
          style={{
            background: "linear-gradient(135deg, rgba(124, 58, 237, 0.14), rgba(236, 72, 153, 0.08))",
            border: "1px solid rgba(196, 181, 253, 0.25)",
            borderRadius: "18px",
            padding: "28px",
          }}
        >
          <h2 style={{ margin: "0 0 14px", fontSize: "22px", fontWeight: 800, color: "#ffffff" }}>
            {page.useCasesTitle}
          </h2>
          <ul style={{ margin: 0, paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "10px", fontSize: "15px", lineHeight: 1.6, color: "#f1f5f9" }}>
            {page.useCases.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>

        {/* Pricing Summary Strip */}
        <section
          style={{
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: "18px",
            padding: "28px",
          }}
        >
          <h2 style={{ margin: "0 0 8px", fontSize: "22px", fontWeight: 800, color: "#ffffff" }}>
            Planos transparentes, sem taxa de implantação
          </h2>
          <p style={{ margin: "0 0 20px", fontSize: "14.5px", color: "#cbd5e1" }}>
            Comece com 7 dias grátis sem cartão de crédito. Depois, escolha o plano ideal para o tamanho da sua equipe:
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px", marginBottom: "22px" }}>
            {[
              { name: "Essencial", price: "R$ 79,80/mês", detail: "1 WhatsApp · 2 acessos · IA 24h + Funil de Vendas" },
              { name: "Profissional", price: "R$ 139,90/mês", detail: "3 WhatsApps · 10 acessos · Setores, Etiquetas e Disparos" },
              { name: "Empresarial", price: "R$ 298,00/mês", detail: "5 WhatsApps · 20 acessos · Relatórios Avançados + Suporte Prioritário" },
            ].map((plan) => (
              <div
                key={plan.name}
                style={{
                  background: "#0f0720",
                  border: "1px solid rgba(196, 181, 253, 0.25)",
                  borderRadius: "14px",
                  padding: "18px",
                }}
              >
                <div style={{ fontSize: "14px", fontWeight: 800, color: "#c4b5fd" }}>{plan.name}</div>
                <div style={{ fontSize: "24px", fontWeight: 900, color: "#ffffff", margin: "4px 0 6px" }}>{plan.price}</div>
                <div style={{ fontSize: "13px", color: "#cbd5e1", lineHeight: 1.5 }}>{plan.detail}</div>
              </div>
            ))}
          </div>
          <Link
            href="/?cadastro=1"
            style={{
              display: "inline-block",
              padding: "13px 24px",
              borderRadius: "12px",
              background: "linear-gradient(135deg, #7c3aed, #ec4899)",
              color: "#ffffff",
              textDecoration: "none",
              fontWeight: 800,
              fontSize: "15px",
            }}
          >
            Ativar Meus 7 Dias Grátis Agora →
          </Link>
        </section>

        {/* FAQ Section */}
        <section>
          <h2 style={{ margin: "0 0 16px", fontSize: "24px", fontWeight: 800, color: "#ffffff" }}>
            {page.faqTitle}
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {page.faqs.map((faq, i) => (
              <div
                key={i}
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: "14px",
                  padding: "18px 20px",
                }}
              >
                <h3 style={{ margin: "0 0 6px", fontSize: "16px", fontWeight: 800, color: "#ffffff" }}>
                  {faq.question}
                </h3>
                <p style={{ margin: 0, fontSize: "14.5px", lineHeight: 1.65, color: "#cbd5e1" }}>
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Internal SEO Cluster Links */}
        <section
          style={{
            borderTop: "1px solid rgba(255,255,255,0.1)",
            paddingTop: "28px",
          }}
        >
          <h2 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: 800, color: "#e9d5ff" }}>
            Outras soluções do Novaes CRM IA
          </h2>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "20px" }}>
            <Link
              href="/"
              style={{
                padding: "8px 14px",
                borderRadius: "999px",
                border: "1px solid rgba(196, 181, 253, 0.3)",
                background: "rgba(255,255,255,0.04)",
                color: "#f8fafc",
                textDecoration: "none",
                fontSize: "13px",
                fontWeight: 700,
              }}
            >
              Página Inicial — Novaes CRM IA
            </Link>
            {relatedPages.map((rel) => (
              <Link
                key={rel.slug}
                href={rel.path}
                style={{
                  padding: "8px 14px",
                  borderRadius: "999px",
                  border: "1px solid rgba(196, 181, 253, 0.3)",
                  background: "rgba(255,255,255,0.04)",
                  color: "#f8fafc",
                  textDecoration: "none",
                  fontSize: "13px",
                  fontWeight: 700,
                }}
              >
                {rel.shortLabel}
              </Link>
            ))}
          </div>
          <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", fontSize: "12.5px", color: "#94a3b8" }}>
            <Link href="/termos" style={{ color: "#cbd5e1", textDecoration: "none" }}>
              Termos de Uso
            </Link>
            <Link href="/privacidade" style={{ color: "#cbd5e1", textDecoration: "none" }}>
              Política de Privacidade (LGPD)
            </Link>
            <Link href="/cobranca" style={{ color: "#cbd5e1", textDecoration: "none" }}>
              Regras de Cobrança e Cancelamento
            </Link>
            <span>NovaesWeb · Suporte WhatsApp: {NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}</span>
          </div>
        </section>
      </div>
    </main>
  );
}
