import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = "https://crm.novaesweb.site";

export const viewport: Viewport = {
  themeColor: "#0f0b1e",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "NovaesWeb CRM AI — Atendimento Inteligente e Automação no WhatsApp",
    template: "%s | NovaesWeb CRM AI",
  },
  description:
    "Plataforma completa de CRM e Atendimento Inteligente com Inteligência Artificial para WhatsApp. Multi-atendentes, automações de vendas, suporte 24/7 e gestão de clientes.",
  applicationName: "NovaesWeb CRM AI",
  authors: [{ name: "NovaesWeb", url: "https://crm.novaesweb.site" }],
  generator: "Next.js",
  keywords: [
    "CRM IA",
    "CRM com IA",
    "CRM IA para loja",
    "WhatsApp",
    "Inteligência Artificial",
    "Novaes CRM IA",
    "Atendimento Automático",
    "Funil de Vendas WhatsApp",
    "Automação de Vendas",
    "Gestão de Clientes"
  ],
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/sitecrm/assets/logo-mark-sm.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: siteUrl,
    siteName: "NovaesWeb CRM AI",
    title: "NovaesWeb CRM AI — Atendimento Inteligente e Automação no WhatsApp",
    description:
      "Transforme o atendimento do seu negócio com Inteligência Artificial integrada ao WhatsApp. Respostas instantâneas, cardápios, agendamentos e suporte 24 horas.",
    images: [
      {
        url: "/novaes-crm-ia-logo.jpg",
        width: 1024,
        height: 1024,
        alt: "Logo Oficial NovaesWeb CRM AI",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "NovaesWeb CRM AI — Atendimento Inteligente no WhatsApp",
    description:
      "Plataforma de CRM e automação de atendimento com IA para WhatsApp. Atendimento humanizado e ágil 24/7.",
    images: ["/novaes-crm-ia-logo.jpg"],
  },
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="icon" href="/novaes-crm-ia-logo.jpg" />
        <link rel="apple-touch-icon" href="/novaes-crm-ia-logo.jpg" />
      </head>
      <body>{children}</body>
    </html>
  );
}
