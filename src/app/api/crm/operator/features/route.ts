import type { StoredTenantConfig } from "@/lib/crm/settings-types";
import { NextRequest } from "next/server";
import { authorizeCrmTenant, ownsCrmResource, crmFeatureAllowed, patchCrmConfig } from "@/lib/crm/tenant-access";
import Redis from "ioredis";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { ensureRedisReady, getEffectiveTenantPlan, requireTenantFeature, getMasterPlans, getMasterPixConfig, getRedis, RECHARGE_PACKAGES, DEFAULT_QUICK_REPLIES, type MessageRechargeItem } from "@/lib/crm/plans";
import { getBrazilMonthKey } from "@/lib/agent/processor";
import { normalizeDepartmentInput } from "@/lib/crm/department-routing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getServiceConfig() {
  const url = (process.env.CRM_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)?.trim().replace(/\/$/, "") ?? "";
  const serviceKey = (process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)?.trim() ?? "";
  const redisUrl = process.env.CRM_REDIS_URL || "redis://127.0.0.1:6379";
  return { url, serviceKey, redisUrl };
}

async function authorizeTenant(request: NextRequest, tenantId: string) {
  const access = await authorizeCrmTenant(request, tenantId);
  return { authorized: Boolean(access), operatorId: access?.operatorId ?? undefined, operatorEmail: access?.operatorEmail, access };
}

const VALID_OPERATOR_AREAS = new Set([
  "atendimentos",
  "contatos",
  "simulador",
  "whatsapp",
  "conhecimento",
  "artigos",
  "horarios",
  "relatorios",
  "plano",
  "equipe",
  "seguranca",
]);

function normalizeOperatorTabs(raw: unknown, role: string): string[] | null {
  if (role === "owner") return null;
  if (!Array.isArray(raw)) {
    return role === "admin" ? null : ["atendimentos"];
  }
  const cleaned = raw.filter((item): item is string => typeof item === "string" && VALID_OPERATOR_AREAS.has(item));
  if (cleaned.includes("conhecimento") && !cleaned.includes("artigos")) {
    cleaned.push("artigos");
  }
  return Array.from(new Set(cleaned));
}

function getAccessAllowedTabs(
  access: { isMaster?: boolean; memberships?: Array<{ tenant_id: string; role: string; allowed_tabs?: string[] | null }> } | null,
  tenantId: string,
): string[] | null {
  if (!access || access.isMaster || !Array.isArray(access.memberships)) return null;
  const m = access.memberships.find((row) => row.tenant_id === tenantId);
  if (!m) return [];
  return normalizeOperatorTabs(m.allowed_tabs, m.role);
}

function isFeatureAreaAllowed(
  access: { isMaster?: boolean; memberships?: Array<{ tenant_id: string; role: string; allowed_tabs?: string[] | null }> } | null,
  tenantId: string,
  required: string[],
): boolean {
  const allowed = getAccessAllowedTabs(access, tenantId);
  if (allowed === null) return true;
  return required.some((area) => allowed.includes(area));
}

async function loadTenantSettingsJson(url: string, serviceKey: string, tenantId: string): Promise<StoredTenantConfig> {
  const rGet = await fetch(url + `/rest/v1/crm_tenant_settings?tenant_id=eq.${tenantId}&select=business_description&limit=1`, {
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
    cache: "no-store"
  });
  if (!rGet.ok) throw new Error("settings_unavailable");
  const rows = (await rGet.json()) as Array<{ business_description: string }>;
  if (rows[0]?.business_description?.startsWith("{")) {
    try {
      return JSON.parse(rows[0].business_description);
    } catch {}
  }
  throw new Error("settings_unavailable");
}

async function saveTenantSettingsJson(_url: string, _serviceKey: string, tenantId: string, dataObj: StoredTenantConfig, key: string): Promise<void> {
  await patchCrmConfig(tenantId, { [key]: dataObj[key] });
}

