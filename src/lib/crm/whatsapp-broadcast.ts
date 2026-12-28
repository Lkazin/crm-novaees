import "server-only";
import crypto from "node:crypto";
import { getRedis, getSupabaseConfig } from "./plans";
import { patchCrmConfig } from "./tenant-access";
import { resolveMasterOwnTenant } from "./master-own-tenant";
import {
  buildBrazilianWhatsappCandidates,
  normalizePhone,
  resolveOfficialConnectedWhatsappInstances,
} from "./recovery-store";
import { canonicalPhoneKey, getCachedContactLid } from "./whatsapp-lid";
import { normalizeLocalServiceUrl } from "@/lib/runtime-url";

export type BroadcastScope = "master" | "tenant";
export type BroadcastStatus = "running" | "paused" | "completed" | "cancelled" | "failed";
export type BroadcastRecipientStatus = "pending" | "sent" | "failed" | "skipped_optout";

export interface BroadcastRecipient {
  phone: string;
  name: string;
  company?: string;
  plan?: string;
  status: BroadcastRecipientStatus;
  sentAt?: string;
  error?: string;
  instanceUsed?: string;
}

export interface BroadcastCampaign {
  id: string;
  scope: BroadcastScope;
  ownerId: string;
  title: string;
  messageTemplate: string;
  instanceName?: string;
  audienceLabel: string;
  minDelaySec: number;
  maxDelaySec: number;
  batchSize: number;
  batchPauseSec: number;
  riskAcceptedAt?: string;
  riskAcceptedBy?: string;
  status: BroadcastStatus;
  pauseReason?: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  nextSendAt?: string;
  totalCount: number;
  sentCount: number;
  failedCount: number;
  skippedOptOutCount: number;
  recipients: BroadcastRecipient[];
}

export interface BroadcastState {
  campaigns: BroadcastCampaign[];
  optOutPhones: string[];
  dailySent: Record<string, number>;
  updatedAt?: string;
}

export interface ConnectedWhatsappOption {
  instanceName: string;
  label: string;
  phoneNumber?: string;
  connected: boolean;
}

const MAX_STORED_CAMPAIGNS = 20;
const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_BATCH_PAUSE_SEC = 120;

const inMemoryStore = new Map<string, BroadcastState>();
const activeRunners = new Map<string, { stopped: boolean }>();

function stateStorageKey(scope: BroadcastScope, ownerId: string): string {
  return scope === "master"
    ? "crm:whatsapp-broadcast:master"
    : `crm:whatsapp-broadcast:tenant:${ownerId}`;
}

export function getBrazilDateKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function isBrazilBusinessHours(now = new Date()): {
  isBusinessHours: boolean;
  currentHourBrt: number;
  warningMessage: string | null;
} {
  const hourStr = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const currentHourBrt = Number.parseInt(hourStr, 10) || 0;
  const isBusinessHours = currentHourBrt >= 8 && currentHourBrt < 21;
  return {
    isBusinessHours,
    currentHourBrt,
    warningMessage: isBusinessHours
      ? null
      : `Atenção: agora são ${String(currentHourBrt).padStart(2, "0")}h (horário de Brasília). Disparar fora do horário comercial (08h–21h) aumenta muito a chance de denúncia e bloqueio no WhatsApp.`,
  };
}

export function renderBroadcastMessage(
  template: string,
  recipient: { name?: string; company?: string; plan?: string }
): string {
  const firstName = (recipient.name || "").trim().split(/\s+/)[0] || "cliente";
  const fullName = (recipient.name || "").trim() || "cliente";
  const company = (recipient.company || "").trim();
  const plan = (recipient.plan || "").trim();

  return template
    .replace(/\{\{\s*primeiro_nome\s*\}\}|\{\s*primeiro_nome\s*\}/gi, firstName)
    .replace(/\{\{\s*nome\s*\}\}|\{\s*nome\s*\}/gi, firstName)
    .replace(/\{\{\s*nome_completo\s*\}\}|\{\s*nome_completo\s*\}/gi, fullName)
    .replace(/\{\{\s*empresa\s*\}\}|\{\s*empresa\s*\}/gi, company || "sua empresa")
    .replace(/\{\{\s*plano\s*\}\}|\{\s*plano\s*\}/gi, plan || "seu plano")
    .trim();
}

