-- ============================================================================
-- NEXVISION / OLIVERPA SAAS — MIGRATION 001: PLATFORM CORE TABLES
-- Completely independent greenfield multi-tenant SaaS database.
-- Execute in order: 001 -> 002 -> 003 -> 004
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TENANTS (OLIVE MILL CUSTOMERS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
    name TEXT NOT NULL,
    arabic_name TEXT,
    legal_name TEXT,
    tax_id TEXT,
    contact_email TEXT NOT NULL,
    contact_phone TEXT,
    address TEXT,
    status TEXT NOT NULL DEFAULT 'TRIAL'
        CHECK (status IN ('TRIAL', 'ACTIVE', 'SUSPENDED', 'ARCHIVED')),
    suspended_reason TEXT,
    suspended_at TIMESTAMPTZ,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenants_status ON public.tenants (status);
CREATE INDEX IF NOT EXISTS idx_tenants_created_at ON public.tenants (created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. TENANT SETTINGS (QUOTAS & FEATURE FLAGS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenant_settings (
    tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    max_users INT NOT NULL DEFAULT 10 CHECK (max_users > 0),
    max_tanks INT NOT NULL DEFAULT 25 CHECK (max_tanks > 0),
    enable_offline_sync BOOLEAN NOT NULL DEFAULT TRUE,
    enable_api_keys BOOLEAN NOT NULL DEFAULT FALSE,
    enable_realtime BOOLEAN NOT NULL DEFAULT TRUE,
    default_language TEXT NOT NULL DEFAULT 'fr' CHECK (default_language IN ('fr', 'ar')),
    features JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. TENANT SUBSCRIPTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenant_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
    plan_code TEXT NOT NULL DEFAULT 'STARTER'
        CHECK (plan_code IN ('TRIAL', 'STARTER', 'PRO', 'ENTERPRISE')),
    status TEXT NOT NULL DEFAULT 'TRIALING'
        CHECK (status IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED')),
    billing_cycle TEXT NOT NULL DEFAULT 'MONTHLY'
        CHECK (billing_cycle IN ('MONTHLY', 'ANNUAL', 'CUSTOM')),
    monthly_price_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0.000 CHECK (monthly_price_tnd >= 0),
    trial_ends_at TIMESTAMPTZ,
    current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    current_period_end TIMESTAMPTZ,
    grace_period_days INT NOT NULL DEFAULT 7 CHECK (grace_period_days >= 0),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_subscriptions_status ON public.tenant_subscriptions (status);

-- ----------------------------------------------------------------------------
-- 4. TENANT MEMBERSHIPS (1 AUTH USER -> 1 TENANT)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenant_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    auth_user_id UUID NOT NULL UNIQUE,
    profile_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'OPERATOR'
        CHECK (role IN ('TENANT_ADMIN', 'OPERATOR')),
    is_primary_owner BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_memberships_tenant_auth UNIQUE (tenant_id, auth_user_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_memberships_tenant ON public.tenant_memberships (tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_memberships_auth ON public.tenant_memberships (auth_user_id);

-- ----------------------------------------------------------------------------
-- 5. PLATFORM ADMINS (NEXVISION SUPER ADMINS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'SUPER_ADMIN'
        CHECK (role IN ('SUPER_ADMIN', 'SUPPORT_ADMIN')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. PLATFORM AUDIT LOGS (IMMUTABLE APPEND-ONLY)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    admin_id UUID REFERENCES public.platform_admins(id) ON DELETE SET NULL,
    admin_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target_tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
    reason TEXT,
    ip_address TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_platform_audit_logs_ts ON public.platform_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_audit_logs_tenant ON public.platform_audit_logs (target_tenant_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.fn_guard_platform_logs_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    RAISE EXCEPTION 'Les journaux plateforme sont strictement immuables.';
END;
$$;

DROP TRIGGER IF EXISTS trg_platform_audit_logs_immutable ON public.platform_audit_logs;
CREATE TRIGGER trg_platform_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON public.platform_audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_guard_platform_logs_immutable();

-- ----------------------------------------------------------------------------
-- 7. SECURITY EVENTS (IMMUTABLE APPEND-ONLY)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
    auth_user_id UUID,
    severity TEXT NOT NULL DEFAULT 'INFO'
        CHECK (severity IN ('INFO', 'WARN', 'HIGH', 'CRITICAL')),
    event_type TEXT NOT NULL,
    ip_address TEXT,
    route TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_security_events_ts ON public.security_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_tenant ON public.security_events (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_severity ON public.security_events (severity, created_at DESC);

DROP TRIGGER IF EXISTS trg_security_events_immutable ON public.security_events;
CREATE TRIGGER trg_security_events_immutable
    BEFORE UPDATE OR DELETE ON public.security_events
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_guard_platform_logs_immutable();

-- ----------------------------------------------------------------------------
-- 8. TENANT API KEYS (HASHED MACHINE-TO-MACHINE KEYS FOR WEIGHBRIDGE/IOT)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenant_api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    key_prefix TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    scopes TEXT[] NOT NULL DEFAULT ARRAY['CUVES:create']::TEXT[],
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_tenant_api_keys_tenant ON public.tenant_api_keys (tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_api_keys_hash ON public.tenant_api_keys (key_hash) WHERE is_active = TRUE;

-- ----------------------------------------------------------------------------
-- 9. WEBSITE DEMO / CONTACT REQUESTS (FROM nexvision.tn)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.website_leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    full_name TEXT NOT NULL,
    company_name TEXT,
    email TEXT NOT NULL,
    phone TEXT,
    product_interest TEXT NOT NULL DEFAULT 'OLIVERPA_ERP',
    message TEXT NOT NULL,
    source_domain TEXT DEFAULT 'nexvision.tn',
    status TEXT NOT NULL DEFAULT 'NEW'
        CHECK (status IN ('NEW', 'CONTACTED', 'QUALIFIED', 'ARCHIVED'))
);

CREATE INDEX IF NOT EXISTS idx_website_leads_ts ON public.website_leads (created_at DESC);
