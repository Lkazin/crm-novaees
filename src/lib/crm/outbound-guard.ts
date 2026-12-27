import "server-only";
import type { Incoming } from "@/lib/agent/parse";
import { getEffectiveTenantPlan } from "./plans";
import { extractSlotFromInstanceName } from "./whatsapp-slots";
import { resolveChannelForInstance } from "./supabase-ingest";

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
      console.warn(`[outbound-guard] blocked: channel_unresolved_or_paused instance=${incoming.instance} tenant=${tenantId ?? "none"} status=${channel?.status ?? "none"}`);
      return false;
    }
    const plan = await getEffectiveTenantPlan(tenantId);
    if (plan.isSuspended || plan.featureStates?.ai_chat?.state !== "allowed" || extractSlotFromInstanceName(incoming.instance) > plan.maxWhatsappConnections) {
      console.warn(`[outbound-guard] blocked: plan_guard tenant=${tenantId} suspended=${plan.isSuspended} ai_chat=${plan.featureStates?.ai_chat?.state} slot=${extractSlotFromInstanceName(incoming.instance)} max=${plan.maxWhatsappConnections}`);
      return false;
    }
    if (tenantId) {
      const rTenant = await fetch(`${url}/rest/v1/crm_tenants?id=eq.${tenantId}&select=status`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store"
      });
      if (!rTenant.ok) return false;
      const tenants = (await rTenant.json()) as Array<{ status: string }>;
      if (tenants?.[0]?.status !== "active") {
        console.warn(`[outbound-guard] blocked: tenant_not_active tenant=${tenantId} status=${tenants?.[0]?.status}`);
        return false;
      }

      // 2. Block AI if this WhatsApp number (including BR 9th-digit variants) is in human mode, waiting for human, or closed
      // Scoped strictly to the active incoming channel so old disconnected channels cannot poison new AI conversations.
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
        const activeChannelConvs = convs.filter(c => c.status !== "resolved" && c.status !== "closed");
        if (activeChannelConvs.some(c => c.mode === "human")) {
          console.warn(`[outbound-guard] blocked: active_channel_human_mode tenant=${tenantId} instance=${incoming.instance} number=${incoming.number}`);
          return false;
        }
        const channelConv = convs[0];
        if (channelConv) {
          if (channelConv.mode !== "ai" || channelConv.status === "pending" || channelConv.status === "resolved") {
            console.warn(`[outbound-guard] blocked: conv_state tenant=${tenantId} conv=${channelConv.id} mode=${channelConv.mode} status=${channelConv.status}`);
            return false;
          }
        }
      }
    }

    return true;
  } catch {
    return false;
  }
}
