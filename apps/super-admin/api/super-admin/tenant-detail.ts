import {
  checkRateLimit,
  getAdminSupabaseClient,
  isValidUuid,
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
  const rl = checkRateLimit(req, 'sa_tenant_detail', 60, 60_000);
  if (!rl.allowed) {
    return sendJson(res, 429, { success: false, error: 'Trop de requêtes.' });
  }

  const client = injectedClient || getAdminSupabaseClient().client;
  if (!client) {
    return sendJson(res, 503, { success: false, error: 'Configuration serveur Supabase manquante.' });
  }

  const auth = await verifyPlatformAdmin(req, client);
  if (!auth.ok) {
    return sendJson(res, auth.status, { success: false, error: auth.error });
  }

  const urlObj = new URL(String(req?.url || '/'), 'http://localhost');
  const tenantId = String(req?.query?.tenantId || urlObj.searchParams.get('tenantId') || '').trim();
  if (!isValidUuid(tenantId)) {
    return sendJson(res, 400, { success: false, error: 'Paramètre tenantId UUID invalide.' });
  }

  try {
    const [
      { data: tenant },
      { data: subscription },
      { data: settings },
      { data: profiles },
      { data: apiKeys },
      { count: tanksCount },
      { count: partiesCount },
      { count: receptionsCount },
      { count: operationsCount },
    ] = await Promise.all([
      client.from('tenants').select('*').eq('id', tenantId).limit(1).maybeSingle(),
      client.from('tenant_subscriptions').select('*').eq('tenant_id', tenantId).limit(1).maybeSingle(),
      client.from('tenant_settings').select('*').eq('tenant_id', tenantId).limit(1).maybeSingle(),
      client
        .from('profiles')
        .select('id, email, username, display_name, role, is_active, created_at')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: true }),
      client
        .from('tenant_api_keys')
        .select('id, name, key_prefix, scopes, is_active, last_used_at, expires_at, created_at, revoked_at')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false }),
      client.from('tanks').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
      client.from('parties').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
      client.from('olive_receptions').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
      client.from('operations').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
    ]);

    if (!tenant) {
      return sendJson(res, 404, { success: false, error: 'Organisation introuvable.' });
    }

    return sendJson(res, 200, {
      success: true,
      tenant,
      subscription,
      settings,
      users: profiles || [],
      apiKeys: apiKeys || [],
      stats: {
        tanksCount: tanksCount || 0,
        partiesCount: partiesCount || 0,
        receptionsCount: receptionsCount || 0,
        operationsCount: operationsCount || 0,
      },
    });
  } catch (err: any) {
    console.error('Super Admin tenant-detail error:', err);
    return sendJson(res, 500, { success: false, error: 'Erreur lecture détail organisation.' });
  }
}
