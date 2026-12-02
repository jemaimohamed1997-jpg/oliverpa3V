-- ============================================================================
-- NEXVISION / OLIVERPA SAAS — RLS & TENANT ISOLATION VERIFICATION SCRIPT
-- Safe transactional test suite (rolls back all test fixtures at completion).
-- Run inside Supabase SQL Editor or psql against your NEW SaaS project.
-- ============================================================================

BEGIN;

DO $$
DECLARE
    v_tenant_a UUID := '11111111-1111-4111-8111-111111111111';
    v_tenant_b UUID := '22222222-2222-4222-8222-222222222222';
    v_auth_a UUID := 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
    v_auth_b UUID := 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
    v_auth_sa UUID := 'ccccccc3-cccc-4ccc-8ccc-ccccccccccc3';
    v_prof_a TEXT := 'prof-test-a';
    v_prof_b TEXT := 'prof-test-b';
    v_count INTEGER;
    v_bon TEXT;
    v_cross_fk_blocked BOOLEAN := FALSE;
    v_suspended_blocked BOOLEAN := FALSE;
BEGIN
    -- 1. Create two isolated tenants
    INSERT INTO public.tenants (id, slug, name, legal_name, email, status)
    VALUES
        (v_tenant_a, 'test-mill-alpha', 'Huilerie Alpha Test', 'SARL Alpha', 'alpha@example.test', 'ACTIVE'),
        (v_tenant_b, 'test-mill-beta', 'Huilerie Beta Test', 'SARL Beta', 'beta@example.test', 'ACTIVE');

    INSERT INTO public.tenant_subscriptions (id, tenant_id, plan_code, status, monthly_price_tnd, current_period_start, current_period_end)
    VALUES
        ('sub-test-a', v_tenant_a, 'PRO', 'ACTIVE', 290, NOW(), NOW() + INTERVAL '30 days'),
        ('sub-test-b', v_tenant_b, 'PRO', 'ACTIVE', 290, NOW(), NOW() + INTERVAL '30 days');

    PERFORM public.init_tenant_erp_defaults(
        v_tenant_a,
        'Huilerie Alpha Test',
        'معصرة ألفا',
        '+216 98 111 111',
        'Sfax',
        'alpha@example.test'
    );
    PERFORM public.init_tenant_erp_defaults(
        v_tenant_b,
        'Huilerie Beta Test',
        'معصرة بيتا',
        '+216 98 222 222',
        'Kairouan',
        'beta@example.test'
    );

    -- 2. Create auth.users + profiles + memberships + platform admin
    INSERT INTO auth.users (id, email, aud, role, email_confirmed_at, created_at, updated_at)
    VALUES
        (v_auth_a, 'alpha.admin@example.test', 'authenticated', 'authenticated', NOW(), NOW(), NOW()),
        (v_auth_b, 'beta.admin@example.test', 'authenticated', 'authenticated', NOW(), NOW(), NOW()),
        (v_auth_sa, 'sa.owner@example.test', 'authenticated', 'authenticated', NOW(), NOW(), NOW())
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.profiles (id, tenant_id, auth_user_id, email, username, display_name, role, is_active, permissions)
    VALUES
        (v_prof_a, v_tenant_a, v_auth_a, 'alpha.admin@example.test', 'alpha', 'Admin Alpha', 'admin', TRUE, '{}'::jsonb),
        (v_prof_b, v_tenant_b, v_auth_b, 'beta.admin@example.test', 'beta', 'Admin Beta', 'admin', TRUE, '{}'::jsonb);

    INSERT INTO public.tenant_memberships (id, tenant_id, auth_user_id, profile_id, role, is_active)
    VALUES
        ('mem-test-a', v_tenant_a, v_auth_a, v_prof_a, 'TENANT_ADMIN', TRUE),
        ('mem-test-b', v_tenant_b, v_auth_b, v_prof_b, 'TENANT_ADMIN', TRUE);

    INSERT INTO public.platform_admins (id, auth_user_id, email, display_name, role, is_active)
    VALUES
        ('pa-test-sa', v_auth_sa, 'sa.owner@example.test', 'Super Admin Test', 'OWNER', TRUE);

    -- 3. Verify composite uniqueness allows identical tank/party codes across tenants
    INSERT INTO public.tanks (id, tenant_id, code, name, capacity, is_active, is_deleted)
    VALUES
        ('tank-a-1', v_tenant_a, 'CUVE-01', 'Cuve Inox 1', 10000, TRUE, FALSE),
        ('tank-b-1', v_tenant_b, 'CUVE-01', 'Cuve Inox 1', 15000, TRUE, FALSE);

    INSERT INTO public.parties (id, tenant_id, code, name, is_active, is_deleted)
    VALUES
        ('party-a-1', v_tenant_a, 'CLI-001', 'Client Alpha', TRUE, FALSE),
        ('party-b-1', v_tenant_b, 'CLI-001', 'Client Beta', TRUE, FALSE);

    -- 4. Verify cross-tenant FK guard trigger blocks linking Tenant A tank to Tenant B party
    BEGIN
        INSERT INTO public.operations (id, tenant_id, doc_number, type, party_id, operator, total_quantity, status, operation_date)
        VALUES ('op-cross-bad', v_tenant_a, 'BON-REC-2026-9999', 'ENTREE', 'party-b-1', 'Tester', 100, 'VALIDE', NOW());
    EXCEPTION WHEN OTHERS THEN
        v_cross_fk_blocked := TRUE;
    END;

    IF NOT v_cross_fk_blocked THEN
        RAISE EXCEPTION 'SECURITY FAILURE: Cross-tenant FK reference in operations was not blocked!';
    END IF;

    -- 5. Simulate Tenant A JWT session & test RLS isolation + RPC scoping
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_a::text, 'role', 'authenticated')::text, TRUE);
    SET LOCAL ROLE authenticated;

    IF public.current_tenant_id() <> v_tenant_a THEN
        RAISE EXCEPTION 'current_tenant_id() mismatch for Tenant A';
    END IF;

    SELECT COUNT(*) INTO v_count FROM public.tanks;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'RLS FAILURE: Tenant A expected 1 tank, saw %', v_count;
    END IF;

    SELECT COUNT(*) INTO v_count FROM public.parties WHERE id = 'party-b-1';
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'RLS FAILURE: Tenant A could read Tenant B party!';
    END IF;

    SELECT public.get_next_bon_number('REC', 2026) INTO v_bon;
    IF v_bon <> 'BON-REC-2026-0001' THEN
        RAISE EXCEPTION 'Sequence isolation error for Tenant A: got %', v_bon;
    END IF;

    -- Switch to Tenant B JWT session
    RESET ROLE;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_b::text, 'role', 'authenticated')::text, TRUE);
    SET LOCAL ROLE authenticated;

    IF public.current_tenant_id() <> v_tenant_b THEN
        RAISE EXCEPTION 'current_tenant_id() mismatch for Tenant B';
    END IF;

    SELECT public.get_next_bon_number('REC', 2026) INTO v_bon;
    IF v_bon <> 'BON-REC-2026-0001' THEN
        RAISE EXCEPTION 'Sequence isolation error for Tenant B: got %', v_bon;
    END IF;

    -- 6. Suspend Tenant B and verify access is blocked
    RESET ROLE;
    UPDATE public.tenants SET status = 'SUSPENDED' WHERE id = v_tenant_b;

    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_b::text, 'role', 'authenticated')::text, TRUE);
    SET LOCAL ROLE authenticated;

    IF public.is_current_tenant_accessible() THEN
        RAISE EXCEPTION 'Suspended tenant was still reported as accessible!';
    END IF;

    SELECT COUNT(*) INTO v_count FROM public.tanks;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'RLS FAILURE: Suspended Tenant B still saw % tank rows!', v_count;
    END IF;

    BEGIN
        INSERT INTO public.expenses (id, tenant_id, date, category, label, amount_tnd, payment_mode, operator)
        VALUES ('exp-susp', v_tenant_b, CURRENT_DATE, 'DIVERS', 'Test', 10, 'ESPECES', 'Admin Beta');
    EXCEPTION WHEN OTHERS THEN
        v_suspended_blocked := TRUE;
    END;

    IF NOT v_suspended_blocked THEN
        RAISE EXCEPTION 'RLS FAILURE: Suspended Tenant B was allowed to insert expense!';
    END IF;

    -- 7. Verify Super Admin helper
    RESET ROLE;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_sa::text, 'role', 'authenticated')::text, TRUE);
    SET LOCAL ROLE authenticated;

    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'is_platform_admin() returned FALSE for valid platform_admins user!';
    END IF;

    SELECT COUNT(*) INTO v_count FROM public.tenants WHERE id IN (v_tenant_a, v_tenant_b);
    IF v_count <> 2 THEN
        RAISE EXCEPTION 'Platform admin expected to read 2 test tenants, saw %', v_count;
    END IF;

    RESET ROLE;
    RAISE NOTICE 'ALL RLS, CROSS-TENANT FK, SEQUENCE, SUSPENSION, AND PLATFORM ADMIN CHECKS PASSED.';
END $$;

ROLLBACK;
