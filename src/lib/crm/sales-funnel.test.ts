import test from "node:test";
import assert from "node:assert/strict";
import {
  SALES_FUNNEL_STAGES,
  computeFunnelSummary,
  detectFunnelStageHint,
  formatCentsToBrlCurrency,
  isValidFunnelStage,
  parseBrlToCentsSafe,
  type FunnelBoardDeal,
} from "./sales-funnel";

test("sales-funnel: exposes 6 ordered commercial stages with valid IDs", () => {
  assert.equal(SALES_FUNNEL_STAGES.length, 6);
  assert.deepEqual(
    SALES_FUNNEL_STAGES.map((s) => s.id),
    ["novo_lead", "qualificando", "orcamento", "negociacao", "ganho", "perdido"]
  );
  assert.equal(isValidFunnelStage("orcamento"), true);
  assert.equal(isValidFunnelStage("invalid_stage"), false);
});

test("sales-funnel: parses BRL input strings and numbers safely into cents", () => {
  assert.equal(parseBrlToCentsSafe("R$ 1.250,90"), 125090);
  assert.equal(parseBrlToCentsSafe("139,90"), 13990);
  assert.equal(parseBrlToCentsSafe("298"), 29800);
  assert.equal(parseBrlToCentsSafe(79.8), 7980);
  assert.equal(parseBrlToCentsSafe(""), 0);
  assert.equal(parseBrlToCentsSafe("-50"), 5000);
  assert.match(formatCentsToBrlCurrency(13990), /139,90/);
});

test("sales-funnel: detects commercial intent for automatic stage suggestion", () => {
  assert.equal(detectFunnelStageHint("Oi").stage, "novo_lead");
  assert.equal(detectFunnelStageHint("Qual o valor da pizza grande e entrega?").stage, "orcamento");
  assert.equal(detectFunnelStageHint("Pode fechar, manda o pix por favor!").stage, "negociacao");
  assert.equal(detectFunnelStageHint("Tudo bem", "human").stage, "qualificando");
});

test("sales-funnel: computes open pipeline, won total, and conversion rate accurately", () => {
  const sample: FunnelBoardDeal[] = [
    {
      id: "1",
      contactName: "Ana",
      contactPhone: "5521999990001",
      title: "Pedido 1",
      stage: "orcamento",
      valueCents: 15000,
      notes: "",
      source: "whatsapp",
      createdAt: "2026-12-27T10:00:00Z",
      updatedAt: "2026-12-27T10:00:00Z",
    },
    {
      id: "2",
      contactName: "Bruno",
      contactPhone: "5521999990002",
      title: "Pedido 2",
      stage: "negociacao",
      valueCents: 25000,
      notes: "",
      source: "whatsapp",
      createdAt: "2026-12-27T10:00:00Z",
      updatedAt: "2026-12-27T10:00:00Z",
    },
    {
      id: "3",
      contactName: "Carla",
      contactPhone: "5521999990003",
      title: "Venda fechada",
      stage: "ganho",
      valueCents: 50000,
      notes: "",
      source: "manual",
      createdAt: "2026-12-27T10:00:00Z",
      updatedAt: "2026-12-27T10:00:00Z",
    },
    {
      id: "4",
      contactName: "Diego",
      contactPhone: "5521999990004",
      title: "Desistiu",
      stage: "perdido",
      valueCents: 10000,
      notes: "",
      source: "whatsapp",
      createdAt: "2026-12-27T10:00:00Z",
      updatedAt: "2026-12-27T10:00:00Z",
    },
  ];

  const summary = computeFunnelSummary(sample);
  assert.equal(summary.openCount, 2);
  assert.equal(summary.openValueCents, 40000);
  assert.equal(summary.wonCount, 1);
  assert.equal(summary.wonValueCents, 50000);
  assert.equal(summary.lostCount, 1);
  assert.equal(summary.conversionRatePercent, 50);
  assert.equal(summary.byStage.orcamento.valueCents, 15000);
  assert.equal(summary.byStage.ganho.count, 1);
});
