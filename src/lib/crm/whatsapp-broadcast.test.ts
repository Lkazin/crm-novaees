import test from "node:test";
import assert from "node:assert/strict";
import {
  addOptOutPhone,
  clearBroadcastMemoryForTests,
  createAndStartCampaign,
  isBrazilBusinessHours,
  isDisconnectError,
  isOptOutMessageText,
  isPhoneOptedOut,
  loadBroadcastState,
  parseManualPhoneList,
  removeOptOutPhone,
  renderBroadcastMessage,
  sanitizeBroadcastIntervals,
  updateCampaignControl,
} from "./whatsapp-broadcast";

test("renderBroadcastMessage personaliza {nome}, {empresa} e {plano} corretamente", () => {
  const msg = renderBroadcastMessage(
    "Oi {nome}, tudo bem? Novidade da {empresa} no plano {plano}!",
    { name: "Camila Dias", company: "Pizzaria Bella Massa", plan: "Profissional" }
  );
  assert.equal(msg, "Oi Camila, tudo bem? Novidade da Pizzaria Bella Massa no plano Profissional!");

  const fallback = renderBroadcastMessage("Olá {{nome}}!", {});
  assert.equal(fallback, "Olá cliente!");
});

test("isOptOutMessageText reconhece comandos curtos de descadastro e ignora conversas normais", () => {
  assert.equal(isOptOutMessageText("SAIR"), true);
  assert.equal(isOptOutMessageText("parar!"), true);
  assert.equal(isOptOutMessageText("Não quero mais"), true);
  assert.equal(isOptOutMessageText("descadastrar"), true);
  assert.equal(isOptOutMessageText("Quero saber que horas vocês vão sair para entrega"), false);
  assert.equal(isOptOutMessageText("Boa tarde, qual o valor da pizza?"), false);
});

test("parseManualPhoneList aceita múltiplos formatos e remove duplicados com/sem 9º dígito", () => {
  const parsed = parseManualPhoneList(
    "Camila, (21) 98130-9575\n552181309575\nJoão Silva | 51981964238\ninvalido"
  );
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].phone, "5521981309575");
  assert.equal(parsed[0].name, "Camila");
  assert.equal(parsed[1].phone, "5551981964238");
  assert.equal(parsed[1].name, "João Silva");
});

test("sanitizeBroadcastIntervals aplica pisos mínimos seguros para cliente (15-25s) e master (10-15s)", () => {
  const clientLow = sanitizeBroadcastIntervals("tenant", 2, 5);
  assert.equal(clientLow.minDelaySec, 15);
  assert.equal(clientLow.maxDelaySec, 25);

  const masterLow = sanitizeBroadcastIntervals("master", 1, 3);
  assert.equal(masterLow.minDelaySec, 10);
  assert.equal(masterLow.maxDelaySec, 15);
});

test("isBrazilBusinessHours identifica horário comercial BRT (08h às 20h59) e fora do horário", () => {
  // 15:00 UTC = 12:00 BRT
  const midday = isBrazilBusinessHours(new Date("2026-12-28T15:00:00Z"));
  assert.equal(midday.isBusinessHours, true);
  assert.equal(midday.warningMessage, null);

  // 03:00 UTC = 00:00 BRT
  const midnight = isBrazilBusinessHours(new Date("2026-12-28T03:00:00Z"));
  assert.equal(midnight.isBusinessHours, false);
  assert.ok(midnight.warningMessage?.includes("fora do horário comercial"));
});

test("isDisconnectError diferencia queda de instância de erro individual de número", () => {
  assert.equal(isDisconnectError(404, "Instance not found"), true);
  assert.equal(isDisconnectError(500, "Connection Closed"), true);
  assert.equal(isDisconnectError(400, '{"exists":false}'), false);
});

test("opt-out pula contato na campanha e limite diário bloqueia excesso no plano do cliente", async () => {
  clearBroadcastMemoryForTests();
  const prevSkip = process.env.SKIP_WHATSAPP_DISPATCH;
  process.env.SKIP_WHATSAPP_DISPATCH = "1";
  const tenantId = "11111111-1111-4111-8111-111111111111";

  try {
    await addOptOutPhone("tenant", tenantId, "5521981309575");
    let state = await loadBroadcastState("tenant", tenantId);
    assert.equal(isPhoneOptedOut(state, "21981309575"), true);

    // Excesso de limite diário deve ser rejeitado
    await assert.rejects(
      () =>
        createAndStartCampaign({
          scope: "tenant",
          ownerId: tenantId,
          title: "Teste limite",
          messageTemplate: "Oi {nome}",
          audienceLabel: "Manual",
          instanceName: "loja-teste",
          recipients: [
            { phone: "5511999990001", name: "Ana" },
            { phone: "5511999990002", name: "Bruno" },
          ],
          dailyLimit: 1,
          riskAcceptedAt: new Date().toISOString(),
          riskAcceptedBy: "dono@loja.com",
        }),
      /Limite diário|restam 1 envios/i
    );

    // Campanha válida: pula o contato com opt-out e envia o outro (em modo dry-run)
    const { campaign, skippedOptOut } = await createAndStartCampaign({
      scope: "tenant",
      ownerId: tenantId,
      title: "Promoção",
      messageTemplate: "Oi {nome}",
      audienceLabel: "Manual",
      instanceName: "loja-teste",
      recipients: [
        { phone: "5521981309575", name: "OptOut" },
        { phone: "5511999990001", name: "Ana" },
      ],
      dailyLimit: 100,
      riskAcceptedAt: new Date().toISOString(),
      riskAcceptedBy: "dono@loja.com",
    });
    assert.equal(skippedOptOut, 1);
    assert.equal(campaign.totalCount, 2);

    // Aguarda conclusão do runner em modo dry-run
    await new Promise((r) => setTimeout(r, 150));
    state = await loadBroadcastState("tenant", tenantId);
    const done = state.campaigns.find((c) => c.id === campaign.id)!;
    assert.equal(done.status, "completed");
    assert.equal(done.sentCount, 1);
    assert.equal(done.skippedOptOutCount, 1);

    // Remover opt-out funciona
    const removed = await removeOptOutPhone("tenant", tenantId, "5521981309575");
    assert.equal(removed, true);
    state = await loadBroadcastState("tenant", tenantId);
    assert.equal(isPhoneOptedOut(state, "5521981309575"), false);

    // Campanha inexistente lança erro ao pausar
    await assert.rejects(
      () =>
        updateCampaignControl({
          scope: "tenant",
          ownerId: tenantId,
          campaignId: "nao-existe",
          control: "pause",
          dailyLimit: 100,
        }),
      /não encontrada/i
    );
  } finally {
    if (prevSkip === undefined) delete process.env.SKIP_WHATSAPP_DISPATCH;
    else process.env.SKIP_WHATSAPP_DISPATCH = prevSkip;
    clearBroadcastMemoryForTests();
  }
});
