import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  MessageCircle,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY,
  buildNovaesSupportWhatsappUrl,
} from "@/lib/crm/support-contact";
import { SEO_LANDING_PAGES, type SeoPageConfig } from "@/lib/crm/seo-pages";
import "./seo-landing.css";

const SITE_BASE = "https://crm.novaesweb.site";

export function buildSeoPageMetadata(page: SeoPageConfig): Metadata {
  const canonicalUrl = `${SITE_BASE}${page.path}`;
  const ogImageUrl = `${SITE_BASE}${page.heroImage}`;
  const fullTitle = `${page.h1Prefix}${page.h1Highlight}${page.h1Suffix || ""}`;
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
          url: ogImageUrl,
          width: 1200,
          height: 750,
          alt: fullTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: page.metaTitle,
      description: page.metaDescription,
      images: [ogImageUrl],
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
        image: `${SITE_BASE}${page.heroImage}`,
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
    <main className="seo-page">
      <div className="seo-bg-stage" aria-hidden="true" />
      <div className="seo-bg-grid" aria-hidden="true" />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Sticky Header */}
      <header className="seo-header">
        <div className="seo-wrap seo-header-inner">
          <Link href="/" className="seo-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/sitecrm/assets/logo-mark-sm.png" alt="Novaes CRM IA" width={36} height={36} />
            <span>Novaes CRM IA</span>
          </Link>

          <nav className="seo-nav-actions" aria-label="Navegação principal">
            <Link href="/" className="seo-nav-link">
              Início
            </Link>
            <Link href="#planos" className="seo-nav-link">
              Planos
            </Link>
            <Link href="#faq" className="seo-nav-link">
              Dúvidas
            </Link>
            <Link href="/?cadastro=1" className="seo-btn-primary sm">
              <Sparkles size={14} /> Testar 7 Dias Grátis
            </Link>
          </nav>
        </div>
      </header>

      <div className="seo-wrap">
        {/* Split Hero */}
        <section className="seo-hero">
          <nav className="seo-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Novaes CRM IA</Link>
            <span>›</span>
            <span>{page.shortLabel}</span>
          </nav>

          <div className="seo-hero-grid">
            <div>
              <div className="seo-pill">
                <span className="seo-pill-dot" />
                {page.badge}
              </div>

              <h1 className="seo-h1">
                {page.h1Prefix}
                <span className="seo-gradient-text">{page.h1Highlight}</span>
                {page.h1Suffix || ""}
              </h1>

              <p className="seo-hero-sub">{page.heroSubtitle}</p>

              <div className="seo-cta-row">
                <Link href="/?cadastro=1" className="seo-btn-primary">
                  Criar Conta Grátis (7 Dias) <ArrowRight size={17} />
                </Link>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="seo-btn-ghost"
                >
                  <MessageCircle size={17} color="#25d366" /> Falar no WhatsApp
                </a>
              </div>

              <div className="seo-trust-row">
                <span>
                  <Check size={15} color="#4ade80" /> 7 dias grátis sem cartão
                </span>
                <span>
                  <Check size={15} color="#4ade80" /> Sem taxa de implantação
                </span>
                <span>
                  <Check size={15} color="#4ade80" /> Funil de Vendas incluso
                </span>
              </div>
            </div>

            {/* Hero Custom Illustration Card */}
            <div className="seo-visual-card">
              <div className="seo-visual-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={page.heroImage} alt={page.heroImageAlt} />
                <div className="seo-visual-overlay">
                  <div className="seo-floating-badge">
                    <span className="seo-pill-dot" />
                    <div>
                      <strong>{page.heroFloatingTag}</strong>
                      <span>{page.heroFloatingSub}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Impact Stats */}
        <section className="seo-stats-strip" aria-label="Indicadores principais">
          {page.stats.map((st, idx) => (
            <div key={idx} className="seo-stat-card">
              <strong className="seo-stat-value">{st.value}</strong>
              <span className="seo-stat-label">{st.label}</span>
            </div>
          ))}
        </section>

        {/* Live-Style Chat Demo + Story */}
        <section className="seo-section">
          <div className="seo-section-head">
            <span className="seo-eyebrow">NA PRÁTICA NO WHATSAPP</span>
            <h2 className="seo-h2">{page.demoTitle}</h2>
            <p className="seo-lead">{page.demoSubtitle}</p>
          </div>

          <div className="seo-demo-grid">
            <div className="seo-story-card">
              {page.introParagraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
              <div style={{ paddingTop: "8px" }}>
                <Link href="/?cadastro=1" className="seo-btn-primary">
                  Testar na Minha Loja Agora <ArrowRight size={16} />
                </Link>
              </div>
            </div>

            <div className="seo-phone-frame" aria-label="Exemplo de conversa no WhatsApp">
              <div className="seo-phone-header">
                <div className="seo-phone-avatar">IA</div>
                <div>
                  <strong>{page.demoContactName}</strong>
                  <span>● {page.demoContactStatus}</span>
                </div>
              </div>
              <div className="seo-phone-body">
                {page.demoChat.map((msg, idx) => (
                  <div key={idx} className={`seo-bubble ${msg.sender}`}>
                    <span>{msg.text}</span>
                    {msg.sender !== "system" && <span className="seo-bubble-time">{msg.time}</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Before vs After Comparison */}
        <section className="seo-section">
          <div className="seo-section-head">
            <span className="seo-eyebrow">ANTES VS DEPOIS</span>
            <h2 className="seo-h2">O que muda no seu WhatsApp já na primeira semana</h2>
          </div>

          <div className="seo-compare-grid">
            <div className="seo-compare-card before">
              <h3 style={{ color: "#fda4af" }}>
                <XCircle size={20} color="#fb7185" /> Sem o Novaes CRM IA
              </h3>
              <ul className="seo-compare-list">
                {page.beforeItems.map((item, idx) => (
                  <li key={idx}>
                    <XCircle size={17} color="#fb7185" style={{ flexShrink: 0, marginTop: "3px" }} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="seo-compare-card after">
              <h3 style={{ color: "#6ee7b7" }}>
                <CheckCircle2 size={20} color="#34d399" /> Com o Novaes CRM IA
              </h3>
              <ul className="seo-compare-list">
                {page.afterItems.map((item, idx) => (
                  <li key={idx}>
                    <CheckCircle2 size={17} color="#34d399" style={{ flexShrink: 0, marginTop: "3px" }} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Benefits Cards */}
        <section className="seo-section">
          <div className="seo-section-head">
            <span className="seo-eyebrow">RECURSOS PRINCIPAIS</span>
            <h2 className="seo-h2">{page.benefitsTitle}</h2>
            <p className="seo-lead">{page.benefitsSubtitle}</p>
          </div>

          <div className="seo-benefits-grid">
            {page.benefits.map((b, idx) => (
              <article key={idx} className="seo-benefit-card">
                <span className="seo-benefit-tag">{b.tag}</span>
                <h3>{b.title}</h3>
                <p>{b.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Use Cases */}
        <section className="seo-section">
          <div className="seo-usecases-box">
            <span className="seo-eyebrow">APLICAÇÕES REAIS</span>
            <h2 className="seo-h2" style={{ marginBottom: 0 }}>
              {page.useCasesTitle}
            </h2>
            <div className="seo-usecases-grid">
              {page.useCases.map((item, idx) => (
                <div key={idx} className="seo-usecase-item">
                  <CheckCircle2 size={18} color="#f472b6" style={{ flexShrink: 0, marginTop: "2px" }} />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing Plans */}
        <section id="planos" className="seo-section">
          <div className="seo-section-head">
            <span className="seo-eyebrow">PLANOS TRANSPARENTES · SEM TAXA DE IMPLANTAÇÃO</span>
            <h2 className="seo-h2">Comece com 7 dias grátis e escolha seu plano depois</h2>
            <p className="seo-lead">
              Sem cartão de crédito no teste, sem cobrança surpresa e com 20% de desconto no ciclo anual.
            </p>
          </div>

          <div className="seo-pricing-grid">
            {[
              {
                name: "Essencial",
                price: "R$ 79,80",
                popular: false,
                subtitle: "Ideal para começar com IA 24h no WhatsApp",
                features: [
                  "1 WhatsApp conectado",
                  "Até 2 acessos (incluindo titular)",
                  "IA Personalizada + Base de Conhecimento",
                  "Funil de Vendas Kanban completo",
                  "Simulador de IA + Respostas Rápidas",
                ],
              },
              {
                name: "Profissional",
                price: "R$ 139,90",
                popular: true,
                subtitle: "Mais escolhido por lojas e equipes em crescimento",
                features: [
                  "Até 3 WhatsApps conectados",
                  "Até 10 operadores divididos por setor",
                  "Disparos seguros no WhatsApp (100/dia)",
                  "Etiquetas, Resumos IA e Pesquisa CSAT",
                  "Modelo reserva de IA + Suporte prioritário",
                ],
              },
              {
                name: "Empresarial",
                price: "R$ 298,00",
                popular: false,
                subtitle: "Operação completa para alto volume e equipes maiores",
                features: [
                  "Até 5 WhatsApps conectados",
                  "Até 20 operadores divididos por setor",
                  "Disparos seguros no WhatsApp (300/dia)",
                  "Relatórios avançados + Indicadores por atendente",
                  "Suporte prioritário + auxílio na configuração",
                ],
              },
            ].map((plan) => (
              <div key={plan.name} className={`seo-plan-card ${plan.popular ? "popular" : ""}`}>
                {plan.popular && <span className="seo-plan-ribbon">MAIS POPULAR</span>}
                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "20px", fontWeight: 900, color: "#ffffff" }}>
                    {plan.name}
                  </h3>
                  <p style={{ margin: 0, fontSize: "13px", color: "#c8bddb" }}>{plan.subtitle}</p>
                </div>
                <div className="seo-plan-price">
                  <strong>{plan.price}</strong>
                  <span>/mês</span>
                </div>
                <ul className="seo-plan-features">
                  {plan.features.map((feat, i) => (
                    <li key={i}>
                      <Check size={16} color="#4ade80" style={{ flexShrink: 0, marginTop: "2px" }} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
                <div style={{ marginTop: "auto", paddingTop: "10px" }}>
                  <Link
                    href="/?cadastro=1"
                    className={plan.popular ? "seo-btn-primary" : "seo-btn-ghost"}
                    style={{ width: "100%" }}
                  >
                    Testar 7 Dias Grátis
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className="seo-section">
          <div className="seo-section-head">
            <span className="seo-eyebrow">TIRE SUAS DÚVIDAS</span>
            <h2 className="seo-h2">{page.faqTitle}</h2>
          </div>

          <div className="seo-faq-list">
            {page.faqs.map((faq, idx) => (
              <details key={idx} className="seo-faq-item" open={idx === 0}>
                <summary>
                  <span>{faq.question}</span>
                  <span className="seo-faq-plus" aria-hidden="true">
                    +
                  </span>
                </summary>
                <div className="seo-faq-answer">{faq.answer}</div>
              </details>
            ))}
          </div>
        </section>

        {/* Final Gradient CTA Banner */}
        <section className="seo-final-cta">
          <h2>{page.finalCtaTitle}</h2>
          <p>{page.finalCtaSubtitle}</p>
          <div className="seo-cta-row" style={{ justifyContent: "center", marginBottom: 0 }}>
            <Link href="/?cadastro=1" className="seo-btn-primary">
              Ativar Meus 7 Dias Grátis Agora <ArrowRight size={17} />
            </Link>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="seo-btn-ghost"
            >
              <MessageCircle size={17} color="#25d366" /> WhatsApp {NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}
            </a>
          </div>
        </section>

        {/* Footer + Internal Cluster Links */}
        <footer className="seo-footer">
          <span className="seo-eyebrow">EXPLORE OUTRAS SOLUÇÕES DO NOVAES CRM IA</span>
          <div className="seo-related-pills">
            <Link href="/" className="seo-related-pill">
              Página Inicial — Novaes CRM IA
            </Link>
            {relatedPages.map((rel) => (
              <Link key={rel.slug} href={rel.path} className="seo-related-pill">
                {rel.shortLabel}
              </Link>
            ))}
          </div>
          <div className="seo-footer-meta">
            <Link href="/termos">Termos de Uso</Link>
            <Link href="/privacidade">Política de Privacidade (LGPD)</Link>
            <Link href="/cobranca">Regras de Cobrança e Cancelamento</Link>
            <span>NovaesWeb · Suporte WhatsApp: {NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY}</span>
          </div>
        </footer>
      </div>
    </main>
  );
}
