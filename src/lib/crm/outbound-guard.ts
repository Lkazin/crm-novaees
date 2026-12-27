import "server-only";
import type { Incoming } from "@/lib/agent/parse";
import { getEffectiveTenantPlan } from "./plans";
import { resolveChannelSlot } from "./whatsapp-slots";
import { resolveChannelForInstance } from "./supabase-ingest";

function logWarn(...args: unknown[]) {
  if (typeof console !== "undefined" && typeof console.warn === "function") {
    console.warn(...args);
  }
}

function buildPhoneVariants(rawPhone: string): string[] {
  const clean = (rawPhone || "").trim();
  const variants = new Set<string>();
  if (clean) variants.add(clean);
  const digits = clean.replace(/\D/g, "");
  if (digits) {
    variants.add(digits);
    const brWith9 = digits.match(/^55(\d{2})9(\d{8})$/);
    if (brWith9) {
      variants.add(`55${brWith9[1]}${brWith9[2]}`);
    }
    const brWithout9 = digits.match(/^55(\d{2})(\d{8})$/);
    if (brWithout9) {
      variants.add(`55${brWithout9[1]}9${brWithout9[2]}`);
    }
  }
  return Array.from(variants);
}

export async function outboundAllowed(incoming: Incoming): Promise<boolean> {
  try {
    const url = process.env.CRM_SUPABASE_URL?.trim().replace(/\/$/, "");
    const key = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !key) return false;

    // 1. Resolve channel & tenant for this instance
    const channel = await resolveChannelForInstance(incoming.instance).catch(() => null);
    const tenantId = channel?.tenant_id;
    if (!tenantId || channel?.status === "paused") {
      logWarn(`[outbound-guard] blocked: channel_unresolved_or_paused instance=${incoming.instance} tenant=${tenantId ?? "none"} status=${channel?.status ?? "none"}`);
      return false;
    }
    const plan = await getEffectiveTenantPlan(tenantId);
    const rTenant = await fetch(`${url}/rest/v1/crm_tenants?id=eq.${tenantId}&select=name,status`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store"
    });
    if (!rTenant.ok) return false;
    const tenants = (await rTenant.json()) as Array<{ name?: string; status: string }>;
    if (tenants?.[0]?.status !== "active") {
      logWarn(`[outbound-guard] blocked: tenant_not_active tenant=${tenantId} status=${tenants?.[0]?.status}`);
      return false;
    }
    const slotNum = resolveChannelSlot(incoming.instance, tenants?.[0]?.name || "");
    if (plan.isSuspended || plan.featureStates?.ai_chat?.state !== "allowed" || slotNum > plan.maxWhatsappConnections) {
      logWarn(`[outbound-guard] blocked: plan_guard tenant=${tenantId} suspended=${plan.isSuspended} ai_chat=${plan.featureStates?.ai_chat?.state} slot=${slotNum} max=${plan.maxWhatsappConnections}`);
      return false;
    }
    if (tenantId) {

      // 2. Block AI if this WhatsApp number (including BR 9th-digit variants) is in human mode or waiting for human
      // Scoped strictly to active (non-resolved) conversations on the incoming channel.
      const phoneVariants = buildPhoneVariants(incoming.number);
      const phoneQuery = phoneVariants.length > 1
        ? `phone=in.(${phoneVariants.map(p => encodeURIComponent(p)).join(",")})`
        : `phone=eq.${encodeURIComponent(incoming.number)}`;
      const rContact = await fetch(`${url}/rest/v1/crm_contacts?tenant_id=eq.${tenantId}&${phoneQuery}&select=id`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store"
      });
      if (!rContact.ok) return false;
      const contacts = (await rContact.json()) as Array<{ id: string }>;
      if (contacts.length > 0) {
        const contactFilter = contacts.length > 1
          ? `contact_id=in.(${contacts.map(c => encodeURIComponent(c.id)).join(",")})`
          : `contact_id=eq.${encodeURIComponent(contacts[0].id)}`;
        const channelFilter = channel?.id ? `&channel_id=eq.${encodeURIComponent(channel.id)}` : "";
        const rConv = await fetch(
          `${url}/rest/v1/crm_conversations?tenant_id=eq.${tenantId}&${contactFilter}${channelFilter}&select=id,mode,status,assigned_to,channel_id&order=last_message_at.desc&limit=10`,
          { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" }
        );
        if (!rConv.ok) return false;
        const convs = (await rConv.json()) as Array<{ id: string; mode: string; status: string; assigned_to: string | null; channel_id?: string | null }>;
        // Check only active (non-resolved) conversations on THIS WhatsApp channel
        // Resolved/closed conversations are eligible to reopen as AI on a new customer message.
        const activeChannelConvs = convs.filter(c => c.status !== "resolved" && c.status !== "closed");
        if (activeChannelConvs.some(c => c.mode === "human" || c.status === "pending")) {
          logWarn(`[outbound-guard] blocked: active_channel_human_or_pending tenant=${tenantId} instance=${incoming.instance} number=${incoming.number}`);
          return false;
        }
        const activeConv = activeChannelConvs[0];
        if (activeConv && activeConv.mode !== "ai") {
          logWarn(`[outbound-guard] blocked: conv_mode tenant=${tenantId} conv=${activeConv.id} mode=${activeConv.mode} status=${activeConv.status}`);
          return false;
        }
      }
    }

    return true;
  } catch (err) {
    logWarn("[outbound-guard] error:", err instanceof Error ? err.message : String(err));
    return false;
  }
}
