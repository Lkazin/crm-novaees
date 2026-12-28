import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { resolveAppSurface } from "@/lib/crm/surface";
import { SEO_LANDING_PATHS } from "@/lib/crm/seo-pages";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const surface = resolveAppSurface(host);

  // Block indexing completely on internal Railway domains or non-public hosts
  if (surface !== "public" && surface !== "site") {
    return {
      rules: [
        {
          userAgent: "*",
          disallow: "/",
        },
      ],
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/sitemap.xml",
          "/favicon.ico",
          "/icon-48.png",
          "/apple-touch-icon.png",
          "/termos",
          "/privacidade",
          "/cobranca",
          "/sitecrm/",
          ...SEO_LANDING_PATHS,
        ],
        disallow: [
          "/admin",
          "/admin/",
          "/novaescrmadm",
          "/novaescrmadm/",
          "/cliente",
          "/cliente/",
          "/operator",
          "/operator/",
          "/entrar",
          "/entrar/",
          "/reset-password",
          "/descadastrar",
          "/acesso-",
          "/api/",
          "/site$",
          "/site/",
        ],
      },
    ],
    sitemap: "https://crm.novaesweb.site/sitemap.xml",
    host: "https://crm.novaesweb.site",
  };
}
