import { NextRequest, NextResponse } from "next/server";
import { normalizeLocalServiceUrl } from "@/lib/runtime-url";
import { authorizeCrmInstance, patchCrmConfig, resolveCanonicalCrmInstance } from "@/lib/crm/tenant-access";
import { verifyOperator } from "@/lib/crm/supabase-server";
import { verifyMasterRequest } from "@/lib/crm/master-auth";
import { ensureRedisReady, getEffectiveTenantPlan } from "@/lib/crm/plans";
import { buildTenantWhatsappSlots, extractSlotFromInstanceName, resolveChannelSlot } from "@/lib/crm/whatsapp-slots";
import { resetChannelSessionState } from "@/lib/crm/channel-reset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractPhoneFromJid(jid: unknown): string | null {
  if (typeof jid !== "string" || !jid) return null;
  const clean = jid.split("@")[0].split(":")[0].replace(/\D/g, "");
  return clean.length >= 10 ? clean : null;
}

function sanitizeQr(val: unknown): string | null {
  if (!val || typeof val !== "string") return null;
  const trimmed = val.trim();
  if (trimmed.startsWith("data:image/")) return trimmed;
  if (trimmed.length > 80 && /^[A-Za-z0-9+/=\r\n]+$/.test(trimmed)) {
    return `data:image/png;base64,${trimmed.replace(/[\r\n]/g, "")}`;
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const [masterAuth, operator] = await Promise.all([
      verifyMasterRequest(req),
      verifyOperator()
    ]);
    if (!masterAuth.authorized && !operator) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    let url = (process.env.EVOLUTION_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
    url = normalizeLocalServiceUrl(url, "http://127.0.0.1:8080");
    const key = process.env.EVOLUTION_API_KEY ?? "";
    const rawInstance = req.nextUrl.searchParams.get("instance") || req.nextUrl.searchParams.get("instanceName") || process.env.EVOLUTION_INSTANCE || "novaesweb-ia-teste";
    let instanceName = rawInstance.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 32);
    let tenantId = req.nextUrl.searchParams.get("tenantId") || req.nextUrl.searchParams.get("tenant") || undefined;
    const includeAllSlots = req.nextUrl.searchParams.get("allSlots") === "1";

    const supaUrl = (process.env.CRM_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)?.trim().replace(/\/$/, "");
    const supaKey = (process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)?.trim();

    if (!tenantId && operator?.id && supaUrl && supaKey) {
      try {
        const rMem = await fetch(`${supaUrl}/rest/v1/crm_tenant_memberships?user_id=eq.${encodeURIComponent(operator.id)}&select=tenant_id&limit=1`, {
          headers: { apikey: supaKey, Authorization: `Bearer ${supaKey}` },
          cache: "no-store",
          signal: AbortSignal.timeout(3000)
        });
        if (rMem.ok) {
          const mems = await rMem.json();
          if (Array.isArray(mems) && mems[0]?.tenant_id) {
            tenantId = mems[0].tenant_id;
          }
        }
      } catch {}
    }

    let channelAccess = await authorizeCrmInstance(req, tenantId, instanceName, true);
    if (!channelAccess) {
      const slotParam = Number(req.nextUrl.searchParams.get("slot"));
      const fallbackSlot = Number.isInteger(slotParam) && slotParam >= 1 && slotParam <= 5 ? slotParam : extractSlotFromInstanceName(instanceName);
      const canonical = await resolveCanonicalCrmInstance(req, tenantId, fallbackSlot).catch(() => null);
      if (canonical) {
        instanceName = canonical.instanceName;
        channelAccess = { tenant: canonical.tenant, access: canonical.access };
      }
    }
    if (!channelAccess) return NextResponse.json({ error: "channel_forbidden" }, { status: 403 });
    tenantId = channelAccess.tenant.id;

    if (!supaUrl || !supaKey) return NextResponse.json({ error: "plan_verification_unavailable" }, { status: 503 });
    let effectivePlan;
    try { effectivePlan = await getEffectiveTenantPlan(tenantId); }
    catch { return NextResponse.json({ error: "plan_verification_unavailable" }, { status: 503 }); }
    const currentSlotNum = resolveChannelSlot(instanceName, channelAccess.tenant.name);
    const requestedSlot = req.nextUrl.searchParams.get("slot");
    if (requestedSlot && (!/^[1-5]$/.test(requestedSlot) || Number(requestedSlot) !== currentSlotNum)) return NextResponse.json({ error: "slot_instance_mismatch" }, { status: 403 });
    if (effectivePlan.isSuspended) return NextResponse.json({ error: "ACCOUNT_SUSPENDED", state: "suspended" }, { status: 403 });
    if (effectivePlan.featureStates?.ai_chat?.state === "maintenance") return NextResponse.json({ error: "FEATURE_MAINTENANCE", state: "maintenance" }, { status: 503 });
    if (!masterAuth.authorized && currentSlotNum > effectivePlan.maxWhatsappConnections) return NextResponse.json({ error: "whatsapp_slot_locked", slot: currentSlotNum, maxAllowed: effectivePlan.maxWhatsappConnections }, { status: 403 });
    let whatsappSlots = undefined;
    const [rTenant, rCh] = await Promise.all([
      fetch(supaUrl + "/rest/v1/crm_tenants?id=eq." + tenantId + "&select=name&limit=1", { headers: { apikey: supaKey, Authorization: "Bearer " + supaKey }, cache: "no-store" }),
      fetch(supaUrl + "/rest/v1/crm_channels?tenant_id=eq." + tenantId + "&select=id,instance_name,status&order=created_at.asc", { headers: { apikey: supaKey, Authorization: "Bearer " + supaKey }, cache: "no-store" }),
    ]);
    if (!rTenant.ok || !rCh.ok) return NextResponse.json({ error: "channel_verification_unavailable" }, { status: 503 });
    const tenants = await rTenant.json();
    const channels = await rCh.json();
    if (!Array.isArray(tenants) || tenants.length !== 1 || !Array.isArray(channels)) return NextResponse.json({ error: "channel_verification_unavailable" }, { status: 503 });

    // Quando allSlots=1, valida tambem na Evolution API qualquer outro espaco que ainda esteja
    // marcado como "connected" no banco (evita fantasma de instancia antiga ja desconectada).
    if (includeAllSlots && key) {
      const staleConnected = channels.filter(
        (c: { instance_name: string; status: string }) =>
          (c.status === "connected" || c.status === "open") && c.instance_name !== instanceName
      );
      if (staleConnected.length > 0) {
        await Promise.all(
          staleConnected.map(async (c: { instance_name: string; status: string }) => {
            try {
              const stRes = await fetch(`${url}/instance/connectionState/${encodeURIComponent(c.instance_name)}`, {
                headers: { apikey: key },
                cache: "no-store",
                signal: AbortSignal.timeout(4000)
              });
              let liveState = "";
              if (stRes.ok) {
                const stJson = await stRes.json().catch(() => null);
                liveState = String(stJson?.instance?.state ?? stJson?.state ?? "").toLowerCase();
              }
              // Preserva canais em reconexao momentanea ("connecting") ou falha temporaria de rede:
              // so marca desconectado quando a Evolution confirmar 404 ou estado "close".
              if (stRes.status === 404 || liveState === "close") {
                c.status = "disconnected";
                await fetch(`${supaUrl}/rest/v1/crm_channels?instance_name=eq.${encodeURIComponent(c.instance_name)}&tenant_id=eq.${tenantId}`, {
                  method: "PATCH",
                  headers: { apikey: supaKey, Authorization: "Bearer " + supaKey, "Content-Type": "application/json" },
                  body: JSON.stringify({ status: "disconnected" })
                }).catch(() => {});
              }
            } catch {}
          })
        );
      }
    }

    const slots = buildTenantWhatsappSlots(tenants[0].name, channels, masterAuth.authorized ? { maxWhatsappConnections: 5, isSuspended: false } : effectivePlan);
    if (includeAllSlots) whatsappSlots = slots;
    const isChannelPausedByDowngrade = channels.some((c: { instance_name: string; status: string }) => c.instance_name === instanceName && c.status === "paused");
    if (isChannelPausedByDowngrade) return NextResponse.json({ error: "channel_paused", state: "paused", connected: false, slot: currentSlotNum, whatsappSlots }, { status: 403 });

    if (!key) {
      return NextResponse.json({
        instanceName,
        slot: extractSlotFromInstanceName(instanceName),
        state: isChannelPausedByDowngrade ? "paused" : "disconnected",
        connected: false,
        pausedByDowngrade: isChannelPausedByDowngrade,
        qrScanned: false,
        phoneNumber: null,
        whatsappSlots,
        message: "Evolution API Key não configurada"
      }, { status: 200 });
    }

    let qrScannedFromWebhook = false;
    let qrcodeFromWebhook: string | null = null;
    try {
      const redis = await ensureRedisReady();
      if (redis) {
        const raw = await redis.get(`crm:wa:state:${instanceName}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.qrScanned) qrScannedFromWebhook = true;
          if (typeof parsed.qrcode === "string" && parsed.qrcode.startsWith("data:image/")) {
            qrcodeFromWebhook = parsed.qrcode;
          }
        }
      }
    } catch {}

    try {
      const response = await fetch(`${url}/instance/connectionState/${encodeURIComponent(instanceName)}`, {
        headers: { apikey: key },
        cache: "no-store",
        signal: AbortSignal.timeout(5000)
      });

      if (!response.ok) {
        // Instancia inexistente na Evolution (404): o CRM nao pode continuar marcando como conectado.
        if (response.status === 404 && supaUrl && supaKey && !isChannelPausedByDowngrade) {
          await fetch(`${supaUrl}/rest/v1/crm_channels?instance_name=eq.${encodeURIComponent(instanceName)}&tenant_id=eq.${tenantId}`, {
            method: "PATCH",
            headers: { apikey: supaKey, Authorization: "Bearer " + supaKey, "Content-Type": "application/json" },
            body: JSON.stringify({ status: "disconnected" })
          }).catch(() => {});
          if (whatsappSlots) {
            whatsappSlots = whatsappSlots.map((slot) =>
              slot.instanceName === instanceName ? { ...slot, status: "disconnected" } : slot
            );
          }
        }
        return NextResponse.json({
          instanceName,
          slot: extractSlotFromInstanceName(instanceName),
          state: isChannelPausedByDowngrade ? "paused" : "disconnected",
          connected: false,
          pausedByDowngrade: isChannelPausedByDowngrade,
          qrScanned: false,
          phoneNumber: null,
          whatsappSlots
        }, { status: 200 });
      }

      const data = await response.json();
      const state = data?.instance?.state ?? data?.state ?? "close";
      const isConnected = state === "open" && !isChannelPausedByDowngrade;

      let phoneNumber: string | null = extractPhoneFromJid(data?.instance?.owner ?? data?.instance?.wuid ?? data?.ownerJid);
      let profileName: string | null = data?.instance?.profileName ?? null;

      if (state === "open" || state === "connecting") {
        try {
          const infoRes = await fetch(`${url}/instance/fetchInstances?instanceName=${encodeURIComponent(instanceName)}`, {
            headers: { apikey: key },
            cache: "no-store",
            signal: AbortSignal.timeout(3500)
          });
          if (infoRes.ok) {
            const infoData = await infoRes.json();
            const instObj = Array.isArray(infoData)
              ? infoData.find((i: { name?: string; instanceName?: string; instance?: { instanceName?: string } }) => (i?.name || i?.instance?.instanceName || i?.instanceName) === instanceName) || infoData[0]
              : infoData?.instance || infoData;
            if (instObj) {
              phoneNumber = phoneNumber || extractPhoneFromJid(instObj.ownerJid || instObj.owner || instObj.number || instObj?.instance?.owner);
              profileName = profileName || instObj.profileName || instObj?.instance?.profileName || null;
              if (phoneNumber && state === "connecting") {
                qrScannedFromWebhook = true;
              }
            }
          }
        } catch {}
      }

      const prevChannel = channels.find((c: { instance_name: string; status: string }) => c.instance_name === instanceName);
      const wasConnected = prevChannel?.status === "connected" || prevChannel?.status === "open";
      const isTransientReconnect = wasConnected && state === "connecting";

      // Sync channel status in Supabase:
      // Reconexao rapida ("connecting") de um canal ja conectado NAO pode derrubar status nem resetar conversas.
      if (supaUrl && supaKey && !isChannelPausedByDowngrade && !isTransientReconnect) {
        const dbStatus = isConnected ? "connected" : "disconnected";
        try {
          const patchRes = await fetch(`${supaUrl}/rest/v1/crm_channels?instance_name=eq.${encodeURIComponent(instanceName)}&tenant_id=eq.${tenantId}`, {
            method: "PATCH",
            headers: {
              apikey: supaKey,
              Authorization: "Bearer " + supaKey,
              "Content-Type": "application/json",
              Prefer: "return=representation"
            },
            body: JSON.stringify({ status: dbStatus })
          });
          if (!patchRes.ok) throw new Error("channel_status_write_failed");
          const updated = await patchRes.json();
          if (Array.isArray(updated) && updated.length === 0 && tenantId) {
            await fetch(`${supaUrl}/rest/v1/crm_channels`, {
              method: "POST",
              headers: {
                apikey: supaKey,
                Authorization: "Bearer " + supaKey,
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                tenant_id: tenantId,
                provider: "evolution",
                instance_name: instanceName,
                status: dbStatus
              })
            });
          }
          // So registra corte/reset quando houver desconexao confirmada ("close") ou troca real de numero conectado.
          const confirmedExternalClose = wasConnected && state === "close";
          if (confirmedExternalClose || (isConnected && phoneNumber)) {
            const sRes = await fetch(`${supaUrl}/rest/v1/crm_tenant_settings?tenant_id=eq.${encodeURIComponent(tenantId)}&select=business_description&limit=1`, {
              headers: { apikey: supaKey, Authorization: "Bearer " + supaKey },
              cache: "no-store",
              signal: AbortSignal.timeout(3500)
            });
            const sRows = sRes.ok ? await sRes.json() : [];
            const rawDesc = sRows?.[0]?.business_description;
            const parsed = typeof rawDesc === "string" && rawDesc.trim().startsWith("{") ? JSON.parse(rawDesc) : (rawDesc && typeof rawDesc === "object" ? rawDesc : {});
            const prevReset = (parsed?.channelResetAt && typeof parsed.channelResetAt === "object") ? parsed.channelResetAt as Record<string, string> : {};
            const prevPhones = (parsed?.channelPhones && typeof parsed.channelPhones === "object") ? parsed.channelPhones as Record<string, string> : {};

            if (confirmedExternalClose) {
              await patchCrmConfig(tenantId, {
                channelResetAt: { ...prevReset, [instanceName]: new Date().toISOString() }
              });
              await resetChannelSessionState({ tenantId, channelId: prevChannel?.id, instanceName }).catch(() => {});
            } else if (isConnected && phoneNumber) {
              const oldPhone = prevPhones[instanceName];
              if (oldPhone && oldPhone !== phoneNumber) {
                await patchCrmConfig(tenantId, {
                  channelPhones: { ...prevPhones, [instanceName]: phoneNumber },
                  channelResetAt: { ...prevReset, [instanceName]: new Date().toISOString() }
                });
                await resetChannelSessionState({ tenantId, channelId: prevChannel?.id, instanceName }).catch(() => {});
              } else if (!oldPhone) {
                await patchCrmConfig(tenantId, {
                  channelPhones: { ...prevPhones, [instanceName]: phoneNumber }
                });
              }
            }
          }
        } catch {}
      }

      if (isConnected) {
        try {
          const whCheck = await fetch(`${url}/webhook/find/${encodeURIComponent(instanceName)}`, {
            headers: { apikey: key },
            cache: "no-store",
            signal: AbortSignal.timeout(2500)
          });
          const whData = whCheck.ok ? await whCheck.json() : null;
          if (!whData || !whData.enabled || !whData.url) {
            const secret = process.env.CRM_WEBHOOK_SECRET || process.env.EVOLUTION_WEBHOOK_SECRET || "";
            const webhookBase = process.env.EVOLUTION_WEBHOOK_TARGET_URL || "http://host.docker.internal:3040/api/evolution/webhook";
            const targetWebhookUrl = secret
              ? `${webhookBase.replace(/\/$/, "")}?secret=${encodeURIComponent(secret)}`
              : webhookBase.replace(/\/$/, "");
            await fetch(`${url}/webhook/set/${encodeURIComponent(instanceName)}`, {
              method: "POST",
              headers: { "Content-Type": "application/json", apikey: key },
              body: JSON.stringify({
                webhook: {
                  enabled: true,
                  url: targetWebhookUrl,
                  byEvents: false,
                  base64: false,
                  events: [
                    "MESSAGES_UPSERT",
                    "MESSAGES_UPDATE",
                    "MESSAGES_DELETE",
                    "CHATS_DELETE",
                    "CONNECTION_UPDATE",
                    "QRCODE_UPDATED"
                  ],
                  headers: secret ? { "x-crm-webhook-secret": secret } : {}
                }
              }),
              cache: "no-store",
              signal: AbortSignal.timeout(3000)
            }).catch(() => {});
          }
        } catch {}
      }

      let liveQrCode = qrcodeFromWebhook;
      // Nunca chama /instance/connect durante reconexao transitoria de canal ja conectado (evita perturbar sessao ativa)
      if (!liveQrCode && !isConnected && !isTransientReconnect && (state === "connecting" || state === "close")) {
        try {
          const connectRes = await fetch(`${url}/instance/connect/${encodeURIComponent(instanceName)}`, {
            headers: { apikey: key },
            cache: "no-store",
            signal: AbortSignal.timeout(3000)
          });
          if (connectRes.ok) {
            const connectData = await connectRes.json();
            liveQrCode = (
              sanitizeQr(connectData?.base64) ||
              sanitizeQr(connectData?.qrcode?.base64) ||
              sanitizeQr(connectData?.code) ||
              null
            );
          }
        } catch {}
      }

      return NextResponse.json({
        instanceName,
        slot: extractSlotFromInstanceName(instanceName),
        state: isChannelPausedByDowngrade ? "paused" : state,
        connected: isConnected,
        pausedByDowngrade: isChannelPausedByDowngrade,
        qrScanned: isConnected || qrScannedFromWebhook,
        phoneNumber,
        profileName,
        qrcode: isConnected ? null : liveQrCode,
        whatsappSlots
      });
    } catch {
      return NextResponse.json({
        instanceName,
        slot: extractSlotFromInstanceName(instanceName),
        state: isChannelPausedByDowngrade ? "paused" : "disconnected",
        connected: false,
        pausedByDowngrade: isChannelPausedByDowngrade,
        qrScanned: false,
        phoneNumber: null,
        whatsappSlots,
        message: "Evolution API inacessível no momento"
      }, { status: 200 });
    }
  } catch {
    return NextResponse.json({ error: "status_verification_unavailable" }, { status: 503 });
  }
}
