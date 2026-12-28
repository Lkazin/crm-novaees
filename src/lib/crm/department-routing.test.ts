import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeDepartmentInput,
  resolveDepartmentForRouting,
  type RoutableOperator,
} from "./department-routing";

const team: RoutableOperator[] = [
  { id: "op-julia", name: "Julia", role: "agent", status: "active", department: "financeiro", departmentLabel: "Financeiro" },
  { id: "op-marcos", name: "Marcos", role: "agent", status: "active", department: "vendas", departmentLabel: "Vendas / Comercial" },
  { id: "op-carla", name: "Carla", role: "agent", status: "active", department: "suporte", departmentLabel: "Suporte Técnico" },
  { id: "op-viewer", name: "Pedro", role: "viewer", status: "active", department: "financeiro", departmentLabel: "Financeiro" },
  { id: "op-revoked", name: "Ana", role: "agent", status: "revoked", department: "vendas", departmentLabel: "Vendas / Comercial" },
];

test("routes financial messages and explicit requests directly to Julia (Financeiro)", () => {
  const res = resolveDepartmentForRouting({
    text: "Oi, quero falar com o financeiro sobre a 2ª via do meu boleto",
    operators: team,
  });
  assert.equal(res.matched, true);
  assert.equal(res.explicitRequest, true);
  assert.equal(res.operatorId, "op-julia");
  assert.equal(res.operatorName, "Julia");
  assert.equal(res.departmentKey, "financeiro");
  assert.match(res.customerReply || "", /Julia/);
  assert.match(res.customerReply || "", /Financeiro/);
});

test("routes sales requests directly to Marcos (Vendas)", () => {
  const res = resolveDepartmentForRouting({
    text: "Pode me passar para o setor de vendas? Quero fechar um orçamento",
    operators: team,
  });
  assert.equal(res.matched, true);
  assert.equal(res.explicitRequest, true);
  assert.equal(res.operatorId, "op-marcos");
  assert.equal(res.departmentKey, "vendas");
});

test("routes direct operator name mentions (e.g. 'chama a Julia') immediately", () => {
  const res = resolveDepartmentForRouting({
    text: "Oi, pode chamar a Julia por favor?",
    operators: team,
  });
  assert.equal(res.matched, true);
  assert.equal(res.explicitRequest, true);
  assert.equal(res.operatorId, "op-julia");
});

test("ignores viewer and revoked operators and supports custom departments", () => {
  const customTeam: RoutableOperator[] = [
    { id: "op-cozinha", name: "Lucas", role: "agent", status: "active", ...normalizeDepartmentInput("Cozinha") },
  ];
  const res = resolveDepartmentForRouting({
    text: "Quero falar com o setor cozinha sobre meu lanche",
    operators: customTeam,
  });
  assert.equal(res.matched, true);
  assert.equal(res.explicitRequest, true);
  assert.equal(res.operatorId, "op-cozinha");
  assert.equal(res.departmentLabel, "Cozinha");
});
