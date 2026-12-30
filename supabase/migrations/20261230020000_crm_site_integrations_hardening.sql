-- Hardening migration for Store Site Integrations:
-- 1. Enforce 1-to-1 isolation between each site integration, its tenant_id, and its WhatsApp instance.
-- 2. Add explicit service_role-only RLS policies (keeping anon/authenticated 100% denied).

CREATE UNIQUE INDEX IF NOT EXISTS uq_crm_site_integrations_tenant_id
  ON public.crm_site_integrations (tenant_id)
  WHERE tenant_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_crm_site_integrations_channel_instance
  ON public.crm_site_integrations (channel_instance_name)
  WHERE channel_instance_name IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'crm_site_invites' AND policyname = 'service_role_all_crm_site_invites'
  ) THEN
    CREATE POLICY service_role_all_crm_site_invites
      ON public.crm_site_invites FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'crm_site_integrations' AND policyname = 'service_role_all_crm_site_integrations'
  ) THEN
    CREATE POLICY service_role_all_crm_site_integrations
      ON public.crm_site_integrations FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'crm_site_order_events' AND policyname = 'service_role_all_crm_site_order_events'
  ) THEN
    CREATE POLICY service_role_all_crm_site_order_events
      ON public.crm_site_order_events FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;
