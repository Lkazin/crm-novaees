import test from "node:test";
import assert from "node:assert/strict";
import { resolveAppSurface, evaluateSurfaceRoute, normalizeRequestHost, isAdminPath } from "./surface";

test("normalizeRequestHost strips port, protocol and proxy chains", () => {
  assert.equal(normalizeRequestHost("CRM.NOVAESWEB.SITE:443"), "crm.novaesweb.site");
  assert.equal(normalizeRequestHost("crm.novaesweb.site, railway.internal"), "crm.novaesweb.site");
  assert.equal(normalizeRequestHost(null), "");
});

test("resolveAppSurface maps crm.novaesweb.site to public surface and keeps Railway domain open", () => {
  const env = { CRM_CUSTOM_DOMAIN: "crm.novaesweb.site" };
  assert.equal(resolveAppSurface("crm.novaesweb.site", env), "public");
  assert.equal(resolveAppSurface("crm-ai-app-production.up.railway.app", env), "all");
});

test("public surface blocks all admin pages and admin APIs with 404", () => {
  for (const path of ["/admin", "/admin/ai-providers", "/novaescrmadm", "/api/crm/admin/clients", "/api/crm/admin/plans"]) {
    assert.equal(isAdminPath(path), true);
    assert.equal(evaluateSurfaceRoute(path, "public").action, "not_found");
    assert.equal(evaluateSurfaceRoute(path, "all").action, "allow");
  }
});

test("public surface rewrites root to /site while keeping /entrar, /cliente and webhooks open", () => {
  assert.deepEqual(evaluateSurfaceRoute("/", "public"), {
    action: "rewrite",
    surface: "public",
    destination: "/site",
  });
  assert.equal(evaluateSurfaceRoute("/entrar", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/cliente", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/crm/public/plans", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/crm/public/trial-signup", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/crm/billing/webhook", "public").action, "allow");
  assert.equal(evaluateSurfaceRoute("/api/evolution/webhook", "public").action, "allow");
});
