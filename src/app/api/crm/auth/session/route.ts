import { NextRequest, NextResponse } from "next/server";
import { isAllowedOrigin, privateJson, refreshCookieName, sessionCookieName, supabaseSettings, verifyOperator, supabaseRows } from "@/lib/crm/supabase-server";
import {
  MASTER_COOKIE_NAME,
  MASTER_SESSION_TTL_SEC,
  MASTER_REMEMBER_TTL_SEC,
  signMasterToken,
  verifyMasterToken,
  timingSafeMatch,
  verifyMasterRequest,
  getMasterPassword,
  getDynamicMasterPassword,
  getStoredMasterSecret,
  verifyMasterPasswordCandidate,
  migrateMasterPasswordToHash,
  getLegacyAdminToken,
  revokeMasterToken,
  dispatchMasterRecoveryOtp,
  isLoginBlocked,
  recordFailedLoginAttempt,
  resetLoginAttempts,
  getActiveMasterOtpForIp
} from "@/lib/crm/master-auth";
import { findUserRecoveryPhoneByEmail, createRecoveryChallenge } from "@/lib/crm/recovery-store";
import {
  resolveAppSurface,
  resolveClientAppHost,
  resolveClientCookieDomain,
  resolveClientWorkspacePath,
} from "@/lib/crm/surface";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Staff = { role: string; enabled: boolean };
type Membership = { tenant_id: string; role: string };
type Tenant = { id: string; name: string; status: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRIVATE_SLUG_RE = /^[a-z0-9]{16,48}$/;

async function resolveTenantWorkspaceRedirect(
  surface: ReturnType<typeof resolveAppSurface>,
  tenantId: string | undefined,
  token: string
): Promise<string> {
  if (surface === "client") {
    return "/";
  }
  const clientAppHost = resolveClientAppHost();
  if (surface === "public" && clientAppHost) {
    return `https://${clientAppHost}/`;
  }
  const fallback = resolveClientWorkspacePath(surface);
  if (surface !== "public" || !tenantId || !UUID.test(tenantId)) {
    return fallback;
  }
  try {
    const rows = await supabaseRows<Array<{ business_description?: string | null }>>(
      `crm_tenant_settings?select=business_description&tenant_id=eq.${encodeURIComponent(tenantId)}&limit=1`,
      token
    );
    const raw = rows[0]?.business_description;
    if (raw && raw.trim().startsWith("{")) {
      const parsed = JSON.parse(raw) as { businessDetails?: { privateAccessSlug?: unknown } };
      const slug = typeof parsed?.businessDetails?.privateAccessSlug === "string"
        ? parsed.businessDetails.privateAccessSlug.trim().toLowerCase()
        : "";
      if (PRIVATE_SLUG_RE.test(slug)) {
        return `/acesso-${slug}`;
      }
    }
  } catch {
    // Fallback safely to default public client workspace path
  }
  return fallback;
}

function buildMasterSessionResponse(request: NextRequest, actor: string) {
  const res = NextResponse.json(
    {
      authenticated: true,
      role: "master",
      actor,
      redirectTo: "/admin"
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff"
      }
    }
  );
  const existingCookie = request.cookies.get(MASTER_COOKIE_NAME)?.value;
  if (!verifyMasterToken(existingCookie).valid) {
    try {
      const safeActor = (actor || "master_admin").replace(/:/g, "_");
      const token = signMasterToken(safeActor, false);
      const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
      const isLocal = request.nextUrl.hostname.includes("localhost") || request.nextUrl.hostname.includes("127.0.0.1");
      const isHttps = !isLocal && (forwardedProto === "https" || request.nextUrl.protocol === "https:");
      res.cookies.set(MASTER_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: MASTER_SESSION_TTL_SEC
      });
    } catch {}
  }
  return res;
}

/**
 * GET /api/crm/auth/session
 * Identifies currently logged-in user and returns their verified role and destination.
 */
