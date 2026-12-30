import { paidPeriodUpdate } from "@/lib/crm/billing";
import type { StoredTenantConfig, StoredTenantPlan } from "@/lib/crm/settings-types";
import { NextRequest } from "next/server";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { patchCrmConfig, TENANT_UUID } from "@/lib/crm/tenant-access";
import { verifyMasterRequest } from "@/lib/crm/master-auth";
import {
  syncTenantUsageLimits,
  replaceTenantPlan,
  enforceTenantOperatorLimit,
  getMasterPlans,
  selectPublishedPlan,
  getEffectiveTenantPlan,
  checkTrialEligibility,
  recordTrialRegistration,
  convertTrialToPaidPlan,
  invalidateEffectivePlanCache,
  recordPlanAudit,
  getRedis,
  DEFAULT_PLANS,
  TRIAL_PLAN
} from "@/lib/crm/plans";
import { buildTenantWhatsappSlots, syncWhatsappChannelsForPlanLimit } from "@/lib/crm/whatsapp-slots";
import { normalizeLocalServiceUrl } from "@/lib/runtime-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getAdminConfig() {
  const url = (process.env.CRM_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)?.trim().replace(/\/$/, "") ?? "";
  const serviceKey = (process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)?.trim() ?? "";
  return { url, serviceKey };
}

