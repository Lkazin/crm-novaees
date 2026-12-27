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

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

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
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }
    return new NextResponse("<!DOCTYPE html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\"/><title>404 — Página não encontrada</title></head><body style=\"font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#06020c;color:#fcfaff;\"><div style=\"text-align:center;\"><h1 style=\"font-size:48px;margin:0;\">404</h1><p style=\"color:#b4a7c7;\">Página não encontrada.</p><a href=\"/\" style=\"color:#ec4084;\">Voltar ao início</a></div></body></html>", {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  // Non-admin API routes pass straight through with zero extra overhead
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  if (surfaceDecision.action === "redirect") {
    return NextResponse.redirect(new URL(surfaceDecision.destination, request.url));
  }

  if (surfaceDecision.action === "rewrite") {
    if (pathname === "/" && (request.nextUrl.searchParams.has("error") || request.nextUrl.searchParams.has("logout"))) {
      const target = new URL("/entrar", request.url);
      target.search = request.nextUrl.search;
      return NextResponse.redirect(target);
    }
    return NextResponse.rewrite(new URL(surfaceDecision.destination, request.url));
  }

  const masterCookie = request.cookies.get("nw_master_session")?.value;
  const operatorCookie = request.cookies.get("nw_crm_session")?.value;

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
    isObfuscatedClient;

  const hasValidMaster = needsMasterCheck ? await verifyMasterCookieInEdge(masterCookie) : false;
  const hasValidOperator = isValidOperatorJwtFormat(operatorCookie);

  // 2. Protect /admin routes: must have verified Master session cookie.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!hasValidMaster) {
      const loginUrl = new URL("/novaescrmadm", request.url);
      loginUrl.searchParams.set("error", "unauthorized_admin");
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  // 3. Secret Master Login ("/novaescrmadm"):
  // If already authenticated as Master, automatically redirect to /admin (except right after explicit logout)
  if (pathname === "/novaescrmadm" || pathname === "/novaescrmadm/") {
    if (request.nextUrl.searchParams.has("logout")) {
      return NextResponse.next();
    }
    if (hasValidMaster) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return NextResponse.next();
  }

  // 4. Protect obfuscated client workspace ("/workspace-nw-8f3k") and internal "/cliente" routes
  if (isObfuscatedClient || pathname === "/cliente" || pathname.startsWith("/cliente/")) {
    if ((pathname === "/cliente" || isObfuscatedClient) && hasValidMaster && request.nextUrl.searchParams.get("tenant") === "novaesweb") {
      return NextResponse.redirect(new URL("/admin?section=crm", request.url));
    }
    if (!hasValidOperator && !hasValidMaster) {
      const loginPath = surface === "public" ? "/entrar" : "/";
      const loginUrl = new URL(loginPath, request.url);
      loginUrl.searchParams.set("error", "unauthorized_client");
      return NextResponse.redirect(loginUrl);
    }
    if (isObfuscatedClient) {
      const rewritten = new URL(mapObfuscatedClientToInternalPath(pathname), request.url);
      rewritten.search = request.nextUrl.search;
      return NextResponse.rewrite(rewritten);
    }
    return NextResponse.next();
  }

  // 5. Client Login ("/" on default surface, or "/entrar"):
  // If already authenticated, redirect to the respective workspace
  if (pathname === "/" || pathname === "/entrar" || pathname === "/entrar/") {
    if (request.nextUrl.searchParams.has("error") || request.nextUrl.searchParams.has("logout")) {
      return NextResponse.next();
    }

    if (hasValidOperator) {
      return NextResponse.redirect(new URL(resolveClientWorkspacePath(surface), request.url));
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}
