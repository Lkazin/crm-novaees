import Redis from "ioredis";
import { attendanceQuota, type AttendanceQuota, type AttendanceInput } from "@/lib/crm/attendance-quota";
import type { AgentConfig } from "./config";
import { parseIncoming } from "./parse";
import type { Incoming } from "./parse";
import { resolveIncomingMediaMessage } from "./media";
import { generateAnswer, StoreAiContext, DaySchedule } from "./ai";
import { sendText, EvolutionSendError, sendPresence, typingDurationFor, holdTypingPresence } from "./evolution";
import { splitIntoBubbles, bubbleDelayMs } from "./bubbles";
import { buildOutOfScopeReply, isOutOfScopeRequest, sanitizeAiReply } from "./commercial-guard";
import { selectKnowledgeArticles } from "./knowledge";
import { recordQualityEvent } from "@/lib/crm/quality-events";
import {
  persistOutboundInSupabase,
  fetchConversationContext,
  handoffToHuman,
  resolveChannelForInstance
} from "@/lib/crm/supabase-ingest";
import { detectCustomerEscalation, detectAssistantHandoffCommitment } from "./escalation";
import { getEffectiveTenantPlan, invalidateEffectivePlanCache } from "@/lib/crm/plans";
import { resolveChannelSlot } from "@/lib/crm/whatsapp-slots";
import { resolveDepartmentForRouting, type RoutableOperator } from "@/lib/crm/department-routing";

export type ProcessResult = {
  status: "ignored" | "duplicate" | "disabled" | "sent" | "buffered";
  reason?: string;
};

export const MAX_AI_REPLIES_PER_24H_WINDOW = 25;

/**
 * Mensagem enviada quando a IA falha (provedor fora, resposta vazia, contexto
 * indisponivel). Antes o cliente ficava em silencio e achava que ninguem estava
 * do outro lado; agora recebe uma resposta honesta e o atendimento vai para a
 * equipe.
 */
export const HANDOFF_FAILURE_REPLY = "Não consegui encaminhar sua conversa para a equipe agora. Por favor, tente novamente em instantes.";

export const AI_FAILURE_REPLY =
  "Tive um problema técnico aqui para consultar essa informação. Já chamei uma pessoa da equipe para continuar com você 😊";

export function getBrazilMonthKey(nowDate: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit"
    }).formatToParts(nowDate);
    const y = parts.find(p => p.type === "year")?.value || String(nowDate.getUTCFullYear());
    const m = parts.find(p => p.type === "month")?.value || String(nowDate.getUTCMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  } catch {
    return nowDate.toISOString().slice(0, 7);
  }
}

function matchesAllowedNumber(incoming: string, allowed: string): boolean {
  if (!allowed || allowed === "*" || allowed === "all") return true;
  if (incoming === allowed) return true;
  const normIncoming = incoming.replace(/^55(\d{2})9?(\d{8})$/, "55$1$2");
  const normAllowed = allowed.replace(/^55(\d{2})9?(\d{8})$/, "55$1$2");
  return normIncoming === normAllowed;
}

