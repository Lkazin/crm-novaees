import { NextRequest, NextResponse } from "next/server";
import {
  evaluateSurfaceRoute,
  isObfuscatedClientWorkspacePath,
  mapObfuscatedClientToInternalPath,
  resolveAppSurface,
  resolveClientWorkspacePath,
} from "@/lib/crm/surface";

export const config = {
  matcher: [
    /*
     * Match all request paths except static files.
     * Includes /api/crm/admin/* so admin endpoints return 404 on public domains
     * while leaving webhooks and operator/public APIs fast and untouched.
     */
    "/((?!_next/static|_next/image|favicon.ico|sitecrm/|.*\\.(?:jpg|jpeg|gif|png|webp|svg|ico|css|js)$).*)"
  ]
};

const MASTER_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MASTER_REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const HEX_64 = /^[0-9a-f]{64}$/i;

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyMasterCookieInEdge(rawCookie: string | undefined): Promise<boolean> {
  if (!rawCookie) return false;
  let token = rawCookie;
  try {
    if (token.includes("%")) token = decodeURIComponent(token);
  } catch {
    return false;
  }

  const parts = token.split(":");
  let payload = "";
  let signature = "";
  let maxAgeMs = MASTER_SESSION_TTL_MS;
  let ts = NaN;

  if (parts.length === 3) {
    const [actor, tsStr, sig] = parts;
    if (!actor || !sig) return false;
    ts = parseInt(tsStr, 10);
    payload = `${actor}:${tsStr}`;
    signature = sig;
  } else if (parts.length === 4 && parts[2] === "remember") {
    const [actor, tsStr, mode, sig] = parts;
    if (!actor || !sig) return false;
    ts = parseInt(tsStr, 10);
    maxAgeMs = MASTER_REMEMBER_TTL_MS;
    payload = `${actor}:${tsStr}:${mode}`;
    signature = sig;
  } else {
    return false;
  }

  const now = Date.now();
  if (Number.isNaN(ts) || now - ts > maxAgeMs || ts > now + 60_000 || !HEX_64.test(signature)) {
    return false;
  }

  const secret = process.env.CRM_MASTER_SESSION_SECRET?.trim() || "";
  if (secret.length >= 32 && typeof crypto !== "undefined" && crypto.subtle) {
    try {
      const enc = new TextEncoder();
      const keyMaterial = await crypto.subtle.digest("SHA-256", enc.encode(secret));
      const hmacKey = await crypto.subtle.importKey(
        "raw",
        keyMaterial,
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
      );
      const mac = await crypto.subtle.sign("HMAC", hmacKey, enc.encode(payload));
      const expectedHex = Array.from(new Uint8Array(mac))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      return timingSafeHexEqual(signature.toLowerCase(), expectedHex);
    } catch {
      return false;
    }
  }

  // Fail closed when CRM_MASTER_SESSION_SECRET is missing or too short
  return false;
}

function isValidOperatorJwtFormat(rawCookie: string | undefined): boolean {
  if (!rawCookie) return false;
  const parts = rawCookie.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return false;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = JSON.parse(atob(padded)) as { exp?: number; sub?: string };
    if (typeof json.exp === "number" && json.exp * 1000 < Date.now() - 30_000) {
      return false;
    }
    return Boolean(json.sub);
  } catch {
    return false;
  }
}

const PUBLIC_INDEXABLE_PATHS = new Set([
  "/",
  "/termos",
  "/privacidade",
  "/cobranca",
  "/chatbot-whatsapp-ia",
  "/crm-whatsapp-multiatendente",
  "/crm-para-pizzaria",
  "/crm-para-hamburgueria",
  "/crm-para-lojas-e-clinicas",
]);