export async function GET(request: NextRequest) {
  try {
    const scope = request.nextUrl.searchParams.get("scope") || "";
    const surface = resolveAppSurface(request.headers.get("x-forwarded-host") || request.headers.get("host"));

    // If caller explicitly asked for client verification only:
    if (scope === "client") {
      const operator = await verifyOperator();
      if (operator) {
        try {
          const memberships = await supabaseRows<Membership[]>(
            `crm_tenant_memberships?select=tenant_id,role&is_active=eq.true&user_id=eq.${encodeURIComponent(operator.id)}`,
            operator.token
          );
          const tenantIds = memberships.map(m => m.tenant_id).filter(id => UUID.test(id));
          if (tenantIds.length > 0) {
            const tenants = await supabaseRows<Tenant[]>(
              `crm_tenants?select=id,name,status&id=in.(${tenantIds.join(",")})&status=eq.active`,
              operator.token
            );
            if (tenants.length > 0) {
              const redirectTo = await resolveTenantWorkspaceRedirect(surface, tenants[0]?.id, operator.token);
              return privateJson({
                authenticated: true,
                role: "client",
                actor: operator.email || operator.id,
                tenants,
                redirectTo
              });
            }
          }
        } catch {}
      }
      return privateJson({ authenticated: false });
    }

    // If caller explicitly asked for master verification only:
    if (scope === "master") {
      const masterAuth = await verifyMasterRequest(request);
      if (masterAuth.authorized) {
        return buildMasterSessionResponse(request, masterAuth.actor);
      }
      return privateJson({ authenticated: false });
    }

    // Default: Check client session first to prioritize store operators
    const operator = await verifyOperator();
    if (operator) {
      try {
        const memberships = await supabaseRows<Membership[]>(
          `crm_tenant_memberships?select=tenant_id,role&is_active=eq.true&user_id=eq.${encodeURIComponent(operator.id)}`,
          operator.token
        );
        const tenantIds = memberships.map(m => m.tenant_id).filter(id => UUID.test(id));
        if (tenantIds.length > 0) {
          const tenants = await supabaseRows<Tenant[]>(
            `crm_tenants?select=id,name,status&id=in.(${tenantIds.join(",")})&status=eq.active`,
            operator.token
          );
          if (tenants.length > 0) {
            const redirectTo = await resolveTenantWorkspaceRedirect(surface, tenants[0]?.id, operator.token);
            return privateJson({
              authenticated: true,
              role: "client",
              actor: operator.email || operator.id,
              tenants,
              redirectTo
            });
          }
        }
      } catch {}
    }

    const masterAuth = await verifyMasterRequest(request);
    if (masterAuth.authorized) {
      return buildMasterSessionResponse(request, masterAuth.actor);
    }

    return privateJson({ authenticated: false });
  } catch {
    return privateJson({ authenticated: false });
  }
}

