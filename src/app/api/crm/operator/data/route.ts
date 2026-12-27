import { NextRequest } from "next/server";
import { getAllowedTabsForTenant, getCrmAccess, selectCrmTenant, crmFeatureAllowed } from "@/lib/crm/tenant-access";
import { privateJson, supabaseRows } from "@/lib/crm/supabase-server";
import { detectCustomerEscalation } from "@/lib/agent/escalation";
import { ensureRedisReady, getEffectiveTenantPlan, getMasterPixConfig, getMasterPlans } from "@/lib/crm/plans";
import { getBrazilMonthKey } from "@/lib/agent/processor";
import { buildTenantWhatsappSlots, resolveChannelSlot } from "@/lib/crm/whatsapp-slots";
import { fetchWhatsAppProfilePictures } from "@/lib/crm/chat-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Contact = { id: string; phone: string; display_name: string | null; created_at: string; avatar_url?: string | null };
type Conversation = {
  id: string;
  contact_id: string;
  channel_id?: string | null;
  status: string;
  mode: string;
  last_message_at: string | null;
  assigned_to: string | null;
  priority?: "low" | "normal" | "high" | "urgent";
  priorityRank?: number;
  tag?: string | null;
  channelSlot?: number;
  satisfaction?: { rating: number; comment: string; createdAt: string } | null;
};
type Message = { id: string; conversation_id: string; direction: string; sender_type: string; body: string; created_at: string; delivery_status?: string | null; external_id?: string | null };
type InternalNoteRow = { id: string; conversation_id: string; author_id?: string | null; body: string; created_at: string };
type HandoffRow = { id: string; conversation_id: string; requested_by: string; status: string; reason: string | null; created_at: string };
type ChannelRow = { id: string; instance_name: string | null; status: string };


const PRIORITY_RANK: Record<"low" | "normal" | "high" | "urgent", number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

function getServiceConfig() {
  const url = process.env.CRM_SUPABASE_URL?.trim().replace(/\/$/, "") ?? "";
  const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  return { url, serviceKey };
}

async function serviceQuery<T>(url: string, serviceKey: string, pathAndQuery: string, fallbackToken?: string): Promise<T> {
  if (url && serviceKey.length >= 30) {
    const res = await fetch(`${url}/rest/v1/${pathAndQuery}`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(7000)
    });
    if (res.ok) return (await res.json()) as T;
    const errText = await res.text().catch(() => "");
    throw new Error(`DB_QUERY_FAILED ${res.status}: ${errText.slice(0, 100)}`);
  }
  if (fallbackToken) {
    return await supabaseRows<T>(pathAndQuery, fallbackToken);
  }
  throw new Error("DB_SERVICE_KEY_MISSING");
}

