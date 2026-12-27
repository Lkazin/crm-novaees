import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { authorizeCrmTenant, patchCrmConfig, TENANT_UUID } from "@/lib/crm/tenant-access";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { loadTenantConfigByService } from "@/lib/crm/asaas-activation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function generateAccessSlug(): string {
  return randomBytes(12).toString("hex");
}

function resolvePublicBaseOrigin(request: NextRequest): string {
  const customDomain = (process.env.CRM_CUSTOM_DOMAIN || "crm.novaesweb.site").trim();
  const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").split(",")[0]?.trim().toLowerCase() || "";
  if (host && !host.endsWith(".up.railway.app") && !host.startsWith("localhost") && !host.startsWith("127.0.0.1")) {
    return `https://${host.replace(/:\d+$/, "")}`;
  }
  return `https://${customDomain}`;
}

export async function GET(request: NextRequest) {
  const tenantId = request.nextUrl.searchParams.get("tenant") ?? "";
  if (!TENANT_UUID.test(tenantId)) {
    return privateJson({ error: "invalid_tenant" }, 400);
  }

  try {
    const auth = await authorizeCrmTenant(request, tenantId);
    if (!auth) return privateJson({ error: "unauthorized" }, 401);

    const config = await loadTenantConfigByService(tenantId);
    let slug = typeof (config as Record<string, unknown>).privateAccessSlug === "string"
      ? String((config as Record<string, unknown>).privateAccessSlug).trim()
      : "";

    if (!/^[a-z0-9]{16,48}$/i.test(slug)) {
      slug = generateAccessSlug();
      await patchCrmConfig(tenantId, { privateAccessSlug: slug });
    }

    const origin = resolvePublicBaseOrigin(request);
    return privateJson({
      tenantId,
      slug,
      clientPanelPath: `/acesso-${slug}`,
      clientPanelUrl: `${origin}/acesso-${slug}`,
      operatorLoginUrl: `${origin}/entrar`,
      publicSiteUrl: origin,
    });
  } catch {
    return privateJson({ error: "access_link_unavailable" }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }

  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
    if (!TENANT_UUID.test(tenantId)) {
      return privateJson({ error: "invalid_tenant" }, 400);
    }

    const auth = await authorizeCrmTenant(request, tenantId, ["owner", "admin"]);
    if (!auth) return privateJson({ error: "unauthorized" }, 401);

    const slug = generateAccessSlug();
    await patchCrmConfig(tenantId, {
      privateAccessSlug: slug,
      privateAccessSlugRotatedAt: new Date().toISOString(),
    });

    const origin = resolvePublicBaseOrigin(request);
    return privateJson({
      rotated: true,
      tenantId,
      slug,
      clientPanelPath: `/acesso-${slug}`,
      clientPanelUrl: `${origin}/acesso-${slug}`,
      operatorLoginUrl: `${origin}/entrar`,
      publicSiteUrl: origin,
    });
  } catch {
    return privateJson({ error: "access_link_rotate_failed" }, 503);
  }
}
