import {
  checkRateLimit,
  getAdminSupabaseClient,
  sendJson,
  verifyAllowedOrigin,
  verifyPlatformAdmin,
} from './_common.js';

export default async function handler(req: any, res: any, injectedClient?: any) {
  if (req?.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req?.method !== 'GET') {
    return sendJson(res, 405, { success: false, error: 'Méthode GET requise.' });
  }
  if (!verifyAllowedOrigin(req)) {
    return sendJson(res, 403, { success: false, error: 'Origine non autorisée.' });
  }
  const rl = checkRateLimit(req, 'sa_overview', 60, 60_000);
  if (!rl.allowed) {
    return sendJson(res, 429, { success: false, error: 'Trop de requêtes.' });
  }

  const client = injectedClient || getAdminSupabaseClient().client;
  if (!client) {
    return sendJson(res, 503, { success: false, error: 'Configuration serveur Supabase manquante.' });
  }

  const auth = await verifyPlatformAdmin(req, client);
  if (!auth.ok || !auth.admin) {
    return sendJson(res, auth.status, { success: false, error: auth.error });
  }

  try {
    const [
      { data: tenants },
      { data: subscriptions },
      { data: profiles },
      { data: securityEvents },
      { data: leads },
      { data: recentAudits },
    ] = await Promise.all([
      client.from('tenants').select('id, status, created_at'),
      client.from('tenant_subscriptions').select('tenant_id, plan_code, status, monthly_price_tnd, trial_ends_at, current_period_end'),
      client.from('profiles').select('id, tenant_id, is_active'),
      client
        .from('security_events')
        .select('id, severity, event_type, created_at')
        .order('created_at', { ascending: false })
        .limit(20),
      client.from('website_leads').select('id, status'),
      client
        .from('platform_audit_logs')
        .select('id, created_at, admin_email, action, target_tenant_id, reason')
        .order('created_at', { ascending: false })
        .limit(10),
    ]);

    const allTenants = tenants || [];
    const allSubs = subscriptions || [];
    const activeTenants = allTenants.filter((t: any) => t.status === 'ACTIVE').length;
    const trialTenants = allTenants.filter((t: any) => t.status === 'TRIAL').length;
    const suspendedTenants = allTenants.filter((t: any) => t.status === 'SUSPENDED').length;
    const archivedTenants = allTenants.filter((t: any) => t.status === 'ARCHIVED').length;

    const mrrTnd = allSubs
      .filter((s: any) => s.status === 'ACTIVE' || s.status === 'PAST_DUE')
      .reduce((acc: number, s: any) => acc + Number(s.monthly_price_tnd || 0), 0);

    const activeUsersCount = (profiles || []).filter((p: any) => p.is_active !== false).length;
    const highSecurityCount = (securityEvents || []).filter(
      (e: any) => e.severity === 'HIGH' || e.severity === 'CRITICAL'
    ).length;
    const newLeadsCount = (leads || []).filter((l: any) => l.status === 'NEW').length;

    return sendJson(res, 200, {
      success: true,
      admin: auth.admin,
      kpis: {
        totalTenants: allTenants.length,
        activeTenants,
        trialTenants,
        suspendedTenants,
        archivedTenants,
        mrrTnd: Math.round(mrrTnd * 1000) / 1000,
        activeUsersCount,
        highSecurityCount,
        newLeadsCount,
      },
      recentAudits: recentAudits || [],
      recentSecurityEvents: securityEvents || [],
    });
  } catch (err: any) {
    console.error('Super Admin overview error:', err);
    return sendJson(res, 500, { success: false, error: 'Erreur chargement vue plateforme.' });
  }
}
