import { readFile } from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";
import { resolveAppSurface } from "@/lib/crm/surface";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const filePath = path.join(process.cwd(), "public", "sitecrm", "index.html");
    let html = await readFile(filePath, "utf8");

    // Optional Google Search Console HTML tag verification via Railway env var (GOOGLE_SITE_VERIFICATION)
    const gscToken = (process.env.GOOGLE_SITE_VERIFICATION || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    if (gscToken) {
      html = html.replace(
        "</head>",
        `    <meta name="google-site-verification" content="${gscToken}" />\n  </head>`
      );
    }

    const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
    const surface = resolveAppSurface(host);
    const isPublicDomain = surface === "public" || surface === "site";

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": isPublicDomain ? "index, follow" : "noindex, nofollow, noarchive",
      },
    });
  } catch {
    return new Response("Site indisponível no momento.", { status: 503 });
  }
}