export function isOptOutMessageText(rawText: string): boolean {
  const trimmed = (rawText || "").trim();
  if (!trimmed || trimmed.length > 42) return false;
  const normalized = trimmed
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const exactTriggers = new Set([
    "sair",
    "parar",
    "pare",
    "stop",
    "descadastrar",
    "descadastre",
    "cancelar",
    "cancelar disparos",
    "nao quero",
    "nao quero mais",
    "nao mandar",
    "nao enviar",
    "parar de receber",
    "sair da lista",
    "remover",
    "remover numero",
    "bloquear",
  ]);
  return exactTriggers.has(normalized);
}

export function parseManualPhoneList(
  rawText: string
): Array<{ phone: string; name: string }> {
  const lines = (rawText || "")
    .split(/[\r\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const out: Array<{ phone: string; name: string }> = [];

  for (const line of lines) {
    // Supports either "Nome, (21) 98130-9575", "(21) 98130-9575, Nome", or comma-separated numbers
    const parts = line.split(/[,\t|]/).map((p) => p.trim()).filter(Boolean);
    const phoneParts = parts.filter((p) => p.replace(/\D/g, "").length >= 10);
    const nameParts = parts.filter((p) => p.replace(/\D/g, "").length < 10 && /[a-zA-ZÀ-ÿ]/.test(p));

    if (phoneParts.length > 1) {
      for (const p of phoneParts) {
        const normalized = normalizePhone(p);
        const key = canonicalPhoneKey(normalized);
        if (normalized.length >= 12 && !seen.has(key)) {
          seen.add(key);
          out.push({ phone: normalized, name: "Cliente" });
        }
      }
      continue;
    }

    const rawPhone = phoneParts[0] || line;
    const normalized = normalizePhone(rawPhone);
    const key = canonicalPhoneKey(normalized);
    if (normalized.length >= 12 && !seen.has(key)) {
      seen.add(key);
      out.push({
        phone: normalized,
        name: nameParts[0] || "Cliente",
      });
    }
  }

  return out;
}

export function sanitizeBroadcastIntervals(
  scope: BroadcastScope,
  minDelaySec?: number,
  maxDelaySec?: number
): { minDelaySec: number; maxDelaySec: number } {
  const floorMin = scope === "master" ? 10 : 15;
  const floorMax = scope === "master" ? 15 : 25;
  const rawMin = Number.isFinite(Number(minDelaySec)) ? Math.round(Number(minDelaySec)) : 15;
  const rawMax = Number.isFinite(Number(maxDelaySec)) ? Math.round(Number(maxDelaySec)) : 35;
  const clampedMin = Math.max(floorMin, Math.min(90, rawMin));
  const clampedMax = Math.max(floorMax, clampedMin + 5, Math.min(120, rawMax));
  return { minDelaySec: clampedMin, maxDelaySec: clampedMax };
}

export function computeRandomDelayMs(minDelaySec: number, maxDelaySec: number): number {
  const lo = Math.max(1, Math.min(minDelaySec, maxDelaySec));
  const hi = Math.max(lo, maxDelaySec);
  const sec = lo === hi ? lo : crypto.randomInt(lo, hi + 1);
  return sec * 1000;
}

export function isDisconnectError(httpStatus: number, detail: string): boolean {
  const lower = (detail || "").toLowerCase();
  if (httpStatus === 404 && (lower.includes("instance") || lower.includes("not found"))) return true;
  if (
    lower.includes("whatsapp_instance_disconnected") ||
    lower.includes("connection closed") ||
    lower.includes("not connected") ||
    lower.includes("instance disconnected") ||
    lower.includes("session closed")
  ) {
    return true;
  }
  return false;
}

function emptyState(): BroadcastState {
  return {
    campaigns: [],
    optOutPhones: [],
    dailySent: {},
  };
}

function pruneDailySent(dailySent: Record<string, number>): Record<string, number> {
  const entries = Object.entries(dailySent || {})
    .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(v) && v >= 0)
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 14);
  return Object.fromEntries(entries);
}

function optOutKey(phone: string): string {
  const norm = normalizePhone(phone);
  return canonicalPhoneKey(norm || phone);
}