/**
 * POST /api/crm/auth/session
 * Single Central Login: Authenticates Master or Store Client and issues HttpOnly cookies.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin, request.url)) return privateJson({ error: "origin_forbidden" }, 403);

  try {
    const ip = request.headers.get("x-real-ip")?.trim() ||
      request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "local_client";

    const body = await request.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password.trim() : "";
    const rememberMe = Boolean(body.rememberMe);
    const scope = typeof body.scope === "string" ? body.scope.trim().toLowerCase() : "client";
    const isMasterScope = scope === "master";

    if (!password) {
      return privateJson({ error: "missing_credentials", message: "Informe a senha para continuar." }, 400);
    }

    if (scope !== "master" && scope !== "client") return privateJson({ error: "invalid_scope" }, 400);

    // Check rate-limit lockout BEFORE checking secrets or calling Supabase Auth
    const preBlockCheck = await isLoginBlocked(ip, isMasterScope);
    if (preBlockCheck.blocked) {
      if (isMasterScope) {
        const activeOtp = await getActiveMasterOtpForIp(ip);
        if (!activeOtp) {
          await dispatchMasterRecoveryOtp(ip);
        }
      }
      return privateJson({
        error: "too_many_attempts",
        blocked: true,
        canRecoverViaWhatsapp: isMasterScope,
        message: isMasterScope
          ? "Acesso Master bloqueado temporariamente por 15 minutos após 5 tentativas incorretas. Enviamos um código de segurança de 6 dígitos para seu WhatsApp oficial."
          : "Muitas tentativas incorretas. Acesso bloqueado temporariamente por 15 minutos para proteção."
      }, 429);
    }

    // 1. Attempt Supabase Auth if email is provided
    let supaAccessToken: string | null = null;
    let supaRefreshToken: string | null = null;
    let supaUserId: string | null = null;
    let supaUserEmail: string | null = null;
    let supaMaxAge = 3600;

    if (email && email.includes("@")) {
      try {
        const { url, key } = supabaseSettings();
        const authRes = await fetch(url + "/auth/v1/token?grant_type=password", {
          method: "POST",
          headers: { apikey: key, "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
          cache: "no-store",
          signal: AbortSignal.timeout(9000)
        });

        if (authRes.ok) {
          const authData = await authRes.json() as { access_token?: string; refresh_token?: string; expires_in?: number; user?: { id?: string; email?: string } };
          if (authData.access_token && authData.user?.id) {
            supaAccessToken = authData.access_token;
            supaRefreshToken = typeof authData.refresh_token === "string" ? authData.refresh_token : null;
            supaUserId = authData.user.id;
            supaUserEmail = authData.user.email || email;
            supaMaxAge = Math.max(60, Math.min(30 * 24 * 3600, Number(authData.expires_in ?? 3600)));
          }
        }
      } catch {}
    }

    // 2. Evaluate Role & Routing (proxy-aware HTTPS detection for Railway/Vercel)
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    const isLocalHost = request.nextUrl.hostname.includes("localhost") || request.nextUrl.hostname.includes("127.0.0.1");
    const isHttps = !isLocalHost && (forwardedProto === "https" || request.nextUrl.protocol === "https:");


    // =========================================================================
    // FLOW 1: EXCLUSIVE MASTER LOGIN (Strictly via /novaescrmadm with scope="master")
    // =========================================================================
    if (scope === "master") {
      const cleanPassword = password.trim();
      const storedSecret = await getStoredMasterSecret();
      const adminToken = getLegacyAdminToken();
      let isMasterPasswordMatch = false;

      if (storedSecret) {
        // When a definitive custom password hash exists in Redis, NEVER fall back to old CRM_MASTER_PASSWORD env var
        isMasterPasswordMatch = verifyMasterPasswordCandidate(cleanPassword, storedSecret);
        if (isMasterPasswordMatch && !storedSecret.startsWith("scrypt:")) {
          await migrateMasterPasswordToHash();
        }
      } else {
        const dynamicMasterPassword = await getDynamicMasterPassword();
        const masterPassword = dynamicMasterPassword || getMasterPassword();
        isMasterPasswordMatch = Boolean(
          masterPassword && (
            timingSafeMatch(cleanPassword, masterPassword) ||
            (masterPassword.endsWith(".") && timingSafeMatch(cleanPassword, masterPassword.slice(0, -1))) ||
            (!masterPassword.endsWith(".") && timingSafeMatch(cleanPassword, masterPassword + ".")) ||
            timingSafeMatch(cleanPassword.toLowerCase(), masterPassword.toLowerCase()) ||
            (masterPassword.endsWith(".") && timingSafeMatch(cleanPassword.toLowerCase(), masterPassword.slice(0, -1).toLowerCase())) ||
            (!masterPassword.endsWith(".") && timingSafeMatch(cleanPassword.toLowerCase(), (masterPassword + ".").toLowerCase()))
          )
        );
      }
      const isAdminTokenMatch = Boolean(adminToken && timingSafeMatch(cleanPassword, adminToken));
      let isStaffMaster = false;
      if (supaAccessToken && supaUserId) {
        try {
          const staff = await supabaseRows<Staff[]>(
            `platform_staff?select=role,enabled&user_id=eq.${encodeURIComponent(supaUserId)}&limit=2`,
            supaAccessToken
          );
          if (staff.length === 1 && staff[0].enabled && ["MASTER", "ADMINISTRADOR", "platform_admin"].includes(staff[0].role)) {
            isStaffMaster = true;
          }
        } catch {}
      }

      if (isMasterPasswordMatch || isAdminTokenMatch || isStaffMaster) {
        const actorName = supaUserEmail || (email ? email : "master_admin");
        const masterToken = signMasterToken(isStaffMaster ? `master_${supaUserId}` : "master_admin", rememberMe);
        const maxAge = rememberMe ? MASTER_REMEMBER_TTL_SEC : MASTER_SESSION_TTL_SEC;

        const response = NextResponse.json({
          success: true,
          role: "master",
          redirectTo: "/admin",
          actor: actorName
        });

        response.cookies.set({
          name: MASTER_COOKIE_NAME,
          value: masterToken,
          httpOnly: true,
          secure: isHttps,
          sameSite: "lax",
          path: "/",
          maxAge
        });

        // A Master session must not leave a store session active.
        response.cookies.set(sessionCookieName(), "", { httpOnly: true, sameSite: "lax", secure: isHttps, path: "/", maxAge: 0 });
        response.cookies.set(refreshCookieName(), "", { httpOnly: true, sameSite: "lax", secure: isHttps, path: "/", maxAge: 0 });
        // Valid Master authentication immediately clears any temporary lockout on this IP
        await resetLoginAttempts(ip, true);

        return response;
      }

      // Record failed attempt for Master
      const failResult = await recordFailedLoginAttempt(ip, true);
      if (failResult.blocked) {
        return privateJson({
          error: "too_many_attempts",
          blocked: true,
          canRecoverViaWhatsapp: true,
          message: "Acesso Master bloqueado temporariamente por 15 minutos após 5 tentativas incorretas. Enviamos um código de segurança de 6 dígitos para seu WhatsApp oficial."
        }, 429);
      }

      const remaining = Math.max(0, 5 - failResult.attempts);
      return privateJson({
        error: "invalid_master_credentials",
        message: `Credenciais de administrador inválidas. Acesso restrito ao Painel Master da NovaesWeb.${remaining > 0 ? ` (${remaining} tentativa${remaining === 1 ? "" : "s"} restante${remaining === 1 ? "" : "s"} antes do bloqueio)` : ""}`
      }, 401);
    }

    // =========================================================================
    // FLOW 2: EXCLUSIVE CLIENT LOGIN (Portal da Loja no "/" ou "/cliente")
    // Never allows Master login; always burns any leftover master cookie!
    // =========================================================================
    if (supaAccessToken && supaUserId) {
      try {
        const memberships = await supabaseRows<Membership[]>(
          `crm_tenant_memberships?select=tenant_id,role&is_active=eq.true&user_id=eq.${encodeURIComponent(supaUserId)}`,
          supaAccessToken
        );
        const tenantIds = memberships.map(m => m.tenant_id).filter(id => UUID.test(id));

        if (!tenantIds.length) {
          return privateJson({
            error: "no_membership",
            message: "Sua conta foi criada com sucesso, mas ainda está aguardando vinculação com a sua loja. Entre em contato com a administração NovaesWeb para concluir a ativação."
          }, 403);
        }

        const tenants = await supabaseRows<Tenant[]>(
          `crm_tenants?select=id,name,status&id=in.(${tenantIds.join(",")})`,
          supaAccessToken
        );

        const activeTenants = tenants.filter(t => t.status === "active");
        if (!activeTenants.length) {
          return privateJson({
            error: "store_suspended",
            message: "A loja vinculada à sua conta está temporariamente inativa ou suspensa. Verifique com o suporte."
          }, 403);
        }

        const surface = resolveAppSurface(request.headers.get("x-forwarded-host") || request.headers.get("host"));
        const clientWorkspacePath = await resolveTenantWorkspaceRedirect(surface, activeTenants[0]?.id, supaAccessToken);
        const maxAge = Math.max(60, Math.min(supaMaxAge - 30, 3600));
        const response = NextResponse.json({
          success: true,
          role: "client",
          redirectTo: clientWorkspacePath,
          tenants: activeTenants,
          actor: supaUserEmail || supaUserId
        });

        await resetLoginAttempts(ip, false);

        // Set Client/Operator session cookie + 30-day refresh cookie for seamless auto-renewal
        const clientCookieDomain = resolveClientCookieDomain(
          request.headers.get("x-forwarded-host") || request.headers.get("host")
        );
        response.cookies.set(sessionCookieName(), supaAccessToken, {
          httpOnly: true,
          sameSite: "lax",
          secure: isHttps,
          path: "/",
          ...(clientCookieDomain ? { domain: clientCookieDomain } : {}),
          maxAge
        });
        if (supaRefreshToken) {
          response.cookies.set(refreshCookieName(), supaRefreshToken, {
            httpOnly: true,
            sameSite: "lax",
            secure: isHttps,
            path: "/",
            ...(clientCookieDomain ? { domain: clientCookieDomain } : {}),
            maxAge: 30 * 24 * 3600
          });
        }

        // CRITICAL: Always completely delete and burn any previous master cookie
        response.cookies.set({
          name: MASTER_COOKIE_NAME,
          value: "",
          httpOnly: true,
          secure: isHttps,
          sameSite: "lax",
          path: "/",
          maxAge: 0
        });

        return response;
      } catch {
        return privateJson({
          error: "membership_verification_failed",
          message: "Não foi possível validar as empresas autorizadas para o seu usuário."
        }, 503);
      }
    }

    // Credential check failed
    const clientFailResult = await recordFailedLoginAttempt(ip, isMasterScope);
    if (clientFailResult.blocked) {
      return privateJson({
        error: "too_many_attempts",
        blocked: true,
        canRecoverViaWhatsapp: true,
        message: "Muitas tentativas incorretas. Acesso bloqueado temporariamente por 15 minutos. Você pode redefinir sua senha via WhatsApp abaixo."
      }, 429);
    }

    const remaining = Math.max(0, 5 - clientFailResult.attempts);
    return privateJson({
      error: "invalid_credentials",
      message: isMasterScope
        ? `Credenciais de administrador inválidas. Acesso restrito ao Painel Master da NovaesWeb.${remaining > 0 ? ` (${remaining} tentativa${remaining === 1 ? "" : "s"} restante${remaining === 1 ? "" : "s"} antes do bloqueio)` : ""}`
        : `E-mail ou senha incorretos. Verifique suas credenciais de acesso.${remaining > 0 ? ` (${remaining} tentativa${remaining === 1 ? "" : "s"} restante${remaining === 1 ? "" : "s"} antes do bloqueio)` : ""}`
    }, 401);
  } catch {
    return privateJson({ error: "auth_failed" }, 500);
  }
}

/**
 * DELETE /api/crm/auth/session
 * Complete, atomic Logout: revokes Master token in Redis blacklist and destroys session cookies.
 */
