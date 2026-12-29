export type AppSurface = "all" | "public" | "site" | "client" | "admin";

export const PUBLIC_CLIENT_WORKSPACE_PATH =
  (process.env.NEXT_PUBLIC_CLIENT_WORKSPACE_PATH || "/acesso-9f4k2m8x7q3p6v1z5n0w4r2b9d6c").trim().replace(/\/+$/, "") ||
  "/acesso-9f4k2m8x7q3p6v1z5n0w4r2b9d6c";

export type SurfaceRouteDecision =
  | { action: "allow"; surface: AppSurface }
  | { action: "not_found"; surface: AppSurface }
  | { action: "rewrite"; surface: AppSurface; destination: string }
  | { action: "redirect"; surface: AppSurface; destination: string };

function parseHostList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,;]+/)
    .map((h) => h.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/:\d+$/, ""))
    .filter(Boolean);
}

export function normalizeRequestHost(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  const first = rawHost.split(",")[0]?.trim().toLowerCase() ?? "";
  return first.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/:\d+$/, "");
}

export function resolveAppSurface(
  rawHost: string | null | undefined,
  env: Record<string, string | undefined> = process.env
): AppSurface {
  const host = normalizeRequestHost(rawHost);

  if (host) {
    if (parseHostList(env.APP_ADMIN_HOSTS).includes(host)) return "admin";
    if (parseHostList(env.APP_SITE_HOSTS).includes(host)) return "site";
    if (parseHostList(env.APP_CLIENT_HOSTS).includes(host)) return "client";
    const publicHosts = parseHostList(env.APP_PUBLIC_HOSTS || env.CRM_CUSTOM_DOMAIN);
    if (publicHosts.includes(host)) return "public";
  }

  const configured = (env.APP_SURFACE || "all").trim().toLowerCase();
  if (configured === "public" || configured === "site" || configured === "client" || configured === "admin" || configured === "all") {
    return configured;
  }
  return "all";
}

export function resolveClientWorkspacePath(surface: AppSurface): string {
  if (surface === "client") return "/";
  return surface === "public" ? PUBLIC_CLIENT_WORKSPACE_PATH : "/cliente";
}

export function resolveClientAppHost(
  env: Record<string, string | undefined> = process.env
): string | null {
  const hosts = parseHostList(env.APP_CLIENT_HOSTS);
  return hosts[0] || null;
}

/**
 * Returns a shared parent cookie domain (e.g. ".novaesweb.site") ONLY when the
 * current request host and APP_CLIENT_HOSTS share the same apex domain, allowing
 * seamless client signup/login from crm.novaesweb.site -> app.novaesweb.site.
 * NEVER use this for Master Admin cookies (which must remain strictly host-only).
 */
export function resolveClientCookieDomain(
  rawHost: string | null | undefined,
  env: Record<string, string | undefined> = process.env
): string | undefined {
  const host = normalizeRequestHost(rawHost);
  const clientHost = resolveClientAppHost(env);
  if (!host || !clientHost) return undefined;
  if (host === "localhost" || host === "127.0.0.1" || host.endsWith(".up.railway.app")) {
    return undefined;
  }
  const hostParts = host.split(".");
  const clientParts = clientHost.split(".");
  if (hostParts.length < 2 || clientParts.length < 2) return undefined;
  const hostApex = hostParts.slice(-2).join(".");
  const clientApex = clientParts.slice(-2).join(".");
  if (hostApex !== clientApex) return undefined;
  return `.${clientApex}`;
}

export function isAdminPath(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/novaescrmadm" ||
    pathname.startsWith("/novaescrmadm/") ||
    pathname === "/api/crm/admin" ||
    pathname.startsWith("/api/crm/admin/")
  );
}

export function isGuessableClientPath(pathname: string): boolean {
  return (
    pathname === "/cliente" ||
    pathname.startsWith("/cliente/") ||
    pathname === "/operator" ||
    pathname.startsWith("/operator/")
  );
}

const OBFUSCATED_CLIENT_PREFIX_RE = /^\/acesso-[a-z0-9]{16,48}(\/.*)?$/i;

export function isObfuscatedClientWorkspacePath(pathname: string): boolean {
  return (
    pathname === PUBLIC_CLIENT_WORKSPACE_PATH ||
    pathname.startsWith(`${PUBLIC_CLIENT_WORKSPACE_PATH}/`) ||
    OBFUSCATED_CLIENT_PREFIX_RE.test(pathname)
  );
}

export function mapObfuscatedClientToInternalPath(pathname: string): string {
  if (pathname === PUBLIC_CLIENT_WORKSPACE_PATH) return "/cliente";
  if (pathname.startsWith(`${PUBLIC_CLIENT_WORKSPACE_PATH}/`)) {
    return `/cliente${pathname.slice(PUBLIC_CLIENT_WORKSPACE_PATH.length)}`;
  }
  const match = pathname.match(OBFUSCATED_CLIENT_PREFIX_RE);
  if (match) {
    return `/cliente${match[1] || ""}`;
  }
  return pathname;
}

export function evaluateSurfaceRoute(pathname: string, surface: AppSurface): SurfaceRouteDecision {
  if (surface === "all") {
    return { action: "allow", surface };
  }

  if (isAdminPath(pathname) && surface !== "admin") {
    return { action: "not_found", surface };
  }

  if (surface === "public") {
    // Block easy-to-guess /cliente and /operator paths on the public domain
    if (isGuessableClientPath(pathname)) {
      return { action: "not_found", surface };
    }
    if (pathname === "/") {
      return { action: "rewrite", surface, destination: "/site" };
    }
    return { action: "allow", surface };
  }

  if (surface === "site") {
    if (isGuessableClientPath(pathname)) {
      return { action: "not_found", surface };
    }
    if (pathname === "/") {
      return { action: "rewrite", surface, destination: "/site" };
    }
    return { action: "allow", surface };
  }

  if (surface === "admin") {
    if (pathname === "/") {
      return { action: "redirect", surface, destination: "/novaescrmadm" };
    }
    return { action: "allow", surface };
  }

  return { action: "allow", surface };
}
