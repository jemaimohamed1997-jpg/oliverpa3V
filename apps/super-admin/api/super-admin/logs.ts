import {
  checkRateLimit,
  getAdminSupabaseClient,
  isValidUuid,
  readJsonBody,
  sendJson,
  verifyAllowedOrigin,
  verifyPlatformAdmin,
} from './_common.js';

export default async function handler(req: any, res: any, injectedClient?: any) {
  if (req?.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (!verifyAllowedOrigin(req)) {
    return sendJson(res, 403, { success: false, error: 'Origine non autorisée.' });
  }
  const rl = checkRateLimit(req, 'sa_logs', 60, 60_000);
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

  try {
    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const leadId = String(body.lead_id || '').trim();
      const status = String(body.status || '').toUpperCase();
      if (!isValidUuid(leadId) || !['NEW', 'CONTACTED', 'QUALIFIED', 'ARCHIVED'].includes(status)) {
        return sendJson(res, 400, { success: false, error: 'Paramètres lead invalides.' });
      }
      const { data, error } = await client
        .from('website_leads')
        .update({ status })
        .eq('id', leadId)
        .select()
        .single();
      if (error || !data) {
        return sendJson(res, 400, { success: false, error: 'Mise à jour lead impossible.' });
      }
      return sendJson(res, 200, { success: true, lead: data });
    }

    if (req.method !== 'GET') {
      return sendJson(res, 405, { success: false, error: 'Méthode GET ou PATCH requise.' });
    }

    const [{ data: auditLogs }, { data: securityEvents }, { data: leads }] = await Promise.all([
      client
        .from('platform_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      client
        .from('security_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      client
        .from('website_leads')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    return sendJson(res, 200, {
      success: true,
      auditLogs: auditLogs || [],
      securityEvents: securityEvents || [],
      leads: leads || [],
    });
  } catch (err: any) {
    console.error('Super Admin logs error:', err);
    return sendJson(res, 500, { success: false, error: 'Erreur chargement journaux et prospects.' });
  }
}
