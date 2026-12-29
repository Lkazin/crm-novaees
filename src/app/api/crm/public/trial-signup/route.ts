import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAllowedOrigin, privateJson, refreshCookieName, sessionCookieName, supabaseSettings } from "@/lib/crm/supabase-server";
import {
  checkTrialEligibility,
  ensureRedisReady,
  getSupabaseConfig,
  recordTrialRegistration,
  syncTenantUsageLimits,
  TRIAL_PLAN,
} from "@/lib/crm/plans";
import type { StoredTenantConfig } from "@/lib/crm/settings-types";
import { TENANT_UUID } from "@/lib/crm/tenant-access";
import {
  resolveAppSurface,
  resolveClientAppHost,
  resolveClientCookieDomain,
} from "@/lib/crm/surface";
import { notifyTrialSignupWhatsapp } from "@/lib/crm/lifecycle-notifications";
import { notifyTrialSignupEmails } from "@/lib/crm/resend-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractClientIp(request: NextRequest): string {
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown_ip"
  );
}

/**
 * POST /api/crm/public/trial-signup
 * Self-service 7-day free trial registration from the public sales site.
 * Creates isolated tenant + owner user + membership + trial settings + default agent + Slot #1 channel,
 * signs the user in automatically (HttpOnly session cookie), and redirects to /cliente.
 */
