import type { MetadataRoute } from "next";
import { SEO_LANDING_PATHS } from "@/lib/crm/seo-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://crm.novaesweb.site";
  const lastModified = new Date();

  return [
    {
      url: `${base}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    ...SEO_LANDING_PATHS.map((path) => ({
      url: `${base}${path}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    })),
    {
      url: `${base}/termos`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${base}/privacidade`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${base}/cobranca`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];
}