// GET: List all client stores with login email, plan, dueDate, paymentStatus, block state, 5 WhatsApp slots, operators, and upgrade requests
export async function GET(request: NextRequest) {
  try {
    const auth = await verifyMasterRequest(request);
    if (!auth.authorized) {
      return privateJson({ error: "unauthorized" }, 401);
    }

    const { url, serviceKey } = getAdminConfig();
    if (!serviceKey) return privateJson({ error: "backend_not_configured" }, 503);

    const masterPlans = await getMasterPlans();

    // 1. Fetch tenants
    const rTenants = await fetch(url + "/rest/v1/crm_tenants?select=*&order=created_at.desc", {
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
      cache: "no-store"
    });
    if (!rTenants.ok) {
      return privateJson({ error: "tenants_lookup_failed", status: rTenants.status }, 502);
    }
    const tenantsRaw = await rTenants.json();
    const tenants = (Array.isArray(tenantsRaw) ? tenantsRaw : []) as Array<{ id: string; name: string; status: string; created_at: string }>;

    // 2. Fetch memberships
    const rMemb = await fetch(url + "/rest/v1/crm_tenant_memberships?is_active=eq.true&select=tenant_id,user_id,role,created_at", {
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
      cache: "no-store"
    });
    const membRaw = rMemb.ok ? await rMemb.json() : [];
    const memberships = (Array.isArray(membRaw) ? membRaw : []) as Array<{ tenant_id: string; user_id: string; role: string; created_at?: string }>;

    // 3. Fetch all auth users (paginated across all pages)
    const users: Array<{ id: string; email: string; user_metadata?: Record<string, unknown> }> = [];
    for (let page = 1; page <= 50; page++) {
      const rUsers = await fetch(url + `/auth/v1/admin/users?page=${page}&per_page=200`, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        cache: "no-store"
      });
      if (!rUsers.ok) break;
      const usersData = await rUsers.json();
      const batch = (usersData?.users || []) as Array<{ id: string; email: string; user_metadata?: Record<string, unknown> }>;
      users.push(...batch);
      if (batch.length < 200) break;
    }
    const userMap = new Map(users.map(u => [u.id, u]));

    // 4. Fetch tenant settings
    const rSettings = await fetch(url + "/rest/v1/crm_tenant_settings?select=tenant_id,business_description", {
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
      cache: "no-store"
    });
    const settingsRaw = rSettings.ok ? await rSettings.json() : [];
    const settings = (Array.isArray(settingsRaw) ? settingsRaw : []) as Array<{ tenant_id: string; business_description: string }>;
    const settingsMap = new Map(settings.map(s => [s.tenant_id, s.business_description]));

    // 5. Fetch ALL channels grouped by tenant_id (supporting up to 5 slots per company)
    const rChannels = await fetch(url + "/rest/v1/crm_channels?select=id,tenant_id,instance_name,status&order=created_at.asc", {
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
      cache: "no-store"
    });
    const channelsRaw = rChannels.ok ? await rChannels.json() : [];
    const channels = (Array.isArray(channelsRaw) ? channelsRaw : []) as Array<{ id: string; tenant_id: string; instance_name: string; status: string }>;
    const channelsByTenant = new Map<string, Array<{ id: string; instance_name: string; status: string }>>();
    for (const ch of channels) {
      const list = channelsByTenant.get(ch.tenant_id) || [];
      list.push(ch);
      channelsByTenant.set(ch.tenant_id, list);
    }

    const clients = [];
    const allUpgradeRequests: Array<Record<string, unknown>> = [];

    for (const t of tenants) {
      const tenantMemberships = memberships.filter(m => m.tenant_id === t.id);
      const primaryMemb = tenantMemberships.find(m => m.role === "owner" || m.role === "admin") || tenantMemberships[0];
      const primaryUser = primaryMemb ? userMap.get(primaryMemb.user_id) : undefined;
      const email = primaryUser?.email || "—";

      const tenantChannels = channelsByTenant.get(t.id) || [];
      const primaryChannel = tenantChannels.find(c => c.status === "connected") || tenantChannels[0];

      const isNovaesOwn = process.env.CRM_MASTER_OWN_TENANT_ID ? t.id === process.env.CRM_MASTER_OWN_TENANT_ID.trim() : t.name.trim().toLowerCase() === "novaesweb";
      let plan: StoredTenantPlan = {
        planId: "", name: "Plano não definido", price: "0,00", quotaLimit: 0,
        maxOperators: 0, maxWhatsappConnections: 0, status: "pending",
        autoBlock: true, isOverdue: false, isTrial: false
      };

      let suspension: { isSuspended?: boolean; publicReason?: string; internalNote?: string; updatedAt?: string } = {};
      let paymentHistory: Array<Record<string, unknown>> = [];
      let upgradeRequests: Array<Record<string, unknown>> = [];
      let asaasBilling: Record<string, unknown> | null = null;
      let privateAccessSlug = "";
      let termsAcceptance: Record<string, unknown> | null = null;
      let storeInfo = "";
      let accountType: "standard" | "site_only" = "standard";
      let siteCode = "";
      let siteIntegrationId = "";
      let businessDetails: Record<string, string> = {
        customerId: "",
        ownerName: "",
        ownerEmail: "",
        niche: "",
        businessWhatsapp: "",
        document: "",
        agentName: "",
        interestedPlan: "",
        signupSource: ""
      };

      const rawDesc = settingsMap.get(t.id) || "";
      try {
        if (rawDesc.startsWith("{")) {
          const parsed = JSON.parse(rawDesc);
          if (parsed.plan) {
            plan = { ...plan, ...parsed.plan };
          }
          if (parsed.suspension && typeof parsed.suspension === "object") {
            suspension = parsed.suspension;
          }
          if (Array.isArray(parsed.paymentHistory)) {
            paymentHistory = parsed.paymentHistory;
          }
          if (Array.isArray(parsed.upgradeRequests)) {
            upgradeRequests = parsed.upgradeRequests;
          }
          if (parsed.asaasBilling && typeof parsed.asaasBilling === "object") {
            asaasBilling = parsed.asaasBilling;
          }
          if (typeof parsed.privateAccessSlug === "string") {
            privateAccessSlug = parsed.privateAccessSlug;
          }
          if (parsed.termsAcceptance && typeof parsed.termsAcceptance === "object") {
            termsAcceptance = parsed.termsAcceptance as Record<string, unknown>;
          }
          if (typeof parsed.storeInfo === "string") {
            storeInfo = parsed.storeInfo;
          }
          if (parsed.accountType === "site_only") {
            accountType = "site_only";
          }
          if (typeof parsed.siteCode === "string") {
            siteCode = parsed.siteCode;
          }
          if (typeof parsed.siteIntegrationId === "string") {
            siteIntegrationId = parsed.siteIntegrationId;
          }
          if (parsed.businessDetails && typeof parsed.businessDetails === "object") {
            businessDetails = { ...businessDetails, ...parsed.businessDetails };
          }
        }
      } catch {}

      try {
        const effective = await getEffectiveTenantPlan(t.id);
        plan = { ...plan, ...effective, name:effective.planName };
      } catch {
        // This is an unavailable projection, never a persisted suspension and
        // never an implicit enrollment in Start for an unconfigured company.
        plan = { ...plan, planId:"", name:"Plano não definido",price:"0,00",status:"pending",quotaLimit:0,quotaUsed:0,maxOperators:0,maxWhatsappConnections:0,isSuspended:true,suspensionReason:"plan_verification_unavailable" };
      }

      const whatsappSlots = buildTenantWhatsappSlots(t.name, tenantChannels, {
        maxWhatsappConnections: plan.maxWhatsappConnections || 1,
        isSuspended: plan.isSuspended || t.status !== "active"
      });
      const connectedWhatsappCount = whatsappSlots.filter(c => c.unlocked && c.status === "connected").length;

      for (const req of upgradeRequests) {
        allUpgradeRequests.push({
          ...req,
          tenantId: t.id,
          storeName: t.name,
          email
        });
      }

      const activeOperatorsCount = tenantMemberships.length;

      const resolvedEmail = primaryUser?.email || businessDetails.ownerEmail || "—";

      const isSiteOnly =
        plan.planId === "site-integration-only" ||
        plan.isSiteOnly === true ||
        (accountType === "site_only" && (!plan.planId || plan.planId === "site-integration-only"));
      if (!isSiteOnly) {
        accountType = "standard";
      } else {
        accountType = "site_only";
      }

      clients.push({
        id: t.id,
        name: t.name,
        status: t.status,
        isNovaesOwn,
        isMasterOwnTenant:isNovaesOwn,
        accountType,
        isSiteOnly,
        siteCode: siteCode || null,
        siteIntegrationId: siteIntegrationId || null,
        email: resolvedEmail,
        userId: primaryMemb?.user_id ?? null,
        customerId: businessDetails.customerId || null,
        hasLogin: Boolean(primaryMemb?.user_id),
        ownerName: businessDetails.ownerName || (primaryMemb?.user_id ? (userMap.get(primaryMemb.user_id)?.user_metadata?.name as string) : "") || "",
        businessDetails,
        created_at: t.created_at,
        instanceName: primaryChannel?.instance_name || null,
        whatsappStatus: primaryChannel?.status || "disconnected",
        connectedWhatsappCount,
        whatsappSlots,
        operatorsCount: activeOperatorsCount,
        maxOperators: plan.maxOperators ?? 0,
        maxWhatsappConnections: plan.maxWhatsappConnections ?? 0,
        suspension,
        paymentHistory,
        asaasBilling,
        privateAccessSlug,
        termsAcceptance,
        storeInfo,
        signupSource: businessDetails.signupSource || "",
        upgradeRequests,
        plan
      });
    }

    return privateJson({
      clients,
      upgradeRequests: allUpgradeRequests.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
    });
  } catch (e) {
    return privateJson({ error: e instanceof Error ? e.message : "clients_unavailable" }, 503);
  }
}

