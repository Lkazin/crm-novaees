-- Defense-in-depth hardening for Store Site Integrations:
-- 1. Revoke default Supabase public grants from anon/authenticated so ONLY service_role can touch these tables/sequence.
-- 2. Add foreign key on crm_site_invites.used_by_integration_id -> crm_site_integrations(id).
-- 3. Reload PostgREST schema cache cleanly.

REVOKE ALL ON TABLE public.crm_site_invites FROM anon, authenticated;
REVOKE ALL ON TABLE public.crm_site_integrations FROM anon, authenticated;
REVOKE ALL ON TABLE public.crm_site_order_events FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.crm_site_integration_seq FROM anon, authenticated;

GRANT ALL ON TABLE public.crm_site_invites TO service_role;
GRANT ALL ON TABLE public.crm_site_integrations TO service_role;
GRANT ALL ON TABLE public.crm_site_order_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.crm_site_integration_seq TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'crm_site_invites_used_by_integration_id_fkey'
  ) THEN
    ALTER TABLE public.crm_site_invites
      ADD CONSTRAINT crm_site_invites_used_by_integration_id_fkey
      FOREIGN KEY (used_by_integration_id)
      REFERENCES public.crm_site_integrations(id)
      ON DELETE SET NULL;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
