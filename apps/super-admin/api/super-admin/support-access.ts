import {
  checkRateLimit,
  getAdminSupabaseClient,
  getClientIp,
  isValidUuid,
  readJsonBody,
  sanitizeText,
  sendJson,
  verifyAllowedOrigin,
  verifyPlatformAdmin,
  writePlatformAuditLog,
} from './_common.js';

export default async function handler(req: any, res: any, injectedClient?: any) {
  if (req?.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req?.method !== 'POST') {
    return sendJson(res, 405, { success: false, error: 'Méthode POST requise.' });
  }
  if (!verifyAllowedOrigin(req)) {
    return sendJson(res, 403, { success: false, error: 'Origine non autorisée.' });
  }
  const rl = checkRateLimit(req, 'sa_support_access', 25, 60_000);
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
    const body = await readJsonBody(req);
    const tenantId = String(body.tenant_id || '').trim();
    const reason = sanitizeText(body.reason, 400);

    if (!isValidUuid(tenantId)) {
      return sendJson(res, 400, { success: false, error: 'Identifiant tenant UUID invalide.' });
    }
    if (!reason || reason.length < 8) {
      return sendJson(res, 400, {
        success: false,
        error: 'Motif d’intervention obligatoire (minimum 8 caractères) pour l’audit support.',
      });
    }

    const [{ data: tenant }, { data: settings }, { data: subscription }, { data: recentLogs }] =
      await Promise.all([
        client.from('tenants').select('*').eq('id', tenantId).limit(1).maybeSingle(),
        client.from('tenant_settings').select('*').eq('tenant_id', tenantId).limit(1).maybeSingle(),
        client.from('tenant_subscriptions').select('*').eq('tenant_id', tenantId).limit(1).maybeSingle(),
        client
          .from('audit_logs')
          .select('id, user_name, action, module, details, created_at')
          .eq('tenant_id', tenantId)
          .order('created_at', { ascending: false })
          .limit(15),
      ]);

    if (!tenant) {
      return sendJson(res, 404, { success: false, error: 'Organisation introuvable.' });
    }

    await writePlatformAuditLog(client, {
      admin: auth.admin,
      action: 'AUDITED_SUPPORT_ACCESS',
      targetTenantId: tenantId,
      reason,
      ipAddress: getClientIp(req),
      metadata: {
        tenant_slug: tenant.slug,
        tenant_name: tenant.name,
      },
    });

    return sendJson(res, 200, {
      success: true,
      snapshot: {
        tenant,
        settings,
        subscription,
        recentAuditLogs: recentLogs || [],
        auditedBy: auth.admin.email,
        auditedAt: new Date().toISOString(),
        reason,
      },
    });
  } catch (err: any) {
    console.error('Super Admin support-access error:', err);
    return sendJson(res, 500, { success: false, error: 'Erreur lors de l’accès support audité.' });
  }
}
