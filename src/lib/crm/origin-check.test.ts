import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedOrigin } from "./supabase-server";

test("isAllowedOrigin allows Railway service URL even when RAILWAY_PUBLIC_DOMAIN switched to custom domain", () => {
  const prevPublic = process.env.RAILWAY_PUBLIC_DOMAIN;
  const prevCustom = process.env.CRM_CUSTOM_DOMAIN;
  try {
    process.env.RAILWAY_PUBLIC_DOMAIN = "crm.novaesweb.site";
    process.env.CRM_CUSTOM_DOMAIN = "crm.novaesweb.site";

    assert.equal(
      isAllowedOrigin(
        "https://crm-ai-app-production.up.railway.app",
        "http://localhost:8080/api/crm/admin/customers?customerId=123"
      ),
      true
    );
    assert.equal(
      isAllowedOrigin(
        "https://crm.novaesweb.site",
        "http://localhost:8080/api/crm/public/trial-signup"
      ),
      true
    );
    assert.equal(
      isAllowedOrigin(
        "https://evil-attacker.example",
        "http://localhost:8080/api/crm/admin/customers?customerId=123"
      ),
      false
    );
    assert.equal(
      isAllowedOrigin(
        "http://crm-ai-app-production.up.railway.app",
        "http://localhost:8080/api/crm/admin/customers?customerId=123"
      ),
      false
    );
  } finally {
    if (prevPublic === undefined) delete process.env.RAILWAY_PUBLIC_DOMAIN;
    else process.env.RAILWAY_PUBLIC_DOMAIN = prevPublic;
    if (prevCustom === undefined) delete process.env.CRM_CUSTOM_DOMAIN;
    else process.env.CRM_CUSTOM_DOMAIN = prevCustom;
  }
});