// POST: Create a complete client (Store + Auth User + Membership + Official Plan Snapshot + Default Agent + Slot #1 Channel)
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin, request.url)) return privateJson({ error: "origin_forbidden" }, 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return privateJson({ error: "json_required" }, 415);

  let createdTenantId: string | undefined;
  let createdUserId: string | undefined;
  try {
    const auth = await verifyMasterRequest(request);
    if (!auth.authorized) {
      return privateJson({ error: "unauthorized" }, 401);
    }

    const { url, serviceKey } = getAdminConfig();
    if (!serviceKey) return privateJson({ error: "backend_not_configured" }, 503);

    const body = await request.json();
    const storeName = typeof body.storeName === "string" ? body.storeName.trim() : "";
    const suppliedUserId = typeof body.userId === "string" && TENANT_UUID.test(body.userId.trim()) ? body.userId.trim() : "";
    const suppliedCustomerId = typeof body.customerId === "string" && TENANT_UUID.test(body.customerId.trim()) ? body.customerId.trim() : "";
    let email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    let ownerName = typeof body.ownerName === "string" ? body.ownerName.trim() : "";
    const niche = typeof body.niche === "string" ? body.niche.trim() : "";
    const businessWhatsapp = typeof body.businessWhatsapp === "string" ? body.businessWhatsapp.replace(/\D/g, "") : "";
    const document = typeof body.document === "string" ? body.document.trim() : "";
    const agentName = typeof body.agentName === "string" ? body.agentName.trim() : "";

    const requestedPlanId = typeof body.planId === "string" ? body.planId.trim() : "";
    const requestedPlanName = typeof body.planName === "string" ? body.planName.trim() : "Essencial";
    const dueDate = typeof body.dueDate === "string" && body.dueDate ? body.dueDate : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const paymentStatus = body.paymentStatus === "pending" ? "pending" : "paid";
    const autoBlock = body.autoBlock !== false;

    if (storeName.length < 2 || storeName.length > 160) return privateJson({ error: "invalid_store_name" }, 400);

    if (suppliedUserId) {
      // Validate that this client user exists in Supabase Auth
      const rCheckUser = await fetch(url + `/auth/v1/admin/users/${suppliedUserId}`, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        cache: "no-store"
      });
      if (!rCheckUser.ok) {
        return privateJson({ error: "user_not_found", message: "O cliente selecionado não foi encontrado no sistema." }, 400);
      }
      const existingUser = await rCheckUser.json();
      if (!email && existingUser.email) email = existingUser.email.toLowerCase();
      if (!ownerName && existingUser.user_metadata?.name) ownerName = existingUser.user_metadata.name;
    } else if (suppliedCustomerId && !password) {
      // Step 2 of 3-step workflow: Store linked to a commercial Customer (Step 1) before creating Auth Login (Step 3)
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return privateJson({ error: "invalid_email" }, 400);
      }
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return privateJson({ error: "invalid_email" }, 400);
      if (password.length < 6) return privateJson({ error: "password_too_short" }, 400);
    }

    const selectedPlan = selectPublishedPlan(await getMasterPlans(), requestedPlanId || (body.isTrial === true ? "crm-trial" : ""), requestedPlanName);
    if (!selectedPlan) return privateJson({ error: "plan_not_found" }, 400);
    const customQuotaValue = body.customQuotaOverride;
    if (customQuotaValue !== undefined && customQuotaValue !== null && (typeof customQuotaValue !== "number" || !Number.isInteger(customQuotaValue) || customQuotaValue < 0 || customQuotaValue > 1000000)) return privateJson({ error: "invalid_quota" }, 400);
    const isTrial = selectedPlan.id === "crm-trial";
    if (isTrial) {
      const eligibility = await checkTrialEligibility(storeName, email || suppliedCustomerId);
      if (!eligibility.eligible) {
        return privateJson({
          error: "trial_already_used",
          message: eligibility.message || eligibility.reason || "Esta empresa ou e-mail já utilizou a avaliação gratuita de 7 dias anteriormente."
        }, 400);
      }
    }

    // 1. Create tenant in crm_tenants
    const rTenant = await fetch(url + "/rest/v1/crm_tenants", {
      method: "POST",
      headers: {
        apikey: serviceKey, Authorization: "Bearer " + serviceKey,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({ name: storeName, status: "suspended" })
    });
    if (!rTenant.ok) {
      const err = await rTenant.text();
      return privateJson({ error: "tenant_create_failed", detail: err }, 500);
    }
    const tenantData = (await rTenant.json()) as Array<{ id: string }>;
    const tenantId = tenantData[0]?.id;
    if (!tenantId || !TENANT_UUID.test(tenantId)) throw new Error("tenant_creation_unconfirmed");
    createdTenantId = tenantId;

    // 2. Resolve or create user in Supabase Auth via Admin API (only when userId or password was supplied)
    let userId = suppliedUserId;
    if (!userId && password.length >= 6) {
      const rUser = await fetch(url + "/auth/v1/admin/users", {
        method: "POST",
        headers: {
          apikey: serviceKey, Authorization: "Bearer " + serviceKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email,
          password,
          email_confirm: true,
          user_metadata: { storeName, tenantId, role: "CLIENT", name: ownerName || storeName, customerId: suppliedCustomerId || undefined }
        })
      });
      if (!rUser.ok) {
        const errUser = await rUser.text();
        return privateJson({ error: "user_create_failed", detail: errUser, partial: true, tenantId, recoveryRequired: true }, 500);
      }
      const userData = await rUser.json();
      userId = userData.id;
      if (!TENANT_UUID.test(userId || "")) throw new Error("user_creation_unconfirmed");
      createdUserId = userId;
    }

    // 3. Create membership in crm_tenant_memberships (when a login userId is already present)
    if (userId) {
      const membershipCreated = await fetch(url + "/rest/v1/crm_tenant_memberships", {
        method: "POST",
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          tenant_id: tenantId,
          user_id: userId,
          role: "admin",
          is_active: true
        })
      });

      if (!membershipCreated.ok) throw new Error("client_membership_creation_failed");
    }

    // 4. Save initial Plan settings strictly derived from the Official Plan Catalog
    let planMeta: StoredTenantConfig;
    let effectiveLimit: number;
    let finalPlanName: string;

    const commonBusinessDetails = {
      customerId: suppliedCustomerId || "",
      ownerName: ownerName || "",
      ownerEmail: email || "",
      niche: niche || "",
      businessWhatsapp: businessWhatsapp || "",
      document: document || "",
      agentName: agentName || ""
    };

    const initialTeamOperators = userId
      ? [
          {
            id: userId,
            name: ownerName || `Administrador (${storeName})`,
            email,
            role: "admin",
            status: "active",
            createdAt: new Date().toISOString()
          }
        ]
      : [];

    if (isTrial) {
      const trialStartedAt = new Date().toISOString();
      const trialExpiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
      finalPlanName = TRIAL_PLAN.name;
      planMeta = {
        plan: {
          isTrial: true,
          planId: "crm-trial",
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
          exceptionReason: null
        },
        businessDetails: commonBusinessDetails,
        teamOperators: initialTeamOperators.map(op => ({ ...op, createdAt: trialStartedAt }))
      };
      effectiveLimit = TRIAL_PLAN.quotaLimit;
      await recordTrialRegistration(tenantId, storeName, email || suppliedCustomerId);
    } else {
      const matchedPlan = selectedPlan;

      finalPlanName = matchedPlan.name;
      const customQuota = typeof body.customQuotaOverride === "number" ? body.customQuotaOverride : null;
      const exceptionReason = typeof body.exceptionReason === "string" ? body.exceptionReason : null;
      // Never accept legacy "149,00" fallback as custom price unless explicitly flagged
      const suppliedPrice = typeof body.planPrice === "string" ? body.planPrice.trim() : "";
      const resolvedPrice = (suppliedPrice && suppliedPrice !== "149,00") ? suppliedPrice : matchedPlan.price;

      planMeta = {
        plan: {
          isTrial: false,
          planId: matchedPlan.id,
          name: matchedPlan.name,
          price: resolvedPrice,
          quotaLimit: matchedPlan.quotaLimit,
          maxOperators: matchedPlan.maxOperators,
          maxWhatsappConnections: matchedPlan.maxWhatsappConnections,
          dueDate,
          status: paymentStatus,
          autoBlock,
          customQuotaOverride: customQuota,
          exceptionReason,
          contractedPlan: {
            quotaLimit: matchedPlan.quotaLimit,
            features: matchedPlan.features,
            price: resolvedPrice,
            maxOperators: matchedPlan.maxOperators,
            maxWhatsappConnections: matchedPlan.maxWhatsappConnections,
            version: matchedPlan.version,
            contractedAt: new Date().toISOString()
          }
        },
        businessDetails: commonBusinessDetails,
        teamOperators: initialTeamOperators
      };
      effectiveLimit = customQuota !== null ? customQuota : matchedPlan.quotaLimit;
    }

    const settingsCreated = await fetch(url + "/rest/v1/crm_tenant_settings", {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        tenant_id: tenantId,
        ai_sending_enabled: false,
        business_description: JSON.stringify(planMeta)
      })
    });
    if (!settingsCreated.ok) throw new Error("client_settings_creation_failed");
    await syncTenantUsageLimits(tenantId, effectiveLimit, url, serviceKey);

    // 5. Create default agent in crm_agents
    const finalAgentLabel = agentName || `Assistente ${storeName}`;
    const agentInstructions = niche
      ? `Você é ${finalAgentLabel}, assistente virtual da loja ${storeName} no segmento de ${niche}. Responda em português brasileiro de forma educada, ágil e prestativa. Use as informações de cardápio, produtos e regras da loja.`
      : `Você é ${finalAgentLabel}, assistente virtual da loja ${storeName}. Responda em português brasileiro de forma educada, ágil e prestativa. Use as informações de cardápio, produtos e regras da loja.`;

    const agentCreated = await fetch(url + "/rest/v1/crm_agents", {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        tenant_id: tenantId,
        label: finalAgentLabel,
        instructions: agentInstructions,
        provider_route: "auto",
        enabled: true
      })
    });

    if (!agentCreated.ok) throw new Error("client_agent_creation_failed");

    // 6. Create default evolution channel (Slot #1)
    const slug = storeName.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 24);
    const channelCreated = await fetch(url + "/rest/v1/crm_channels", {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        tenant_id: tenantId,
        provider: "evolution",
        instance_name: `loja_${slug}`,
        status: "disconnected"
      })
    });

    if (!channelCreated.ok) throw new Error("client_channel_creation_failed");

    const activated = await fetch(url + `/rest/v1/crm_tenants?id=eq.${tenantId}`, {
      method: "PATCH", cache: "no-store", signal: AbortSignal.timeout(7000),
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ status: "active" })
    });
    if (!activated.ok) throw new Error("client_activation_failed");
    const activeTenants = await activated.json() as Array<{id:string;status:string}>;
    if (activeTenants.length !== 1 || activeTenants[0].id !== tenantId || activeTenants[0].status !== "active") throw new Error("client_activation_unconfirmed");

    return privateJson({
      created: true,
      tenantId,
      storeName,
      email,
      planName: finalPlanName,
      plan: planMeta.plan,
      dueDate,
      paymentStatus
    }, 201);
  } catch (e) {
    return privateJson({ error: e instanceof Error ? e.message : "client_creation_failed", partial: Boolean(createdTenantId), tenantId: createdTenantId, userId: createdUserId, recoveryRequired: Boolean(createdTenantId) }, 503);
  }
}