function applyIndexingHeaders(
  response: NextResponse,
  surface: ReturnType<typeof resolveAppSurface>,
  pathname: string
): NextResponse {
  const isIndexablePublicPage =
    (surface === "public" || surface === "site") &&
    PUBLIC_INDEXABLE_PATHS.has(pathname);

  if (!isIndexablePublicPage) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow robots.txt and sitemap.xml straight through without redirect/auth overhead
  if (pathname === "/robots.txt" || pathname === "/sitemap.xml") {
    return NextResponse.next();
  }

  // 0. Host/Surface isolation:
  // On crm.novaesweb.site (surface = "public"), /admin, /novaescrmadm and /api/crm/admin/* return 404,
  // and "/" transparently serves the public sales site (/site).
  const rawHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const surface = resolveAppSurface(rawHost);
  const surfaceDecision = evaluateSurfaceRoute(pathname, surface);

  if (surfaceDecision.action === "not_found") {
    if (pathname.startsWith("/api/")) {
      return new NextResponse(JSON.stringify({ error: "not_found" }), {
        status: 404,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow, noarchive",
        },
      });
    }
    return new NextResponse("<!DOCTYPE html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\"/><meta name=\"robots\" content=\"noindex, nofollow\"/><title>404 — Página não encontrada</title></head><body style=\"font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#06020c;color:#fcfaff;\"><div style=\"text-align:center;\"><h1 style=\"font-size:48px;margin:0;\">404</h1><p style=\"color:#b4a7c7;\">Página não encontrada.</p><a href=\"/\" style=\"color:#ec4084;\">Voltar ao início</a></div></body></html>", {
      status: 404,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
      },
    });
  }

  // Non-admin API routes pass straight through with noindex header
  if (pathname.startsWith("/api/")) {
    return applyIndexingHeaders(NextResponse.next(), surface, pathname);
  }

  if (surfaceDecision.action === "redirect") {
    return applyIndexingHeaders(NextResponse.redirect(new URL(surfaceDecision.destination, request.url)), surface, pathname);
  }

  if (surfaceDecision.action === "rewrite") {
    if (pathname === "/" && (request.nextUrl.searchParams.has("error") || request.nextUrl.searchParams.has("logout"))) {
      const target = new URL("/entrar", request.url);
      target.search = request.nextUrl.search;
      return applyIndexingHeaders(NextResponse.redirect(target), surface, "/entrar");
    }
    return applyIndexingHeaders(NextResponse.rewrite(new URL(surfaceDecision.destination, request.url)), surface, pathname);
  }

  const masterCookie = request.cookies.get("nw_master_session")?.value;
  const operatorCookie = request.cookies.get("nw_crm_session")?.value;
  const refreshCookie = request.cookies.get("nw_crm_refresh")?.value;

  // 1. Redirect legacy /operator routes to /cliente
  if (pathname === "/operator") {
    return NextResponse.redirect(new URL("/cliente", request.url));
  }
  if (pathname.startsWith("/operator/")) {
    const target = pathname.replace(/^\/operator/, "/cliente");
    return NextResponse.redirect(new URL(target, request.url));
  }

  const isObfuscatedClient = isObfuscatedClientWorkspacePath(pathname);

  const needsMasterCheck =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/novaescrmadm" ||
    pathname === "/novaescrmadm/" ||
    pathname === "/cliente" ||
    pathname.startsWith("/cliente/") ||
    (surface === "client" && pathname === "/") ||
    isObfuscatedClient;

  const hasValidMaster = needsMasterCheck ? await verifyMasterCookieInEdge(masterCookie) : false;
  const hasValidOperatorJwt = isValidOperatorJwtFormat(operatorCookie);
  const hasOperatorRefresh = Boolean(refreshCookie && refreshCookie.length >= 8 && refreshCookie.length <= 2048);
  const hasValidOperator = hasValidOperatorJwt || hasOperatorRefresh;

  // 1b. Dedicated client subdomain (app.novaesweb.site):
  // Root "/" opens the client workspace directly when logged in, or redirects to clean "/entrar" login.
  if (surface === "client" && pathname === "/") {
    if (request.nextUrl.searchParams.has("error") || request.nextUrl.searchParams.has("logout")) {
      const loginUrl = new URL("/entrar", request.url);
      loginUrl.search = request.nextUrl.search;
      return applyIndexingHeaders(NextResponse.redirect(loginUrl), surface, "/entrar");
    }
    if (hasValidOperator || hasValidMaster) {
      const rewritten = new URL("/cliente", request.url);
      rewritten.search = request.nextUrl.search;
      return applyIndexingHeaders(NextResponse.rewrite(rewritten), surface, pathname);
    }
    return applyIndexingHeaders(NextResponse.redirect(new URL("/entrar", request.url)), surface, "/entrar");
  }

  // 2. Protect /admin routes: must have verified Master session cookie.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!hasValidMaster) {
      const loginUrl = new URL("/novaescrmadm", request.url);
      loginUrl.searchParams.set("error", "unauthorized_admin");
      return applyIndexingHeaders(NextResponse.redirect(loginUrl), surface, pathname);
    }
    return applyIndexingHeaders(NextResponse.next(), surface, pathname);
  }

  // 3. Secret Master Login ("/novaescrmadm"):
  // If already authenticated as Master, automatically redirect to /admin (except right after explicit logout)
  if (pathname === "/novaescrmadm" || pathname === "/novaescrmadm/") {
    if (request.nextUrl.searchParams.has("logout")) {
      return applyIndexingHeaders(NextResponse.next(), surface, pathname);
    }
    if (hasValidMaster) {
      return applyIndexingHeaders(NextResponse.redirect(new URL("/admin", request.url)), surface, pathname);
    }
    return applyIndexingHeaders(NextResponse.next(), surface, pathname);
  }

  // 4. Protect obfuscated client workspace ("/acesso-*") and internal "/cliente" routes
  if (isObfuscatedClient || pathname === "/cliente" || pathname.startsWith("/cliente/")) {
    if ((pathname === "/cliente" || isObfuscatedClient) && hasValidMaster && request.nextUrl.searchParams.get("tenant") === "novaesweb") {
      return applyIndexingHeaders(NextResponse.redirect(new URL("/admin?section=crm", request.url)), surface, pathname);
    }
    if (!hasValidOperator && !hasValidMaster) {
      const loginPath = surface === "public" || surface === "client" ? "/entrar" : "/";
      const loginUrl = new URL(loginPath, request.url);
      loginUrl.searchParams.set("error", "unauthorized_client");
      return applyIndexingHeaders(NextResponse.redirect(loginUrl), surface, pathname);
    }
    if (isObfuscatedClient) {
      const rewritten = new URL(mapObfuscatedClientToInternalPath(pathname), request.url);
      rewritten.search = request.nextUrl.search;
      return applyIndexingHeaders(NextResponse.rewrite(rewritten), surface, pathname);
    }
    return applyIndexingHeaders(NextResponse.next(), surface, pathname);
  }

  // 5. Client Login ("/" on default surface, or "/entrar"):
  // If already authenticated, redirect to the respective workspace
  if (pathname === "/" || pathname === "/entrar" || pathname === "/entrar/") {
    if (request.nextUrl.searchParams.has("error") || request.nextUrl.searchParams.has("logout")) {
      return applyIndexingHeaders(NextResponse.next(), surface, pathname);
    }

    if (hasValidOperatorJwt) {
      return applyIndexingHeaders(NextResponse.redirect(new URL(resolveClientWorkspacePath(surface), request.url)), surface, pathname);
    }
    return applyIndexingHeaders(NextResponse.next(), surface, pathname);
  }

  return applyIndexingHeaders(NextResponse.next(), surface, pathname);
}
