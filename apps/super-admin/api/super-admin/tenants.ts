import { randomUUID } from 'node:crypto';
import {
  ADMIN_FULL_PERMISSIONS,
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

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export default async function handler(req: any, res: any, injectedClient?: any) {
  if (req?.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (!verifyAllowedOrigin(req)) {
    return sendJson(res, 403, { success: false, error: 'Origine non autorisée.' });
  }
  const rl = checkRateLimit(req, 'sa_tenants', 50, 60_000);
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
    if (req.method === 'GET') {
      const [{ data: tenants, error: tErr }, { data: subs }, { data: settings }, { data: profiles }] =
        await Promise.all([
          client.from('tenants').select('*').order('created_at', { ascending: false }),
          client.from('tenant_subscriptions').select('*'),
          client.from('tenant_settings').select('*'),
          client.from('profiles').select('id, tenant_id, is_active'),
        ]);

      if (tErr) {
        return sendJson(res, 500, { success: false, error: 'Erreur lecture des huileries.' });
      }

      const subMap = new Map<string, any>();
      (subs || []).forEach((s: any) => subMap.set(s.tenant_id, s));
      const setMap = new Map<string, any>();
      (settings || []).forEach((s: any) => setMap.set(s.tenant_id, s));

      const userCounts = new Map<string, { total: number; active: number }>();
      (profiles || []).forEach((p: any) => {
        if (!p.tenant_id) return;
        const curr = userCounts.get(p.tenant_id) || { total: 0, active: 0 };
        curr.total += 1;
        if (p.is_active !== false) curr.active += 1;
        userCounts.set(p.tenant_id, curr);
      });

      const items = (tenants || []).map((t: any) => ({
        ...t,
        subscription: subMap.get(t.id) || null,
        settings: setMap.get(t.id) || null,
        usersCount: userCounts.get(t.id)?.total || 0,
        activeUsersCount: userCounts.get(t.id)?.active || 0,
      }));

      return sendJson(res, 200, { success: true, tenants: items });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const name = sanitizeText(body.name, 120);
      const arabicName = body.arabic_name ? sanitizeText(body.arabic_name, 140) : null;
      const slug = normalizeSlug(String(body.slug || name));
      const contactEmail = sanitizeText(body.contact_email, 160).toLowerCase();
      const contactPhone = body.contact_phone ? sanitizeText(body.contact_phone, 40) : '+216 98 000 000';
      const address = body.address ? sanitizeText(body.address, 200) : 'Tunisie';
      const ownerEmail = sanitizeText(body.owner_email || contactEmail, 160).toLowerCase();
      const ownerName = sanitizeText(body.owner_display_name || `Admin ${name}`, 120);
      const ownerPassword = String(body.owner_password || '');
      const planCode = ['TRIAL', 'STARTER', 'PRO', 'ENTERPRISE'].includes(String(body.plan_code))
        ? String(body.plan_code)
        : 'STARTER';
      const billingCycle = ['MONTHLY', 'ANNUAL', 'CUSTOM'].includes(String(body.billing_cycle))
        ? String(body.billing_cycle)
        : 'MONTHLY';
      const monthlyPriceTnd = Math.max(0, Number(body.monthly_price_tnd ?? 0));
      const maxUsers = Math.max(1, Math.min(500, Number(body.max_users ?? 10)));
      const maxTanks = Math.max(1, Math.min(500, Number(body.max_tanks ?? 25)));
      const defaultLanguage = body.default_language === 'ar' ? 'ar' : 'fr';
      const enableApiKeys = Boolean(body.enable_api_keys);

      if (!name || name.length < 2) {
        return sendJson(res, 400, { success: false, error: 'Nom de l’huilerie requis (2+ car.).' });
      }
      if (!slug || !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(slug)) {
        return sendJson(res, 400, { success: false, error: 'Slug organisation invalide.' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
        return sendJson(res, 400, { success: false, error: 'Adresses email contact & owner valides requises.' });
      }
      if (ownerPassword.length < 8 || ownerPassword.length > 128) {
        return sendJson(res, 400, {
          success: false,
          error: 'Le mot de passe initial de l’administrateur doit contenir entre 8 et 128 caractères.',
        });
      }

      const tenantStatus = planCode === 'TRIAL' ? 'TRIAL' : 'ACTIVE';
      const subStatus = planCode === 'TRIAL' ? 'TRIALING' : 'ACTIVE';
      const now = new Date();
      const trialEndsAt =
        planCode === 'TRIAL' ? new Date(now.getTime() + 14 * 86_400_000).toISOString() : null;
      const periodEnd = new Date(
        now.getTime() + (billingCycle === 'ANNUAL' ? 365 : 30) * 86_400_000
      ).toISOString();

      // 1. Insert tenant
      const { data: createdTenant, error: tInsertErr } = await client
        .from('tenants')
        .insert([
          {
            slug,
            name,
            arabic_name: arabicName,
            contact_email: contactEmail,
            contact_phone: contactPhone,
            address,
            status: tenantStatus,
          },
        ])
        .select()
        .single();

      if (tInsertErr || !createdTenant) {
        const isDup = String(tInsertErr?.code || '') === '23505';
        return sendJson(res, isDup ? 409 : 400, {
          success: false,
          error: isDup
            ? `Le slug '${slug}' est déjà attribué à une autre huilerie.`
            : 'Impossible de créer l’organisation.',
        });
      }

      const tenantId = createdTenant.id;
      const rollbackTenant = async () => {
        await client.from('tenants').delete().eq('id', tenantId);
      };

      // 2. Settings & Subscription
      const { error: setErr } = await client.from('tenant_settings').insert([
        {
          tenant_id: tenantId,
          max_users: maxUsers,
          max_tanks: maxTanks,
          enable_offline_sync: true,
          enable_api_keys: enableApiKeys,
          enable_realtime: true,
          default_language: defaultLanguage,
        },
      ]);

      const { error: subErr } = await client.from('tenant_subscriptions').insert([
        {
          tenant_id: tenantId,
          plan_code: planCode,
          status: subStatus,
          billing_cycle: billingCycle,
          monthly_price_tnd: monthlyPriceTnd,
          trial_ends_at: trialEndsAt,
          current_period_start: now.toISOString(),
          current_period_end: periodEnd,
        },
      ]);

      if (setErr || subErr) {
        await rollbackTenant();
        return sendJson(res, 500, {
          success: false,
          error: 'Échec configuration quotas ou abonnement. Création annulée.',
        });
      }

      // 3. Initialize ERP defaults (app_settings, own party HUILERIE, document sequences)
      const { error: rpcErr } = await client.rpc('init_tenant_erp_defaults', {
        p_tenant_id: tenantId,
        p_company_name: name,
        p_arabic_name: arabicName,
        p_phone: contactPhone,
        p_address: address,
        p_default_language: defaultLanguage,
      });

      if (rpcErr) {
        await rollbackTenant();
        return sendJson(res, 500, {
          success: false,
          error: `Échec initialisation ERP (${rpcErr.message}). Création annulée.`,
        });
      }

      // 4. Create Owner Auth User
      const { data: authCreated, error: authErr } = await client.auth.admin.createUser({
        email: ownerEmail,
        password: ownerPassword,
        email_confirm: true,
        user_metadata: {
          tenant_id: tenantId,
          display_name: ownerName,
          role: 'admin',
        },
      });

      if (authErr || !authCreated?.user) {
        await rollbackTenant();
        const msg = String(authErr?.message || '');
        const dupEmail =
          msg.toLowerCase().includes('already') || msg.toLowerCase().includes('registered');
        return sendJson(res, dupEmail ? 409 : 400, {
          success: false,
          error: dupEmail
            ? `L’adresse email '${ownerEmail}' existe déjà dans Supabase Auth.`
            : 'Échec création compte Auth propriétaire. Création annulée.',
        });
      }

      const authUserId = authCreated.user.id;
      const profileId = randomUUID();
      const usernameBase =
        ownerEmail
          .split('@')[0]
          .replace(/[^a-z0-9._-]/gi, '')
          .toLowerCase() || 'admin';

      const { error: profErr } = await client.from('profiles').insert([
        {
          id: profileId,
          tenant_id: tenantId,
          auth_user_id: authUserId,
          email: ownerEmail,
          username: usernameBase,
          display_name: ownerName,
          role: 'admin',
          phone: contactPhone,
          is_active: true,
          permissions: ADMIN_FULL_PERMISSIONS,
        },
      ]);

      const { error: memErr } = await client.from('tenant_memberships').insert([
        {
          tenant_id: tenantId,
          auth_user_id: authUserId,
          profile_id: profileId,
          role: 'TENANT_ADMIN',
          is_primary_owner: true,
          is_active: true,
        },
      ]);

      if (profErr || memErr) {
        await client.auth.admin.deleteUser(authUserId).catch(() => {});
        await rollbackTenant();
        return sendJson(res, 500, {
          success: false,
          error: 'Échec création profil/appartenance admin. Rollback complet effectué.',
        });
      }

      await writePlatformAuditLog(client, {
        admin: auth.admin,
        action: 'ONBOARD_TENANT',
        targetTenantId: tenantId,
        reason: `Création client ${name} (${slug})`,
        ipAddress: getClientIp(req),
        metadata: { planCode, ownerEmail, maxUsers, maxTanks },
      });

      return sendJson(res, 201, {
        success: true,
        tenant: createdTenant,
        owner: { id: profileId, email: ownerEmail, display_name: ownerName },
      });
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const tenantId = String(body.tenant_id || '').trim();
      if (!isValidUuid(tenantId)) {
        return sendJson(res, 400, { success: false, error: 'Identifiant tenant UUID invalide.' });
      }

      const nextStatus = body.status ? String(body.status).toUpperCase() : undefined;
      if (nextStatus && !['TRIAL', 'ACTIVE', 'SUSPENDED', 'ARCHIVED'].includes(nextStatus)) {
        return sendJson(res, 400, { success: false, error: 'Statut tenant invalide.' });
      }

      const updates: Record<string, any> = { updated_at: new Date().toISOString() };
      if (body.name !== undefined) updates.name = sanitizeText(body.name, 120);
      if (body.arabic_name !== undefined) {
        updates.arabic_name = body.arabic_name ? sanitizeText(body.arabic_name, 140) : null;
      }
      if (body.contact_email !== undefined) {
        updates.contact_email = sanitizeText(body.contact_email, 160).toLowerCase();
      }
      if (body.contact_phone !== undefined) {
        updates.contact_phone = body.contact_phone ? sanitizeText(body.contact_phone, 40) : null;
      }
      if (nextStatus) {
        updates.status = nextStatus;
        if (nextStatus === 'SUSPENDED') {
          updates.suspended_reason = sanitizeText(body.reason || 'Suspension administrative', 240);
          updates.suspended_at = new Date().toISOString();
        } else if (nextStatus === 'ARCHIVED') {
          updates.archived_at = new Date().toISOString();
        } else {
          updates.suspended_reason = null;
          updates.suspended_at = null;
        }
      }

      const { data: updated, error: updErr } = await client
        .from('tenants')
        .update(updates)
        .eq('id', tenantId)
        .select()
        .single();

      if (updErr || !updated) {
        return sendJson(res, 400, { success: false, error: 'Erreur mise à jour organisation.' });
      }

      if (nextStatus === 'SUSPENDED' || nextStatus === 'ARCHIVED') {
        await client
          .from('tenant_subscriptions')
          .update({
            status: nextStatus === 'SUSPENDED' ? 'SUSPENDED' : 'CANCELLED',
            updated_at: new Date().toISOString(),
          })
          .eq('tenant_id', tenantId);
      } else if (nextStatus === 'ACTIVE') {
        await client
          .from('tenant_subscriptions')
          .update({ status: 'ACTIVE', updated_at: new Date().toISOString() })
          .eq('tenant_id', tenantId);
      }

      if (body.max_users !== undefined || body.max_tanks !== undefined || body.enable_api_keys !== undefined) {
        const settingUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
        if (body.max_users !== undefined) settingUpdates.max_users = Math.max(1, Number(body.max_users));
        if (body.max_tanks !== undefined) settingUpdates.max_tanks = Math.max(1, Number(body.max_tanks));
        if (body.enable_api_keys !== undefined) settingUpdates.enable_api_keys = Boolean(body.enable_api_keys);
        await client.from('tenant_settings').update(settingUpdates).eq('tenant_id', tenantId);
      }

      await writePlatformAuditLog(client, {
        admin: auth.admin,
        action: nextStatus ? `TENANT_STATUS_${nextStatus}` : 'UPDATE_TENANT',
        targetTenantId: tenantId,
        reason: sanitizeText(body.reason || 'Mise à jour organisation', 240),
        ipAddress: getClientIp(req),
        metadata: updates,
      });

      return sendJson(res, 200, { success: true, tenant: updated });
    }

    return sendJson(res, 405, { success: false, error: 'Méthode non supportée.' });
  } catch (err: any) {
    console.error('Super Admin tenants error:', err);
    return sendJson(res, 500, { success: false, error: 'Erreur serveur gestion huileries.' });
  }
}