// PATCH: Block/Unblock (with public reason + internal note), Mark Paid (idempotent), Update Plan (with downgrade handling), Approve/Reject Upgrade, Reset Password
export async function PATCH(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin, request.url)) return privateJson({ error: "origin_forbidden" }, 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return privateJson({ error: "json_required" }, 415);

  try {
    const auth = await verifyMasterRequest(request);
    if (!auth.authorized) {
      return privateJson({ error: "unauthorized" }, 401);
    }

    const { url, serviceKey } = getAdminConfig();
    if (!serviceKey) return privateJson({ error: "backend_not_configured" }, 503);

    const body = await request.json();
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
    const action = typeof body.action === "string" ? body.action : "";

    if (!TENANT_UUID.test(tenantId)) return privateJson({ error: "invalid_tenant_id" }, 400);

    // Helper to load current business_description JSON
    const loadSettingsObj = async (): Promise<StoredTenantConfig> => {
      const rGet = await fetch(url + `/rest/v1/crm_tenant_settings?tenant_id=eq.${tenantId}`, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        cache: "no-store"
      });
      if (!rGet.ok) throw new Error("tenant_settings_lookup_failed");
      const current = (await rGet.json()) as Array<{ business_description: string }>;
      let dataObj: StoredTenantConfig = { plan: {} };
      try {
        if (current[0]?.business_description?.startsWith("{")) {
          dataObj = JSON.parse(current[0].business_description);
        }
      } catch {}
      return dataObj;
    };

    const saveSettingsObj = async (dataObj: StoredTenantConfig, extraFields: Record<string, unknown> = {}, fields: string[] = ["plan"]) => {
      if (fields.includes("plan")) await replaceTenantPlan(tenantId, dataObj.plan!, url, serviceKey);
      const patch = Object.fromEntries(fields.filter(k => k !== "plan").map(k => [k, dataObj[k]]));
      if (Object.keys(patch).length) await patchCrmConfig(tenantId, patch);
      if (Object.keys(extraFields).length) {
        const r = await fetch(url + "/rest/v1/crm_tenant_settings?tenant_id=eq." + tenantId, {
          method: "PATCH", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" }, body: JSON.stringify(extraFields)
        });
        if (!r.ok) throw new Error("tenant_flags_write_failed");
      }
      await invalidateEffectivePlanCache(tenantId);
    };

    // 1. Action: Toggle Block / Unblock status with Public Reason & Internal Note
    if (action === "toggle_block") {
      const suspend = body.suspend === true;
      const publicReason = typeof body.publicReason === "string" && body.publicReason.trim()
        ? body.publicReason.trim()
        : (suspend ? "Conta suspensa administrativamente. Entre em contato com o suporte financeiro da NovaesWeb." : "");
      const internalNote = typeof body.internalNote === "string" ? body.internalNote.trim() : "";

      const dataObj = await loadSettingsObj();
      dataObj.suspension = {
        isSuspended: suspend,
        publicReason: suspend ? publicReason : "",
        internalNote,
        updatedAt: new Date().toISOString(),
        actor: auth.actor || "master_admin"
      };
      if (dataObj.plan && typeof dataObj.plan === "object") {
        dataObj.plan.publicSuspensionReason = suspend ? publicReason : "";
        dataObj.plan.internalSuspensionNote = internalNote;
      }

      await saveSettingsObj(
        dataObj,
        suspend ? { ai_sending_enabled: false } : {},
        dataObj.plan && typeof dataObj.plan === "object" ? ["suspension", "plan"] : ["suspension"]
      );

      const newStatus = suspend ? "suspended" : "active";
      await fetch(url + `/rest/v1/crm_tenants?id=eq.${tenantId}`, {
        method: "PATCH",
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
      });

      await recordPlanAudit({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        actor: auth.actor || "master_admin",
        planId: dataObj?.plan?.planId || "crm-start",
        planName: dataObj?.plan?.name || "CRM Start",
        action: "suspension_updated",
        vigencia: "immediate",
        affectedTenantsCount: 1,
        affectedTenants: [tenantId],
        timestamp: new Date().toISOString()
      });

      return privateJson({
        updated: true,
        newStatus,
        suspension: dataObj.suspension
      });
    }

    // 2. Action: Mark Paid or Pending (with idempotency and subscription + invoice consistency)
    if (action === "set_payment_status") {
      const newPaymentStatus = body.paymentStatus === "paid" ? "paid" : "pending";
      const dataObj = await loadSettingsObj();
      const planObj = (dataObj.plan as StoredTenantPlan) ?? {};
      const dueDate = typeof planObj.dueDate === "string" && planObj.dueDate
        ? planObj.dueDate
        : new Date().toISOString().slice(0, 10);
      const billingCycleKey = `${tenantId}:${dueDate}:${planObj.planId || "plan"}`;

      const paymentHistory: Array<Record<string, unknown>> = Array.isArray(dataObj.paymentHistory)
        ? dataObj.paymentHistory
        : [];

      let duplicatePrevented = false;
      if (newPaymentStatus === "paid") {
        const alreadyPaidForCycle = (planObj.billingCycle === "annual" && planObj.status === "paid" && typeof planObj.paidThrough === "string" && planObj.paidThrough > new Date().toISOString().slice(0,10)) || paymentHistory.some(
          p => p.billingCycleKey === billingCycleKey && p.status === "paid"
        );
        if (alreadyPaidForCycle && planObj.status === "paid") {
          duplicatePrevented = true;
        } else if (!alreadyPaidForCycle) {
          paymentHistory.unshift({
            id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            billingCycleKey,
            planId: planObj.planId || "crm-start",
            planName: planObj.name || "CRM Start",
            amount: planObj.billingCycle === "annual" && typeof planObj.billingAmountCents === "number" ? (planObj.billingAmountCents / 100).toFixed(2).replace(".", ",") : planObj.price || "59,90",
            billingCycle: planObj.billingCycle || "monthly",
            dueDate,
            paidAt: new Date().toISOString(),
            status: "paid",
            actor: auth.actor || "master_admin"
          });
        }
        planObj.lastPaidAt = new Date().toISOString();
        planObj.isOverdue = false;
        // A repeated confirmation must not extend an already-paid annual period.
        Object.assign(planObj, paidPeriodUpdate(planObj.billingCycle, dueDate, alreadyPaidForCycle));
      }

      planObj.status = newPaymentStatus;
      dataObj.plan = planObj;
      dataObj.paymentHistory = paymentHistory.slice(0, 50);

      await saveSettingsObj(dataObj, {}, ["plan", "paymentHistory"]);

      if (newPaymentStatus === "paid") {
        if (!duplicatePrevented) {
          await recordPlanAudit({
            id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            actor: auth.actor || "master_admin",
            planId: String(planObj.planId || "crm-start"),
            planName: String(planObj.name || "CRM Start"),
            action: "payment_marked_paid",
            vigencia: "immediate",
            affectedTenantsCount: 1,
            affectedTenants: [tenantId],
            timestamp: new Date().toISOString()
          });
        }
      }

      return privateJson({
        updated: true,
        paymentStatus: newPaymentStatus,
        duplicatePrevented,
        paymentHistory: dataObj.paymentHistory,
        active: newPaymentStatus === "paid" && !dataObj.suspension?.isSuspended
      });
    }

    // 3. Action: Reset Password
    if (action === "reset_password") {
      const userId = typeof body.userId === "string" ? body.userId : "";
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      if (!TENANT_UUID.test(userId.trim()) || newPassword.length < 6) return privateJson({ error: "invalid_password_data" }, 400);

      const rPwd = await fetch(url + `/auth/v1/admin/users/${userId}`, {
        method: "PUT",
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword })
      });
      if (!rPwd.ok) return privateJson({ error: "password_update_failed" }, 503);
      return privateJson({ updated: true, passwordReset: true });
    }

    // 4. Action: Update Plan details (synchronizing contractedPlan + WhatsApp slot limits on upgrade/downgrade)
    if (action === "update_plan") {
      const dataObj = await loadSettingsObj();
      const planObj = (dataObj.plan as StoredTenantPlan) ?? {};
      const masterPlans = await getMasterPlans();

      const requestedId = typeof body.planId === "string" ? body.planId : "";
      const requestedName = typeof body.planName === "string" ? body.planName : String(planObj.name || "CRM Start");

      const matchedPlan = selectPublishedPlan(masterPlans, requestedId, requestedName);
      if (!matchedPlan) return privateJson({ error: "plan_not_found" }, 400);
      if (matchedPlan.id === "crm-trial") return privateJson({ error: "trial_requires_new_account", message: "O teste grátis deve ser escolhido no cadastro inicial, uma única vez por empresa." }, 400);

      const resolvedPrice = (typeof body.planPrice === "string" && body.planPrice.trim() && body.planPrice !== "149,00")
        ? body.planPrice.trim()
        : matchedPlan.price;

      planObj.planId = matchedPlan.id;
      planObj.name = matchedPlan.name;
      planObj.price = resolvedPrice;
      planObj.quotaLimit = matchedPlan.quotaLimit;
      planObj.maxOperators = matchedPlan.maxOperators;
      planObj.maxWhatsappConnections = matchedPlan.maxWhatsappConnections;
      planObj.isTrial = false;
      if (planObj.status === "trial") planObj.status = "paid";
      if (body.dueDate) planObj.dueDate = body.dueDate;
      if (body.autoBlock !== undefined) planObj.autoBlock = body.autoBlock;

      // Update frozen contracted snapshot so getEffectiveTenantPlan reflects the new plan immediately
      planObj.contractedPlan = {
        quotaLimit: matchedPlan.quotaLimit,
        features: matchedPlan.features,
        price: resolvedPrice,
        maxOperators: matchedPlan.maxOperators,
        maxWhatsappConnections: matchedPlan.maxWhatsappConnections,
        version: matchedPlan.version,
        contractedAt: new Date().toISOString()
      };
      delete planObj.pendingPlanUpdate;
      delete planObj.customFeaturesOverride;
      delete planObj.customQuotaOverride;
      delete planObj.exceptionReason;
      dataObj.plan = planObj;

      await saveSettingsObj(dataObj);
      await syncTenantUsageLimits(tenantId, Number(dataObj.plan?.customQuotaOverride ?? matchedPlan.quotaLimit), url, serviceKey);
      await enforceTenantOperatorLimit(tenantId, matchedPlan.maxOperators, url, serviceKey);

      // Enforce WhatsApp slot limits (suspending excess channels on downgrade or restoring on upgrade)
      const channelSync = await syncWhatsappChannelsForPlanLimit(
        tenantId,
        matchedPlan.maxWhatsappConnections,
        url,
        serviceKey
      );

      await recordPlanAudit({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        actor: auth.actor || "master_admin",
        planId: matchedPlan.id,
        planName: matchedPlan.name,
        action: "update",
        vigencia: "immediate",
        newValues: {
          price: resolvedPrice,
          quotaLimit: matchedPlan.quotaLimit,
          maxOperators: matchedPlan.maxOperators,
          maxWhatsappConnections: matchedPlan.maxWhatsappConnections,
          features: matchedPlan.features
        },
        affectedTenantsCount: 1,
        affectedTenants: [tenantId],
        timestamp: new Date().toISOString()
      });

      return privateJson({
        updated: true,
        plan: planObj,
        channelSync
      });
    }

    // 5. Action: Approve or Reject Upgrade Request from Client
    if (action === "resolve_upgrade_request") {
      const requestId = typeof body.requestId === "string" ? body.requestId : "";
      if (!requestId || !["approved", "rejected"].includes(body.decision)) return privateJson({error:"invalid_upgrade_decision"},400);
      const decision = body.decision as "approved" | "rejected";
      const dataObj = await loadSettingsObj();
      const requests = Array.isArray(dataObj.upgradeRequests) ? dataObj.upgradeRequests : [];
      const target = requests.find((r: Record<string,unknown>) => r.id === requestId);
      if (!target || target.status !== "pending") return privateJson({error:"upgrade_request_not_pending"},409);
      const catalog = await getMasterPlans();
      const plan = catalog.find(p => p.id === target.targetPlanId && p.status === "active");
      if (decision === "approved" && (!plan || plan.id === "crm-trial")) return privateJson({error:"upgrade_plan_unavailable"},409);
      const planObj: StoredTenantPlan = plan ? { ...(dataObj.plan || {}), planId:plan.id,name:plan.name,price:plan.price,
        quotaLimit:plan.quotaLimit,maxOperators:plan.maxOperators,maxWhatsappConnections:plan.maxWhatsappConnections,
        isTrial:false,status:"paid",contractedPlan:{quotaLimit:plan.quotaLimit,features:plan.features,price:plan.price,
        maxOperators:plan.maxOperators,maxWhatsappConnections:plan.maxWhatsappConnections,version:plan.version,contractedAt:new Date().toISOString()} } : { ...(dataObj.plan || {}) };
      delete planObj.pendingPlanUpdate;
      delete planObj.customFeaturesOverride;
      delete planObj.customQuotaOverride;
      delete planObj.exceptionReason;
      const resolved = await fetch(url + "/rest/v1/rpc/crm_resolve_upgrade", {
        method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"},
        body:JSON.stringify({p_tenant:tenantId,p_request:requestId,p_decision:decision,p_plan:planObj,p_actor:auth.actor,p_admin_note:typeof body.adminNote==="string"?body.adminNote:""})
      });
      if(!resolved.ok)return privateJson({error:"upgrade_resolution_failed"},resolved.status===409?409:503);
      const saved = await resolved.json();
      if(decision === "approved" && plan) {
        await syncTenantUsageLimits(tenantId,Number(planObj.customQuotaOverride ?? plan.quotaLimit),url,serviceKey);
        await syncWhatsappChannelsForPlanLimit(tenantId,plan.maxWhatsappConnections,url,serviceKey);
        await enforceTenantOperatorLimit(tenantId,plan.maxOperators,url,serviceKey);
      }
      await invalidateEffectivePlanCache(tenantId);
      return privateJson({updated:true,decision,plan:saved.plan,upgradeRequests:saved.upgradeRequests});
    }

    // 6. Action: Convert Trial to Paid Commercial Plan
    if (action === "convert_trial") {
      const targetPlanId = typeof body.planId === "string" ? body.planId : "crm-essential";
      const targetDueDate = typeof body.dueDate === "string" ? body.dueDate : undefined;
      const result = await convertTrialToPaidPlan(tenantId, targetPlanId, auth.actor || "master_admin", targetDueDate);
      if (!result.success) {
        return privateJson({ error: "conversion_failed", message: result.error || "Falha ao converter teste para plano pago" }, 500);
      }
      await syncWhatsappChannelsForPlanLimit(tenantId, result.plan.maxWhatsappConnections, url, serviceKey);
      return privateJson({ updated: true, converted: true, plan: result.plan });
    }

    // 7. Action: Extend Due Date / Conceder Prazo Adicional (com auditoria)
    if (action === "extend_due_date") {
      const newDueDate = typeof body.newDueDate === "string" ? body.newDueDate.trim() : "";
      const reason = typeof body.reason === "string" ? body.reason.trim() : "Prazo concedido administrativamente";
      const graceDays = typeof body.graceDays === "number" ? Math.max(0, Math.min(60, body.graceDays)) : undefined;

      if (!newDueDate && graceDays === undefined) {
        return privateJson({ error: "invalid_extension_data", message: "Informe a nova data de vencimento ou dias de carência." }, 400);
      }

      const dataObj = await loadSettingsObj();
      const planObj = (dataObj.plan as StoredTenantPlan) ?? {};
      const previousDueDate = planObj.dueDate;

      if (newDueDate) {
        planObj.dueDate = newDueDate;
        planObj.isOverdue = false;
      }
      if (graceDays !== undefined) {
        (planObj as Record<string, unknown>).graceDays = graceDays;
      }

      // Adiciona ao histórico de extensões no próprio tenant
      const extensionHistory = Array.isArray((dataObj as Record<string, unknown>).extensionHistory)
        ? ((dataObj as Record<string, unknown>).extensionHistory as Array<Record<string, unknown>>)
        : [];

      extensionHistory.unshift({
        id: `ext_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        previousDueDate,
        newDueDate: planObj.dueDate,
        graceDays,
        reason,
        authorizedBy: auth.actor || "master_admin",
        createdAt: new Date().toISOString()
      });

      (dataObj as Record<string, unknown>).extensionHistory = extensionHistory.slice(0, 30);
      dataObj.plan = planObj;

      await saveSettingsObj(dataObj, {}, ["plan", "extensionHistory"]);

      await recordPlanAudit({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        actor: auth.actor || "master_admin",
        planId: String(planObj.planId || "crm-start"),
        planName: String(planObj.name || "CRM Start"),
        action: "extension_granted",
        vigencia: "immediate",
        newValues: {
          previousDueDate,
          newDueDate: planObj.dueDate,
          graceDays,
          reason
        },
        affectedTenantsCount: 1,
        affectedTenants: [tenantId],
        timestamp: new Date().toISOString()
      });

      return privateJson({
        updated: true,
        dueDate: planObj.dueDate,
        graceDays: (planObj as Record<string, unknown>).graceDays,
        extensionHistory: (dataObj as Record<string, unknown>).extensionHistory
      });
    }

    // 8. Action: Apply Discount / Conceder Desconto na Mensalidade
    if (action === "apply_discount") {
      const discountPrice = typeof body.discountPrice === "string" ? body.discountPrice.trim() : "";
      const reason = typeof body.reason === "string" ? body.reason.trim() : "Desconto autorizado pelo Master";

      if (!discountPrice) {
        return privateJson({ error: "invalid_discount_data", message: "Informe o novo valor da mensalidade." }, 400);
      }

      const dataObj = await loadSettingsObj();
      const planObj = (dataObj.plan as StoredTenantPlan) ?? {};
      const originalPrice = planObj.contractedPlan?.price || planObj.price;

      planObj.price = discountPrice;
      if (planObj.contractedPlan) {
        planObj.contractedPlan.price = discountPrice;
      }
      (planObj as Record<string, unknown>).discountReason = reason;
      (planObj as Record<string, unknown>).discountAppliedAt = new Date().toISOString();

      dataObj.plan = planObj;
      await saveSettingsObj(dataObj);

      await recordPlanAudit({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        actor: auth.actor || "master_admin",
        planId: String(planObj.planId || "crm-start"),
        planName: String(planObj.name || "CRM Start"),
        action: "discount_applied",
        vigencia: "immediate",
        newValues: {
          originalPrice,
          discountPrice,
          reason
        },
        affectedTenantsCount: 1,
        affectedTenants: [tenantId],
        timestamp: new Date().toISOString()
      });

      return privateJson({
        updated: true,
        price: discountPrice,
        discountReason: reason
      });
    }

    return privateJson({ error: "invalid_action" }, 400);
  } catch (e) {
    return privateJson({ error: e instanceof Error ? e.message : "patch_failed" }, 503);
  }
}

// DELETE: Delete store / client and its WhatsApp instances with complete cleanup
export async function DELETE(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin, request.url)) return privateJson({ error: "origin_forbidden" }, 403);
  const auth = await verifyMasterRequest(request);
  if (!auth.authorized) return privateJson({ error: "unauthorized" }, 401);

  try {
    const { url, serviceKey } = getAdminConfig();
    if (!serviceKey) return privateJson({ error: "backend_not_configured" }, 503);

    const tenantId = request.nextUrl.searchParams.get("tenantId") || "";
    if (!tenantId || !TENANT_UUID.test(tenantId)) return privateJson({ error: "missing_tenant_id" }, 400);
    const alsoDeleteLogin = request.nextUrl.searchParams.get("deleteLogin") === "true";
    const svcHeaders = { apikey: serviceKey, Authorization: "Bearer " + serviceKey };

    // Protect the master's own tenant from accidental deletion
    const rT = await fetch(url + `/rest/v1/crm_tenants?id=eq.${tenantId}&select=id,name`, { headers: svcHeaders, cache: "no-store" });
    const tRows = rT.ok ? ((await rT.json()) as Array<{ id: string; name: string }>) : [];
    if (!tRows.length) return privateJson({ error: "tenant_not_found" }, 404);
    const tenantName = tRows[0].name.trim();
    const isMasterOwn = process.env.CRM_MASTER_OWN_TENANT_ID
      ? tenantId === process.env.CRM_MASTER_OWN_TENANT_ID.trim()
      : tenantName.toLowerCase() === "novaesweb";
    if (isMasterOwn) return privateJson({ error: "master_tenant_protected", message: "A loja principal da NovaesWeb não pode ser apagada." }, 403);

    // Remember members so their logins can be removed afterwards (optional)
    const rM = await fetch(url + `/rest/v1/crm_tenant_memberships?tenant_id=eq.${tenantId}&select=user_id`, { headers: svcHeaders, cache: "no-store" });
    const memberIds = rM.ok ? ((await rM.json()) as Array<{ user_id: string }>).map(m => m.user_id) : [];

    // 1. Collect all channel instances for this tenant, plus slug-based instance name
    const storeSlug = tenantName.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 24);
    const potentialSlugs = new Set<string>([`loja_${storeSlug}`]);
    const instancesToDelete = new Set<string>();

    try {
      const rCh = await fetch(url + `/rest/v1/crm_channels?tenant_id=eq.${tenantId}&select=instance_name`, {
        headers: svcHeaders,
        cache: "no-store"
      });
      if (rCh.ok) {
        const channels = (await rCh.json()) as Array<{ instance_name: string }>;
        for (const ch of channels) {
          if (ch.instance_name) instancesToDelete.add(ch.instance_name);
        }
      }
    } catch {}

    for (const s of potentialSlugs) {
      instancesToDelete.add(s);
    }

    // 2. Disconnect and delete from Evolution API
    let evoUrl = (process.env.EVOLUTION_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
    evoUrl = normalizeLocalServiceUrl(evoUrl, "http://127.0.0.1:8080");
    const evoKey = process.env.EVOLUTION_API_KEY ?? "";
    if (evoKey) {
      for (const instName of Array.from(instancesToDelete)) {
        try {
          await fetch(`${evoUrl}/instance/logout/${encodeURIComponent(instName)}`, {
            method: "DELETE",
            headers: { apikey: evoKey }
          });
        } catch {}
        try {
          await fetch(`${evoUrl}/instance/delete/${encodeURIComponent(instName)}`, {
            method: "DELETE",
            headers: { apikey: evoKey }
          });
        } catch {}
      }
    }

    // 3. Clear Redis keys for each instance and tenant
    try {
      const redis = getRedis();
      for (const instName of Array.from(instancesToDelete)) {
        await redis.del(`crm:wa:state:${instName}`).catch(() => {});
      }
      for (let slot = 1; slot <= 5; slot++) {
        await redis.del(`crm:wa:connecting_lock:${tenantId}:${slot}`).catch(() => {});
      }
    } catch {}

    // 4. Reverse dependency deletion in Supabase:
    // a. Outbox & Messages
    await fetch(url + `/rest/v1/crm_outbox?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_messages?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    // b. Conversations, Handoffs & Notes
    await fetch(url + `/rest/v1/crm_handoffs?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_internal_notes?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_conversations?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    // c. Contacts, Tags & Consents
    await fetch(url + `/rest/v1/crm_contact_tags?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_contact_consents?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_contacts?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    // d. Governance, attendance & AI quotas
    await fetch(url + `/rest/v1/crm_attendance_windows?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_attendance_usage?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_ai_message_reservations?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_upgrade_requests?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_ai_usage_events?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_usage_limits?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    // e. Modules: Knowledge, Tags, Automations, Campaigns, Audits
    await fetch(url + `/rest/v1/crm_knowledge_articles?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_tags?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_automations?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_campaigns?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_audit_events?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    // f. Channels & Agents (now channels won't fail because conversations are deleted!)
    await fetch(url + `/rest/v1/crm_channels?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    // Also delete any channel by instance name that was associated with this store's slug
    for (const slugName of Array.from(potentialSlugs)) {
      await fetch(url + `/rest/v1/crm_channels?instance_name=eq.${encodeURIComponent(slugName)}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    }
    await fetch(url + `/rest/v1/crm_agents?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    // g. Settings & Memberships
    await fetch(url + `/rest/v1/crm_tenant_settings?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    await fetch(url + `/rest/v1/crm_tenant_memberships?tenant_id=eq.${tenantId}`, { method: "DELETE", headers: svcHeaders }).catch(() => {});
    // h. Delete Tenant row
    const rDelTenant = await fetch(url + `/rest/v1/crm_tenants?id=eq.${tenantId}`, {
      method: "DELETE",
      headers: svcHeaders
    });
    if (!rDelTenant.ok) {
      return privateJson({ error: "tenant_delete_failed", message: "Não foi possível apagar a loja no banco de dados." }, 500);
    }
    await invalidateEffectivePlanCache(tenantId);

    // 5. Optionally delete owner logins if they are no longer linked to any store
    const deletedUsers: string[] = [];
    if (alsoDeleteLogin) {
      for (const uid of Array.from(new Set(memberIds))) {
        if (!TENANT_UUID.test(uid)) continue;
        const rLeft = await fetch(url + `/rest/v1/crm_tenant_memberships?user_id=eq.${uid}&select=tenant_id&limit=1`, { headers: svcHeaders, cache: "no-store" });
        const left = rLeft.ok ? ((await rLeft.json()) as unknown[]) : [{}];
        if (left.length) continue; // still linked to another store
        const rDelUser = await fetch(url + `/auth/v1/admin/users/${uid}`, { method: "DELETE", headers: svcHeaders });
        if (rDelUser.ok) deletedUsers.push(uid);
      }
    }

    return privateJson({ deleted: true, tenantId, deletedUsers });
  } catch (e) {
    return privateJson({ error: e instanceof Error ? e.message : "delete_failed" }, 503);
  }
}
