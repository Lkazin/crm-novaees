import "server-only";
import { ensureRedisReady } from "./plans";

async function scanAndDelete(
  redis: NonNullable<Awaited<ReturnType<typeof ensureRedisReady>>>,
  pattern: string
): Promise<void> {
  try {
    let cursor = "0";
    let safety = 0;
    do {
      const [nextCursor, keys] = await redis.scan(cursor, "MATCH", pattern, "COUNT", 100);
      cursor = nextCursor;
      if (Array.isArray(keys) && keys.length > 0) {
        await redis.del(...keys).catch(() => {});
      }
      safety += 1;
    } while (cursor !== "0" && safety < 25);
  } catch {}
}

/**
 * Global CRM reset when a WhatsApp channel is disconnected or switched to a different phone number.
 * Ensures NO stale Redis human_lock / session / closed_notice / buffer or old channel human-mode
 * conversation can ever leak into or block AI replies on a reconnected or newly connected WhatsApp.
 */
export async function resetChannelSessionState(params: {
  tenantId: string;
  channelId?: string | null;
  instanceName: string;
}): Promise<void> {
  const { tenantId, instanceName } = params;
  if (!tenantId || !instanceName) return;

  const supaUrl = (process.env.CRM_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)
    ?.trim()
    .replace(/\/$/, "");
  const supaKey = (process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)
    ?.trim();

  let resolvedChannelId = params.channelId || null;

  // 1. Reset any old human/pending conversations on this channel so switching WhatsApp starts completely clean
  if (supaUrl && supaKey) {
    const headers = {
      apikey: supaKey,
      Authorization: `Bearer ${supaKey}`,
      "Content-Type": "application/json"
    };
    try {
      if (!resolvedChannelId) {
        const rCh = await fetch(
          `${supaUrl}/rest/v1/crm_channels?tenant_id=eq.${encodeURIComponent(tenantId)}&instance_name=eq.${encodeURIComponent(instanceName)}&select=id&limit=1`,
          { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
        );
        if (rCh.ok) {
          const rows = (await rCh.json()) as Array<{ id?: string }>;
          resolvedChannelId = rows?.[0]?.id || null;
        }
      }

      if (resolvedChannelId) {
        const nowIso = new Date().toISOString();
        const rConvs = await fetch(
          `${supaUrl}/rest/v1/crm_conversations?tenant_id=eq.${encodeURIComponent(tenantId)}&channel_id=eq.${encodeURIComponent(resolvedChannelId)}&select=id`,
          { headers, cache: "no-store", signal: AbortSignal.timeout(5000) }
        );
        const convRows = rConvs.ok ? ((await rConvs.json()) as Array<{ id: string }>) : [];

        await fetch(
          `${supaUrl}/rest/v1/crm_conversations?tenant_id=eq.${encodeURIComponent(tenantId)}&channel_id=eq.${encodeURIComponent(resolvedChannelId)}`,
          {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              mode: "ai",
              status: "open",
              assigned_to: null,
              updated_at: nowIso
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(5000)
          }
        ).catch(() => {});

        if (convRows.length > 0) {
          const idList = convRows.map(c => encodeURIComponent(c.id)).join(",");
          await fetch(
            `${supaUrl}/rest/v1/crm_handoffs?tenant_id=eq.${encodeURIComponent(tenantId)}&conversation_id=in.(${idList})&status=in.(pending,accepted)`,
            {
              method: "PATCH",
              headers,
              body: JSON.stringify({ status: "closed" }),
              cache: "no-store",
              signal: AbortSignal.timeout(5000)
            }
          ).catch(() => {});
        }
      }
    } catch {}
  }

  // 2. Purge all stale Redis locks, buffers, session caps & cached WA state for this channel/tenant
  try {
    const redis = await ensureRedisReady();
    if (redis) {
      await redis.del(`crm:wa:state:${instanceName}`).catch(() => {});
      await Promise.allSettled([
        scanAndDelete(redis, `crm:human_lock:${tenantId}:*`),
        scanAndDelete(redis, `crm:closed_notice:${instanceName}:*`),
        scanAndDelete(redis, `crm:buf:${instanceName}:*`),
        scanAndDelete(redis, `crm:dblock:${instanceName}:*`),
        scanAndDelete(redis, `crm:turn:${instanceName}:*`),
        scanAndDelete(redis, `crm:session:${tenantId}:*`),
        scanAndDelete(redis, `crm:session_msgs:${tenantId}:*`),
        scanAndDelete(redis, `crm:wa:connecting_lock:${tenantId}:*`)
      ]);
    }
  } catch {}
}