function normalizeState(raw: unknown): BroadcastState {
  if (!raw || typeof raw !== "object") return emptyState();
  const obj = raw as Partial<BroadcastState>;
  const campaigns = Array.isArray(obj.campaigns) ? obj.campaigns.slice(0, MAX_STORED_CAMPAIGNS) : [];
  const optOutPhones = Array.isArray(obj.optOutPhones)
    ? Array.from(new Set(obj.optOutPhones.map((p) => optOutKey(String(p || ""))).filter(Boolean)))
    : [];
  const dailySent = pruneDailySent((obj.dailySent as Record<string, number>) || {});
  return {
    campaigns,
    optOutPhones,
    dailySent,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : undefined,
  };
}

async function readSupabaseBroadcastConfig(scope: BroadcastScope, ownerId: string): Promise<BroadcastState | null> {
  try {
    const { url, serviceKey } = getSupabaseConfig();
    if (!url || !serviceKey) return null;

    let tenantId = ownerId;
    const configKey = scope === "master" ? "masterWhatsappBroadcast" : "whatsappBroadcast";

    if (scope === "master") {
      const masterTenant = await resolveMasterOwnTenant<{ id: string }>(async (path: string) => {
        const res = await fetch(`${url}/rest/v1/${path}`, {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) return [];
        return (await res.json()) as { id: string }[];
      }).catch(() => null);
      if (!masterTenant?.id) return null;
      tenantId = masterTenant.id;
    }

    const res = await fetch(
      `${url}/rest/v1/crm_tenant_settings?tenant_id=eq.${encodeURIComponent(tenantId)}&select=config&limit=1`,
      {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ config?: Record<string, unknown> }>;
    const raw = rows[0]?.config?.[configKey];
    return raw ? normalizeState(raw) : null;
  } catch {
    return null;
  }
}

async function writeSupabaseBroadcastConfig(
  scope: BroadcastScope,
  ownerId: string,
  state: BroadcastState
): Promise<void> {
  try {
    const { url, serviceKey } = getSupabaseConfig();
    if (!url || !serviceKey) return;

    let tenantId = ownerId;
    const configKey = scope === "master" ? "masterWhatsappBroadcast" : "whatsappBroadcast";

    if (scope === "master") {
      const masterTenant = await resolveMasterOwnTenant<{ id: string }>(async (path: string) => {
        const res = await fetch(`${url}/rest/v1/${path}`, {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) return [];
        return (await res.json()) as { id: string }[];
      }).catch(() => null);
      if (!masterTenant?.id) return;
      tenantId = masterTenant.id;
    }

    // Keep compact snapshot in Supabase (trim recipient details of older completed campaigns if huge)
    const compact: BroadcastState = {
      ...state,
      campaigns: state.campaigns.slice(0, MAX_STORED_CAMPAIGNS).map((c, idx) =>
        idx < 5 ? c : { ...c, recipients: c.recipients.slice(0, 50) }
      ),
      dailySent: pruneDailySent(state.dailySent),
      updatedAt: new Date().toISOString(),
    };

    await patchCrmConfig(tenantId, { [configKey]: compact });
  } catch (err) {
    console.warn("[whatsapp-broadcast] supabase persist skipped:", err instanceof Error ? err.message : err);
  }
}

export async function loadBroadcastState(scope: BroadcastScope, ownerId: string): Promise<BroadcastState> {
  const key = stateStorageKey(scope, ownerId);

  try {
    const redis = getRedis();
    if (redis.status !== "ready" && redis.status !== "connecting") {
      await redis.connect().catch(() => {});
    }
    if (redis.status === "ready") {
      const raw = await redis.get(key);
      if (raw) {
        const parsed = normalizeState(JSON.parse(raw));
        inMemoryStore.set(key, parsed);
        return parsed;
      }
    }
  } catch {}

  const mem = inMemoryStore.get(key);
  if (mem) return mem;

  const fromSupa = await readSupabaseBroadcastConfig(scope, ownerId);
  if (fromSupa) {
    inMemoryStore.set(key, fromSupa);
    return fromSupa;
  }

  return emptyState();
}

export async function saveBroadcastState(
  scope: BroadcastScope,
  ownerId: string,
  state: BroadcastState,
  persistDurable = true
): Promise<BroadcastState> {
  const key = stateStorageKey(scope, ownerId);
  const normalized: BroadcastState = {
    ...normalizeState(state),
    updatedAt: new Date().toISOString(),
  };
  inMemoryStore.set(key, normalized);

  try {
    const redis = getRedis();
    if (redis.status !== "ready" && redis.status !== "connecting") {
      await redis.connect().catch(() => {});
    }
    if (redis.status === "ready") {
      await redis.set(key, JSON.stringify(normalized));
    }
  } catch {}

  if (persistDurable) {
    await writeSupabaseBroadcastConfig(scope, ownerId, normalized);
  }

  return normalized;
}

export function getTodaySentCount(state: BroadcastState, now = new Date()): number {
  const key = getBrazilDateKey(now);
  return Math.max(0, Number(state.dailySent?.[key] || 0));
}

export function isPhoneOptedOut(state: BroadcastState, phone: string): boolean {
  const key = optOutKey(phone);
  if (!key) return false;
  return state.optOutPhones.includes(key);
}

export async function addOptOutPhone(
  scope: BroadcastScope,
  ownerId: string,
  phone: string
): Promise<boolean> {
  const key = optOutKey(phone);
  if (!key) return false;
  const state = await loadBroadcastState(scope, ownerId);
  if (state.optOutPhones.includes(key)) return false;
  state.optOutPhones = Array.from(new Set([...state.optOutPhones, key]));
  await saveBroadcastState(scope, ownerId, state, true);
  return true;
}

export async function removeOptOutPhone(
  scope: BroadcastScope,
  ownerId: string,
  phone: string
): Promise<boolean> {
  const key = optOutKey(phone);
  if (!key) return false;
  const state = await loadBroadcastState(scope, ownerId);
  const before = state.optOutPhones.length;
  state.optOutPhones = state.optOutPhones.filter((p) => p !== key);
  if (state.optOutPhones.length === before) return false;
  await saveBroadcastState(scope, ownerId, state, true);
  return true;
}

export async function recordTenantBroadcastOptOutByInstance(
  instanceName: string,
  phone: string
): Promise<boolean> {
  const cleanInst = (instanceName || "").trim();
  const key = optOutKey(phone);
  if (!cleanInst || !key) return false;

  try {
    const { url, serviceKey } = getSupabaseConfig();
    if (!url || !serviceKey) return false;
    const res = await fetch(
      `${url}/rest/v1/crm_channels?instance_name=eq.${encodeURIComponent(cleanInst)}&select=tenant_id&limit=1`,
      {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return false;
    const rows = (await res.json()) as Array<{ tenant_id?: string }>;
    const tenantId = rows[0]?.tenant_id;
    if (!tenantId) return false;
    return await addOptOutPhone("tenant", tenantId, key);
  } catch {
    return false;
  }
}

export function getEvolutionRuntimeConfig(): { evoUrl: string; evoKey: string } {
  const rawEvoUrl = process.env.EVOLUTION_API_URL || process.env.CRM_EVOLUTION_API_URL || "http://127.0.0.1:8080";
  const evoUrl = normalizeLocalServiceUrl(rawEvoUrl, "http://127.0.0.1:8080").replace(/\/$/, "");
  const evoKey = (process.env.EVOLUTION_API_KEY || process.env.CRM_EVOLUTION_API_KEY || "").trim();
  return { evoUrl, evoKey };
}

export async function listConnectedMasterInstances(): Promise<ConnectedWhatsappOption[]> {
  const { evoUrl, evoKey } = getEvolutionRuntimeConfig();
  if (!evoUrl || !evoKey) return [];
  const open = await resolveOfficialConnectedWhatsappInstances(evoUrl, evoKey);
  return open.map((name, idx) => ({
    instanceName: name,
    label: idx === 0 ? `${name} (Principal Master)` : name,
    connected: true,
  }));
}

export async function listConnectedTenantInstances(tenantId: string): Promise<ConnectedWhatsappOption[]> {
  const { url, serviceKey } = getSupabaseConfig();
  const { evoUrl, evoKey } = getEvolutionRuntimeConfig();
  if (!url || !serviceKey) return [];

  try {
    const res = await fetch(
      `${url}/rest/v1/crm_channels?tenant_id=eq.${encodeURIComponent(tenantId)}&select=instance_name,display_name,phone_number,status&order=updated_at.desc`,
      {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      instance_name?: string;
      display_name?: string | null;
      phone_number?: string | null;
      status?: string | null;
    }>;

    const results: ConnectedWhatsappOption[] = [];
    for (const row of rows) {
      const instanceName = String(row.instance_name || "").trim();
      if (!instanceName) continue;
      let connected = row.status === "connected" || row.status === "open";

      if (evoUrl && evoKey) {
        try {
          const stRes = await fetch(
            `${evoUrl}/instance/connectionState/${encodeURIComponent(instanceName)}`,
            {
              headers: { apikey: evoKey },
              cache: "no-store",
              signal: AbortSignal.timeout(3500),
            }
          );
          if (stRes.ok) {
            const stJson = (await stRes.json().catch(() => null)) as
              | { instance?: { state?: string }; state?: string }
              | null;
            const state = String(stJson?.instance?.state ?? stJson?.state ?? "").toLowerCase();
            if (state === "open" || state === "connected") connected = true;
            else if (state === "close" || state === "closed" || state === "disconnected") connected = false;
          }
        } catch {
          // Keep DB status on transient network timeout (Golden Rule!)
        }
      }

      results.push({
        instanceName,
        label: row.display_name?.trim() || row.phone_number?.trim() || instanceName,
        phoneNumber: row.phone_number?.trim() || undefined,
        connected,
      });
    }

    return results;
  } catch {
    return [];
  }
}

export async function sendSingleBroadcastMessage(params: {
  instanceName: string;
  phone: string;
  text: string;
}): Promise<{ ok: boolean; error?: string; disconnected?: boolean; instanceUsed?: string }> {
  const { instanceName, phone, text } = params;
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone || cleanPhone.length < 10) {
    return { ok: false, error: "Número de telefone inválido." };
  }

  const shouldDispatch =
    !process.env.SKIP_WHATSAPP_DISPATCH && process.env.NODE_ENV !== "test" && !process.env.CI;
  if (!shouldDispatch) {
    return { ok: true, instanceUsed: instanceName };
  }

  const { evoUrl, evoKey } = getEvolutionRuntimeConfig();
  if (!evoUrl || !evoKey) {
    return { ok: false, error: "Evolution API não configurada no servidor.", disconnected: true };
  }

  const candidates: string[] = [];
  const cachedLid = await getCachedContactLid(instanceName, cleanPhone).catch(() => null);
  if (cachedLid) candidates.push(cachedLid);
  for (const c of buildBrazilianWhatsappCandidates(cleanPhone)) {
    if (!candidates.includes(c)) candidates.push(c);
  }

  let lastError = "Falha no envio via WhatsApp.";
  for (const candidate of candidates) {
    try {
      const res = await fetch(`${evoUrl}/message/sendText/${encodeURIComponent(instanceName)}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: evoKey,
        },
        body: JSON.stringify({
          number: candidate,
          text,
          options: { delay: 600, presence: "composing", linkPreview: false },
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (res.ok) {
        return { ok: true, instanceUsed: instanceName };
      }

      const rawErr = await res.text().catch(() => "");
      if (isDisconnectError(res.status, rawErr)) {
        return {
          ok: false,
          disconnected: true,
          error: "WhatsApp desconectado durante o envio.",
        };
      }

      if (rawErr.toLowerCase().includes("exists") && rawErr.toLowerCase().includes("false")) {
        lastError = "Número não encontrado no WhatsApp.";
      } else {
        lastError = `Erro HTTP ${res.status} ao enviar mensagem.`;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Tempo esgotado ao enviar.";
    }
  }

  return { ok: false, error: lastError };
}

function sleepWithAbort(ms: number, token: { stopped: boolean }): Promise<void> {
  return new Promise((resolve) => {
    const step = 500;
    let elapsed = 0;
    const timer = setInterval(() => {
      elapsed += step;
      if (token.stopped || elapsed >= ms) {
        clearInterval(timer);
        resolve();
      }
    }, step);
  });
}

export function stopCampaignRunner(campaignId: string): void {
  const token = activeRunners.get(campaignId);
  if (token) {
    token.stopped = true;
    activeRunners.delete(campaignId);
  }
}

export function startOrResumeCampaignRunner(params: {
  scope: BroadcastScope;
  ownerId: string;
  campaignId: string;
  dailyLimit: number | null; // null = unlimited (Master)
}): void {
  const { scope, ownerId, campaignId, dailyLimit } = params;
  if (activeRunners.has(campaignId)) return;

  const token = { stopped: false };
  activeRunners.set(campaignId, token);

  void (async () => {
    let sentInCurrentBatch = 0;

    try {
      while (!token.stopped) {
        const state = await loadBroadcastState(scope, ownerId);
        const campaign = state.campaigns.find((c) => c.id === campaignId);
        if (!campaign || campaign.status !== "running") {
          break;
        }

        const nextIdx = campaign.recipients.findIndex((r) => r.status === "pending");
        if (nextIdx === -1) {
          campaign.status = "completed";
          campaign.completedAt = new Date().toISOString();
          campaign.nextSendAt = undefined;
          campaign.updatedAt = new Date().toISOString();
          await saveBroadcastState(scope, ownerId, state, true);
          break;
        }

        // Enforce daily cap before every send (Client plans)
        const todayKey = getBrazilDateKey();
        const todaySent = getTodaySentCount(state);
        if (dailyLimit !== null && todaySent >= dailyLimit) {
          campaign.status = "paused";
          campaign.pauseReason = `Limite diário de segurança (${dailyLimit} envios/dia) atingido hoje. Retome amanhã ou faça upgrade de plano.`;
          campaign.nextSendAt = undefined;
          campaign.updatedAt = new Date().toISOString();
          await saveBroadcastState(scope, ownerId, state, true);
          break;
        }

        const recipient = campaign.recipients[nextIdx];

        // Re-check opt-out list right before sending
        if (isPhoneOptedOut(state, recipient.phone)) {
          recipient.status = "skipped_optout";
          recipient.error = "Contato solicitou descadastro (SAIR).";
          campaign.skippedOptOutCount = campaign.recipients.filter((r) => r.status === "skipped_optout").length;
          campaign.updatedAt = new Date().toISOString();
          await saveBroadcastState(scope, ownerId, state, false);
          continue;
        }

        // Resolve instance to send from
        let instanceToUse = campaign.instanceName || "";
        if (!instanceToUse) {
          if (scope === "master") {
            const masterOpen = await listConnectedMasterInstances();
            instanceToUse = masterOpen[0]?.instanceName || "";
          } else {
            const tenantOpen = (await listConnectedTenantInstances(ownerId)).filter((c) => c.connected);
            instanceToUse = tenantOpen[0]?.instanceName || "";
          }
        }

        if (!instanceToUse) {
          campaign.status = "paused";
          campaign.pauseReason = "Nenhum WhatsApp conectado encontrado. Reconecte e clique em Retomar.";
          campaign.nextSendAt = undefined;
          campaign.updatedAt = new Date().toISOString();
          await saveBroadcastState(scope, ownerId, state, true);
          break;
        }

        const text = renderBroadcastMessage(campaign.messageTemplate, {
          name: recipient.name,
          company: recipient.company,
          plan: recipient.plan,
        });

        const result = await sendSingleBroadcastMessage({
          instanceName: instanceToUse,
          phone: recipient.phone,
          text,
        });

        if (result.disconnected) {
          campaign.status = "paused";
          campaign.pauseReason =
            "WhatsApp desconectou durante o disparo — campanha pausada automaticamente sem alterar sua sessão. Reconecte e retome quando quiser.";
          campaign.nextSendAt = undefined;
          campaign.updatedAt = new Date().toISOString();
          await saveBroadcastState(scope, ownerId, state, true);
          break;
        }

        if (result.ok) {
          recipient.status = "sent";
          recipient.sentAt = new Date().toISOString();
          recipient.instanceUsed = result.instanceUsed || instanceToUse;
          recipient.error = undefined;
          state.dailySent[todayKey] = todaySent + 1;
          sentInCurrentBatch += 1;
        } else {
          recipient.status = "failed";
          recipient.error = result.error || "Falha no envio.";
        }

        campaign.sentCount = campaign.recipients.filter((r) => r.status === "sent").length;
        campaign.failedCount = campaign.recipients.filter((r) => r.status === "failed").length;
        campaign.skippedOptOutCount = campaign.recipients.filter((r) => r.status === "skipped_optout").length;
        campaign.updatedAt = new Date().toISOString();

        const hasMore = campaign.recipients.some((r) => r.status === "pending");
        if (!hasMore) {
          campaign.status = "completed";
          campaign.completedAt = new Date().toISOString();
          campaign.nextSendAt = undefined;
          await saveBroadcastState(scope, ownerId, state, true);
          break;
        }

        // Compute anti-ban interval (random delay OR batch cooldown pause every 20 messages)
        let waitMs: number;
        if (sentInCurrentBatch >= (campaign.batchSize || DEFAULT_BATCH_SIZE)) {
          sentInCurrentBatch = 0;
          waitMs = (campaign.batchPauseSec || DEFAULT_BATCH_PAUSE_SEC) * 1000;
        } else {
          waitMs = computeRandomDelayMs(campaign.minDelaySec, campaign.maxDelaySec);
        }

        // Fast wait in test/dry-run mode
        if (process.env.NODE_ENV === "test" || process.env.SKIP_WHATSAPP_DISPATCH === "1") {
          waitMs = 10;
        }

        campaign.nextSendAt = new Date(Date.now() + waitMs).toISOString();
        await saveBroadcastState(scope, ownerId, state, campaign.sentCount % 5 === 0);

        await sleepWithAbort(waitMs, token);
      }
    } catch (err) {
      try {
        const state = await loadBroadcastState(scope, ownerId);
        const campaign = state.campaigns.find((c) => c.id === campaignId);
        if (campaign && campaign.status === "running") {
          campaign.status = "paused";
          campaign.pauseReason =
            err instanceof Error ? `Pausada por erro temporário: ${err.message}` : "Pausada por erro temporário.";
          campaign.nextSendAt = undefined;
          campaign.updatedAt = new Date().toISOString();
          await saveBroadcastState(scope, ownerId, state, true);
        }
      } catch {}
    } finally {
      activeRunners.delete(campaignId);
    }
  })();
}

export async function createAndStartCampaign(params: {
  scope: BroadcastScope;
  ownerId: string;
  title: string;
  messageTemplate: string;
  audienceLabel: string;
  instanceName?: string;
  recipients: Array<{ phone: string; name?: string; company?: string; plan?: string }>;
  minDelaySec?: number;
  maxDelaySec?: number;
  dailyLimit: number | null;
  riskAcceptedAt?: string;
  riskAcceptedBy?: string;
}): Promise<{ campaign: BroadcastCampaign; skippedOptOut: number }> {
  const state = await loadBroadcastState(params.scope, params.ownerId);

  // Check if another campaign is already running for this owner
  const alreadyRunning = state.campaigns.find((c) => c.status === "running");
  if (alreadyRunning) {
    throw new Error("Já existe um disparo em andamento. Pause ou cancele o atual antes de iniciar outro.");
  }

  const { minDelaySec, maxDelaySec } = sanitizeBroadcastIntervals(
    params.scope,
    params.minDelaySec,
    params.maxDelaySec
  );

  // Deduplicate & normalize recipients
  const seen = new Set<string>();
  const recipients: BroadcastRecipient[] = [];
  let skippedOptOut = 0;

  for (const r of params.recipients) {
    const normalized = normalizePhone(r.phone);
    const key = canonicalPhoneKey(normalized);
    if (!normalized || normalized.length < 12 || seen.has(key)) continue;
    seen.add(key);

    if (isPhoneOptedOut(state, normalized)) {
      skippedOptOut += 1;
      recipients.push({
        phone: normalized,
        name: (r.name || "").trim() || "Cliente",
        company: r.company?.trim() || undefined,
        plan: r.plan?.trim() || undefined,
        status: "skipped_optout",
        error: "Contato solicitou descadastro (SAIR).",
      });
    } else {
      recipients.push({
        phone: normalized,
        name: (r.name || "").trim() || "Cliente",
        company: r.company?.trim() || undefined,
        plan: r.plan?.trim() || undefined,
        status: "pending",
      });
    }
  }

  const pendingCount = recipients.filter((r) => r.status === "pending").length;
  if (pendingCount === 0) {
    throw new Error(
      skippedOptOut > 0
        ? "Todos os contatos selecionados solicitaram descadastro (SAIR) de disparos."
        : "Nenhum número de WhatsApp válido foi encontrado na seleção."
    );
  }

  if (params.dailyLimit !== null) {
    const todaySent = getTodaySentCount(state);
    const remainingToday = Math.max(0, params.dailyLimit - todaySent);
    if (remainingToday <= 0) {
      throw new Error(
        `Limite diário de segurança (${params.dailyLimit} envios/dia) já atingido hoje. Tente novamente amanhã ou faça upgrade de plano.`
      );
    }
    if (pendingCount > remainingToday) {
      throw new Error(
        `Você selecionou ${pendingCount} contatos, mas restam ${remainingToday} envios disponíveis hoje no limite do seu plano (${params.dailyLimit}/dia). Reduza a seleção ou envie em dois dias.`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const campaign: BroadcastCampaign = {
    id: crypto.randomUUID(),
    scope: params.scope,
    ownerId: params.ownerId,
    title: params.title.trim() || `Campanha ${new Date().toLocaleDateString("pt-BR")}`,
    messageTemplate: params.messageTemplate.trim(),
    instanceName: params.instanceName?.trim() || undefined,
    audienceLabel: params.audienceLabel.trim() || "Seleção personalizada",
    minDelaySec,
    maxDelaySec,
    batchSize: DEFAULT_BATCH_SIZE,
    batchPauseSec: DEFAULT_BATCH_PAUSE_SEC,
    riskAcceptedAt: params.riskAcceptedAt,
    riskAcceptedBy: params.riskAcceptedBy,
    status: "running",
    createdAt: nowIso,
    updatedAt: nowIso,
    startedAt: nowIso,
    totalCount: recipients.length,
    sentCount: 0,
    failedCount: 0,
    skippedOptOutCount: skippedOptOut,
    recipients,
  };

  state.campaigns = [campaign, ...state.campaigns].slice(0, MAX_STORED_CAMPAIGNS);
  await saveBroadcastState(params.scope, params.ownerId, state, true);

  startOrResumeCampaignRunner({
    scope: params.scope,
    ownerId: params.ownerId,
    campaignId: campaign.id,
    dailyLimit: params.dailyLimit,
  });

  return { campaign, skippedOptOut };
}

export async function updateCampaignControl(params: {
  scope: BroadcastScope;
  ownerId: string;
  campaignId: string;
  control: "pause" | "resume" | "cancel";
  dailyLimit: number | null;
}): Promise<BroadcastCampaign> {
  const state = await loadBroadcastState(params.scope, params.ownerId);
  const campaign = state.campaigns.find((c) => c.id === params.campaignId);
  if (!campaign) {
    throw new Error("Campanha não encontrada.");
  }

  const nowIso = new Date().toISOString();

  if (params.control === "pause") {
    stopCampaignRunner(campaign.id);
    if (campaign.status === "running") {
      campaign.status = "paused";
      campaign.pauseReason = "Pausada manualmente pelo usuário.";
      campaign.nextSendAt = undefined;
      campaign.updatedAt = nowIso;
    }
    await saveBroadcastState(params.scope, params.ownerId, state, true);
    return campaign;
  }

  if (params.control === "cancel") {
    stopCampaignRunner(campaign.id);
    if (campaign.status === "running" || campaign.status === "paused") {
      campaign.status = "cancelled";
      campaign.pauseReason = "Cancelada pelo usuário.";
      campaign.nextSendAt = undefined;
      campaign.completedAt = nowIso;
      campaign.updatedAt = nowIso;
    }
    await saveBroadcastState(params.scope, params.ownerId, state, true);
    return campaign;
  }

  // resume
  if (campaign.status !== "paused") {
    throw new Error("Apenas campanhas pausadas podem ser retomadas.");
  }
  const otherRunning = state.campaigns.find((c) => c.status === "running" && c.id !== campaign.id);
  if (otherRunning) {
    throw new Error("Já existe outra campanha em andamento.");
  }
  if (!campaign.recipients.some((r) => r.status === "pending")) {
    campaign.status = "completed";
    campaign.completedAt = nowIso;
    campaign.updatedAt = nowIso;
    await saveBroadcastState(params.scope, params.ownerId, state, true);
    return campaign;
  }
  if (params.dailyLimit !== null && getTodaySentCount(state) >= params.dailyLimit) {
    throw new Error(`Limite diário de segurança (${params.dailyLimit}/dia) já atingido hoje.`);
  }

  campaign.status = "running";
  campaign.pauseReason = undefined;
  campaign.updatedAt = nowIso;
  await saveBroadcastState(params.scope, params.ownerId, state, true);

  startOrResumeCampaignRunner({
    scope: params.scope,
    ownerId: params.ownerId,
    campaignId: campaign.id,
    dailyLimit: params.dailyLimit,
  });

  return campaign;
}

export function clearBroadcastMemoryForTests(): void {
  for (const [, token] of activeRunners) {
    token.stopped = true;
  }
  activeRunners.clear();
  inMemoryStore.clear();
}
