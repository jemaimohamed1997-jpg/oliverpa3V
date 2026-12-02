import { randomBytes } from 'node:crypto';
import {
  checkRateLimit,
  getAdminSupabaseClient,
  getClientIp,
  isValidUuid,
  readJsonBody,
  sanitizeText,
  sendJson,
  sha256Hex,
  verifyAllowedOrigin,
  verifyPlatformAdmin,
  writePlatformAuditLog,
} from './_common.js';

export default async function handler(req: any, res: any, injectedClient?: any) {
  if (req?.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (!verifyAllowedOrigin(req)) {
    return sendJson(res, 403, { success: false, error: 'Origine non autorisée.' });
  }
  const rl = checkRateLimit(req, 'sa_api_keys', 30, 60_000);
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
    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const tenantId = String(body.tenant_id || '').trim();
      const name = sanitizeText(body.name, 80);
      if (!isValidUuid(tenantId)) {
        return sendJson(res, 400, { success: false, error: 'Identifiant tenant UUID invalide.' });
      }
      if (!name || name.length < 2) {
        return sendJson(res, 400, { success: false, error: 'Nom descriptif de clé API requis.' });
      }

      const rawKey = `nxs_${randomBytes(24).toString('hex')}`;
      const keyPrefix = rawKey.slice(0, 12);
      const keyHash = sha256Hex(rawKey);
      const scopes = Array.isArray(body.scopes) && body.scopes.length > 0
        ? body.scopes.map((s: any) => sanitizeText(s, 40)).filter(Boolean)
        : ['movements:write'];

      const { data: created, error: insErr } = await client
        .from('tenant_api_keys')
        .insert([
          {
            tenant_id: tenantId,
            name,
            key_prefix: keyPrefix,
            key_hash: keyHash,
            scopes,
            is_active: true,
            created_by: auth.admin.id,
          },
        ])
        .select('id, tenant_id, name, key_prefix, scopes, is_active, created_at')
        .single();

      if (insErr || !created) {
        return sendJson(res, 400, { success: false, error: 'Impossible de créer la clé API.' });
      }

      // Ensure tenant_settings.enable_api_keys is enabled
      await client
        .from('tenant_settings')
        .update({ enable_api_keys: true, updated_at: new Date().toISOString() })
        .eq('tenant_id', tenantId);

      await writePlatformAuditLog(client, {
        admin: auth.admin,
        action: 'CREATE_TENANT_API_KEY',
        targetTenantId: tenantId,
        reason: `Génération clé API '${name}' (${keyPrefix}...)`,
        ipAddress: getClientIp(req),
        metadata: { keyId: created.id, scopes },
      });

      return sendJson(res, 201, {
        success: true,
        apiKey: created,
        rawSecretKey: rawKey,
      });
    }

    if (req.method === 'DELETE' || req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const keyId = String(body.key_id || '').trim();
      if (!isValidUuid(keyId)) {
        return sendJson(res, 400, { success: false, error: 'Identifiant clé API invalide.' });
      }

      const { data: updated, error: revErr } = await client
        .from('tenant_api_keys')
        .update({ is_active: false, revoked_at: new Date().toISOString() })
        .eq('id', keyId)
        .select('id, tenant_id, name, key_prefix')
        .single();

      if (revErr || !updated) {
        return sendJson(res, 404, { success: false, error: 'Clé API introuvable.' });
      }

      await writePlatformAuditLog(client, {
        admin: auth.admin,
        action: 'REVOKE_TENANT_API_KEY',
        targetTenantId: updated.tenant_id,
        reason: sanitizeText(body.reason || `Révocation clé ${updated.name}`, 240),
        ipAddress: getClientIp(req),
        metadata: { keyId: updated.id },
      });

      return sendJson(res, 200, { success: true, revoked: updated });
    }

    return sendJson(res, 405, { success: false, error: 'Méthode POST, PATCH ou DELETE requise.' });
  } catch (err: any) {
    console.error('Super Admin api-keys error:', err);
    return sendJson(res, 500, { success: false, error: 'Erreur gestion des clés API.' });
  }
}
