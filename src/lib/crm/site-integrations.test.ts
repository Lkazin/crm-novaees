import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SITE_ORDER_TEMPLATES,
  buildStoreIntegrationPrompts,
  mergeSiteOrderTemplates,
  renderSiteOrderMessage,
} from "./site-integrations-prompts";

describe("site-integrations-prompts", () => {
  it("renders all 3 delivery order stages and pickup variant cleanly", () => {
    const templates = mergeSiteOrderTemplates(DEFAULT_SITE_ORDER_TEMPLATES);

    const msg1 = renderSiteOrderMessage(templates, "order_received", "delivery", {
      customerName: "Maria Oliveira",
      storeName: "Pizzaria Bella",
      orderId: "#1042",
      estimatedMinutes: 35,
      itemsSummary: "1x Pizza Calabresa G, 1x Guaraná 2L",
    });
    assert.match(msg1, /Olá, Maria!/);
    assert.match(msg1, /#1042/);
    assert.match(msg1, /Pizzaria Bella/);
    assert.match(msg1, /35 min/);
    assert.match(msg1, /Pizza Calabresa/);

    const msg2Delivery = renderSiteOrderMessage(templates, "out_for_delivery", "delivery", {
      customerName: "Maria",
      storeName: "Pizzaria Bella",
      orderId: "1042",
      courierName: "Carlos",
    });
    assert.match(msg2Delivery, /sair para entrega/i);
    assert.match(msg2Delivery, /Carlos/);

    const msg2Pickup = renderSiteOrderMessage(templates, "out_for_delivery", "pickup", {
      customerName: "Maria",
      storeName: "Pizzaria Bella",
      orderId: "1042",
    });
    assert.match(msg2Pickup, /pronto para retirada no balcão/i);

    const msg3 = renderSiteOrderMessage(templates, "delivered", "delivery", {
      customerName: "Maria",
      storeName: "Pizzaria Bella",
      orderId: "1042",
    });
    assert.match(msg3, /entregue com sucesso/i);
  });

  it("generates 6 ordered numbered prompts mentioning both WhatsApp numbers and zero CRM DB access", () => {
    const prompts = buildStoreIntegrationPrompts({
      apiBaseUrl: "https://app.novaesweb.site",
      inviteToken: "nwinv_test1234567890",
      storeLabel: "Burger House",
    });

    assert.equal(prompts.length, 6);
    assert.deepEqual(
      prompts.map((p) => p.step),
      [1, 2, 3, 4, 5, 6]
    );
    assert.equal(prompts[1].pauseAfterForApproval, true);
    assert.match(prompts[0].prompt, /NÃO ALTERE NENHUM ARQUIVO/i);
    assert.match(prompts[1].prompt, /nwinv_test1234567890/);
    assert.match(prompts[1].prompt, /WhatsApp oficial da LOJA/i);
    assert.match(prompts[1].prompt, /WhatsApp do CLIENTE/i);
    assert.match(prompts[2].prompt, /customerPhone/);
    assert.match(prompts[2].prompt, /storeWhatsapp/);
    assert.match(prompts[3].prompt, /ANTI-PIX NÃO PAGO/i);
    assert.match(prompts[4].prompt, /out_for_delivery/);
    assert.match(prompts[4].prompt, /delivered/);
    assert.match(prompts[5].prompt, /courier_app/);
  });
});