export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden", message: "Origem não autorizada." }, 403);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return privateJson({ error: "json_required", message: "Formato JSON obrigatório." }, 415);
  }

  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) {
    return privateJson({ error: "backend_not_configured", message: "Serviço temporariamente indisponível." }, 503);
  }

  let createdTenantId: string | undefined;
  let createdUserId: string | undefined;

  const rollback = async () => {
    if (createdTenantId) {
      await fetch(`${url}/rest/v1/crm_tenants?id=eq.${encodeURIComponent(createdTenantId)}`, {
        method: "DELETE",
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      }).catch(() => {});
    }
    if (createdUserId) {
      await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(createdUserId)}`, {
        method: "DELETE",
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      }).catch(() => {});
    }
  };

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const ownerName = typeof body.ownerName === "string" ? body.ownerName.trim() : typeof body.name === "string" ? body.name.trim() : "";
    const storeNameRaw = typeof body.storeName === "string" ? body.storeName.trim() : "";
    const storeName = storeNameRaw || ownerName;
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const whatsappDigits = typeof body.whatsapp === "string"
      ? body.whatsapp.replace(/\D/g, "")
      : typeof body.phone === "string"
        ? body.phone.replace(/\D/g, "")
        : "";
    const password = typeof body.password === "string" ? body.password : "";
    const niche = typeof body.niche === "string" ? body.niche.trim().slice(0, 80) : "";
    const interestedPlan = typeof body.interestedPlan === "string" ? body.interestedPlan.trim().slice(0, 60) : "";
    const directCheckout = body.directCheckout === true;

    if (storeName.length < 2 || storeName.length > 120) {
      return privateJson({ error: "invalid_store_name", message: "Informe o nome da sua empresa (mínimo 2 caracteres)." }, 400);
    }
    if (ownerName.length < 2 || ownerName.length > 100) {
      return privateJson({ error: "invalid_owner_name", message: "Informe seu nome completo." }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return privateJson({ error: "invalid_email", message: "Informe um endereço de e-mail válido." }, 400);
    }
    if (whatsappDigits.length < 10 || whatsappDigits.length > 15) {
      return privateJson({ error: "invalid_whatsapp", message: "Informe um WhatsApp válido com DDD (ex.: 11999999999)." }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return privateJson({ error: "invalid_password", message: "Crie uma senha com pelo menos 8 caracteres." }, 400);
    }
    if (body.termsAccepted !== true) {
      return privateJson(
        {
          error: "terms_not_accepted",
          message: "É obrigatório aceitar os Termos de Uso e Política de Privacidade (LGPD) da NovaesWeb.",
        },
        400
      );
    }

    // 1. IP rate limit & anti-abuse checks
    const ip = extractClientIp(request);
    const redis = await ensureRedisReady();
    if (redis) {
      const rateKey = `crm:ratelimit:trial_signup:${ip}`;
      const hits = await redis.incr(rateKey).catch(() => 0);
      if (hits === 1) {
        await redis.expire(rateKey, 3600).catch(() => {});
      }
      if (hits > 6) {
        return privateJson(
          {
            error: "rate_limited",
            message: "Muitas tentativas de cadastro neste dispositivo. Aguarde alguns minutos e tente novamente.",
          },
          429
        );
      }

      const phoneUsed = await redis.get(`crm:trial:registered:phone:${whatsappDigits}`).catch(() => null);
      if (phoneUsed) {
        return privateJson(
          {
            error: "trial_phone_already_used",
            message: "Este WhatsApp já utilizou o teste grátis de 7 dias. Faça login em Entrar para escolher um plano.",
          },
          409
        );
      }
    }

    const eligibility = await checkTrialEligibility(storeName, email);
    if (!eligibility.eligible) {
      return privateJson(
        {
          error: "trial_already_used",
          message: eligibility.message || "Esta empresa ou e-mail já utilizou a avaliação gratuita de 7 dias.",
        },
        409
      );
    }

    // 2. Create tenant (starts suspended until all steps succeed)
    const rTenant = await fetch(`${url}/rest/v1/crm_tenants`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({ name: storeName, status: "suspended" }),
      signal: AbortSignal.timeout(8000),
    });
    if (!rTenant.ok) {
      throw new Error(`tenant_create_failed:${rTenant.status}`);
    }
    const tenantRows = (await rTenant.json()) as Array<{ id?: string }>;
    const tenantId = tenantRows[0]?.id || "";
    if (!TENANT_UUID.test(tenantId)) {
      throw new Error("tenant_creation_unconfirmed");
    }
    createdTenantId = tenantId;

    // 3. Create Supabase Auth user (strictly CLIENT owner role)
    const rUser = await fetch(`${url}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          storeName,
          tenantId,
          role: "CLIENT",
          name: ownerName,
          signupSource: "self_service_trial",
        },
      }),
      signal: AbortSignal.timeout(9000),
    });

    if (!rUser.ok) {
      const errText = await rUser.text().catch(() => "");
      await rollback();
      if (rUser.status === 422 || /already.*registered|exists/i.test(errText)) {
        return privateJson(
          {
            error: "email_already_exists",
            message: "Este e-mail já possui uma conta cadastrada. Clique em Entrar para acessar seu painel.",
          },
          409
        );
      }
      return privateJson(
        { error: "user_create_failed", message: "Não foi possível criar seu usuário agora. Tente novamente." },
        503
      );
    }

    const userJson = (await rUser.json()) as { id?: string };
    const userId = userJson.id || "";
    if (!TENANT_UUID.test(userId)) {
      throw new Error("user_creation_unconfirmed");
    }
    createdUserId = userId;

    // 4. Create tenant membership (owner)
    const rMemb = await fetch(`${url}/rest/v1/crm_tenant_memberships`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tenant_id: tenantId,
        user_id: userId,
        role: "owner",
        is_active: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!rMemb.ok) {
      throw new Error(`membership_create_failed:${rMemb.status}`);
    }

    // 5. Create tenant settings with 7-day official Trial plan & unique per-company private access link
    const trialStartedAt = new Date().toISOString();
    const trialExpiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
    const privateAccessSlug = randomBytes(12).toString("hex");
    const chosenTrialPlanId =
      interestedPlan === "crm-essential" ||
      interestedPlan === "crm-professional" ||
      interestedPlan === "crm-enterprise"
        ? interestedPlan
        : undefined;
    const planMeta: StoredTenantConfig & Record<string, unknown> = {
      privateAccessSlug,
      plan: {
        isTrial: true,
        planId: "crm-trial",
        ...(chosenTrialPlanId ? { trialTargetPlanId: chosenTrialPlanId } : {}),
        name: TRIAL_PLAN.name,
        price: "0,00",
        quotaLimit: TRIAL_PLAN.quotaLimit,
        maxOperators: TRIAL_PLAN.maxOperators,
        maxWhatsappConnections: TRIAL_PLAN.maxWhatsappConnections,
        trialStartedAt,
        trialExpiresAt,
        dueDate: trialExpiresAt.slice(0, 10),
        status: "trial",
        autoBlock: true,
        customQuotaOverride: null,
        exceptionReason: null,
      },
      businessDetails: {
        customerId: "",
        ownerName,
        ownerEmail: email,
        niche,
        businessWhatsapp: whatsappDigits,
        document: "",
        agentName: `Assistente ${storeName}`,
        ...(interestedPlan ? { interestedPlan } : {}),
        signupSource: "self_service_trial",
      },
      teamOperators: [
        {
          id: userId,
          name: ownerName,
          email,
          role: "owner",
          status: "active",
          createdAt: trialStartedAt,
        },
      ],
      termsAcceptance: {
        accepted: true,
        acceptedAt: trialStartedAt,
        version: "2026-lgpd-v2",
        marketingConsent: body.marketingConsent === true,
        marketingConsentAt: body.marketingConsent === true ? trialStartedAt : null,
      },
    };

    const rSettings = await fetch(`${url}/rest/v1/crm_tenant_settings`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tenant_id: tenantId,
        ai_sending_enabled: false,
        business_description: JSON.stringify(planMeta),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!rSettings.ok) {
      throw new Error(`settings_create_failed:${rSettings.status}`);
    }

    await syncTenantUsageLimits(tenantId, TRIAL_PLAN.quotaLimit, url, serviceKey);

    // 6. Create default AI agent
    const agentLabel = `Assistente ${storeName}`;
    const agentInstructions = niche
      ? `Você é ${agentLabel}, assistente virtual da empresa ${storeName} no segmento de ${niche}. Responda em português brasileiro de forma educada, ágil e prestativa. Use sempre as informações reais da base de conhecimento da empresa.`
      : `Você é ${agentLabel}, assistente virtual da empresa ${storeName}. Responda em português brasileiro de forma educada, ágil e prestativa. Use sempre as informações reais da base de conhecimento da empresa.`;

    const rAgent = await fetch(`${url}/rest/v1/crm_agents`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tenant_id: tenantId,
        label: agentLabel,
        instructions: agentInstructions,
        provider_route: "auto",
        enabled: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!rAgent.ok) {
      throw new Error(`agent_create_failed:${rAgent.status}`);
    }

    // 7. Create Slot #1 WhatsApp channel (collision-safe instance name)
    const slug = storeName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 18) || "empresa";
    const instanceName = `loja_${slug}_${tenantId.slice(0, 6)}`;

    const rChannel = await fetch(`${url}/rest/v1/crm_channels`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tenant_id: tenantId,
        provider: "evolution",
        instance_name: instanceName,
        status: "disconnected",
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!rChannel.ok) {
      throw new Error(`channel_create_failed:${rChannel.status}`);
    }

    // 8. Activate tenant
    const rActivate = await fetch(`${url}/rest/v1/crm_tenants?id=eq.${encodeURIComponent(tenantId)}`, {
      method: "PATCH",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status: "active" }),
      signal: AbortSignal.timeout(7000),
    });
    if (!rActivate.ok) {
      throw new Error(`tenant_activate_failed:${rActivate.status}`);
    }

    // 9. Record trial anti-abuse markers
    await recordTrialRegistration(tenantId, storeName, email);
    if (redis) {
      await redis.set(`crm:trial:registered:phone:${whatsappDigits}`, tenantId, "EX", 365 * 86400).catch(() => {});
    }

    // 10. Auto-login the new owner immediately so they land directly inside their workspace
    const rawHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
    const surface = resolveAppSurface(rawHost);
    const clientAppHost = resolveClientAppHost();
    const customDomain = (process.env.CRM_CUSTOM_DOMAIN || "crm.novaesweb.site").trim();
    const fullPanelUrl = clientAppHost
      ? `https://${clientAppHost}/`
      : `https://${customDomain}/acesso-${privateAccessSlug}`;
    const baseRedirectPath =
      surface === "public" && clientAppHost
        ? `https://${clientAppHost}/`
        : surface === "client"
          ? "/"
          : surface === "public"
            ? `/acesso-${privateAccessSlug}`
            : "/cliente";
    const redirectTo =
      directCheckout && interestedPlan && interestedPlan !== "crm-trial"
        ? `${baseRedirectPath}?checkout=${encodeURIComponent(interestedPlan)}`
        : baseRedirectPath;

    const planLabelMap: Record<string, string> = {
      "crm-essential": "Essencial (R$ 79,80/mês)",
      "crm-professional": "Profissional (R$ 139,90/mês)",
      "crm-enterprise": "Empresarial (R$ 298,00/mês)",
    };
    const interestedPlanLabel = chosenTrialPlanId ? planLabelMap[chosenTrialPlanId] : "Teste Grátis 7 dias";

    // Send automatic Welcome WhatsApp + Resend Email to client AND Alert to Master (novaesweb@gmail.com + WhatsApp)
    void Promise.allSettled([
      notifyTrialSignupWhatsapp({
        storeName,
        ownerName,
        ownerPhone: whatsappDigits,
        ownerEmail: email,
        panelUrl: fullPanelUrl,
        trialExpiresAt,
      }),
      notifyTrialSignupEmails({
        storeName,
        ownerName,
        ownerPhone: whatsappDigits,
        ownerEmail: email,
        panelUrl: fullPanelUrl,
        trialExpiresAt,
        interestedPlanLabel,
        niche,
      }),
    ]);

    const response = NextResponse.json(
      {
        created: true,
        tenantId,
        storeName,
        trialExpiresAt,
        privatePanelUrl: fullPanelUrl,
        redirectTo,
      },
      {
        status: 201,
        headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
      }
    );

    try {
      const { url: pubUrl, key: pubKey } = supabaseSettings();
      const loginRes = await fetch(`${pubUrl}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: pubKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        cache: "no-store",
        signal: AbortSignal.timeout(9000),
      });
      if (loginRes.ok) {
        const authData = (await loginRes.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
        if (authData.access_token) {
          const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
          const isLocal = request.nextUrl.hostname.includes("localhost") || request.nextUrl.hostname.includes("127.0.0.1");
          const isHttps = !isLocal && (forwardedProto === "https" || request.nextUrl.protocol === "https:");
          const maxAge = Math.max(60, Math.min(Number(authData.expires_in ?? 3600) - 30, 3600));
          const clientCookieDomain = resolveClientCookieDomain(rawHost);
          response.cookies.set(sessionCookieName(), authData.access_token, {
            httpOnly: true,
            sameSite: "lax",
            secure: isHttps,
            path: "/",
            ...(clientCookieDomain ? { domain: clientCookieDomain } : {}),
            maxAge,
          });
          if (authData.refresh_token) {
            response.cookies.set(refreshCookieName(), authData.refresh_token, {
              httpOnly: true,
              sameSite: "lax",
              secure: isHttps,
              path: "/",
              ...(clientCookieDomain ? { domain: clientCookieDomain } : {}),
              maxAge: 30 * 24 * 3600,
            });
          }
        }
      }
    } catch {}

    return response;
  } catch (err) {
    await rollback();
    console.error("[trial-signup] Failed:", err);
    return privateJson(
      {
        error: "trial_signup_failed",
        message: "Não foi possível concluir seu cadastro agora. Tente novamente em instantes.",
      },
      503
    );
  }
}
