import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveAppSurface,
  evaluateSurfaceRoute,
  normalizeRequestHost,
  isAdminPath,
  PUBLIC_CLIENT_WORKSPACE_PATH,
  resolveClientWorkspacePath,
  mapObfuscatedClientToInternalPath,
} from "./surface";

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
  assert.equal(evaluateSurfaceRoute("/api/crm/public/plans", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/crm/public/trial-signup", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/crm/billing/webhook", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/evolution/webhook", "public").action, "allow");
  assert.equal(mapObfuscatedClientToInternalPath(PUBLIC_CLIENT_WORKSPACE_PATH), "/cliente");
  assert.equal(mapObfuscatedClientToInternalPath(`${PUBLIC_CLIENT_WORKSPACE_PATH}/knowledge`), "/cliente/knowledge");
});
