export type AppSurface = "all" | "public" | "site" | "client" | "admin";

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

export function evaluateSurfaceRoute(pathname: string, surface: AppSurface): SurfaceRouteDecision {
  if (surface === "all") {
    return { action: "allow", surface };
  }

  if (isAdminPath(pathname) && surface !== "admin") {
    return { action: "not_found", surface };
  }

  if (surface === "public") {
    if (pathname === "/") {
      return { action: "rewrite", surface, destination: "/site" };
    }
    return { action: "allow", surface };
  }

  if (surface === "site") {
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