export async function DELETE(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin, request.url)) return privateJson({ error: "origin_forbidden" }, 403);

  // Revoke Master token in Redis and server memory
  const masterCookie = request.cookies.get(MASTER_COOKIE_NAME)?.value;
  if (masterCookie) {
    try {
      await revokeMasterToken(masterCookie);
    } catch {}
  }

  const response = NextResponse.json({ authenticated: false, loggedOut: true });

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const isLocalHost = request.nextUrl.hostname.includes("localhost") || request.nextUrl.hostname.includes("127.0.0.1");
  const isHttps = !isLocalHost && (forwardedProto === "https" || request.nextUrl.protocol === "https:");

  // Destroy Master cookie
  response.cookies.set({
    name: MASTER_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });

  // Destroy Client/Operator cookies (both host-only and shared parent domain if configured)
  const clientCookieDomain = resolveClientCookieDomain(
    request.headers.get("x-forwarded-host") || request.headers.get("host")
  );
  response.cookies.set(sessionCookieName(), "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0
  });
  response.cookies.set(refreshCookieName(), "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0
  });
  if (clientCookieDomain) {
    response.cookies.set(sessionCookieName(), "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      domain: clientCookieDomain,
      maxAge: 0
    });
    response.cookies.set(refreshCookieName(), "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      domain: clientCookieDomain,
      maxAge: 0
    });
  }

  return response;
}