// GET: Retrieve Quick Replies, Team Operators, Priorities, Satisfaction Surveys, Upgrade Requests, and Tiered Reports (Start / Business / Premium)
export async function GET(request: NextRequest) {
  const tenantId = request.nextUrl.searchParams.get("tenant") ?? "";
  if (!UUID.test(tenantId)) return privateJson({ error: "invalid_tenant" }, 400);

  try {
    const auth = await authorizeTenant(request, tenantId);
    if (!auth.authorized) return privateJson({ error: "unauthorized" }, 401);

    const { url, serviceKey, redisUrl } = getServiceConfig();
    if (!url || !serviceKey) return privateJson({ error: "backend_not_configured" }, 503);

    const effectivePlan = await getEffectiveTenantPlan(tenantId);
    const dataObj = await loadTenantSettingsJson(url, serviceKey, tenantId);

    if (effectivePlan.isSuspended) return privateJson({ error: "ACCOUNT_SUSPENDED", state: "suspended" }, 403);
    // Optional filters for reports (Premium advanced filters)
    const periodFilter = request.nextUrl.searchParams.get("period") || "30d"; // "7d" | "30d" | "all"
    const channelFilter = request.nextUrl.searchParams.get("channel") || "all";
    const tagFilter = request.nextUrl.searchParams.get("tag") || "all";
    const priorityFilter = request.nextUrl.searchParams.get("priority") || "all";
    const operatorFilter = request.nextUrl.searchParams.get("operator") || "all";

    const hasAdvancedFilters = periodFilter !== "30d" || [channelFilter, tagFilter, priorityFilter, operatorFilter].some(f => f !== "all");
    if (hasAdvancedFilters) {
      const guard = await requireTenantFeature(tenantId, "advanced_commercial_filters");
      if (!guard.allowed) return privateJson({ error: guard.errorCode, state: guard.state, message: guard.message }, guard.statusHttp);
    }
    const basicGuard = await requireTenantFeature(tenantId, "basic_indicators");
    if (!basicGuard.allowed) return privateJson({ error: basicGuard.errorCode, state: basicGuard.state, message: basicGuard.message }, basicGuard.statusHttp);
    const [rConvs, rContacts, rChannels, rMemberships, rHandoffs] = await Promise.all([
      fetch(url + `/rest/v1/crm_conversations?tenant_id=eq.${tenantId}&select=id,contact_id,channel_id,assigned_to,mode,status,last_message_at,created_at&order=last_message_at.desc&limit=1500`, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, Prefer: "count=exact" },
        cache: "no-store"
      }),
      fetch(url + `/rest/v1/crm_contacts?tenant_id=eq.${tenantId}&select=id,phone,display_name`, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        cache: "no-store"
      }),
      fetch(url + `/rest/v1/crm_channels?tenant_id=eq.${tenantId}&select=id,instance_name,status`, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        cache: "no-store"
      }),
      fetch(url + `/rest/v1/crm_tenant_memberships?is_active=eq.true&tenant_id=eq.${tenantId}&select=user_id,role,allowed_tabs,created_at`, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        cache: "no-store"
      }),
      fetch(url + `/rest/v1/crm_handoffs?tenant_id=eq.${tenantId}&select=id,conversation_id,status,reason,created_at&limit=200`, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        cache: "no-store"
      })
    ]);

    const rawConvs = rConvs.ok ? ((await rConvs.json()) as Array<{ id: string; contact_id: string; channel_id: string; assigned_to?: string; mode: string; status: string; last_message_at?: string }>) : [];
    const exactDbConvsCount = Number(rConvs.headers.get("content-range")?.split("/")?.[1] || 0);
    const contacts = rContacts.ok ? ((await rContacts.json()) as Array<Record<string, unknown>>) : [];
    const channels = rChannels.ok ? ((await rChannels.json()) as Array<{ id: string; instance_name: string; status: string }>) : [];
    const memberships = rMemberships.ok ? ((await rMemberships.json()) as Array<{ user_id: string; role: string; allowed_tabs?: string[] | null; created_at?: string }>) : [];
    const handoffs = rHandoffs.ok ? ((await rHandoffs.json()) as Array<Record<string, unknown>>) : [];

    const conversationTags: Record<string, string> = dataObj.conversationTags || {};
    const rawPriorities = dataObj.conversationPriorities || {};
    const conversationPriorities: Record<string, "low" | "normal" | "high" | "urgent"> = {};
    for (const [k, v] of Object.entries(rawPriorities)) {
      const p = typeof v === "string" ? v : v?.priority;
      if (p === "low" || p === "normal" || p === "high" || p === "urgent") {
        conversationPriorities[k] = p;
      }
    }
    const satisfactionSurveys: Array<Record<string, unknown>> = Array.isArray(dataObj.satisfactionSurveys) ? dataObj.satisfactionSurveys : [];
    const quickReplies = Array.isArray(dataObj.quickReplies) && dataObj.quickReplies.length > 0 ? dataObj.quickReplies : DEFAULT_QUICK_REPLIES;
    const upgradeRequests = Array.isArray(dataObj.upgradeRequests) ? dataObj.upgradeRequests : [];

    const operatorMetadata: Array<Record<string, unknown>> = Array.isArray(dataObj.teamOperators) ? dataObj.teamOperators : [];
    const teamOperators: Array<Record<string, unknown>> = memberships.map((m, idx: number) => {
      const meta = operatorMetadata.find(o => o.id === m.user_id) || {};
      const allowedTabs = Array.isArray(m.allowed_tabs)
        ? normalizeOperatorTabs(m.allowed_tabs, m.role)
        : normalizeOperatorTabs(meta.allowedTabs, m.role);
      const dep = normalizeDepartmentInput(meta.department, meta.departmentLabel);
      return {
        id: m.user_id,
        name: idx === 0 ? "Operador Principal" : "Operador #" + (idx + 1),
        email: "—",
        ...meta,
        department: dep.department,
        departmentLabel: dep.departmentLabel,
        role: m.role,
        allowedTabs,
        status: "active",
        createdAt: m.created_at,
      };
    });

    // Apply report filters
    const nowMs = Date.now();
    const cutoffMs = periodFilter === "7d"
      ? nowMs - 7 * 86400000
      : periodFilter === "30d"
        ? nowMs - 30 * 86400000
        : 0;

    const filteredConvs = rawConvs.filter(c => {
      if (cutoffMs > 0 && c.last_message_at && new Date(c.last_message_at).getTime() < cutoffMs) {
        return false;
      }
      if (channelFilter !== "all" && c.channel_id !== channelFilter) {
        return false;
      }
      const cTag = conversationTags[c.id] || conversationTags[c.contact_id] || "";
      if (tagFilter !== "all" && cTag !== tagFilter) {
        return false;
      }
      const cPrio = conversationPriorities[c.id] || "normal";
      if (priorityFilter !== "all" && cPrio !== priorityFilter) {
        return false;
      }
      if (operatorFilter !== "all" && c.assigned_to !== operatorFilter) {
        return false;
      }
      return true;
    });

    // 1. BASIC INDICATORS (CRM Start+)
    const monthKey = getBrazilMonthKey();
    let quotaUsed = effectivePlan.quotaUsed || 0;
    try {
      const redis = new Redis(redisUrl, { lazyConnect: true, connectTimeout: 1200, maxRetriesPerRequest: 1 });
      await redis.connect();
      const qKey = effectivePlan.isTrial ? `crm:quota:trial:${tenantId}` : `crm:quota:${tenantId}:${monthKey}`;
      const rawQ = await redis.get(qKey);
      redis.disconnect();
      if (rawQ) quotaUsed = Math.max(quotaUsed, parseInt(rawQ, 10) || 0);
    } catch {}

    const aiConversations = filteredConvs.filter(c => c.mode === "ai").length;
    const humanConversations = filteredConvs.filter(c => c.mode !== "ai").length;
    const activeConversations = filteredConvs.filter(c => c.status === "open" || c.status === "pending").length;

    const basicIndicators = {
      quotaUsed,
      quotaLimit: effectivePlan.quotaLimit,
      quotaPercent: Math.min(100, Math.round((quotaUsed / Math.max(1, effectivePlan.quotaLimit)) * 100)),
      totalConversations: filteredConvs.length,
      activeConversations,
      aiConversations,
      humanConversations,
      totalContacts: contacts.length
    };

    // 2. COMMERCIAL INDICATORS (CRM Business+)
    const allowCommercial = crmFeatureAllowed(effectivePlan, "commercial_indicators");
    const tagBreakdown: Record<string, number> = {
      "Interessado": 0,
      "Orçamento enviado": 0,
      "Venda confirmada": 0,
      "Cliente perdido": 0,
      "Sem etiqueta": 0
    };
    const priorityBreakdown: Record<string, number> = {
      urgent: 0,
      high: 0,
      normal: 0,
      low: 0
    };

    for (const c of filteredConvs) {
      const tName = conversationTags[c.id] || conversationTags[c.contact_id] || "Sem etiqueta";
      tagBreakdown[tName] = (tagBreakdown[tName] || 0) + 1;

      const prio = conversationPriorities[c.id] || (c.status === "pending" && c.mode === "human" ? "high" : "normal");
      priorityBreakdown[prio] = (priorityBreakdown[prio] || 0) + 1;
    }

    const totalSurveys = satisfactionSurveys.length;
    const avgSatisfaction = totalSurveys > 0
      ? Number((satisfactionSurveys.reduce((acc, s) => acc + Number(s.rating || 0), 0) / totalSurveys).toFixed(2))
      : 0;
    const handoffRate = filteredConvs.length > 0
      ? Math.round((Math.max(humanConversations, handoffs.length) / filteredConvs.length) * 100)
      : 0;

    const commercialIndicators = allowCommercial ? {
      tagBreakdown,
      priorityBreakdown,
      handoffCount: handoffs.length,
      handoffRate,
      totalSurveys,
      avgSatisfaction
    } : null;

    // 3. ADVANCED REPORTS, SATISFACTION ANALYTICS & OPERATOR INDICATORS (CRM Premium)
    const allowAdvanced = crmFeatureAllowed(effectivePlan, "advanced_reports");

    let premiumAnalytics = null;
    if (allowAdvanced) {
      const starDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let aiRatingSum = 0, aiRatingCount = 0;
      let humanRatingSum = 0, humanRatingCount = 0;

      for (const s of satisfactionSurveys) {
        const r = Math.max(1, Math.min(5, Math.round(Number(s.rating || 5))));
        starDistribution[r] = (starDistribution[r] || 0) + 1;
        if (s.mode === "ai") {
          aiRatingSum += r;
          aiRatingCount++;
        } else {
          humanRatingSum += r;
          humanRatingCount++;
        }
      }

      const positiveSurveys = (starDistribution[4] || 0) + (starDistribution[5] || 0);
      const csatPercent = totalSurveys > 0 ? Math.round((positiveSurveys / totalSurveys) * 100) : 0;
      const detractors = satisfactionSurveys.filter(s => Number(s.rating) <= 2).slice(0, 20);

      // Per-operator performance metrics
      const activeOps = teamOperators.filter(op => op.status !== "revoked");
      const operatorMetrics = activeOps.map((op) => {
        const opConvs = filteredConvs.filter(c => c.assigned_to === op.id || (!c.assigned_to && c.mode === "human" && activeOps.length === 1));
        const opSurveys = satisfactionSurveys.filter(s => s.operatorId === op.id || s.operatorName === op.name);
        const opAvgRating = opSurveys.length > 0
          ? Number((opSurveys.reduce((a, b) => a + Number(b.rating || 0), 0) / opSurveys.length).toFixed(2))
          : null;
        return {
          operatorId: op.id,
          name: op.name,
          email: op.email,
          role: op.role,
          conversationsHandled: opConvs.length,
          surveysCount: opSurveys.length,
          avgRating: opAvgRating
        };
      });

      premiumAnalytics = {
        starDistribution: crmFeatureAllowed(effectivePlan, "satisfaction_analytics") ? starDistribution : null,
        csatPercent: crmFeatureAllowed(effectivePlan, "satisfaction_analytics") ? csatPercent : null,
        aiAvgRating: aiRatingCount > 0 ? Number((aiRatingSum / aiRatingCount).toFixed(2)) : null,
        humanAvgRating: humanRatingCount > 0 ? Number((humanRatingSum / humanRatingCount).toFixed(2)) : null,
        detractors: crmFeatureAllowed(effectivePlan, "satisfaction_analytics") ? detractors : [],
        operatorMetrics: crmFeatureAllowed(effectivePlan, "operator_indicators") ? operatorMetrics : [],
        channelsSummary: channels.map(ch => ({
          id: ch.id,
          instanceName: ch.instance_name,
          status: ch.status,
          conversationsCount: filteredConvs.filter(c => c.channel_id === ch.id).length
        }))
      };
    }

    const canViewTeam = isFeatureAreaAllowed(auth.access, tenantId, ["equipe", "relatorios"]);
    const viewerAllowedTabs = getAccessAllowedTabs(auth.access, tenantId);
    const viewerMembership = Array.isArray(auth.access?.memberships)
      ? auth.access.memberships.find((m) => m.tenant_id === tenantId)
      : undefined;

    return privateJson({
      quickReplies: crmFeatureAllowed(effectivePlan, "quick_replies") ? quickReplies : [],
      teamOperators: canViewTeam ? teamOperators : [],
      maxOperators: effectivePlan.maxOperators,
      viewerRole: auth.access?.isMaster ? "master" : (viewerMembership?.role ?? ""),
      viewerAllowedTabs,
      conversationTags: crmFeatureAllowed(effectivePlan, "commercial_tags") ? conversationTags : {},
      conversationPriorities: crmFeatureAllowed(effectivePlan, "conversation_priority") ? conversationPriorities : {},
      satisfactionSurveys: crmFeatureAllowed(effectivePlan, "satisfaction_survey") ? satisfactionSurveys : [],
      upgradeRequests,
      reports: {
        basicIndicators,
        commercialIndicators,
        premiumAnalytics
      },
      slotLabels: (dataObj.slotLabels && typeof dataObj.slotLabels === 'object') ? dataObj.slotLabels : {},
      featureStates: effectivePlan.featureStates,
      planInfo: {
        planId: effectivePlan.planId,
        planName: effectivePlan.planName,
        price: effectivePlan.price,
        quotaLimit: effectivePlan.quotaLimit,
        quotaUsed,
        quotaRemaining: Math.max(0, effectivePlan.quotaLimit - quotaUsed),
        rechargeCreditsBalance: effectivePlan.rechargeCreditsBalance || 0,
        rechargesHistory: effectivePlan.rechargesHistory || [],
        paymentHistory: Array.isArray(dataObj.paymentHistory) ? dataObj.paymentHistory : [],
        status: effectivePlan.isTrial ? "trial" : (dataObj.plan?.status === "pending" ? "pending" : "paid"),
        isOverdue: effectivePlan.isOverdue,
        rechargePackages: RECHARGE_PACKAGES,
        pixConfig: await getMasterPixConfig(),
        maxWhatsappConnections: effectivePlan.maxWhatsappConnections,
        maxOperators: effectivePlan.maxOperators,
        dueDate: effectivePlan.dueDate,
        isTrial: Boolean(effectivePlan.isTrial),
        trialDaysLeft: effectivePlan.trialDaysLeft,
        trialStatus: effectivePlan.trialStatus
      }
    });
  } catch (e) {
    return privateJson({ error: e instanceof Error ? e.message : "features_unavailable" }, 503);
  }
}

