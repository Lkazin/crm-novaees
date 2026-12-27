import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalPhoneKey,
  clearLidCacheForTests,
  discoverAndCacheContactLid,
  extractLidFromWebhookPayload,
  getCachedContactLid,
  rememberContactLid
} from "./whatsapp-lid";
import { sendText } from "@/lib/agent/evolution";
import { mapEvolutionAckToDeliveryStatus } from "./chat-sync";

test("whatsapp-lid: normaliza telefone BR com e sem 9º dígito para a mesma chave de cache", async () => {
  clearLidCacheForTests();
  assert.equal(canonicalPhoneKey("555181964238"), "555181964238");
  assert.equal(canonicalPhoneKey("5551981964238"), "555181964238");

  await rememberContactLid("novaesweb-ia-teste", "555181964238", "237787139825719@lid");
  assert.equal(await getCachedContactLid("novaesweb-ia-teste", "5551981964238"), "237787139825719@lid");
  clearLidCacheForTests();
});

test("whatsapp-lid: descobre @lid via /chat/findChats pelo messageId quando webhook traz addressingMode='lid'", async () => {
  clearLidCacheForTests();
  const originalFetch = globalThis.fetch;
  try {
    const webhookInfo = extractLidFromWebhookPayload({
      event: "messages.upsert",
      instance: "novaesweb-ia-teste",
      data: {
        key: {
          remoteJid: "555181964238@s.whatsapp.net",
          remoteJidAlt: "555181964238@s.whatsapp.net",
          id: "AC2A04E134DA3CB46C66F73747185251",
          addressingMode: "lid"
        }
      }
    });
    assert.equal(webhookInfo?.addressingMode, "lid");
    assert.equal(webhookInfo?.phone, "555181964238");
    assert.equal(webhookInfo?.messageId, "AC2A04E134DA3CB46C66F73747185251");

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/chat/whatsappNumbers/")) {
        return Response.json([{ exists: true, jid: "555181964238@s.whatsapp.net", number: "555181964238" }]);
      }
      if (url.includes("/chat/findChats/")) {
        return Response.json([
          {
            remoteJid: "237787139825719@lid",
            lastMessage: { key: { id: "AC2A04E134DA3CB46C66F73747185251" } }
          }
        ]);
      }
      return Response.json([]);
    }) as typeof fetch;

    const lid = await discoverAndCacheContactLid({
      instance: "novaesweb-ia-teste",
      phone: "555181964238",
      evolutionUrl: "http://evolution.fixture",
      evolutionKey: "fixture-key",
      messageId: "AC2A04E134DA3CB46C66F73747185251"
    });
    assert.equal(lid, "237787139825719@lid");
    assert.equal(await getCachedContactLid("novaesweb-ia-teste", "555181964238"), "237787139825719@lid");
  } finally {
    globalThis.fetch = originalFetch;
    clearLidCacheForTests();
  }
});

test("evolution sendText usa @lid em cache e faz fallback seguro para número se Evolution retornar HTTP 400", async () => {
  clearLidCacheForTests();
  const originalFetch = globalThis.fetch;
  const cfg = { evolutionUrl: "http://evolution.fixture", evolutionKey: "fixture-only", instance: "novaesweb-ia-teste", sendFormat: "v2" as const };
  try {
    await rememberContactLid("novaesweb-ia-teste", "555181964238", "237787139825719@lid");

    // 1. Caminho feliz: envia usando o @lid em cache
    const sentNumbers1: string[] = [];
    globalThis.fetch = (async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { number: string };
      sentNumbers1.push(body.number);
      return Response.json({ key: { id: "MSG_LID_OK" } }, { status: 201 });
    }) as typeof fetch;

    const okRes = await sendText("555181964238", "Oi via LID", cfg, "novaesweb-ia-teste");
    assert.equal(okRes.messageId, "MSG_LID_OK");
    assert.deepEqual(sentNumbers1, ["237787139825719@lid"]);

    // 2. Fallback seguro: se a Evolution devolver HTTP 400 no @lid, reenvia automaticamente no número padrão
    const sentNumbers2: string[] = [];
    globalThis.fetch = (async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { number: string };
      sentNumbers2.push(body.number);
      if (body.number.endsWith("@lid")) {
        return new Response(JSON.stringify({ message: "exists: false" }), { status: 400 });
      }
      return Response.json({ key: { id: "MSG_PN_FALLBACK" } }, { status: 201 });
    }) as typeof fetch;

    const fallbackRes = await sendText("555181964238", "Oi fallback", cfg, "novaesweb-ia-teste");
    assert.equal(fallbackRes.messageId, "MSG_PN_FALLBACK");
    assert.deepEqual(sentNumbers2, ["237787139825719@lid", "555181964238"]);
  } finally {
    globalThis.fetch = originalFetch;
    clearLidCacheForTests();
  }
});

test("mapEvolutionAckToDeliveryStatus mapeia status 0 e ERROR para failed", () => {
  assert.equal(mapEvolutionAckToDeliveryStatus(0), "failed");
  assert.equal(mapEvolutionAckToDeliveryStatus("0"), "failed");
  assert.equal(mapEvolutionAckToDeliveryStatus("ERROR"), "failed");
  assert.equal(mapEvolutionAckToDeliveryStatus("FAILED"), "failed");
  assert.equal(mapEvolutionAckToDeliveryStatus("SERVER_ACK"), "sent");
  assert.equal(mapEvolutionAckToDeliveryStatus("DELIVERY_ACK"), "delivered");
  assert.equal(mapEvolutionAckToDeliveryStatus("READ"), "read");
});
