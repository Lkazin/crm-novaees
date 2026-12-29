import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveAppSurface,
  evaluateSurfaceRoute,
  normalizeRequestHost,
  isAdminPath,
  isObfuscatedClientWorkspacePath,
  PUBLIC_CLIENT_WORKSPACE_PATH,
  resolveClientWorkspacePath,
  resolveClientAppHost,
  resolveClientCookieDomain,
  mapObfuscatedClientToInternalPath,
} from "./surface";
import { estimateCostUsd } from "./ai-usage";

test("normalizeRequestHost strips port, protocol and proxy chains", () => {
  assert.equal(normalizeRequestHost("CRM.NOVAESWEB.SITE:443"), "crm.novaesweb.site");
  assert.equal(normalizeRequestHost("crm.novaesweb.site, railway.internal"), "crm.novaesweb.site");
  assert.equal(normalizeRequestHost(null), "");
});

test("resolveAppSurface maps crm.novaesweb.site to public surface and keeps Railway domain open", () => {
  const env = { CRM_CUSTOM_DOMAIN: "crm.novaesweb.site" };
  assert.equal(resolveAppSurface("crm.novaesweb.site", env), "public");
  assert.equal(resolveAppSurface("crm-ai-app-production.up.railway.app", env), "all");
  assert.equal(resolveClientWorkspacePath("public"), PUBLIC_CLIENT_WORKSPACE_PATH);
  assert.equal(resolveClientWorkspacePath("all"), "/cliente");
});

test("public surface blocks admin AND easy-to-guess /cliente and /operator paths with 404", () => {
  for (const path of [
    "/admin",
    "/admin/ai-providers",
    "/novaescrmadm",
    "/api/crm/admin/clients",
    "/api/crm/admin/plans",
    "/cliente",
    "/cliente/knowledge",
    "/operator",
  ]) {
    assert.equal(evaluateSurfaceRoute(path, "public").action, "not_found", `Expected 404 for ${path}`);
    assert.equal(evaluateSurfaceRoute(path, "all").action, "allow");
  }
  assert.equal(isAdminPath("/admin"), true);
});

test("public surface rewrites root to /site and maps obfuscated client workspace path cleanly", () => {
  assert.deepEqual(evaluateSurfaceRoute("/", "public"), {
    action: "rewrite",
    surface: "public",
    destination: "/site",
  });
  assert.equal(evaluateSurfaceRoute(PUBLIC_CLIENT_WORKSPACE_PATH, "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/entrar", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/termos", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/privacidade", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/cobranca", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/crm/public/plans", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/crm/public/trial-signup", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/crm/billing/webhook", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/evolution/webhook", "public").action, "allow");
  assert.equal(mapObfuscatedClientToInternalPath(PUBLIC_CLIENT_WORKSPACE_PATH), "/cliente");
  assert.equal(mapObfuscatedClientToInternalPath(`${PUBLIC_CLIENT_WORKSPACE_PATH}/knowledge`), "/cliente/knowledge");
});

test("individual per-company obfuscated URLs (/acesso-<24hex>) are recognized and mapped", () => {
  const customPath = "/acesso-a1b2c3d4e5f60718293a4b5c";
  assert.equal(isObfuscatedClientWorkspacePath(customPath), true);
  assert.equal(isObfuscatedClientWorkspacePath("/acesso-short"), false);
  assert.equal(evaluateSurfaceRoute(customPath, "public").action, "allow");
  assert.equal(mapObfuscatedClientToInternalPath(customPath), "/cliente");
  assert.equal(mapObfuscatedClientToInternalPath(`${customPath}/knowledge`), "/cliente/knowledge");
});

test("client subdomain (app.novaesweb.site) isolates admin paths, resolves root workspace, and shares parent cookie safely", () => {
  const env = {
    CRM_CUSTOM_DOMAIN: "crm.novaesweb.site",
    APP_CLIENT_HOSTS: "app.novaesweb.site",
  };
  assert.equal(resolveAppSurface("app.novaesweb.site", env), "client");
  assert.equal(resolveClientWorkspacePath("client"), "/");
  assert.equal(resolveClientAppHost(env), "app.novaesweb.site");
  assert.equal(evaluateSurfaceRoute("/admin", "client").action, "not_found");
  assert.equal(evaluateSurfaceRoute("/novaescrmadm", "client").action, "not_found");
  assert.equal(evaluateSurfaceRoute("/api/crm/admin/clients", "client").action, "not_found");
  assert.equal(evaluateSurfaceRoute("/", "client").action, "allow");
  assert.equal(evaluateSurfaceRoute("/entrar", "client").action, "allow");
  assert.equal(evaluateSurfaceRoute(PUBLIC_CLIENT_WORKSPACE_PATH, "client").action, "allow");

  assert.equal(resolveClientCookieDomain("crm.novaesweb.site", env), ".novaesweb.site");
  assert.equal(resolveClientCookieDomain("app.novaesweb.site", env), ".novaesweb.site");
  assert.equal(resolveClientCookieDomain("crm-ai-app-production.up.railway.app", env), undefined);
  assert.equal(resolveClientCookieDomain("localhost:3000", env), undefined);
});

test("estimateCostUsd prices modern Gemini 3.1 Flash Lite and 2.5 Flash models accurately", () => {
  const liteCost = estimateCostUsd("gemini-3.1-flash-lite", 1_000_000, 1_000_000);
  assert.ok(liteCost !== null && liteCost > 0.3 && liteCost < 0.6, `Expected gemini-3.1-flash-lite cost ~0.40 USD, got ${liteCost}`);
  const flashCost = estimateCostUsd("gemini-2.5-flash", 1_000_000, 1_000_000);
  assert.ok(flashCost !== null && flashCost > 0.5, `Expected gemini-2.5-flash cost > 0.5 USD, got ${flashCost}`);
});
