-- Additive migration: Store Site Integrations (3-step order WhatsApp notifications)
-- Preserves 100% of existing tables, tenants, channels, and client data.

CREATE SEQUENCE IF NOT EXISTS public.crm_site_integration_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.crm_site_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_prefix TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'master',
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by_integration_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crm_site_invites_created_at
  ON public.crm_site_invites (created_at DESC);

CREATE TABLE IF NOT EXISTS public.crm_site_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_code TEXT NOT NULL UNIQUE DEFAULT ('SITE-' || LPAD(nextval('public.crm_site_integration_seq')::text, 4, '0')),
  status TEXT NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'approved', 'paused', 'rejected')),
  tenant_id UUID REFERENCES public.crm_tenants(id) ON DELETE SET NULL,
  store_name TEXT NOT NULL,
  store_whatsapp TEXT NOT NULL,
  store_address TEXT NOT NULL DEFAULT '',
  store_url TEXT NOT NULL DEFAULT '',
  store_segment TEXT NOT NULL DEFAULT '',
  owner_name TEXT NOT NULL DEFAULT '',
  owner_email TEXT NOT NULL DEFAULT '',
  channel_instance_name TEXT,
  api_key_hash TEXT NOT NULL UNIQUE,
  api_key_prefix TEXT NOT NULL,
  qr_link_token_hash TEXT UNIQUE,
  qr_link_expires_at TIMESTAMPTZ,
  templates JSONB NOT NULL DEFAULT '{}'::jsonb,
  mismatch_alert_whatsapp TEXT,
  mismatch_alert_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by TEXT,
  last_event_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crm_site_integrations_status_created
  ON public.crm_site_integrations (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_crm_site_integrations_tenant_id
  ON public.crm_site_integrations (tenant_id);

CREATE TABLE IF NOT EXISTS public.crm_site_order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID NOT NULL REFERENCES public.crm_site_integrations(id) ON DELETE CASCADE,
  tenant_id UUID REFERENCES public.crm_tenants(id) ON DELETE SET NULL,
  order_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('order_received', 'out_for_delivery', 'delivered')),
  delivery_mode TEXT NOT NULL DEFAULT 'delivery' CHECK (delivery_mode IN ('delivery', 'pickup')),
  source TEXT NOT NULL DEFAULT 'store_panel',
  customer_phone_masked TEXT NOT NULL,
  store_whatsapp_reported TEXT,
  whatsapp_mismatch BOOLEAN NOT NULL DEFAULT false,
  delivery_status TEXT NOT NULL CHECK (
    delivery_status IN (
      'sent',
      'skipped_duplicate',
      'blocked_not_approved',
      'failed_disconnected',
      'failed_invalid_phone',
      'failed_provider'
    )
  ),
  error_detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crm_site_order_events_integration_created
  ON public.crm_site_order_events (integration_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_crm_site_order_events_sent_once
  ON public.crm_site_order_events (integration_id, order_id, event_type)
  WHERE delivery_status = 'sent';

ALTER TABLE public.crm_site_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_site_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_site_order_events ENABLE ROW LEVEL SECURITY;
