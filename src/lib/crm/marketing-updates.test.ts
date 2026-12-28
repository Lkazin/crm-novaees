import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMarketingUnsubscribeUrl,
  buildMarketingUpdateEmail,
  buildMarketingUpdateWhatsappTemplate,
  createMarketingUnsubscribeToken,
  maskEmailForPublicDisplay,
  verifyMarketingUnsubscribeToken,
} from "./marketing-updates";

const TEST_SECRET = "super-secret-novaesweb-test-key-2026-lgpd";
const TENANT_ID = "11111111-2222-3333-4444-555555555555";

test("createMarketingUnsubscribeToken & verifyMarketingUnsubscribeToken sign and validate securely", () => {
  const token = createMarketingUnsubscribeToken(TENANT_ID, "Loja@Exemplo.COM", {
    secret: TEST_SECRET,
    nowMs: 1_760_000_000_000,
  });

  const verified = verifyMarketingUnsubscribeToken(token, { secret: TEST_SECRET });
  assert.ok(verified);
  assert.equal(verified.tenantId, TENANT_ID);
  assert.equal(verified.email, "loja@exemplo.com");

  // Tampered signature must fail closed
  const tampered = `${token.slice(0, -2)}00`;
  assert.equal(verifyMarketingUnsubscribeToken(tampered, { secret: TEST_SECRET }), null);

  // Wrong secret must fail closed
  assert.equal(verifyMarketingUnsubscribeToken(token, { secret: "another-secret-key-completely-different" }), null);
});

test("buildMarketingUpdateEmail personalizes copy, escapes HTML, and embeds 1-click unsubscribe link", () => {
  const token = createMarketingUnsubscribeToken(TENANT_ID, "dona@pizzaria.com", { secret: TEST_SECRET });
  const unsubUrl = buildMarketingUnsubscribeUrl(token, "https://crm.novaesweb.site");

  const built = buildMarketingUpdateEmail({
    ownerName: "Camila <script>alert(1)</script>",
    storeName: "Pizzaria Bella",
    subject: "Novo Funil de Vendas na {{loja}}!",
    headline: "Chegou o Funil de Vendas 2.0",
    message: "Oi {{nome}}, liberamos hoje:\n- Funil visual completo\n- Relatórios mais rápidos",
    ctaLabel: "Abrir meu CRM",
    ctaUrl: "https://crm.novaesweb.site/entrar",
    unsubscribeUrl: unsubUrl,
  });

  assert.equal(built.subject, "Novo Funil de Vendas na Pizzaria Bella!");
  assert.doesNotMatch(built.html, /<script>/i);
  assert.match(built.html, /Funil visual completo/);
  assert.match(built.html, /Cancelar recebimento de novidades/);
  assert.ok(built.html.includes(unsubUrl));
  assert.ok(built.text.includes(unsubUrl));
});

test("buildMarketingUpdateWhatsappTemplate appends automatic SAIR opt-out footer", () => {
  const tpl = buildMarketingUpdateWhatsappTemplate({
    headline: "Nova atualização liberada",
    message: "Agora você pode organizar seus leads no Funil de Vendas da {{loja}}!",
    ctaUrl: "https://crm.novaesweb.site",
  });

  assert.match(tpl, /\{\{nome\}\}/);
  assert.match(tpl, /responda SAIR/i);
  assert.match(tpl, /https:\/\/crm\.novaesweb\.site/);
});

test("maskEmailForPublicDisplay masks local part safely", () => {
  assert.equal(maskEmailForPublicDisplay("camila@novaesweb.site"), "ca***a@novaesweb.site");
  assert.equal(maskEmailForPublicDisplay("ab@x.com"), "a***@x.com");
});
