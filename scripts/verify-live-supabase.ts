/**
 * Live Verification Script for a NEWLY PROVISIONED Nexvision SaaS Supabase Project.
 * NEVER run against the legacy Huilerie Jemai production database!
 *
 * Usage:
 *   SUPABASE_URL="https://NEW_PROJECT.supabase.co" \
 *   SUPABASE_ANON_KEY="sb_publishable_..." \
 *   SUPABASE_SECRET_KEY="sb_secret_..." \
 *   npx tsx scripts/verify-live-supabase.ts
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
const secretKey = (
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ''
).trim();

if (!url || !anonKey || !secretKey) {
  console.error(
    'Usage: SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SECRET_KEY=... npx tsx scripts/verify-live-supabase.ts'
  );
  process.exit(1);
}

const adminClient = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  console.log('🔍 Vérification schéma migrations 001-005 sur le nouveau projet Supabase...');
  const requiredTables = [
    'tenants',
    'tenant_memberships',
    'tenant_settings',
    'tenant_subscriptions',
    'platform_admins',
    'platform_audit_logs',
    'security_events',
    'tenant_api_keys',
    'website_leads',
    'profiles',
    'tanks',
    'parties',
    'operations',
    'tank_movements',
    'olive_receptions',
    'production_batches',
    'sales_vouchers',
  ];

  for (const tbl of requiredTables) {
    const { error } = await adminClient.from(tbl).select('id', { count: 'exact', head: true });
    assert.equal(error, null, `Table '${tbl}' inaccessible ou absente: ${error?.message}`);
  }
  console.log(`✅ ${requiredTables.length} tables SaaS & ERP vérifiées.`);

  const suffix = randomUUID().slice(0, 8);
  const tAId = randomUUID();
  const tBId = randomUUID();
  const authAEmail = `rls-verify-a-${suffix}@nexvision.test`;
  const authBEmail = `rls-verify-b-${suffix}@nexvision.test`;
  const pass = `VerifyPass!${suffix}`;
  let authAId = '';
  let authBId = '';

  try {
    console.log('🧪 Création de 2 tenants synthétiques pour test RLS en direct...');
    await adminClient.from('tenants').insert([
      {
        id: tAId,
        slug: `verify-a-${suffix}`,
        name: `Verify Mill A ${suffix}`,
        contact_email: authAEmail,
        status: 'ACTIVE',
      },
      {
        id: tBId,
        slug: `verify-b-${suffix}`,
        name: `Verify Mill B ${suffix}`,
        contact_email: authBEmail,
        status: 'ACTIVE',
      },
    ]);

    const futureEnd = new Date(Date.now() + 30 * 86_400_000).toISOString();
    await adminClient.from('tenant_subscriptions').insert([
      { tenant_id: tAId, plan_code: 'PRO', status: 'ACTIVE', current_period_end: futureEnd },
      { tenant_id: tBId, plan_code: 'PRO', status: 'ACTIVE', current_period_end: futureEnd },
    ]);

    await adminClient.rpc('init_tenant_erp_defaults', {
      p_tenant_id: tAId,
      p_company_name: `Verify Mill A ${suffix}`,
    });
    await adminClient.rpc('init_tenant_erp_defaults', {
      p_tenant_id: tBId,
      p_company_name: `Verify Mill B ${suffix}`,
    });

    const aRes = await adminClient.auth.admin.createUser({
      email: authAEmail,
      password: pass,
      email_confirm: true,
    });
    const bRes = await adminClient.auth.admin.createUser({
      email: authBEmail,
      password: pass,
      email_confirm: true,
    });
    assert.ok(aRes.data.user && bRes.data.user);
    authAId = aRes.data.user.id;
    authBId = bRes.data.user.id;

    const pAId = randomUUID();
    const pBId = randomUUID();
    await adminClient.from('profiles').insert([
      {
        id: pAId,
        tenant_id: tAId,
        auth_user_id: authAId,
        email: authAEmail,
        username: `va_${suffix}`,
        display_name: 'Verify A',
        role: 'admin',
        is_active: true,
      },
      {
        id: pBId,
        tenant_id: tBId,
        auth_user_id: authBId,
        email: authBEmail,
        username: `vb_${suffix}`,
        display_name: 'Verify B',
        role: 'admin',
        is_active: true,
      },
    ]);
    await adminClient.from('tenant_memberships').insert([
      { tenant_id: tAId, auth_user_id: authAId, profile_id: pAId, role: 'TENANT_ADMIN', is_active: true },
      { tenant_id: tBId, auth_user_id: authBId, profile_id: pBId, role: 'TENANT_ADMIN', is_active: true },
    ]);

    // Insert a private tank into Tenant B
    const secretTankId = `tank-b-${suffix}`;
    await adminClient.from('tanks').insert([
      {
        id: secretTankId,
        tenant_id: tBId,
        code: 'CB99',
        name: 'Cuve Confidentielle Beta',
        capacity: 5000,
        is_active: true,
      },
    ]);

    // Sign in as Tenant A via anon client and verify Tenant B data is completely invisible
    const clientA = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: signErr } = await clientA.auth.signInWithPassword({
      email: authAEmail,
      password: pass,
    });
    assert.equal(signErr, null);

    const { data: tanksSeenByA } = await clientA.from('tanks').select('id, tenant_id');
    assert.equal(
      (tanksSeenByA || []).some((t) => t.id === secretTankId || t.tenant_id === tBId),
      false,
      'RLS FAILURE: Tenant A could read Tenant B tank!'
    );

    const { error: crossInsertErr } = await clientA.from('parties').insert([
      { id: `spoof-${suffix}`, tenant_id: tBId, code: 'SPOOF', name: 'Cross Tenant Spoof' },
    ]);
    assert.notEqual(crossInsertErr, null, 'RLS FAILURE: Tenant A could insert into Tenant B!');

    console.log('✅ Isolation RLS confirmée en direct : aucune lecture ni écriture cross-tenant.');
  } finally {
    console.log('🧹 Nettoyage des données de test synthétiques...');
    if (authAId) await adminClient.auth.admin.deleteUser(authAId).catch(() => {});
    if (authBId) await adminClient.auth.admin.deleteUser(authBId).catch(() => {});
    await adminClient.from('tenants').delete().in('id', [tAId, tBId]);
  }
}

main().catch((err) => {
  console.error('❌ Échec vérification live:', err);
  process.exit(1);
});