function parseMinutes(hhmm: string | undefined, fallback: number): number {
  if (!hhmm || typeof hhmm !== "string" || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return fallback;
  const [h, m] = hhmm.trim().split(":").map(n => parseInt(n, 10) || 0);
  return h * 60 + m;
}

function isMinuteInWindow(currentMinutes: number, startMinutes: number, endMinutes: number): boolean {
  if (endMinutes > startMinutes) {
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  } else if (endMinutes < startMinutes) {
    // Overnight schedule (e.g. 18:00 to 02:00)
    return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
  }
  return true;
}

export function isWithinOperatingHours(
  hours?: {
    enabled: boolean;
    timezone?: string;
    openTime?: string;
    closeTime?: string;
    days?: string[];
    schedule?: Record<string, DaySchedule & { intervals?: Array<{ start: string; end: string }> }>;
  },
  nowDate?: Date,
  allowIntervals = true
): boolean {
  if (!hours || !hours.enabled) return true;
  try {
    const now = nowDate ?? new Date();
    const tz = hours.timezone && hours.timezone.trim() ? hours.timezone.trim() : "America/Sao_Paulo";
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
    const parts = formatter.formatToParts(now);
    const dayStr = parts.find(p => p.type === "weekday")?.value?.toLowerCase() || "";
    const rawHour = parseInt(parts.find(p => p.type === "hour")?.value || "0", 10);
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = parseInt(parts.find(p => p.type === "minute")?.value || "0", 10);

    const dayMap: Record<string, string> = {
      sun: "dom", mon: "seg", tue: "ter", wed: "qua", thu: "qui", fri: "sex", sat: "sab"
    };
    const currentDay = dayMap[dayStr] || "seg";
    const currentMinutes = hour * 60 + minute;

    // 1. Check per-day schedule if configured
    if (hours.schedule && typeof hours.schedule === "object" && hours.schedule[currentDay]) {
      const dayConfig = hours.schedule[currentDay];
      if (!dayConfig.enabled) return false;

      const openMin = parseMinutes(dayConfig.openTime || hours.openTime, 0);
      const closeMin = parseMinutes(dayConfig.closeTime || hours.closeTime, 23 * 60 + 59);
      if (!isMinuteInWindow(currentMinutes, openMin, closeMin)) {
        return false;
      }

      // Check interval/break if configured AND allowed by plan (Business/Premium)
      if (allowIntervals) {
        if (dayConfig.hasBreak && dayConfig.breakStart && dayConfig.breakEnd) {
          const breakStartMin = parseMinutes(dayConfig.breakStart, -1);
          const breakEndMin = parseMinutes(dayConfig.breakEnd, -1);
          if (breakStartMin >= 0 && breakEndMin >= 0 && breakEndMin > breakStartMin) {
            if (currentMinutes >= breakStartMin && currentMinutes < breakEndMin) {
              return false;
            }
          }
        }
        if (Array.isArray(dayConfig.intervals) && dayConfig.intervals.length > 0) {
          // Multi-shift open intervals (aligned with ai.ts): open only if within at least one valid shift
          const validShifts = dayConfig.intervals.filter(iv => {
            const s = parseMinutes(iv.start, -1);
            const e = parseMinutes(iv.end, -1);
            return s >= 0 && e >= 0 && e !== s;
          });
          if (validShifts.length > 0) {
            const insideShift = validShifts.some(iv =>
              isMinuteInWindow(currentMinutes, parseMinutes(iv.start, 0), parseMinutes(iv.end, 23 * 60 + 59))
            );
            if (!insideShift) return false;
          }
        }
      }

      return true;
    }

    // 2. Fallback to legacy global days + openTime/closeTime
    if (Array.isArray(hours.days)) {
      if (hours.days.length === 0 || !hours.days.includes(currentDay)) {
        return false;
      }
    }

    const openMinutes = parseMinutes(hours.openTime, 0);
    const closeMinutes = parseMinutes(hours.closeTime, 23 * 60 + 59);
    return isMinuteInWindow(currentMinutes, openMinutes, closeMinutes);
  } catch {
    return true;
  }
}

async function getStoreAiContext(instanceName: string, query?: string): Promise<{
  context?: StoreAiContext;
  isBlocked?: boolean;
  blockedReason?: string;
  channelFound?: boolean;
  tenantId?: string;
  quotaLimit?: number;
  baseQuotaLimit?: number;
  rechargeCreditsBalance?: number;
  isTrial?: boolean;
  quotaUsed?: number;
  quotaPeriod?: string;
  allowAdvancedHours?: boolean;
  teamOperators?: RoutableOperator[];
}> {
  try {
    const url = process.env.CRM_SUPABASE_URL?.trim().replace(/\/$/, "");
    const key = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !key) throw new Error("store_context_not_configured");

    // 1. Resolve channel & tenant by instance_name
    const channel = await resolveChannelForInstance(instanceName).catch(() => null);
    const tenantId = channel?.tenant_id;
    if (!tenantId) throw new Error("store_channel_unresolved");

    // Check if channel is paused (e.g. excess channel suspended on downgrade)
    if (channel?.status === "paused") {
      return { isBlocked: true, blockedReason: "channel_paused_by_plan", channelFound: true, tenantId };
    }

    // 2-5. Fetch tenant, agent, knowledge articles, effective plan & settings in parallel
    const headers = { apikey: key, Authorization: `Bearer ${key}` };
    const [rTenant, rAgent, rArticles, effectivePlan, rSettings] = await Promise.all([
      fetch(`${url}/rest/v1/crm_tenants?id=eq.${tenantId}&select=name,status`, { headers, cache: "no-store" }),
      fetch(`${url}/rest/v1/crm_agents?tenant_id=eq.${tenantId}&limit=1`, { headers, cache: "no-store" }),
      fetch(
        `${url}/rest/v1/crm_knowledge_articles?tenant_id=eq.${tenantId}&status=eq.published&order=updated_at.desc&limit=50`,
        { headers, cache: "no-store" }
      ),
      getEffectiveTenantPlan(tenantId),
      fetch(
        `${url}/rest/v1/crm_tenant_settings?tenant_id=eq.${tenantId}&select=timezone,business_description,official_links&limit=1`,
        { headers, cache: "no-store" }
      )
    ]);

    if (!rTenant.ok) throw new Error("store_status_unavailable");
    const tenants = (await rTenant.json()) as Array<{ name: string; status: string }>;
    if (tenants?.[0]?.status !== "active") {
      return { isBlocked: true, blockedReason: "store_suspended_or_overdue", channelFound: true, tenantId };
    }

    const agents = rAgent.ok
      ? ((await rAgent.json()) as Array<{ label: string; instructions: string; enabled: boolean; provider_route: string }>)
      : [];
    if (agents?.[0] && !agents[0].enabled) {
      return { isBlocked: true, blockedReason: "agent_disabled", channelFound: true, tenantId };
    }

    const articles = rArticles.ok ? ((await rArticles.json()) as Array<{ title: string; body: string }>) : [];
    // Selecao por relevancia (BM25 simplificado) em vez de so recencia: o preco
    // no fim de um artigo longo nao some mais, e editar um artigo irrelevante
    // nao empurra os outros para fora do orcamento de 6.000 caracteres.
    const knowledge = selectKnowledgeArticles(articles, query);
    if (knowledge.skipped.length > 0 || knowledge.truncated.length > 0) {
      console.warn(
        `[crm-ai] base de conhecimento: ${knowledge.used}/${knowledge.total} artigos no prompt`,
        knowledge.truncated.length > 0 ? `cortados: ${knowledge.truncated.join(", ")}` : "",
        knowledge.skipped.length > 0 ? `fora: ${knowledge.skipped.join(", ")}` : ""
      );
    }
    const storeInfo = knowledge.text;

    let operatingHours: StoreAiContext["operatingHours"] = undefined;
    let officialLinks: Record<string, string> | undefined = undefined;
    let quotaLimit = 200;
    let primaryModel = agents?.[0]?.provider_route || undefined;
    let fallbackModel = undefined;
    let teamOperators: RoutableOperator[] = [];

    if (effectivePlan.isSuspended || (effectivePlan.autoBlock && effectivePlan.isOverdue)) {
      return { isBlocked: true, blockedReason: "store_suspended_or_overdue", channelFound: true, tenantId };
    }

    // Verify WhatsApp slot limit on incoming instance
    const slotNumber = resolveChannelSlot(instanceName, tenants?.[0]?.name);
    if (slotNumber > effectivePlan.maxWhatsappConnections) {
      return { isBlocked: true, blockedReason: "channel_paused_by_plan", channelFound: true, tenantId };
    }

    const usedOverBase = Math.max(0, (effectivePlan.quotaUsed || 0) - effectivePlan.quotaLimit);
    quotaLimit = effectivePlan.quotaLimit + usedOverBase + (effectivePlan.rechargeCreditsBalance || 0);

    if (effectivePlan.featureStates?.ai_chat?.state !== "allowed") {
      return { isBlocked: true, blockedReason: "feature_locked", channelFound: true, tenantId };
    }

    const allowAdvancedHours = effectivePlan.featureStates?.business_hours?.state === "allowed";
    const allowBasicHours = allowAdvancedHours || effectivePlan.featureStates?.business_hours_basic?.state === "allowed";

    if (rSettings.ok) {
      const settings = (await rSettings.json()) as Array<{ timezone?: string; business_description: string; official_links?: Record<string, string> }>;
      const dbTimezone = settings[0]?.timezone || "America/Sao_Paulo";
      // Links oficiais: unica fonte de URL que a IA pode citar.
      const rawLinks = settings[0]?.official_links;
      if (rawLinks && typeof rawLinks === "object" && !Array.isArray(rawLinks)) {
        const limpos: Record<string, string> = {};
        for (const [k, v] of Object.entries(rawLinks)) {
          if (typeof v === "string" && /^https?:\/\//i.test(v.trim())) limpos[k] = v.trim();
        }
        if (Object.keys(limpos).length > 0) officialLinks = limpos;
      }
      const rawDesc = settings[0]?.business_description ?? "";
      if (rawDesc.startsWith("{")) {
        try {
          const parsed = JSON.parse(rawDesc);
          if (parsed.ai_settings?.operatingHours && allowBasicHours) {
            const rawHours = parsed.ai_settings.operatingHours;
            // If plan only has basic hours (Start), strip advanced intervals/breaks
            let cleanSchedule = rawHours.schedule;
            if (!allowAdvancedHours && cleanSchedule && typeof cleanSchedule === "object") {
              cleanSchedule = { ...cleanSchedule };
              for (const k of Object.keys(cleanSchedule)) {
                cleanSchedule[k] = {
                  ...cleanSchedule[k],
                  hasBreak: false,
                  intervals: [],
                  breakStart: undefined,
                  breakEnd: undefined
                };
              }
            }
            operatingHours = {
              timezone: dbTimezone,
              ...rawHours,
              schedule: cleanSchedule
            };
          }
          if (parsed.ai_settings?.primaryModel) primaryModel = parsed.ai_settings.primaryModel;
          if (parsed.ai_settings?.fallbackModel && effectivePlan.featureStates?.model_fallback?.state === "allowed") {
            fallbackModel = parsed.ai_settings.fallbackModel;
          }
          if (Array.isArray(parsed.teamOperators)) {
            teamOperators = (parsed.teamOperators as Array<Record<string, unknown>>)
              .filter((op) => typeof op?.id === "string" && op.status !== "revoked")
              .map((op) => ({
                id: String(op.id),
                name: typeof op.name === "string" && op.name.trim() ? op.name.trim() : "Operador",
                role: typeof op.role === "string" ? op.role : "agent",
                status: typeof op.status === "string" ? op.status : "active",
                department: typeof op.department === "string" ? op.department : "geral",
                departmentLabel: typeof op.departmentLabel === "string" ? op.departmentLabel : undefined,
              }));
          }
        } catch (err) {
          // JSON de settings corrompido fazia a IA cair no modelo padrao sem aviso.
          console.error("[crm-ai] ai_settings invalido, usando padroes:", err instanceof Error ? err.message : String(err));
        }
      }
    }

    return {
      channelFound: true,
      tenantId,
      baseQuotaLimit: effectivePlan.quotaLimit,
      rechargeCreditsBalance: effectivePlan.rechargeCreditsBalance || 0,
      quotaLimit,
      isTrial: effectivePlan.isTrial,
      quotaUsed: effectivePlan.quotaUsed || 0,
      quotaPeriod: effectivePlan.quotaPeriod,
      allowAdvancedHours,
      teamOperators,
      context: {
        storeName: tenants?.[0]?.name,
        agentLabel: agents?.[0]?.label || "Assistente Virtual",
        instructions: agents?.[0]?.instructions,
        storeInfo,
        primaryModel,
        fallbackModel,
        allowFallback: effectivePlan.featureStates?.model_fallback?.state === "allowed",
        aiTier: effectivePlan.aiTier,
        operatingHours,
        officialLinks
      }
    };
  } catch (err) {
    console.warn(`[crm-ai] getStoreAiContext failed for ${instanceName}:`, err instanceof Error ? err.message : String(err));
    return { isBlocked: true, blockedReason: "store_context_unavailable" };
  }
}

export async function processWebhook(
  payload: unknown,
  cfg: AgentConfig,
  deps: {
    redis?: Redis;
    quota?: AttendanceQuota;
    generate?: typeof generateAnswer;
    send?: (...args: Parameters<typeof sendText>) => Promise<{ messageId?: string } | void>;
    holdTyping?: (number: string, cfg: AgentConfig, instance?: string) => Promise<() => void>;
    // Espera injetavel: em producao e o setTimeout normal; nos testes e zero, para
    // a suite nao pagar 1,4s de debounce + 6s de "digitando" em cada caso.
    wait?: (ms: number) => Promise<void>;
    sendPresence?: typeof sendPresence;
    maySend?: (incoming: Incoming) => Promise<boolean>;
    getStoreContext?: (instanceName: string, query?: string) => Promise<Awaited<ReturnType<typeof getStoreAiContext>>>;
    fetchConvContext?: typeof fetchConversationContext;
    handoff?: typeof handoffToHuman;
    nowDate?: Date;
    resolvedIncoming?: Incoming;
  } = {},
): Promise<ProcessResult> {
  const incoming = deps.resolvedIncoming || parseIncoming(payload) || await resolveIncomingMediaMessage(payload, {
    evolutionUrl: cfg.evolutionUrl,
    evolutionKey: cfg.evolutionKey,
    aiUrl: cfg.aiUrl,
    aiKey: cfg.aiKey
  });
  if (!incoming) return { status: "ignored", reason: "unsupported_event" };

  if (!matchesAllowedNumber(incoming.number, cfg.allowedNumber)) return { status: "ignored", reason: "number_not_allowed" };
  if (!cfg.sendEnabled) return { status: "disabled", reason: "reply_switch_off" };
  const storeCtx = await (deps.getStoreContext ?? getStoreAiContext)(incoming.instance, incoming.text);
  const {
    context = {},
    isBlocked,
    blockedReason,
    tenantId,
    baseQuotaLimit,
    rechargeCreditsBalance = 0,
    quotaLimit,
    isTrial,
    quotaUsed = 0,
    quotaPeriod,
    allowAdvancedHours = false,
    teamOperators = []
  } = storeCtx;
  if (isBlocked || !tenantId) return { status: "disabled", reason: blockedReason || "store_context_unavailable" };
  const quotaStore = deps.quota ?? attendanceQuota();

  const redis = deps.redis ?? new Redis(cfg.redisUrl, { maxRetriesPerRequest: 1, connectTimeout: 3000, lazyConnect: true });
  const ownsClient = !deps.redis;
  const doneKey = `crm:lab:done:${incoming.instance}:${incoming.id}`;
  const inflightKey = `crm:lab:inflight:${incoming.instance}:${incoming.id}`;
  const bufferKey = `crm:buf:${incoming.instance}:${incoming.number}`;
  const debounceKey = `crm:dblock:${incoming.instance}:${incoming.number}`;
  // Trava de turno: enquanto a IA esta gerando/enviando para este contato,
  // mensagens novas so entram no buffer e NAO disparam outro ciclo. Sem isso,
  // "Delivery" + "Premium" em 2s geravam DUAS respostas com o mesmo conteudo
  // (visto em 13/11 18:10:34 e 18:10:38), porque a segunda mensagem chegava
  // depois que o leader ja tinha consumido o buffer.
  const turnKey = `crm:turn:${incoming.instance}:${incoming.number}`;

  try {
    if (ownsClient) await redis.connect();

    // 1. Anti-duplication check: if exact message was already processed or is currently in flight
    if (await redis.exists(doneKey)) return { status: "duplicate" };
    if (incoming.id) {
      const isNew = await redis.set(inflightKey, "1", "EX", 60, "NX");
      if (isNew !== "OK") return { status: "duplicate" };
    }

    // 2. Add message to buffer for this contact (180s TTL exceeds 45s AI deadline so follow-ups never expire mid-turn)
    await redis.rpush(bufferKey, JSON.stringify({ id: incoming.id, text: incoming.text }));
    await redis.expire(bufferKey, 180);

    // 3. Try to acquire debounce leader lock (waits to group consecutive messages)
    const isLeader = await redis.set(debounceKey, "1", "EX", 10, "NX");
    if (isLeader !== "OK") {
      return { status: "buffered" };
    }
    // Uma resposta em voo por conversa. A segunda mensagem do cliente fica no
    // buffer e e consumida pelo follow-up do turno que ja esta rodando.
    const turnFree = await redis.set(turnKey, "1", "EX", 120, "NX");
    if (turnFree !== "OK") {
      await redis.del(debounceKey).catch(() => {});
      return { status: "buffered" };
    }

    const wait = deps.wait ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));

    // 4. Leader worker: wait 400ms to group rapid consecutive typing without excessive latency
    await wait(400);

    try {
      // 5. Collect all buffered messages for this user atomically via Lua script
      const popBufferedRaw = async (): Promise<string[]> => {
        try {
          const clientWithEval = redis as unknown as { eval?: (script: string, numKeys: number, ...args: (string | number)[]) => Promise<unknown> };
          if (typeof clientWithEval.eval === "function") {
            const evalResult = await clientWithEval.eval(
              "local msgs = redis.call('LRANGE', KEYS[1], 0, -1); redis.call('DEL', KEYS[1]); return msgs;",
              1,
              bufferKey
            );
            if (Array.isArray(evalResult)) return evalResult as string[];
          }
        } catch {}
        const list = await redis.lrange(bufferKey, 0, -1);
        if (list.length > 0) await redis.del(bufferKey);
        return list;
      };

      const rawList = await popBufferedRaw();

      const items: Array<{ id: string; text: string }> = [];
      for (const item of rawList) {
        try {
          items.push(JSON.parse(item));
        } catch {
          items.push({ id: incoming.id, text: item });
        }
      }
      if (items.length === 0 && incoming.id) {
        items.push({ id: incoming.id, text: incoming.text });
      }

      const clearInflightItems = async (list: Array<{ id: string; text: string }> = items) => {
        for (const it of list) {
          if (it.id) {
            await redis.del(`crm:lab:inflight:${incoming.instance}:${it.id}`).catch(() => {});
          }
        }
      };

      const markItemsDone = async (list: Array<{ id: string; text: string }> = items) => {
        for (const it of list) {
          if (it.id) {
            await redis.set(`crm:lab:done:${incoming.instance}:${it.id}`, "sent", "EX", 86_400);
            await redis.del(`crm:lab:inflight:${incoming.instance}:${it.id}`);
          }
        }
      };

      const performEscalation = async (
        esc: ReturnType<typeof detectCustomerEscalation>,
        escText: string,
        escItems: Array<{ id: string; text: string }>
      ) => {
        // Checa permissao de envio ANTES de mudar a conversa para mode="human",
        // senao outboundAllowed enxerga o proprio handoff e bloqueia o aviso ao cliente.
        if (deps.maySend && !(await deps.maySend(incoming))) {
          await markItemsDone(escItems);
          return false;
        }
        const urgent = esc.isEscalation && (esc.sentiment === "urgent" || esc.sentiment === "frustrated");
        const routed = resolveDepartmentForRouting({
          text: escText,
          escalationCategory: esc.category,
          operators: teamOperators,
          forceHandoff: true,
        });
        const finalReason = routed.matched && routed.handoffReason
          ? `${routed.handoffReason}${esc.reason ? ` · ${esc.reason}` : ""}`
          : (esc.reason || "Solicitação de atendimento humano");

        const convId = await (deps.handoff ?? handoffToHuman)(
          incoming.instance,
          incoming.number,
          urgent,
          finalReason,
          routed.operatorId
        ).catch(() => null);

        if (convId) {
          try {
            await redis.set(
              `crm:escalation:${convId}`,
              JSON.stringify({
                category: esc.category,
                reason: finalReason,
                sentiment: esc.sentiment || "neutral",
                priority: urgent ? "urgent" : "high",
                assignedOperatorId: routed.operatorId,
                assignedOperatorName: routed.operatorName,
                departmentLabel: routed.departmentLabel,
                text: escText.slice(0, 300),
                timestamp: new Date().toISOString()
              }),
              "EX",
              86400 * 7
            );
          } catch {}
        }

        const personalizedReply =
          esc.category !== "legal" && routed.matched && routed.customerReply
            ? routed.customerReply
            : esc.customerReply || "Claro! 😊 Vou encaminhar nossa conversa para um atendente da equipe, que continuará com você.";
        const escalationReply = !convId ? HANDOFF_FAILURE_REPLY : personalizedReply;
        await (deps.send ?? sendText)(incoming.number, escalationReply, cfg, incoming.instance);
        await markItemsDone(escItems);
        try {
          await persistOutboundInSupabase(incoming.instance, incoming.number, escalationReply);
        } catch (err) {
          // A mensagem saiu para o cliente mas nao entrou no historico: sem log,
          // o painel mostra a conversa sem essa resposta e ninguem percebe.
          console.error("[crm-ai] resposta de escalonamento enviada mas nao persistida:", err instanceof Error ? err.message : String(err));
        }
        return true;
      };

      const combinedText = items.map(it => it.text.trim()).filter(Boolean).join("\n") || incoming.text;

      // 6. Fetch conversation context first so escalation can also recognize confirmations
      // (e.g. "Faça", "Sim") to a human-handoff offer in the previous assistant message.
      const convContext = await (deps.fetchConvContext ?? fetchConversationContext)(incoming.instance, incoming.number, 10);
      if (convContext.channelStatus === "paused") {
        await clearInflightItems();
        return { status: "disabled", reason: "channel_paused_by_plan" };
      }

      const lastAssistantMsg = [...(convContext.history ?? [])]
        .reverse()
        .find(m => m.role === "assistant")?.content;
      const escalation = detectCustomerEscalation(combinedText, lastAssistantMsg);
      const isUrgent = escalation.isEscalation && (escalation.sentiment === "urgent" || escalation.sentiment === "frustrated");

      if (convContext.mode === "human") {
        // Exclusively human attendance: NEVER consumes AI quota!
        if (isUrgent && convContext.conversationId) {
          try {
            await redis.set(
              `crm:escalation:${convContext.conversationId}`,
              JSON.stringify({
                category: escalation.category,
                reason: escalation.reason,
                sentiment: escalation.sentiment,
                priority: "urgent",
                text: combinedText.slice(0, 300),
                timestamp: new Date().toISOString()
              }),
              "EX",
              86400 * 7
            );
          } catch {}
        }
        await clearInflightItems();
        return { status: "disabled", reason: "conversation_in_human_mode" };
      }

      // 8. If in AI mode and escalation, human request, OR explicit department/operator transfer request was detected -> hand off without charging AI quota
      const directDeptTransfer =
        !escalation.isEscalation && teamOperators.length > 0
          ? resolveDepartmentForRouting({
              text: combinedText,
              operators: teamOperators,
              forceHandoff: false,
            })
          : null;

      if (escalation.isEscalation || (directDeptTransfer?.matched && directDeptTransfer.explicitRequest)) {
        const effectiveEscalation = escalation.isEscalation
          ? escalation
          : {
              isEscalation: true,
              category: "human_request" as const,
              sentiment: "neutral" as const,
              reason: directDeptTransfer?.handoffReason || "Transferência para setor solicitado",
              customerReply: directDeptTransfer?.customerReply || undefined,
            };
        const escalationSent = await performEscalation(effectiveEscalation, combinedText, items);
        if (!escalationSent) {
          return { status: "disabled", reason: "tenant_or_conversation_blocked" };
        }
        return { status: "sent", reason: `escalated_${effectiveEscalation.category || "human"}` };
      }

      // 9. Operating hours check (respecting basic vs advanced hours)
      const now = deps.nowDate ?? new Date();
      if (context.operatingHours && !isWithinOperatingHours(context.operatingHours, now, allowAdvancedHours)) {
        const sendAbsence = context.operatingHours.sendClosedMessage !== false;
        const closedMsg = (context.operatingHours.closedMessage ?? "").trim();
        if (sendAbsence && closedMsg && (!deps.maySend || (await deps.maySend(incoming)))) {
          const closedNoticeKey = `crm:closed_notice:${incoming.instance}:${incoming.number}`;
          const shouldSendNotice = await redis.set(closedNoticeKey, "1", "EX", 21600, "NX"); // 6h cooldown
          if (shouldSendNotice === "OK") {
            const noticeOut = await (deps.send ?? sendText)(incoming.number, closedMsg, cfg, incoming.instance);
            try {
              const extId = noticeOut && typeof noticeOut === "object" && "messageId" in noticeOut ? noticeOut.messageId : undefined;
              await persistOutboundInSupabase(incoming.instance, incoming.number, closedMsg, extId);
            } catch (err) {
              console.error("[crm-ai] aviso de encerramento enviado mas nao persistido:", err instanceof Error ? err.message : String(err));
            }
          }
        }
        await clearInflightItems();
        return { status: "disabled", reason: "outside_operating_hours" };
      }

      // PostgreSQL charges each accepted AI reply. Redis only projects usage and the 24h anti-loop guard.
      const sessionKey = `crm:session:${tenantId}:${incoming.number}`;
      const sessionMsgsKey = `crm:session_msgs:${tenantId}:${incoming.number}`;
      if (await redis.exists(sessionKey) && Number(await redis.get(sessionMsgsKey) || 0) >= MAX_AI_REPLIES_PER_24H_WINDOW) {
        await (deps.handoff ?? handoffToHuman)(incoming.instance, incoming.number, false, "Limite de segurança de respostas automáticas na janela de 24h atingido");
        await clearInflightItems();
        return { status: "disabled", reason: "session_message_cap_handoff" };
      }

      // 11. Attach conversation history and continuity state to context
      context.history = convContext.history;
      context.isReturningAfterClosed = convContext.isReturningAfterClosed;
      // Identidade para o registro de custo por resposta (crm_ai_usage_events).
      context.tenantId = tenantId;
      context.conversationId = convContext.conversationId;

      if (deps.maySend && !(await deps.maySend(incoming))) {
        await clearInflightItems();
        return { status: "disabled", reason: "tenant_or_conversation_blocked" };
      }

      if (!Number.isInteger(quotaLimit) || quotaLimit! < 0) {
        await clearInflightItems();
        return { status: "disabled", reason: "invalid_quota_limit" };
      }
      const input: AttendanceInput = { tenantId, phone: incoming.number, instance: incoming.instance, messageIds: [...new Set([...items.map(item => item.id), incoming.id].filter(Boolean))], limit: quotaLimit!, floor: quotaUsed, floorPeriod: quotaPeriod, isTrial: Boolean(isTrial), now };
      const reservation = await quotaStore.reserve(input);
      if (reservation.reason === "message_already_processed") {
        await markItemsDone();
        return { status: "duplicate" };
      }
      if (!reservation.allowed || !reservation.token) {
        await clearInflightItems();
        return { status: "disabled", reason: reservation.reason || "quota_exceeded" };
      }
      let accepted = false;
      let sendStarted = false;
      let rejected = false;
      let sentBubbleCount = 0;
      // Declarado aqui para o finally abaixo conseguir desligar o "digitando"
      // em QUALQUER saida (erro, bloqueio, sem franquia), nao so no caminho feliz.
      let stopTyping: (() => void) | null = null;
      try {
        const genStartMs = Date.now();
        let answer = "";
        let commercialGuardHandedOff = false;

        if (isOutOfScopeRequest(combinedText, context)) {
          answer = buildOutOfScopeReply(context.storeName);
        } else {
          // "digitando..." enquanto a IA pensa. Sem isso o cliente fica 3-8s no
          // silêncio e acha que ninguém está do outro lado.
          try {
            stopTyping = await (deps.holdTyping ?? holdTypingPresence)(incoming.number, cfg, incoming.instance);
          } catch {
            // Falha transitória de presença visual não deve impedir o atendimento
          }
          const rawAnswer = await (deps.generate ?? generateAnswer)(combinedText, cfg, context).catch((err: unknown) => {
            // Provedor fora, timeout ou resposta vazia: o cliente nao pode ficar
            // no silencio. Loga o motivo e cai na mensagem de fallback abaixo.
            console.error("[crm-ai] falha ao gerar resposta:", err instanceof Error ? err.message : String(err));
            return "";
          });
          const generated = (rawAnswer ?? "").trim();
          if (!generated) {
            try { stopTyping?.(); } catch { /* ignore */ }
            stopTyping = null;
            if (deps.maySend && !(await deps.maySend(incoming))) {
              await clearInflightItems();
              return { status: "disabled", reason: "tenant_or_conversation_blocked" };
            }
            const transferred = await (deps.handoff ?? handoffToHuman)(
              incoming.instance,
              incoming.number,
              false,
              "Falha ou indisponibilidade da IA ao responder — encaminhado para equipe"
            ).catch(() => null);
            const failureReply = transferred ? AI_FAILURE_REPLY : HANDOFF_FAILURE_REPLY;
            await (deps.send ?? sendText)(incoming.number, failureReply, cfg, incoming.instance);
            await markItemsDone();
            try {
              await persistOutboundInSupabase(incoming.instance, incoming.number, failureReply);
            } catch (err) {
              console.error("[crm-ai] fallback de falha enviado mas nao persistido:", err instanceof Error ? err.message : String(err));
            }
            return { status: "sent", reason: "ai_failure_fallback" };
          }
          // Guarda comercial: avalia a resposta ANTES do envio. Preco fora da base
          // troca a resposta inteira por uma confirmacao humana; link inventado e
          // removido do texto. Toda violacao vira evento de qualidade.
          answer = generated;
          try {
            const sanitized = sanitizeAiReply({
              reply: generated,
              allowedText: context?.storeInfo ?? "",
              officialLinks: context?.officialLinks
            });
            answer = sanitized.reply;
            for (const kind of sanitized.violations) {
              await recordQualityEvent({
                tenantId,
                conversationId: convContext.conversationId,
                kind,
                detail: { replyChars: generated.length, blocked: sanitized.blocked, removedUrls: sanitized.removedUrls.length }
              });
            }
            if (sanitized.blocked) {
              console.warn("[crm-ai] resposta bloqueada pela guarda comercial:", sanitized.violations.join(","));
              const transferred = await (deps.handoff ?? handoffToHuman)(
                incoming.instance,
                incoming.number,
                false,
                "Informação comercial não confirmada na base — encaminhado para equipe"
              ).catch(() => null);
              commercialGuardHandedOff = Boolean(transferred);
              if (!transferred) answer = HANDOFF_FAILURE_REPLY;
            }
          } catch {
            // Metrica nunca derruba atendimento.
          }
        }
        if (deps.maySend && !(await deps.maySend(incoming))) {
          await clearInflightItems();
          return { status: "disabled", reason: "tenant_or_conversation_blocked" };
        }
        await quotaStore.dispatch(input, reservation.token);
        sendStarted = true;
        // Desconta o tempo que a LLM ja passou digitando para evitar espera dupla,
        // encerra o "digitando..." continuo antes de entregar a primeira bolha e
        // garante `paused` ao final de multiplas bolhas.
        const elapsedMs = Date.now() - genStartMs;
        // Uma resposta humana no WhatsApp vem em 1-3 bolhas, nao num bloco so.
        // O split e conservador: resposta curta continua inteira.
        const bubbles = splitIntoBubbles(answer);
        let sendOutcome: { messageId?: string } | void = undefined;
        let bubblePresenceInflight: Promise<unknown> | null = null;
        const sentBubbles: string[] = [];
        try {
          for (let i = 0; i < bubbles.length; i++) {
            const bubble = bubbles[i];
            // B1: o bloqueio do tenant/conversa pode cair no meio da resposta.
            // Checar antes de cada bolha evita entregar as partes restantes.
            if (i > 0 && deps.maySend && !(await deps.maySend(incoming))) {
              console.warn("[crm-ai] resposta interrompida entre bolhas: tenant/conversa bloqueado");
              break;
            }
            if (i > 0) {
              // Entre bolhas: sinal curto sem bloquear HTTP e pausa curta.
              bubblePresenceInflight = (deps.sendPresence ?? sendPresence)(
                incoming.number,
                "composing",
                cfg,
                incoming.instance,
                1200
              ).catch(() => {});
              await wait(Math.min(700, bubbleDelayMs(bubble)));
            } else {
              const remainingFirstWait = Math.max(0, Math.min(350, typingDurationFor(bubble) - elapsedMs));
              if (remainingFirstWait > 0) {
                await wait(remainingFirstWait);
              }
              try { stopTyping?.(); } catch { /* ignore */ }
              stopTyping = null; // o finally nao precisa desligar de novo
            }
            const outcome = await (deps.send ?? sendText)(incoming.number, bubble, cfg, incoming.instance);
            sentBubbles.push(bubble);
            sentBubbleCount = sentBubbles.length;
            if (i === 0) sendOutcome = outcome;
          }
        } catch (error) {
          rejected = error instanceof EvolutionSendError && error.outcome === "rejected";
          if (sentBubbles.length > 0) {
            try {
              await persistOutboundInSupabase(incoming.instance, incoming.number, sentBubbles.join("\n\n"));
              await markItemsDone();
            } catch {}
          }
          throw error;
        } finally {
          if (bubblePresenceInflight) {
            void bubblePresenceInflight.finally(() => {
              void (deps.sendPresence ?? sendPresence)(incoming.number, "paused", cfg, incoming.instance, 0).catch(() => {});
            });
          }
        }
        accepted = true;
        // Failed or uncertain commit keeps its durable reservation; never silently refund an accepted send.
        const committed = await quotaStore.commit(input, reservation.token);
        try {
          const quotaKey = committed.period === "trial" ? `crm:quota:trial:${tenantId}` : `crm:quota:${tenantId}:${committed.period}`;
          await redis.set(quotaKey, String(committed.used));
          if (baseQuotaLimit && committed.used > baseQuotaLimit && rechargeCreditsBalance > 0) {
            await redis.incr(`crm:recharges:consumed:${tenantId}`);
          }
          if (!await redis.exists(sessionKey)) {
            await redis.set(sessionKey, "1", "EX", 86400);
            await redis.set(sessionMsgsKey, "1", "EX", 86400);
          } else {
            await redis.set(sessionMsgsKey, String(Number(await redis.get(sessionMsgsKey) || 0) + 1), "EX", 86400);
          }
          await invalidateEffectivePlanCache(tenantId, deps.redis);
        } catch { /* Projection failure never discards durable usage. */ }
        await markItemsDone();
        try {
          const externalId = (sendOutcome && typeof sendOutcome === "object" && "messageId" in sendOutcome)
            ? sendOutcome.messageId
            : undefined;
          const deliveredText = sentBubbles.length > 0 ? sentBubbles.join("\n\n") : bubbles.join("\n\n");
          await persistOutboundInSupabase(incoming.instance, incoming.number, deliveredText, externalId);
        } catch {}

        // Rede de seguranca: se a propria IA prometeu encaminhar/transferir para um
        // consultor/atendente humano na resposta enviada, efetiva o handoff no banco
        // imediatamente (mode="human", status="pending", crm_handoffs) para travar
        // a IA e impedir que o encerramento automatico dispare.
        let aiCommittedHandoff = commercialGuardHandedOff;
        if (!aiCommittedHandoff && detectAssistantHandoffCommitment(answer)) {
          aiCommittedHandoff = true;
          const aiRouted = resolveDepartmentForRouting({
            text: `${combinedText}\n${answer}`,
            operators: teamOperators,
            forceHandoff: true,
          });
          const aiHandoffReason = aiRouted.matched && aiRouted.handoffReason
            ? aiRouted.handoffReason
            : "IA encaminhou atendimento para equipe humana";
          const handoffConvId = await (deps.handoff ?? handoffToHuman)(
            incoming.instance,
            incoming.number,
            false,
            aiHandoffReason,
            aiRouted.operatorId
          ).catch(() => null);
          if (handoffConvId) {
            try {
              await redis.set(
                `crm:escalation:${handoffConvId}`,
                JSON.stringify({
                  category: "human_request",
                  reason: aiHandoffReason,
                  sentiment: "neutral",
                  priority: "high",
                  assignedOperatorId: aiRouted.operatorId,
                  assignedOperatorName: aiRouted.operatorName,
                  departmentLabel: aiRouted.departmentLabel,
                  text: combinedText.slice(0, 300),
                  timestamp: new Date().toISOString()
                }),
                "EX",
                86400 * 7
              );
            } catch {}
          }
        }

        // 12. Queue drain: check if consecutive messages arrived while AI was generating/sending
        let followUpContextHistory = [...(context.history ?? []), { role: "user" as const, content: combinedText }, { role: "assistant" as const, content: answer }];
        if (!aiCommittedHandoff) try {
          const hasLlen = typeof (redis as unknown as { llen?: unknown }).llen === "function";
          for (let drainPass = 0; hasLlen && drainPass < 3; drainPass++) {
            const remainingCount = await redis.llen(bufferKey);
            if (remainingCount <= 0) break;
            const extraRaw = await popBufferedRaw();
            if (extraRaw.length === 0) break;
            const extraItems: Array<{ id: string; text: string }> = [];
            for (const it of extraRaw) {
              try { extraItems.push(JSON.parse(it)); } catch { extraItems.push({ id: "", text: it }); }
            }
            const extraText = extraItems.map(it => it.text.trim()).filter(Boolean).join("\n");
            if (!extraText) {
              await clearInflightItems(extraItems);
              continue;
            }
            if (deps.maySend && !(await deps.maySend(incoming))) {
              await clearInflightItems(extraItems);
              break;
            }
            const lastDrainAssistantMsg = [...followUpContextHistory]
              .reverse()
              .find(m => m.role === "assistant")?.content;
            const extraEscalation = detectCustomerEscalation(extraText, lastDrainAssistantMsg);
            if (extraEscalation.isEscalation) {
              await performEscalation(extraEscalation, extraText, extraItems);
              break;
            }
            if (Number(await redis.get(sessionMsgsKey) || 0) >= MAX_AI_REPLIES_PER_24H_WINDOW) {
              await (deps.handoff ?? handoffToHuman)(incoming.instance, incoming.number, false, "Limite de segurança de respostas automáticas na janela de 24h atingido").catch(() => null);
              await clearInflightItems(extraItems);
              break;
            }
            const followUpInput: AttendanceInput = {
              ...input,
              messageIds: [...new Set(extraItems.map(it => it.id).filter(Boolean))],
            };
            if (followUpInput.messageIds.length === 0) {
              followUpInput.messageIds = [`drain:${Date.now()}:${drainPass}`];
            }
            const followRes = await quotaStore.reserve(followUpInput);
            if (!followRes.allowed || !followRes.token) {
              await clearInflightItems(extraItems);
              break;
            }
            let followSent = false;
            // Quantas bolhas do follow-up realmente chegaram ao cliente. Sem isso,
            // uma falha na 2a bolha libera a franquia inteira mesmo com a 1a entregue.
            let followBubblesSent = 0;
            try {
              const turnCtx: StoreAiContext = { ...context, history: followUpContextHistory };
              let followUp = "";
              if (isOutOfScopeRequest(extraText, turnCtx)) {
                followUp = buildOutOfScopeReply(turnCtx.storeName);
              } else {
                const rawFollowUp = await (deps.generate ?? generateAnswer)(extraText, cfg, turnCtx).catch((err: unknown) => {
                  console.error("[crm-ai] falha no follow-up:", err instanceof Error ? err.message : String(err));
                  return "";
                });
                const followUpGuard = sanitizeAiReply({
                  reply: (rawFollowUp ?? "").trim(),
                  allowedText: context?.storeInfo ?? "",
                  officialLinks: context?.officialLinks
                });
                for (const kind of followUpGuard.violations) {
                  await recordQualityEvent({
                    tenantId,
                    conversationId: convContext.conversationId,
                    kind,
                    detail: { replyChars: (rawFollowUp ?? "").length, blocked: followUpGuard.blocked, followUp: true }
                  }).catch(() => {});
                }
                followUp = followUpGuard.reply.trim();
                if (followUpGuard.blocked) {
                  const transferred = await (deps.handoff ?? handoffToHuman)(incoming.instance, incoming.number, false, "Informação comercial não confirmada no follow-up").catch(() => null);
                  if (!transferred) followUp = HANDOFF_FAILURE_REPLY;
                }
              }
              if (!followUp) {
                const transferred = await (deps.handoff ?? handoffToHuman)(incoming.instance, incoming.number, false, "Falha da IA no follow-up — encaminhado para equipe").catch(() => null);
                const failureReply = transferred ? AI_FAILURE_REPLY : HANDOFF_FAILURE_REPLY;
                await (deps.send ?? sendText)(incoming.number, failureReply, cfg, incoming.instance);
                await persistOutboundInSupabase(incoming.instance, incoming.number, failureReply);
                await markItemsDone(extraItems);
                break;
              }
              await quotaStore.dispatch(followUpInput, followRes.token);
              const followUpBubbles = splitIntoBubbles(followUp);
              let firstOutcome: { messageId?: string } | void = undefined;
              for (let bi = 0; bi < followUpBubbles.length; bi++) {
                // B1: bloqueio do tenant/conversa pode mudar entre as bolhas. Sem esta
                // checagem, uma loja bloqueada no meio da resposta continuava recebendo
                // as partes restantes.
                if (bi > 0 && deps.maySend && !(await deps.maySend(incoming))) {
                  console.warn("[crm-ai] follow-up interrompido entre bolhas: tenant/conversa bloqueado");
                  break;
                }
                const out = await (deps.send ?? sendText)(incoming.number, followUpBubbles[bi], cfg, incoming.instance);
                followBubblesSent = bi + 1;
                if (bi === 0) firstOutcome = out;
              }
              followSent = true;
              const followCommitted = await quotaStore.commit(followUpInput, followRes.token);
              try {
                const fQuotaKey = followCommitted.period === "trial" ? `crm:quota:trial:${tenantId}` : `crm:quota:${tenantId}:${followCommitted.period}`;
                await redis.set(fQuotaKey, String(followCommitted.used));
                await redis.set(sessionMsgsKey, String(Number(await redis.get(sessionMsgsKey) || 0) + 1), "EX", 86400);
              } catch {}
              await markItemsDone(extraItems);
              const extId = firstOutcome && typeof firstOutcome === "object" && "messageId" in firstOutcome ? firstOutcome.messageId : undefined;
              const deliveredFollowUp = followUpBubbles.slice(0, Math.max(1, followBubblesSent)).join("\n\n");
              await persistOutboundInSupabase(incoming.instance, incoming.number, deliveredFollowUp, extId);
              followUpContextHistory = [...followUpContextHistory, { role: "user", content: extraText }, { role: "assistant", content: followUp }];
              if (detectAssistantHandoffCommitment(followUp)) {
                const handoffConvId = await (deps.handoff ?? handoffToHuman)(
                  incoming.instance,
                  incoming.number,
                  false,
                  "IA encaminhou atendimento para equipe humana"
                ).catch(() => null);
                if (handoffConvId) {
                  try {
                    await redis.set(
                      `crm:escalation:${handoffConvId}`,
                      JSON.stringify({
                        category: "human_request",
                        reason: "IA encaminhou atendimento para equipe humana",
                        sentiment: "neutral",
                        priority: "high",
                        text: extraText.slice(0, 300),
                        timestamp: new Date().toISOString()
                      }),
                      "EX",
                      86400 * 7
                    );
                  } catch {}
                }
                break;
              }
            } finally {
              // So devolve a franquia quando NADA saiu. Se ao menos uma bolha chegou
              // ao cliente, a reserva fica (mesma regra do fluxo principal).
              if (!followSent && followBubblesSent === 0) {
                await quotaStore.release(followUpInput, followRes.token).catch(() => {});
              }
              if (!followSent) {
                await clearInflightItems(extraItems);
              }
            }
          }
        } catch (drainErr) {
          console.error("[crm-ai] erro no queue drain:", drainErr instanceof Error ? drainErr.message : String(drainErr));
        }

        return { status: "sent" };
      } finally {
        // Presenca visual nunca pode ficar orfa: se o envio falhou ou o turno
        // foi bloqueado, o cliente nao pode continuar vendo "digitando...".
        try { stopTyping?.(); } catch { /* presenca visual nunca bloqueia */ }
        // Unknown provider outcome stays reserved for reconciliation. Confirmed rejection or
        // failure before starting provider I/O can safely release without charging.
        if (!accepted && sentBubbleCount === 0 && (!sendStarted || rejected)) await quotaStore.release(input, reservation.token);
      }
    } finally {
      try {
        await redis.del(debounceKey);
        await redis.del(turnKey);
      } catch {}
    }
  } catch (err) {
    console.error("[processor-error]", err);
    if (incoming.id) {
      await redis.del(inflightKey).catch(() => {});
    }
    throw err;
  } finally {
    if (ownsClient) redis.disconnect();
  }
}
