import { NextRequest } from "next/server";
import crypto from "crypto";
import { requireTenantFeature, ensureRedisReady } from "@/lib/crm/plans";
import { authorizeCrmTenant } from "@/lib/crm/tenant-access";
import { isAllowedOrigin, privateJson, supabaseSettings } from "@/lib/crm/supabase-server";
import { sendMedia, sendText, type EvolutionMediaPayload, type EvolutionQuotedMessage, type EvolutionSendConfig } from "@/lib/agent/evolution";
import { resolveChannelSlot } from "@/lib/crm/whatsapp-slots";
import { normalizeLocalServiceUrl } from "@/lib/runtime-url";
import { markOutboundEcho } from "@/lib/crm/chat-sync";
import { discoverAndCacheContactLid } from "@/lib/crm/whatsapp-lid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return privateJson({ error: "json_required" }, 415);
  }

  try {

    const body = await request.json();
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
    const conversationId = typeof body.conversationId === "string" ? body.conversationId : "";
    const messageText = typeof body.message === "string" ? body.message.trim() : "";

    const rawReply = body.replyTo && typeof body.replyTo === "object" ? body.replyTo : null;
    const replyTo = rawReply
      ? {
          externalId: typeof rawReply.externalId === "string" ? rawReply.externalId.trim() : "",
          body: typeof rawReply.body === "string" ? rawReply.body.trim().slice(0, 220) : "",
          direction: rawReply.direction === "outbound" ? "outbound" : "inbound",
          senderLabel: typeof rawReply.senderLabel === "string" ? rawReply.senderLabel.trim().slice(0, 60) : ""
        }
      : null;

    const rawMedia = body.media && typeof body.media === "object" ? body.media : null;
    let mediaPayload: EvolutionMediaPayload | null = null;
    if (rawMedia) {
      const mediatype = rawMedia.mediatype === "image" || rawMedia.mediatype === "audio" || rawMedia.mediatype === "document"
        ? rawMedia.mediatype
        : null;
      const mimetype = typeof rawMedia.mimetype === "string" ? rawMedia.mimetype.trim() : "";
      const base64 = typeof rawMedia.base64 === "string" ? rawMedia.base64.trim() : "";
      const fileName = typeof rawMedia.fileName === "string" ? rawMedia.fileName.trim().slice(0, 140) : undefined;
      if (!mediatype || !mimetype || !base64) {
        return privateJson({ error: "invalid_media", message: "Arquivo de mídia inválido." }, 400);
      }
      if (base64.length > 8_500_000) {
        return privateJson({ error: "media_too_large", message: "O arquivo excede o limite de 6 MB." }, 413);
      }
      mediaPayload = { mediatype, mimetype, base64, fileName, caption: messageText };
    }

    if (!UUID.test(tenantId) || !UUID.test(conversationId)) {
      return privateJson({ error: "invalid_request_params" }, 400);
    }
    if (!mediaPayload && (!messageText || messageText.length < 1)) {
      return privateJson({ error: "empty_message" }, 400);
    }
    if (messageText.length > 2000) {
      return privateJson({ error: "message_too_long" }, 400);
    }

    // 1. Verify operator membership in tenant
    const access = await authorizeCrmTenant(request, tenantId, ["owner", "admin", "agent"]);
    if (!access) return privateJson({ error: "not_authorized" }, 403);
    const featureGuard = await requireTenantFeature(tenantId, "human_handoff");
    if (!featureGuard.allowed) return privateJson({ error: featureGuard.errorCode, state: featureGuard.state, message: featureGuard.message }, featureGuard.statusHttp);
    const operator = { id: access.operatorId };

    const { url } = supabaseSettings();
    const secret = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY ?? "";
    if (secret.length < 30) return privateJson({ error: "service_not_configured" }, 503);

    // 2. Fetch conversation details
    const rConv = await fetch(
      url + `/rest/v1/crm_conversations?id=eq.${conversationId}&tenant_id=eq.${tenantId}&select=id,contact_id,channel_id,mode,status&limit=1`,
      { headers: { apikey: secret, Authorization: "Bearer " + secret }, cache: "no-store" }
    );
    if (!rConv.ok) return privateJson({ error: "conversation_not_found" }, 404);
    const convs = (await rConv.json()) as Array<{ id: string; contact_id: string; channel_id: string; mode: string; status: string }>;
    if (!convs.length) return privateJson({ error: "conversation_not_found" }, 404);
    const conv = convs[0];

    // 3. Fetch contact phone
    const rContact = await fetch(
      url + `/rest/v1/crm_contacts?id=eq.${conv.contact_id}&tenant_id=eq.${tenantId}&select=id,phone,display_name&limit=1`,
      { headers: { apikey: secret, Authorization: "Bearer " + secret }, cache: "no-store" }
    );
    if (!rContact.ok) return privateJson({ error: "contact_not_found" }, 404);
    const contacts = (await rContact.json()) as Array<{ id: string; phone: string; display_name: string }>;
    if (!contacts.length || !contacts[0].phone) return privateJson({ error: "contact_phone_missing" }, 400);
    const contactPhone = contacts[0].phone;

    // 4. Fetch channel instance if available, with tenant fallback
    let targetInstance: string | undefined;
    if (conv.channel_id) {
      const rChannel = await fetch(
        url + `/rest/v1/crm_channels?id=eq.${conv.channel_id}&tenant_id=eq.${tenantId}&select=instance_name,status&limit=1`,
        { headers: { apikey: secret, Authorization: "Bearer " + secret }, cache: "no-store" }
      );
      if (rChannel.ok) {
        const channels = (await rChannel.json()) as Array<{ instance_name: string; status: string }>;
        if (channels[0]?.status === "paused") {
          return privateJson({
            error: "channel_paused",
            message: "O canal WhatsApp desta conversa está pausado no painel."
          }, 403);
        }
        if (channels[0]?.status === "connected" && channels[0]?.instance_name) {
          targetInstance = channels[0].instance_name;
        }
      }
    }
    const tenantName = access.tenants.find((t) => t.id === tenantId)?.name ?? null;
    if (!targetInstance) {
      const rTenantChannels = await fetch(
        url + `/rest/v1/crm_channels?tenant_id=eq.${tenantId}&select=id,instance_name,status&order=updated_at.desc&limit=5`,
        { headers: { apikey: secret, Authorization: "Bearer " + secret }, cache: "no-store" }
      );
      if (rTenantChannels.ok) {
        const tChannels = (await rTenantChannels.json()) as Array<{ id: string; instance_name: string; status: string }>;
        const connected = tChannels.find((c) => c.status === "connected" && resolveChannelSlot(c.instance_name, tenantName) <= featureGuard.effectivePlan.maxWhatsappConnections);
        if (connected) {
          targetInstance = connected.instance_name;
          // Re-bind conversation to active connected channel
          void fetch(url + `/rest/v1/crm_conversations?id=eq.${conversationId}&tenant_id=eq.${tenantId}`, {
            method: "PATCH",
            headers: { apikey: secret, Authorization: "Bearer " + secret, "Content-Type": "application/json" },
            body: JSON.stringify({ channel_id: connected.id })
          }).catch(() => {});
        }
      }
    }
    if (!targetInstance || resolveChannelSlot(targetInstance, tenantName) > featureGuard.effectivePlan.maxWhatsappConnections) {
      return privateJson({
        error: "channel_unavailable_or_locked",
        message: "O WhatsApp desta empresa está desconectado ou indisponível. Conecte o WhatsApp na aba WhatsApp para responder aos clientes."
      }, 403);
    }

    // 5. Send real WhatsApp message via Evolution API with Idempotency Guard
    const rawIdempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
    const hashSource = mediaPayload
      ? `${mediaPayload.mediatype}:${mediaPayload.fileName || ""}:${mediaPayload.base64.slice(0, 64)}:${messageText}`
      : messageText;
    const textHash = crypto.createHash("sha256").update(hashSource).digest("hex").slice(0, 16);
    const idempotencyKey = rawIdempotencyKey || `crm:idempotency:send:${tenantId}:${conversationId}:${textHash}`;

    const redis = await ensureRedisReady();
    let acquiredLock = false;
    try {
      if (redis) {
        const lockOk = await redis.set(idempotencyKey, "sending", "EX", 15, "NX");
        if (lockOk !== "OK") {
          const currentStatus = await redis.get(idempotencyKey);
          if (currentStatus === "sent") {
            return privateJson({ success: true, messageId: "idempotent_duplicate", note: "Mensagem já enviada previamente." });
          }
          return privateJson({ error: "send_in_progress", message: "Envio em andamento. Aguarde alguns instantes." }, 409);
        }
        acquiredLock = true;
      }
    } catch {}

    const evolutionUrl = normalizeLocalServiceUrl(process.env.EVOLUTION_API_URL, "").replace(/\/+$/, "");
    const evolutionKey = process.env.EVOLUTION_API_KEY ?? "";
    if (!evolutionUrl || !evolutionKey) {
      if (acquiredLock && redis) { try { await redis.del(idempotencyKey); } catch {} }
      return privateJson({ error: "evolution_not_configured" }, 503);
    }
    const cfg: EvolutionSendConfig = {
      evolutionUrl,
      evolutionKey,
      instance: targetInstance || process.env.EVOLUTION_INSTANCE || "default",
      sendFormat: process.env.EVOLUTION_SEND_FORMAT === "legacy" ? "legacy" : "v2",
    };

    const quotedPayload: EvolutionQuotedMessage | undefined =
      replyTo?.externalId
        ? {
            key: {
              id: replyTo.externalId,
              remoteJid: contactPhone.includes("@") ? contactPhone : `${contactPhone.replace(/\D/g, "")}@s.whatsapp.net`,
              fromMe: replyTo.direction === "outbound"
            },
            ...(replyTo.body ? { message: { conversation: replyTo.body } } : {})
          }
        : undefined;

    // Resolve e armazena em cache o @lid real do contato (se usar modo LID no WhatsApp)
    // antes do envio manual, evitando rejeicao silenciosa (status ERROR) em contas migradas para LID.
    if (!contactPhone.includes("@lid")) {
      await discoverAndCacheContactLid({
        instance: targetInstance,
        phone: contactPhone,
        evolutionUrl,
        evolutionKey
      }).catch(() => null);
    }

    let sendOutcome: { messageId?: string } | void;
    try {
      if (mediaPayload) {
        sendOutcome = await sendMedia(contactPhone, mediaPayload, cfg, targetInstance, quotedPayload);
      } else {
        sendOutcome = await sendText(contactPhone, messageText, cfg, targetInstance, quotedPayload);
      }
    } catch (sendErr) {
      if (acquiredLock && redis) { try { await redis.del(idempotencyKey); } catch {} }
      console.error("[operator-send-error] Failed to send via Evolution:", sendErr);
      const rawMessage = sendErr instanceof Error ? sendErr.message : "WhatsApp delivery failed";
      let friendlyMessage = "Falha ao enviar mensagem pelo WhatsApp. Verifique se o aparelho está conectado à internet.";
      if (rawMessage.includes("Connection Closed") || rawMessage.includes("HTTP 400") || rawMessage.includes("close")) {
        friendlyMessage = "A conexão com o WhatsApp foi encerrada ou expirou. Por favor, reconecte o QR Code na aba WhatsApp.";
      } else if (rawMessage.includes("fetch failed") || rawMessage.includes("ECONNREFUSED")) {
        friendlyMessage = "Serviço do WhatsApp temporariamente indisponível. Tente novamente em alguns instantes.";
      }
      return privateJson({
        error: "evolution_send_failed",
        details: rawMessage,
        message: friendlyMessage
      }, 502);
    }

    const externalId = (sendOutcome && typeof sendOutcome === "object" && "messageId" in sendOutcome)
      ? sendOutcome.messageId
      : null;
    if (externalId) {
      await markOutboundEcho(externalId);
    }

    const baseBody = mediaPayload
      ? mediaPayload.mediatype === "image"
        ? `[Imagem: ${mediaPayload.fileName || "foto"}]${messageText ? ` ${messageText}` : ""}`
        : mediaPayload.mediatype === "audio"
          ? `[Áudio: ${mediaPayload.fileName || "áudio"}]${messageText ? ` ${messageText}` : ""}`
          : `[Arquivo: ${mediaPayload.fileName || "documento"}]${messageText ? ` ${messageText}` : ""}`
      : messageText;

    const quotePrefix = replyTo?.body
      ? `> [${replyTo.senderLabel || "Respondendo"}]: ${replyTo.body.replace(/\s+/g, " ").slice(0, 140)}\n`
      : "";
    const storedBody = `${quotePrefix}${baseBody}`;

    // 6. Record message in Supabase crm_messages with provider external_id
    const rMsg = await fetch(url + "/rest/v1/crm_messages", {
      method: "POST",
      headers: {
        apikey: secret,
        Authorization: "Bearer " + secret,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        tenant_id: tenantId,
        conversation_id: conversationId,
        direction: "outbound",
        sender_type: "human",
        body: storedBody,
        delivery_status: "sent",
        external_id: externalId
      })
    });

    if (acquiredLock && redis) {
      try { await redis.set(idempotencyKey, "sent", "EX", 60); } catch {}
    }
    const savedMsg = rMsg.ok ? (await rMsg.json())?.[0] : null;

    // 7. Update conversation: ensure mode is human, assigned to this operator, and status is pending (maps to waiting_client)
    const validOpId = operator.id && UUID.test(operator.id) ? operator.id : null;
    await fetch(url + `/rest/v1/crm_conversations?id=eq.${conversationId}&tenant_id=eq.${tenantId}`, {
      method: "PATCH",
      headers: { apikey: secret, Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "human",
        ...(validOpId ? { assigned_to: validOpId } : {}),
        status: "pending",
        last_message_at: new Date().toISOString()
      })
    });
    try {
      if (redis && conv.contact_id) {
        await redis.set(`crm:human_lock:${tenantId}:${conv.contact_id}`, "1");
      }
    } catch {}

    // Mark any pending handoffs as accepted by this operator
    await fetch(
      `${url}/rest/v1/crm_handoffs?tenant_id=eq.${tenantId}&conversation_id=eq.${conversationId}&status=eq.pending`,
      {
        method: "PATCH",
        headers: { apikey: secret, Authorization: "Bearer " + secret, "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "accepted",
          ...(validOpId ? { accepted_by: validOpId } : {}),
          accepted_at: new Date().toISOString()
        })
      }
    ).catch(() => {});

    return privateJson({
      success: true,
      message: savedMsg || {
        id: "msg_" + Date.now(),
        conversation_id: conversationId,
        direction: "outbound",
        sender_type: "human",
        body: storedBody,
        created_at: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error("[operator-send-exception]", err);
    return privateJson({ error: "operator_send_unavailable" }, 500);
  }
}