// POST: Execute actions for Quick Replies, Priorities, Satisfaction Surveys, Team Operators, and Upgrade Requests
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin, request.url)) return privateJson({ error: "origin_forbidden" }, 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return privateJson({ error: "json_required" }, 415);

  try {
    const body = await request.json();
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
    const action = typeof body.action === "string" ? body.action : "";

    if (!UUID.test(tenantId)) return privateJson({ error: "invalid_tenant" }, 400);

    const auth = await authorizeTenant(request, tenantId);
    if (!auth.authorized) return privateJson({ error: "unauthorized" }, 401);
    const writerAuth = await authorizeCrmTenant(request, tenantId, ["owner", "admin", "agent"]);
    if (!writerAuth) return privateJson({ error: "not_authorized" }, 403);

    const { url, serviceKey, redisUrl } = getServiceConfig();
    if (!url || !serviceKey) return privateJson({ error: "backend_not_configured" }, 503);

    if (["set_priority", "submit_satisfaction"].includes(action)) {
      const conversationId = typeof body.conversationId === "string" ? body.conversationId : "";
      if (conversationId && (!UUID.test(conversationId) || !(await ownsCrmResource(tenantId, "crm_conversations", conversationId)))) {
        return privateJson({ error: "conversation_not_found" }, 404);
      }
    }
    if (["add_operator", "update_operator", "revoke_operator", "set_slot_label", "buy_recharge", "request_recharge", "request_plan_upgrade"].includes(action) &&
      !await authorizeCrmTenant(request, tenantId, ["owner", "admin"])) {
      return privateJson({ error: "not_authorized" }, 403);
    }

    const actionAreaMap: Record<string, string[]> = {
      buy_recharge: ["plano"],
      request_recharge: ["plano"],
      request_upgrade: ["plano"],
      request_plan_upgrade: ["plano"],
      add_operator: ["equipe"],
      update_operator: ["equipe"],
      revoke_operator: ["equipe"],
      set_slot_label: ["whatsapp"],
      set_priority: ["atendimentos"],
      submit_satisfaction: ["atendimentos"],
      save_quick_reply: ["atendimentos"],
      delete_quick_reply: ["atendimentos"],
    };
    const requiredAreas = actionAreaMap[action];
    if (requiredAreas && !isFeatureAreaAllowed(writerAuth, tenantId, requiredAreas)) {
      return privateJson({ error: "area_forbidden", message: "Seu usuário não tem permissão para executar esta ação." }, 403);
    }

    const dataObj = await loadTenantSettingsJson(url, serviceKey, tenantId);

    // 0. ACTION: Request Recharge Credits (Creates pending request for Master manual approval)
    if (action === "buy_recharge" || action === "request_recharge") {
      const lockKey = `crm:lock:recharge_mutation:${tenantId}`;
      const redis = await ensureRedisReady();
      let lockAcquired = false;
      if (redis) {
        const acquired = await redis.set(lockKey, "1", "EX", 15, "NX").catch(() => null);
        if (acquired !== "OK") {
          return privateJson({ error: "recharge_in_progress", message: "Aguarde a conclusão da operação de recarga em andamento." }, 409);
        }
        lockAcquired = true;
      }

      try {
        const freshDataObj = await loadTenantSettingsJson(url, serviceKey, tenantId);
        const packagesCount = Number(body.packagesCount) || 1;
        const matchedPkg = RECHARGE_PACKAGES.find(p => p.packagesCount === packagesCount) || RECHARGE_PACKAGES[0];

        const txId = typeof body.txId === "string" && body.txId.trim() ? body.txId.trim() : `tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const existingRecharges: MessageRechargeItem[] = Array.isArray(freshDataObj.recharges) ? (freshDataObj.recharges as unknown as MessageRechargeItem[]) : [];

        // Idempotency: prevent double registration if txId already processed
        if (existingRecharges.some(r => r.txId === txId || r.id === txId)) {
          return privateJson({
            alreadyProcessed: true,
            recharges: existingRecharges,
            message: "Esta solicitação de recarga já foi registrada anteriormente."
          });
        }

        const clientNotes = typeof body.clientNotes === "string" ? body.clientNotes.trim().slice(0, 300) : "";

        const newRecharge: MessageRechargeItem = {
          id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          packagesCount: matchedPkg.packagesCount,
          messagesAdded: matchedPkg.messages,
          pricePaid: matchedPkg.priceValue,
          purchasedAt: new Date().toISOString(),
          status: "pending", // <--- PENDING MANUAL APPROVAL BY MASTER
          paymentMethod: typeof body.paymentMethod === "string" ? body.paymentMethod : "pix",
          txId,
          clientNotes
        };

        existingRecharges.unshift(newRecharge);
        freshDataObj.recharges = existingRecharges.slice(0, 100);
        await saveTenantSettingsJson(url, serviceKey, tenantId, freshDataObj, "recharges");

        const effectivePlanUpdated = await getEffectiveTenantPlan(tenantId);

        return privateJson({
          success: true,
          pending: true,
          recharge: newRecharge,
          recharges: existingRecharges,
          rechargeCreditsBalance: effectivePlanUpdated.rechargeCreditsBalance,
          message: `Solicitação de recarga de ${matchedPkg.messages} mensagens registrada com sucesso! Assim que seu PIX for confirmado no Painel Master, os créditos serão liberados imediatamente.`
        });
      } finally {
        if (lockAcquired && redis) {
          await redis.del(lockKey).catch(() => {});
        }
      }
    }

    // 1. ACTION: Request Plan Upgrade (Always allowed, even when account is suspended or locked!)
    if (action === "request_upgrade") {
      const requestedPlan = typeof body.targetPlanId === "string" ? body.targetPlanId : typeof body.requestedPlan === "string" ? body.requestedPlan : "";
      const featureRequested = typeof body.featureRequested === "string" ? body.featureRequested : "";
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";

      const effectivePlan = await getEffectiveTenantPlan(tenantId);
      const targetPlan = (await getMasterPlans()).find(p => p.status === "active" && (p.id === requestedPlan || p.name.toLowerCase() === requestedPlan.toLowerCase()));
      if (!targetPlan || targetPlan.id === "crm-trial" || targetPlan.id === effectivePlan.planId) return privateJson({ error: "invalid_upgrade_plan" }, 400);

      const upgradeRequests: Array<Record<string, unknown>> = Array.isArray(dataObj.upgradeRequests)
        ? dataObj.upgradeRequests
        : [];

      const pending = upgradeRequests.find(r => r.status === "pending" && r.targetPlanId === targetPlan.id);
      if (pending) return privateJson({ requested: true, alreadyPending: true, upgradeRequest: pending, upgradeRequests });

      const newReq = {
        id: `upg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tenantId,
        currentPlanId: effectivePlan.planId,
        currentPlanName: effectivePlan.planName,
        targetPlanId: targetPlan.id,
        targetPlanName: targetPlan.name,
        targetPrice: targetPlan.price,
        featureRequested,
        note,
        status: "pending",
        createdAt: new Date().toISOString()
      };

      upgradeRequests.unshift(newReq);
      dataObj.upgradeRequests = upgradeRequests.slice(0, 50);
      await saveTenantSettingsJson(url, serviceKey, tenantId, dataObj, "upgradeRequests");

      return privateJson({
        requested: true,
        upgradeRequest: newReq,
        upgradeRequests: dataObj.upgradeRequests,
        message: `Solicitação de upgrade para o plano ${targetPlan.name} enviada com sucesso para a central Master!`
      });
    }

    // 2. ACTION: Save or Delete Quick Reply (Requires 'quick_replies' - Start, Business, Premium)
    if (action === "save_quick_reply" || action === "delete_quick_reply") {
      const guard = await requireTenantFeature(tenantId, "quick_replies");
      if (!guard.allowed) {
        return privateJson({ error: guard.errorCode, state: guard.state, message: guard.message }, guard.statusHttp);
      }

      const list: Array<Record<string, unknown>> = Array.isArray(dataObj.quickReplies) && dataObj.quickReplies.length > 0
        ? [...dataObj.quickReplies]
        : [...DEFAULT_QUICK_REPLIES];

      if (action === "delete_quick_reply") {
        const replyId = String(body.replyId || body.id || "");
        dataObj.quickReplies = list.filter(r => r.id !== replyId);
      } else {
        const replyId = typeof body.id === "string" && body.id ? body.id : `qr_${Date.now()}`;
        const rawShortcut = typeof body.shortcut === "string" ? body.shortcut.trim() : "/atalho";
        const shortcut = rawShortcut.startsWith("/") ? rawShortcut : `/${rawShortcut}`;
        const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "Resposta Rápida";
        const replyBody = typeof body.body === "string" ? body.body.trim().slice(0, 2000) : "";
        const category = typeof body.category === "string" && body.category.trim() ? body.category.trim() : "Geral";

        if (!replyBody) return privateJson({ error: "empty_quick_reply_body", message: "Digite o texto da resposta rápida." }, 400);

        const existingIdx = list.findIndex(r => r.id === replyId);
        const item = { id: replyId, shortcut, title, body: replyBody, category, updatedAt: new Date().toISOString() };
        if (existingIdx >= 0) list[existingIdx] = item;
        else list.push(item);

        dataObj.quickReplies = list;
      }

      await saveTenantSettingsJson(url, serviceKey, tenantId, dataObj, "quickReplies");
      return privateJson({ saved: true, quickReplies: dataObj.quickReplies });
    }

    // 3. ACTION: Set Conversation Priority (Requires 'conversation_priority' - Business, Premium)
    if (action === "set_priority") {
      const guard = await requireTenantFeature(tenantId, "conversation_priority");
      if (!guard.allowed) {
        return privateJson({ error: guard.errorCode, state: guard.state, message: guard.message }, guard.statusHttp);
      }

      const conversationId = typeof body.conversationId === "string" ? body.conversationId : "";
      const validPriorities = ["low", "normal", "high", "urgent"] as const;
      const priority = validPriorities.includes(body.priority) ? body.priority : "normal";

      if (!conversationId) return privateJson({ error: "missing_conversation_id" }, 400);

      const priorities = dataObj.conversationPriorities && typeof dataObj.conversationPriorities === "object"
        ? dataObj.conversationPriorities
        : {};
      priorities[conversationId] = { priority, updatedAt: new Date().toISOString() };
      dataObj.conversationPriorities = priorities;
      await saveTenantSettingsJson(url, serviceKey, tenantId, dataObj, "conversationPriorities");

      // Sync to Redis for real-time queue sorting (shared singleton & canonical key)
      try {
        if (redisUrl) {
          const redis = await ensureRedisReady();
          if (redis) {
            await redis.set(`crm:conv_priority:${conversationId}`, priority, "EX", 86400 * 30);
          }
        }
      } catch {}

      return privateJson({ saved: true, conversationId, priority });
    }

    // 4. ACTION: Submit or Send Satisfaction Survey (Requires 'satisfaction_survey' - Business, Premium)
    if (action === "submit_satisfaction") {
      const guard = await requireTenantFeature(tenantId, "satisfaction_survey");
      if (!guard.allowed) {
        return privateJson({ error: guard.errorCode, state: guard.state, message: guard.message }, guard.statusHttp);
      }

      const conversationId = typeof body.conversationId === "string" ? body.conversationId : "";
      const contactPhone = typeof body.contactPhone === "string" ? body.contactPhone : "";
      const contactName = typeof body.contactName === "string" ? body.contactName : contactPhone;
      const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating || 5))));
      const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 600) : "";
      const operatorName = typeof body.operatorName === "string" ? body.operatorName : "Atendimento";
      const operatorId = typeof body.operatorId === "string" ? body.operatorId : auth.operatorId;
      const mode = body.mode === "ai" ? "ai" : "human";
      const dayBucket = new Date().toISOString().slice(0, 10);
      const dedupKey = `${conversationId || contactPhone}:${dayBucket}`;

      const surveys: Array<Record<string, unknown>> = Array.isArray(dataObj.satisfactionSurveys)
        ? dataObj.satisfactionSurveys
        : [];

      // Prevent duplicate survey for the same conversation on the same day unless explicitly updating
      if (surveys.some(s => s.dedupKey === dedupKey) && !body.allowUpdate) {
        return privateJson({
          error: "duplicate_survey",
          message: "Já existe uma avaliação registrada para este atendimento hoje."
        }, 409);
      }

      const entry = {
        id: `csat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        dedupKey,
        conversationId,
        contactPhone,
        contactName,
        rating,
        comment,
        operatorId,
        operatorName,
        mode,
        createdAt: new Date().toISOString()
      };

      const filtered = surveys.filter(s => s.dedupKey !== dedupKey);
      filtered.unshift(entry);
      dataObj.satisfactionSurveys = filtered.slice(0, 300);
      await saveTenantSettingsJson(url, serviceKey, tenantId, dataObj, "satisfactionSurveys");

      return privateJson({
        saved: true,
        survey: entry,
        satisfactionSurveys: dataObj.satisfactionSurveys
      });
    }

    // 5. ACTION: Manage Team Operators (Add, Update Role, Revoke) respecting maxOperators (1, 3, 5)
    if (action === "add_operator" || action === "update_operator" || action === "revoke_operator") {
      const effectivePlan = await getEffectiveTenantPlan(tenantId);
      if (effectivePlan.isSuspended) {
        return privateJson({
          error: "ACCOUNT_SUSPENDED",
          message: effectivePlan.publicSuspensionReason || "Conta suspensa administrativamente."
        }, 403);
      }

      const teamOperators: Array<Record<string, unknown>> = Array.isArray(dataObj.teamOperators)
        ? [...dataObj.teamOperators]
        : [];

      if (action === "add_operator") {
        const rMembers = await fetch(url + "/rest/v1/crm_tenant_memberships?is_active=eq.true&tenant_id=eq." + tenantId + "&select=user_id,role", {
          headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }, cache: "no-store",
        });
        if (!rMembers.ok) throw new Error("operator_limit_verification_failed");
        const members = await rMembers.json() as Array<{user_id: string; role: string}>;
        if (!Array.isArray(members)) throw new Error("operator_limit_verification_failed");
        if (members.length >= effectivePlan.maxOperators) return privateJson({ error: "OPERATOR_LIMIT_REACHED", maxOperators: effectivePlan.maxOperators }, 403);

        const name = typeof body.name === "string" ? body.name.trim() : "";
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const password = typeof body.password === "string" ? body.password : "";
        const role = ["admin", "agent", "viewer"].includes(body.role) ? body.role : "agent";

        if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
          return privateJson({
            error: "invalid_operator_data",
            message: "Informe nome válido, e-mail e senha com no mínimo 6 caracteres."
          }, 400);
        }

        const rUser = await fetch(url + "/auth/v1/admin/users", {
          method: "POST", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { name } }),
        });

        let userId = "";
        let reusedExistingUser = false;
        if (rUser.ok) {
          const uData = await rUser.json();
          userId = typeof uData.id === "string" ? uData.id : "";
        } else if (rUser.status === 422) {
          let matchedUserId = "";
          let matchedUserMeta: Record<string, unknown> = {};
          for (let page = 1; page <= 10; page += 1) {
            const rList = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=200`, {
              headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
              cache: "no-store",
            });
            if (!rList.ok) break;
            const listJson = (await rList.json()) as { users?: Array<{ id?: string; email?: string; user_metadata?: Record<string, unknown> }> };
            const users = Array.isArray(listJson?.users) ? listJson.users : [];
            const found = users.find((u) => String(u.email || "").trim().toLowerCase() === email);
            if (found?.id) {
              matchedUserId = found.id;
              matchedUserMeta = found.user_metadata && typeof found.user_metadata === "object" ? found.user_metadata : {};
              break;
            }
            if (users.length < 200) break;
          }
          if (!UUID.test(matchedUserId)) {
            return privateJson({ error: "operator_account_creation_failed", message: "Não foi possível criar ou localizar a conta do operador." }, 409);
          }

          const rActive = await fetch(
            `${url}/rest/v1/crm_tenant_memberships?user_id=eq.${matchedUserId}&is_active=eq.true&select=tenant_id`,
            { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }, cache: "no-store" },
          );
          const activeRows = rActive.ok ? ((await rActive.json()) as Array<{ tenant_id: string }>) : [];
          if (activeRows.length > 0) {
            return privateJson({ error: "operator_email_in_use", message: "Este e-mail já pertence a um usuário ativo no CRM." }, 409);
          }

          const rUpdateAuth = await fetch(`${url}/auth/v1/admin/users/${matchedUserId}`, {
            method: "PUT",
            headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
            body: JSON.stringify({ password, email_confirm: true, user_metadata: { ...matchedUserMeta, name } }),
          });
          if (!rUpdateAuth.ok) {
            return privateJson({ error: "operator_account_creation_failed", message: "Não foi possível reativar a conta do operador." }, 503);
          }
          userId = matchedUserId;
          reusedExistingUser = true;
        } else {
          return privateJson({ error: "operator_account_creation_failed", message: "Não foi possível criar a conta do operador." }, 503);
        }

        if (!UUID.test(userId)) throw new Error("operator_account_creation_unconfirmed");
        let membershipConfirmed = false;
        try {
          const rMember = await fetch(url + "/rest/v1/rpc/crm_add_operator_membership", {
            method: "POST", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
            body: JSON.stringify({ p_tenant: tenantId, p_user: userId, p_role: role, p_max: effectivePlan.maxOperators }),
          });
          if (!rMember.ok) {
            const detail = await rMember.text();
            if (rMember.status === 409 || /operator_limit_reached/i.test(detail)) return privateJson({ error: "OPERATOR_LIMIT_REACHED" }, 403);
            throw new Error("operator_membership_creation_failed");
          }
          const result = await rMember.json();
          if (result?.added !== true) throw new Error("operator_membership_creation_unconfirmed");
          membershipConfirmed = true;
        } finally {
          if (!membershipConfirmed && !reusedExistingUser) await fetch(url + "/auth/v1/admin/users/" + userId, {
            method: "DELETE", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
          }).catch(() => {});
        }

        const hasExplicitTabs = Array.isArray(body.allowedTabs);
        const resolvedAllowedTabs = hasExplicitTabs
          ? normalizeOperatorTabs(body.allowedTabs, role)
          : normalizeOperatorTabs(undefined, role);

        if (hasExplicitTabs) {
          const rTabs = await fetch(url + "/rest/v1/rpc/crm_set_operator_allowed_tabs", {
            method: "POST",
            headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
            body: JSON.stringify({ p_tenant: tenantId, p_user: userId, p_allowed_tabs: resolvedAllowedTabs }),
          });
          if (!rTabs.ok) throw new Error("operator_tabs_assignment_failed");
        }

        const dep = normalizeDepartmentInput(body.department, body.departmentLabel);
        const newOp = {
          id: userId,
          name,
          email,
          role,
          department: dep.department,
          departmentLabel: dep.departmentLabel,
          allowedTabs: resolvedAllowedTabs,
          status: "active",
          createdAt: new Date().toISOString()
        };
        const nextTeam = teamOperators.filter((o) => o.id !== userId && String(o.email || "").toLowerCase() !== email);
        nextTeam.push(newOp);
        dataObj.teamOperators = nextTeam;
        await saveTenantSettingsJson(url, serviceKey, tenantId, dataObj, "teamOperators");

        return privateJson({ saved: true, operator: newOp, teamOperators: nextTeam });
      }

      if (action === "update_operator") {
        const operatorId = String(body.operatorId || "");
        const role = ["admin", "agent", "viewer"].includes(body.role) ? body.role : "agent";
        if (!UUID.test(operatorId)) return privateJson({ error: "invalid_operator" }, 400);
        const rMember = await fetch(url + "/rest/v1/rpc/crm_update_operator_membership", {
          method: "POST", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
          body: JSON.stringify({ p_tenant: tenantId, p_user: operatorId, p_role: role }),
        });
        if (!rMember.ok) return privateJson({ error: "operator_update_denied" }, rMember.status === 404 ? 404 : 403);

        const hasAllowedTabsField = body.allowedTabs !== undefined;
        const resolvedAllowedTabs = hasAllowedTabsField
          ? (body.allowedTabs === null
            ? (role === "admin" ? null : ["atendimentos"])
            : normalizeOperatorTabs(body.allowedTabs, role))
          : undefined;

        if (hasAllowedTabsField) {
          const rTabs = await fetch(url + "/rest/v1/rpc/crm_set_operator_allowed_tabs", {
            method: "POST",
            headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
            body: JSON.stringify({ p_tenant: tenantId, p_user: operatorId, p_allowed_tabs: resolvedAllowedTabs ?? null }),
          });
          if (!rTabs.ok) return privateJson({ error: "operator_update_denied" }, 403);
        }

        const idx = teamOperators.findIndex(o => o.id === operatorId);
        const hasNameField = typeof body.name === "string" && body.name.trim().length > 0;
        const cleanName = hasNameField ? String(body.name).trim().slice(0, 80) : "";
        const hasDepartmentField = body.department !== undefined || body.departmentLabel !== undefined;
        const normalizedDep = hasDepartmentField
          ? normalizeDepartmentInput(body.department, body.departmentLabel)
          : null;

        if (hasNameField) {
          try {
            const rGetAuth = await fetch(`${url}/auth/v1/admin/users/${operatorId}`, {
              headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
              cache: "no-store",
            });
            const existingMeta = rGetAuth.ok
              ? ((await rGetAuth.json()) as { user_metadata?: Record<string, unknown> })?.user_metadata || {}
              : {};
            await fetch(`${url}/auth/v1/admin/users/${operatorId}`, {
              method: "PUT",
              headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
              body: JSON.stringify({ user_metadata: { ...existingMeta, name: cleanName } }),
            });
          } catch {}
        }

        if (idx >= 0) {
          teamOperators[idx].role = role;
          if (cleanName) {
            teamOperators[idx].name = cleanName;
          }
          if (normalizedDep) {
            teamOperators[idx].department = normalizedDep.department;
            teamOperators[idx].departmentLabel = normalizedDep.departmentLabel;
          }
          if (hasAllowedTabsField) {
            teamOperators[idx].allowedTabs = resolvedAllowedTabs;
          }
        } else {
          const fallbackDep = normalizedDep ?? normalizeDepartmentInput(undefined, undefined);
          teamOperators.push({
            id: operatorId,
            name: cleanName || "Operador",
            email: "—",
            role,
            department: fallbackDep.department,
            departmentLabel: fallbackDep.departmentLabel,
            allowedTabs: resolvedAllowedTabs ?? normalizeOperatorTabs(undefined, role),
            status: "active",
            createdAt: new Date().toISOString(),
          });
        }

        dataObj.teamOperators = teamOperators;
        await saveTenantSettingsJson(url, serviceKey, tenantId, dataObj, "teamOperators");
        return privateJson({ saved: true, teamOperators });
      }

      if (action === "revoke_operator") {
        const operatorId = String(body.operatorId || "");
        const idx = teamOperators.findIndex(o => o.id === operatorId);
        if (idx >= 0) {
          teamOperators[idx].status = "revoked";
          teamOperators[idx].revokedAt = new Date().toISOString();
        }
        if (!UUID.test(operatorId)) return privateJson({ error: "invalid_operator" }, 400);
        const rMember = await fetch(url + "/rest/v1/rpc/crm_revoke_operator_membership", {
          method: "POST", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
          body: JSON.stringify({ p_tenant: tenantId, p_user: operatorId }),
        });
        if (!rMember.ok) return privateJson({ error: "operator_revoke_denied" }, rMember.status === 404 ? 404 : 403);

        dataObj.teamOperators = teamOperators;
        await saveTenantSettingsJson(url, serviceKey, tenantId, dataObj, "teamOperators");
        return privateJson({ saved: true, revoked: true, teamOperators });
      }
    }

    if (action === "set_slot_label") {
      const slot = Number(body.slot);
      const label = typeof body.label === "string" ? body.label.trim().slice(0, 50) : "";
      if (Number.isInteger(slot) && slot >= 1 && slot <= 5) {
        const slotLabels: Record<string, string> = (typeof dataObj.slotLabels === "object" && dataObj.slotLabels !== null)
          ? { ...(dataObj.slotLabels as Record<string, string>) }
          : {};
        if (label) {
          slotLabels[String(slot)] = label;
        } else {
          delete slotLabels[String(slot)];
        }
        dataObj.slotLabels = slotLabels;
        await saveTenantSettingsJson(url, serviceKey, tenantId, dataObj, "slotLabels");
        return privateJson({ saved: true, slotLabels });
      }
      return privateJson({ error: "invalid_slot" }, 400);
    }

    return privateJson({ error: "invalid_action" }, 400);
  } catch (e) {
    return privateJson({ error: e instanceof Error ? e.message : "feature_action_failed" }, 503);
  }
}

