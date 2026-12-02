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
  if (req?.method !== 'PATCH') {
    return sendJson(res, 405, { success: false, error: 'Méthode PATCH requise.' });
  }
  if (!verifyAllowedOrigin(req)) {
    return sendJson(res, 403, { success: false, error: 'Origine non autorisée.' });
  }
  const rl = checkRateLimit(req, 'sa_subscriptions', 40, 60_000);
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
    if (!isValidUuid(tenantId)) {
      return sendJson(res, 400, { success: false, error: 'Identifiant tenant UUID invalide.' });
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (body.plan_code !== undefined) {
      const plan = String(body.plan_code).toUpperCase();
      if (!['TRIAL', 'STARTER', 'PRO', 'ENTERPRISE'].includes(plan)) {
        return sendJson(res, 400, { success: false, error: 'Plan abonnement invalide.' });
      }
      updates.plan_code = plan;
    }
    if (body.status !== undefined) {
      const st = String(body.status).toUpperCase();
      if (!['TRIALING', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED'].includes(st)) {
        return sendJson(res, 400, { success: false, error: 'Statut abonnement invalide.' });
      }
      updates.status = st;
    }
    if (body.billing_cycle !== undefined) {
      const bc = String(body.billing_cycle).toUpperCase();
      if (!['MONTHLY', 'ANNUAL', 'CUSTOM'].includes(bc)) {
        return sendJson(res, 400, { success: false, error: 'Cycle de facturation invalide.' });
      }
      updates.billing_cycle = bc;
    }
    if (body.monthly_price_tnd !== undefined) {
      updates.monthly_price_tnd = Math.max(0, Number(body.monthly_price_tnd));
    }
    if (body.current_period_end !== undefined) {
      updates.current_period_end = body.current_period_end || null;
    }
    if (body.grace_period_days !== undefined) {
      updates.grace_period_days = Math.max(0, Math.min(90, Number(body.grace_period_days)));
    }
    if (body.notes !== undefined) {
      updates.notes = body.notes ? sanitizeText(body.notes, 400) : null;
    }

    const { data: updated, error: updErr } = await client
      .from('tenant_subscriptions')
      .update(updates)
      .eq('tenant_id', tenantId)
      .select()
      .single();

    if (updErr || !updated) {
      return sendJson(res, 400, { success: false, error: 'Impossible de mettre à jour l’abonnement.' });
    }

    await writePlatformAuditLog(client, {
      admin: auth.admin,
      action: 'UPDATE_SUBSCRIPTION',
      targetTenantId: tenantId,
      reason: sanitizeText(body.reason || 'Mise à jour facturation / plan', 240),
      ipAddress: getClientIp(req),
      metadata: updates,
    });

    return sendJson(res, 200, { success: true, subscription: updated });
  } catch (err: any) {
    console.error('Super Admin subscriptions error:', err);
    return sendJson(res, 500, { success: false, error: 'Erreur mise à jour abonnement.' });
  }
}