export async function GET(request: NextRequest) {
  try {
    const access = await getCrmAccess(request);
    if (!access) return privateJson({ error: "unauthorized" }, 401);
    const { url, serviceKey } = getServiceConfig();
    const tenants = access.tenants;
    const user = { token: access.token };
    const requestedTenant = request.nextUrl.searchParams.get("tenant");
    const selectedTenant = selectCrmTenant(access, requestedTenant);
    if (requestedTenant && !selectedTenant) return privateJson({ error: "tenant_forbidden" }, 403);
    const selected = selectedTenant?.id ?? null;
    if (!selected) return privateJson({ tenants, selectedTenant: null, contacts: [], conversations: [], messages: [] });

    // Check effective plan & auto-block for the selected tenant
    let isSuspended = false;
    let suspensionReason = "";
    const effectivePlan = await getEffectiveTenantPlan(selected);
    if (effectivePlan.isSuspended || (effectivePlan.autoBlock && effectivePlan.isOverdue)) {
      isSuspended = true;
      suspensionReason = effectivePlan.suspensionReason || "payment_overdue";
    }

    const selectedTenantObj = tenants.find(t => t.id === selected);
    if (selectedTenantObj?.status === "suspended") {
      isSuspended = true;
      if (!suspensionReason) suspensionReason = "admin_suspended";
    }

    const query = "tenant_id=eq." + encodeURIComponent(selected);
    type TenantSettingsRow = { business_description?: string | null };

    const [
      contactsRes,
      conversationsRes,
      tagsRes,
      contactTagsRes,
      handoffsRes,
      channelsRes,
      settingsRes,
      notesRes,
    ] = await Promise.allSettled([
      serviceQuery<Contact[]>(url, serviceKey, "crm_contacts?select=id,phone,display_name,created_at&" + query + "&order=created_at.desc&limit=100", user.token),
      serviceQuery<Conversation[]>(url, serviceKey, "crm_conversations?select=id,contact_id,channel_id,status,mode,last_message_at,assigned_to&" + query + "&order=last_message_at.desc.nullslast&limit=100", user.token),
      serviceQuery<Array<{ id: string; name: string; color: string }>>(url, serviceKey, "crm_tags?select=id,name,color&" + query, user.token),
      serviceQuery<Array<{ contact_id: string; tag_id: string }>>(url, serviceKey, "crm_contact_tags?select=contact_id,tag_id&" + query, user.token),
      serviceQuery<HandoffRow[]>(url, serviceKey, "crm_handoffs?select=id,conversation_id,requested_by,status,reason,created_at&" + query + "&order=created_at.desc&limit=100", user.token),
      serviceQuery<ChannelRow[]>(url, serviceKey, "crm_channels?select=id,instance_name,status&" + query, user.token),
      serviceQuery<Array<TenantSettingsRow>>(url, serviceKey, "crm_tenant_settings?select=business_description&" + query + "&limit=1", user.token),
      serviceQuery<InternalNoteRow[]>(url, serviceKey, "crm_internal_notes?select=id,conversation_id,author_id,body,created_at&" + query + "&order=created_at.asc&limit=200", user.token),
    ]);

    // If core tables both failed to respond due to DB or network outage, fail-safe with 503 instead of pretending tenant is empty
    if (contactsRes.status === "rejected" && conversationsRes.status === "rejected") {
      console.error("[operator-data] Core database queries failed:", contactsRes.reason, conversationsRes.reason);
      return privateJson({ error: "database_temporarily_unavailable", retryable: true }, 503);
    }

    const contacts = contactsRes.status === "fulfilled" ? contactsRes.value : [];
    const rawConversations = conversationsRes.status === "fulfilled" ? conversationsRes.value : [];
    const tags = tagsRes.status === "fulfilled" ? tagsRes.value : [];
    const contactTags = contactTagsRes.status === "fulfilled" ? contactTagsRes.value : [];
    const handoffs = handoffsRes.status === "fulfilled" ? handoffsRes.value : [];
    const channels = channelsRes.status === "fulfilled" ? channelsRes.value : [];
    const settingsRows = settingsRes.status === "fulfilled" ? settingsRes.value : [];
    const internalNotes = notesRes.status === "fulfilled" ? notesRes.value : [];

    const channelSlotMap = new Map<string, number>();
    const connectedChannelById = new Map<string, ChannelRow>();
    for (const ch of channels) {
      channelSlotMap.set(ch.id, resolveChannelSlot(ch.instance_name || "", selectedTenant?.name));
      if (ch.status === "connected" || ch.status === "open") {
        connectedChannelById.set(ch.id, ch);
      }
    }

    let tenantSettings: Record<string, unknown> = {};
    const rawSettingsDesc = settingsRows?.[0]?.business_description;
    if (rawSettingsDesc) {
      if (typeof rawSettingsDesc === "string" && rawSettingsDesc.trim().startsWith("{")) {
        try {
          tenantSettings = JSON.parse(rawSettingsDesc);
        } catch (err) {
          console.warn("[operator-data] Failed to parse business_description JSON:", err);
        }
      } else if (typeof rawSettingsDesc === "object") {
        tenantSettings = rawSettingsDesc as Record<string, unknown>;
      }
    }
    const persistedConvTags = (tenantSettings.conversationTags as Record<string, string>) || {};
    const persistedConvPriorities = (tenantSettings.conversationPriorities as Record<string, { priority?: string }>) || {};
    const channelResetAtMap = (tenantSettings.channelResetAt as Record<string, string>) || {};

    // Regra global de todo CRM (Master e Cliente):
    // 1. Conversas de canais desconectados NUNCA aparecem no Atendimento ao Vivo.
    // 2. Conversas anteriores ao ultimo corte/desconexao do canal (channelResetAt) tambem
    //    nao voltam ao conectar um novo WhatsApp. Os contatos continuam preservados em Contatos & Clientes.
    const channelCutoffMsById = new Map<string, number>();
    for (const [chId, ch] of connectedChannelById.entries()) {
      const inst = (ch.instance_name || "").trim().toLowerCase();
      const iso = (inst && channelResetAtMap[inst]) || (ch.instance_name && channelResetAtMap[ch.instance_name]) || "";
      const parsedMs = iso ? Date.parse(iso) : NaN;
      if (!Number.isNaN(parsedMs)) {
        channelCutoffMsById.set(chId, parsedMs);
      }
    }

    const activeRawConversations = rawConversations.filter((c) => {
      if (!c.channel_id || !connectedChannelById.has(c.channel_id)) return false;
      const cutoffMs = channelCutoffMsById.get(c.channel_id);
      if (cutoffMs !== undefined) {
        const lastMs = c.last_message_at ? Date.parse(c.last_message_at) : NaN;
        if (Number.isNaN(lastMs) || lastMs <= cutoffMs) return false;
      }
      return true;
    });
    const activeConvCutoffById = new Map<string, number | undefined>();
    for (const c of activeRawConversations) {
      activeConvCutoffById.set(c.id, c.channel_id ? channelCutoffMsById.get(c.channel_id) : undefined);
    }
    const activeConvIds = activeRawConversations.map(c => c.id);
    let messages: Message[] = [];
    if (activeConvIds.length > 0) {
      try {
        const convFilter = activeConvIds.map(id => encodeURIComponent(id)).join(",");
        messages = await serviceQuery<Message[]>(
          url,
          serviceKey,
          `crm_messages?select=id,conversation_id,direction,sender_type,body,created_at,delivery_status,external_id&${query}&conversation_id=in.(${convFilter})&order=created_at.desc&limit=300`,
          user.token
        );
      } catch (msgErr) {
        console.warn("[operator-data] Failed to fetch active conversation messages:", msgErr);
      }
    }
    const visibleMessages = messages.filter((m) => {
      if (!activeConvCutoffById.has(m.conversation_id)) return false;
      const cutoffMs = activeConvCutoffById.get(m.conversation_id);
      if (cutoffMs !== undefined) {
        const msgMs = m.created_at ? Date.parse(m.created_at) : NaN;
        if (Number.isNaN(msgMs) || msgMs <= cutoffMs) return false;
      }
      return true;
    });
    const visibleInternalNotes = internalNotes.filter((n) => activeConvCutoffById.has(n.conversation_id));
    const persistedSurveys = Array.isArray(tenantSettings.satisfactionSurveys)
      ? (tenantSettings.satisfactionSurveys as Array<{ conversationId?: string; rating: number; comment: string; createdAt: string }>)
      : [];
    const surveyByConvId = new Map<string, { rating: number; comment: string; createdAt: string }>();
    for (const s of persistedSurveys) {
      if (s.conversationId && !surveyByConvId.has(s.conversationId)) {
        surveyByConvId.set(s.conversationId, { rating: s.rating, comment: s.comment, createdAt: s.createdAt });
      }
    }

    // Map latest handoff per conversation
    const pendingHandoffMap = new Map<string, HandoffRow>();
    for (const h of handoffs) {
      if (h.status === "pending" && !pendingHandoffMap.has(h.conversation_id)) {
        pendingHandoffMap.set(h.conversation_id, h);
      }
    }

    const monthKey = getBrazilMonthKey();
    const quotaHistory = (tenantSettings.quotaHistory as Record<string, number>) || {};
    let quotaUsed = effectivePlan.isTrial
      ? Number(tenantSettings.trialQuotaUsed || 0)
      : Number(quotaHistory[monthKey] || 0);

    quotaUsed = Math.max(quotaUsed, effectivePlan.quotaUsed || 0);

    // Fetch escalation info, tags, priorities & quota usage from Redis
    const escalations: Record<string, { category: string; reason: string; text?: string; timestamp?: string; sentiment?: string }> = {};
    const redisConvTags: Record<string, string> = {};
    const redisConvPriorities: Record<string, string> = {};

    const redis = await ensureRedisReady();
    if (redis) {
      try {
        const quotaKey = effectivePlan.isTrial ? `crm:quota:trial:${selected}` : `crm:quota:${selected}:${monthKey}`;
        const keys: string[] = [quotaKey];
        for (const c of activeRawConversations) {
          keys.push(`crm:escalation:${c.id}`, `crm:conv_tag:${c.id}`, `crm:conv_priority:${c.id}`);
        }
        const values = await redis.mget(...keys);
        const quotaUsedRaw = values[0];
        if (quotaUsedRaw !== null && quotaUsedRaw !== undefined) {
          quotaUsed = Math.max(quotaUsed, parseInt(quotaUsedRaw || "0", 10));
        }
        for (let i = 0; i < activeRawConversations.length; i += 1) {
          const convId = activeRawConversations[i].id;
          const rawEsc = values[1 + i * 3];
          const rawTag = values[2 + i * 3];
          const rawPrio = values[3 + i * 3];
          if (rawEsc) {
            try {
              escalations[convId] = JSON.parse(rawEsc);
            } catch {}
          }
          if (rawTag) redisConvTags[convId] = rawTag;
          if (rawPrio) redisConvPriorities[convId] = rawPrio;
        }
      } catch (redisErr) {
        console.warn("[operator-data] Redis batch read failed:", redisErr);
      }
    }

    // Derive logical conversation status, mode, priority, tag, slot & satisfaction
    const mappedConversations: Conversation[] = activeRawConversations.map(c => {
      const convMsgs = visibleMessages.filter(m => m.conversation_id === c.id);
      const newestMsg = convMsgs[0];
      const pendingHandoff = pendingHandoffMap.get(c.id);

      let derivedMode = c.mode;
      let derivedStatus = c.status;

      // 1. Closed / Resolved
      if (c.status === "resolved" || c.status === "closed" || c.mode === "paused") {
        derivedMode = "paused";
        derivedStatus = "closed";
      } else if ((c.mode === "human" && c.status === "pending" && !c.assigned_to) || (pendingHandoff && !c.assigned_to && c.mode === "human")) {
        // 2. Waiting for human operator (unclaimed human request or pending handoff)
        if (!escalations[c.id]) {
          const lastInbound = convMsgs.find(m => m.direction === "inbound" || m.sender_type === "customer");
          const esc = lastInbound ? detectCustomerEscalation(lastInbound.body) : { isEscalation: false };
          escalations[c.id] = {
            category: esc.category || "human_request",
            reason: pendingHandoff?.reason || esc.reason || "Solicitação de Atendente Humano",
            text: lastInbound?.body,
            timestamp: pendingHandoff?.created_at || lastInbound?.created_at || c.last_message_at || undefined,
            sentiment: esc.sentiment || "neutral"
          };
        }
        const isSevere = escalations[c.id]?.sentiment === "urgent" || escalations[c.id]?.sentiment === "frustrated";
        derivedMode = "human";
        derivedStatus = isSevere ? "urgent" : "waiting_human";
      } else if (c.mode === "human") {
        // 3. In Human Attendance (claimed by operator)
        const lastWasHumanReply = newestMsg && newestMsg.direction === "outbound" && newestMsg.sender_type === "human";
        derivedMode = "human";
        derivedStatus = c.status === "pending" || lastWasHumanReply ? "waiting_client" : "human";
      } else {
        // 4. AI Mode
        derivedMode = "ai";
        derivedStatus = "ai";
      }

      const rawEntry = persistedConvPriorities[c.id] as string | { priority?: string } | undefined;
      const persistedPrio = typeof rawEntry === "string" ? rawEntry : rawEntry?.priority;
      const rawPrio = redisConvPriorities[c.id] || persistedPrio;
      const priority: "low" | "normal" | "high" | "urgent" =
        rawPrio === "urgent" || rawPrio === "high" || rawPrio === "normal" || rawPrio === "low"
          ? rawPrio
          : derivedStatus === "urgent"
          ? "urgent"
          : derivedStatus === "waiting_human"
          ? "high"
          : "normal";

      const tag = redisConvTags[c.id] || persistedConvTags[c.id] || null;
      const channelSlot = c.channel_id ? (channelSlotMap.get(c.channel_id) || 1) : 1;
      const satisfaction = surveyByConvId.get(c.id) || null;

      return {
        ...c,
        mode: derivedMode,
        status: derivedStatus,
        priority: crmFeatureAllowed(effectivePlan, "conversation_priority") ? priority : "normal",
        priorityRank: crmFeatureAllowed(effectivePlan, "conversation_priority") ? PRIORITY_RANK[priority] : 2,
        tag: crmFeatureAllowed(effectivePlan, "commercial_tags") ? tag : null,
        channelSlot,
        satisfaction: crmFeatureAllowed(effectivePlan, "satisfaction_survey") ? satisfaction : null,
      };
    });

    // Sort active conversations by priority first (if priority feature is active), then by last_message_at desc
    const sortByPriority = crmFeatureAllowed(effectivePlan, "conversation_priority");
    const conversations = [...mappedConversations].sort((a, b) => {
      if (sortByPriority && a.status !== "closed" && b.status !== "closed") {
        const rankDiff = (b.priorityRank || 2) - (a.priorityRank || 2);
        if (rankDiff !== 0) return rankDiff;
      }
      const timeA = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
      const timeB = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
      return timeB - timeA;
    });

    const [masterPixConfig, masterPlans] = await Promise.all([
      getMasterPixConfig().catch(() => null),
      getMasterPlans(),
    ]);
    const paymentHistory = Array.isArray(tenantSettings.paymentHistory)
      ? tenantSettings.paymentHistory
      : [];
    const planData = {
      ...effectivePlan,
      name: effectivePlan.planName,
      quotaUsed,
      pixConfig: masterPixConfig,
      paymentHistory,
    };

    // O ClientWorkspace (usado tambem embutido no Painel Master) monta o nome
    // da instancia a partir desta lista. Sem ela, `whatsappSlots` fica vazio e o
    // front cai num fallback pelo nome do tenant, que pode nao bater com a
    // instancia real na Evolution -- e o /connect responde "Instancia iniciada"
    // porque a instancia nao existe. O /operator/ai-settings ja devolvia esta
    // lista; o /operator/data nao devolvia.
    const whatsappSlots = buildTenantWhatsappSlots(
      selectedTenant?.name ?? "",
      channels.map(ch => ({
        id: ch.id,
        instance_name: ch.instance_name ?? "",
        status: ch.status ?? "disconnected"
      })),
      effectivePlan
    );

    // Enrich contacts with real WhatsApp profile pictures (cached 6h in Redis/memory)
    const activeChannelInstance =
      channels.find(ch => (ch.status === "connected" || ch.status === "open") && ch.instance_name)?.instance_name ||
      "";
    let enrichedContacts: Contact[] = contacts;
    if (activeChannelInstance && contacts.length > 0) {
      try {
        const avatarMap = await fetchWhatsAppProfilePictures(
          activeChannelInstance,
          contacts.map(c => c.phone)
        );
        enrichedContacts = contacts.map(c => ({
          ...c,
          avatar_url: avatarMap[c.phone] ?? null
        }));
      } catch {
        enrichedContacts = contacts;
      }
    }

    return privateJson({
      tenants,
      selectedTenant: selected,
      whatsappSlots,
      isSuspended,
      suspensionReason,
      publicSuspensionReason: effectivePlan.publicSuspensionReason,
      plan: planData,
      allowedFeatures: effectivePlan.allowedFeatures,
      featureStates: effectivePlan.featureStates,
      commercialPlans: masterPlans.filter(p => p.status === "active").map(p => ({
        id: p.id, name: p.name, price: p.price,
        setupFee: p.setupFee, aiTier: p.aiTier, fairUseUnlimited: p.fairUseUnlimited,
        quotaLimit: p.quotaLimit,
        maxOperators: p.maxOperators, maxWhatsappConnections: p.maxWhatsappConnections,
        features: p.features, isTrial: p.id === "crm-trial"
      })),
      dataHealth: (contactsRes.status === "rejected" || conversationsRes.status === "rejected") ? "degraded" : "healthy",
      contacts: enrichedContacts,
      conversations,
      messages: visibleMessages,
      internalNotes: visibleInternalNotes,
      escalations,
      tags: crmFeatureAllowed(effectivePlan, "commercial_tags") ? tags : [],
      contactTags: crmFeatureAllowed(effectivePlan, "commercial_tags") ? contactTags : [],
      viewer: {
        email: access.isMaster ? "" : access.operatorEmail,
        role: access.isMaster ? "master" : (access.memberships.find(m => m.tenant_id === selected)?.role ?? ""),
        allowedTabs: getAllowedTabsForTenant(access, selected),
      }
    });
  } catch {
    return privateJson({ error: "crm_data_unavailable" }, 503);
  }
}
