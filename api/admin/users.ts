import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import {
  checkRateLimit,
  getClientIp,
  getSupabaseSecretKey,
  getSupabaseUrl,
  isValidSafeId,
  logSecurityEvent,
  sanitizeControlChars,
  verifyAllowedOrigin,
} from '../_security.js';

const MAX_BODY_BYTES = 256 * 1024;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

type ModuleKey =
  | 'RECEPTIONS'
  | 'PRODUCTION'
  | 'BON_VENTE'
  | 'GRIGNONS'
  | 'PURCHASES'
  | 'CUVES'
  | 'FINANCES'
  | 'CUSTOMER_HISTORY'
  | 'CLIENTS'
  | 'PERSONNEL'
  | 'SETTINGS';

const MODULE_ACTIONS: Record<ModuleKey, string[]> = {
  RECEPTIONS: ['view', 'create', 'edit', 'pay', 'export'],
  PRODUCTION: ['view', 'create', 'edit', 'confirm', 'export'],
  BON_VENTE: ['view', 'create', 'edit', 'pay', 'export'],
  GRIGNONS: ['view', 'create', 'edit', 'pay', 'export'],
  PURCHASES: ['view', 'create', 'edit', 'pay', 'export'],
  CUVES: ['view', 'create', 'edit', 'cancel', 'export'],
  FINANCES: ['view', 'create', 'edit', 'export'],
  CUSTOMER_HISTORY: ['view', 'edit', 'export'],
  CLIENTS: ['view', 'create', 'edit', 'export'],
  PERSONNEL: ['view', 'create', 'edit', 'pay', 'export'],
  SETTINGS: ['view', 'edit', 'admin'],
};

const ADMIN_FULL_PERMISSIONS: Record<string, Record<string, boolean>> = {
  RECEPTIONS: { view: true, create: true, edit: true, pay: true, export: true },
  PRODUCTION: { view: true, create: true, edit: true, confirm: true, export: true },
  BON_VENTE: { view: true, create: true, edit: true, pay: true, export: true },
  GRIGNONS: { view: true, create: true, edit: true, pay: true, export: true },
  PURCHASES: { view: true, create: true, edit: true, pay: true, export: true },
  CUVES: { view: true, create: true, edit: true, cancel: true, export: true },
  FINANCES: { view: true, create: true, edit: true, export: true },
  CUSTOMER_HISTORY: { view: true, edit: true, export: true },
  CLIENTS: { view: true, create: true, edit: true, export: true },
  PERSONNEL: { view: true, create: true, edit: true, pay: true, export: true },
  SETTINGS: { view: true, edit: true, admin: true },
};

const DEFAULT_OPERATOR_PERMISSIONS: Record<string, Record<string, boolean>> = {
  RECEPTIONS: { view: true, create: true, edit: false, pay: true, export: true },
  PRODUCTION: { view: true, create: true, edit: false, confirm: false, export: true },
  BON_VENTE: { view: true, create: true, edit: false, pay: true, export: true },
  GRIGNONS: { view: true, create: true, edit: false, pay: true, export: true },
  PURCHASES: { view: true, create: true, edit: false, pay: false, export: true },
  CUVES: { view: true, create: true, edit: false, cancel: false, export: true },
  FINANCES: { view: false, create: false, edit: false, export: false },
  CUSTOMER_HISTORY: { view: true, edit: true, export: true },
  CLIENTS: { view: true, create: true, edit: false, export: true },
  PERSONNEL: { view: false, create: false, edit: false, pay: false, export: false },
  SETTINGS: { view: false, edit: false, admin: false },
};

function sendJson(res: any, statusCode: number, payload: Record<string, any>) {
  if (typeof res?.setHeader === 'function') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }
  if (typeof res?.status === 'function' && typeof res?.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: any): Promise<Record<string, any>> {
  const rawBody = req?.body;
  if (rawBody !== undefined && rawBody !== null) {
    if (typeof rawBody === 'string') {
      if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
        const err = new Error('PAYLOAD_TOO_LARGE');
        (err as any).statusCode = 413;
        throw err;
      }
      return rawBody.trim() ? JSON.parse(rawBody) : {};
    }
    if (rawBody instanceof Uint8Array) {
      if (rawBody.byteLength > MAX_BODY_BYTES) {
        const err = new Error('PAYLOAD_TOO_LARGE');
        (err as any).statusCode = 413;
        throw err;
      }
      const decoded = new TextDecoder().decode(rawBody);
      return decoded.trim() ? JSON.parse(decoded) : {};
    }
    if (typeof rawBody === 'object') {
      return rawBody;
    }
    return {};
  }

  if (req && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks: Uint8Array[] = [];
    let totalLen = 0;
    for await (const chunk of req) {
      const buf =
        typeof chunk === 'string'
          ? new TextEncoder().encode(chunk)
          : chunk instanceof Uint8Array
            ? chunk
            : null;
      if (!buf) continue;
      totalLen += buf.byteLength;
      if (totalLen > MAX_BODY_BYTES) {
        const err = new Error('PAYLOAD_TOO_LARGE');
        (err as any).statusCode = 413;
        throw err;
      }
      chunks.push(buf);
    }
    if (totalLen === 0) return {};
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    const text = new TextDecoder().decode(merged).trim();
    return text ? JSON.parse(text) : {};
  }

  return {};
}

function normalizePermissionsMatrix(
  role: 'admin' | 'operateur',
  rawPermissions?: Record<string, any> | null
): Record<string, Record<string, boolean>> {
  if (role === 'admin') {
    return JSON.parse(JSON.stringify(ADMIN_FULL_PERMISSIONS));
  }

  const source =
    rawPermissions && typeof rawPermissions === 'object' && !Array.isArray(rawPermissions)
      ? rawPermissions
      : DEFAULT_OPERATOR_PERMISSIONS;

  const normalized: Record<string, Record<string, boolean>> = {};
  (Object.keys(MODULE_ACTIONS) as ModuleKey[]).forEach((modKey) => {
    const allowedActions = MODULE_ACTIONS[modKey];
    const hasOwnMod = Object.prototype.hasOwnProperty.call(source, modKey);
    const modInput =
      hasOwnMod && source[modKey] && typeof source[modKey] === 'object' ? source[modKey] : {};

    const entry: Record<string, boolean> = {};
    let anyNonViewEnabled = false;
    for (const act of allowedActions) {
      const val = Boolean(modInput[act]);
      entry[act] = val;
      if (act !== 'view' && val) {
        anyNonViewEnabled = true;
      }
    }
    if (anyNonViewEnabled) {
      entry.view = true;
    }
    if (!entry.view) {
      for (const act of allowedActions) {
        entry[act] = false;
      }
    }
    normalized[modKey] = entry;
  });

  return normalized;
}

function normalizeUsername(raw: string, email: string): string {
  const base = (raw || email.split('@')[0] || 'utilisateur')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '');
  return base || `user_${Date.now()}`;
}

function getServerSupabaseAdmin(): {
  client: any | null;
  missingVars: string[];
} {
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseSecretKey();

  const missingVars: string[] = [];
  if (!url) missingVars.push('SUPABASE_URL (ou VITE_SUPABASE_URL)');
  if (!serviceKey) missingVars.push('SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY');

  if (missingVars.length > 0) {
    return { client: null, missingVars };
  }

  return {
    client: createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
    missingVars: [],
  };
}

function isSubscriptionAccessible(tenant: any, sub: any): boolean {
  if (!tenant || !['TRIAL', 'ACTIVE'].includes(String(tenant.status || ''))) {
    return false;
  }
  if (!sub) return false;
  const subStatus = String(sub.status || '');
  if (!['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(subStatus)) {
    return false;
  }
  const nowMs = Date.now();
  if (subStatus === 'TRIALING' && sub.trial_ends_at) {
    const trialEndMs = new Date(sub.trial_ends_at).getTime();
    if (Number.isFinite(trialEndMs) && trialEndMs < nowMs) return false;
  }
  if (sub.current_period_end) {
    const graceDays = Number(sub.grace_period_days ?? 7);
    const periodEndMs = new Date(sub.current_period_end).getTime() + graceDays * 86_400_000;
    if (Number.isFinite(periodEndMs) && periodEndMs < nowMs) return false;
  }
  return true;
}

async function rollbackAuthUserCreation(adminClient: any, authUserId: string): Promise<void> {
  try {
    const { error } = await adminClient.auth.admin.deleteUser(authUserId);
    if (error) {
      await adminClient.auth.admin.deleteUser(authUserId);
    }
  } catch (err) {
    console.error('Rollback auth user failed:', authUserId, err);
  }
}

async function verifyAdminCaller(
  req: any,
  adminClient: any
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  callerProfile?: any;
  callerTenantId?: string;
  maxUsers?: number;
}> {
  const authHeader = String(req?.headers?.authorization || req?.headers?.Authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Jeton d’authentification manquant.' };
  }

  const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
  if (userErr || !userData?.user) {
    return {
      ok: false,
      status: 401,
      error: 'Session invalide ou expirée.',
    };
  }

  const { data: rows, error: profErr } = await adminClient
    .from('profiles')
    .select('*')
    .eq('auth_user_id', userData.user.id)
    .limit(1);

  if (profErr) {
    console.error('Admin caller profile lookup error:', profErr.message);
    return {
      ok: false,
      status: 500,
      error: 'Erreur lecture profil administrateur.',
    };
  }

  const profile = Array.isArray(rows) ? rows[0] : null;
  if (!profile || !profile.is_active) {
    return { ok: false, status: 403, error: 'Profil utilisateur inactif ou introuvable.' };
  }

  if (String(profile.role || '').toLowerCase() !== 'admin') {
    return { ok: false, status: 403, error: 'Accès réservé aux administrateurs.' };
  }

  const tenantId = profile.tenant_id;
  if (!tenantId) {
    return {
      ok: false,
      status: 403,
      error: 'Aucune organisation (tenant) associée à ce compte administrateur.',
    };
  }

  const [{ data: membership }, { data: tenant }, { data: subscription }, { data: settings }] =
    await Promise.all([
      adminClient
        .from('tenant_memberships')
        .select('id, role, is_active')
        .eq('tenant_id', tenantId)
        .eq('auth_user_id', userData.user.id)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle(),
      adminClient.from('tenants').select('*').eq('id', tenantId).limit(1).maybeSingle(),
      adminClient
        .from('tenant_subscriptions')
        .select('*')
        .eq('tenant_id', tenantId)
        .limit(1)
        .maybeSingle(),
      adminClient
        .from('tenant_settings')
        .select('max_users')
        .eq('tenant_id', tenantId)
        .limit(1)
        .maybeSingle(),
    ]);

  if (!membership || membership.role !== 'TENANT_ADMIN') {
    return {
      ok: false,
      status: 403,
      error: 'Appartenance administrateur organisation requise.',
    };
  }

  if (!isSubscriptionAccessible(tenant, subscription)) {
    return {
      ok: false,
      status: 403,
      error: 'Organisation suspendue ou abonnement expiré. Contactez Nexvision.',
    };
  }

  return {
    ok: true,
    status: 200,
    callerProfile: profile,
    callerTenantId: tenantId,
    maxUsers: Number(settings?.max_users ?? 15),
  };
}

function formatSchemaError(err: any, fallbackContext: string): string {
  const msg = String(err?.message || fallbackContext);
  console.error('Supabase admin users error:', msg);
  if (err?.code === '42703' || msg.toLowerCase().includes('does not exist')) {
    return 'Schéma base de données incomplet. Vérifiez que toutes les migrations SQL ont été exécutées.';
  }
  return fallbackContext;
}

export default async function handler(req: any, res: any, injectedClient?: any) {
  if (req?.method === 'OPTIONS') {
    if (typeof res?.setHeader === 'function') {
      res.setHeader('Allow', 'GET, POST, PATCH, OPTIONS');
    }
    res.statusCode = 204;
    return res.end();
  }

  const originCheck = verifyAllowedOrigin(req);
  if (!originCheck.ok) {
    return sendJson(res, 403, {
      success: false,
      error: 'Origine de requête non autorisée.',
    });
  }

  const rl = checkRateLimit(req, 'admin_users', 45, 60_000);
  if (!rl.allowed) {
    if (typeof res?.setHeader === 'function') {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
    }
    return sendJson(res, 429, {
      success: false,
      error: `Trop de requêtes. Veuillez réessayer dans ${rl.retryAfterSec}s.`,
    });
  }

  try {
    let adminClient = injectedClient;
    if (!adminClient) {
      const cfg = getServerSupabaseAdmin();
      if (!cfg.client) {
        console.error('Missing admin Supabase configuration:', cfg.missingVars.join(', '));
        return sendJson(res, 503, {
          success: false,
          error: 'Configuration serveur administrateur manquante.',
        });
      }
      adminClient = cfg.client;
    }

    const authCheck = await verifyAdminCaller(req, adminClient);
    if (!authCheck.ok || !authCheck.callerTenantId) {
      return sendJson(res, authCheck.status, { success: false, error: authCheck.error });
    }
    const callerTenantId = authCheck.callerTenantId;

    if (req.method === 'GET') {
      const { data, error } = await adminClient
        .from('profiles')
        .select('*')
        .eq('tenant_id', callerTenantId)
        .order('created_at', { ascending: true });

      if (error) {
        return sendJson(res, 500, {
          success: false,
          error: formatSchemaError(error, 'Erreur lecture table profiles.'),
        });
      }

      const normalizedUsers = (data || []).map((u: any) => ({
        id: u.id,
        tenant_id: u.tenant_id ?? callerTenantId,
        auth_user_id: u.auth_user_id ?? null,
        email: u.email ?? null,
        username: u.username,
        display_name: u.display_name,
        role: String(u.role || '').toLowerCase() === 'admin' ? 'admin' : 'operateur',
        phone: u.phone ?? null,
        is_active: u.is_active !== false,
        permissions: u.permissions ?? {},
        created_at: u.created_at,
        updated_at: u.updated_at,
      }));

      return sendJson(res, 200, { success: true, users: normalizedUsers });
    }

    if (req.method === 'POST') {
      let body: Record<string, any>;
      try {
        body = await readJsonBody(req);
      } catch (parseErr: any) {
        if (parseErr?.statusCode === 413) {
          return sendJson(res, 413, { success: false, error: 'Requête trop volumineuse.' });
        }
        return sendJson(res, 400, { success: false, error: 'Corps de requête JSON invalide.' });
      }

      const email = sanitizeControlChars(body.email, 160).toLowerCase();
      const password = String(body.password || '');
      const displayName = sanitizeControlChars(body.display_name, 120);
      const username = normalizeUsername(sanitizeControlChars(body.username, 64), email);
      const role: 'admin' | 'operateur' =
        String(body.role || 'operateur').toLowerCase() === 'admin' ? 'admin' : 'operateur';
      const phone = body.phone ? sanitizeControlChars(body.phone, 40) || null : null;
      const isActive = body.is_active !== false;
      const permissions = normalizePermissionsMatrix(role, body.permissions);

      if (!email || email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, { success: false, error: 'Adresse email valide requise.' });
      }
      if (
        !password.trim() ||
        password.length < MIN_PASSWORD_LENGTH ||
        password.length > MAX_PASSWORD_LENGTH
      ) {
        return sendJson(res, 400, {
          success: false,
          error: `Le mot de passe doit contenir entre ${MIN_PASSWORD_LENGTH} et ${MAX_PASSWORD_LENGTH} caractères.`,
        });
      }
      if (!displayName || displayName.length < 2 || displayName.length > 120) {
        return sendJson(res, 400, {
          success: false,
          error: 'Le nom affiché est obligatoire (2 à 120 caractères).',
        });
      }
      if (!username || username.length > 64) {
        return sendJson(res, 400, {
          success: false,
          error: 'L’identifiant (username) est obligatoire.',
        });
      }

      // 0. Enforce max_users quota for this tenant
      const { count: currentUsersCount, error: countErr } = await adminClient
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', callerTenantId);

      if (countErr) {
        return sendJson(res, 500, {
          success: false,
          error: formatSchemaError(countErr, 'Erreur vérification quota utilisateurs.'),
        });
      }
      const maxUsers = authCheck.maxUsers ?? 15;
      if ((currentUsersCount ?? 0) >= maxUsers) {
        return sendJson(res, 403, {
          success: false,
          error: `Quota utilisateurs atteint (${maxUsers} max pour votre abonnement). Contactez Nexvision pour augmenter votre plan.`,
        });
      }

      // 1. Pre-check existing profiles BEFORE touching Supabase Auth
      const { data: emailMatches, error: emailCheckErr } = await adminClient
        .from('profiles')
        .select('id, tenant_id')
        .ilike('email', email)
        .limit(1);

      if (emailCheckErr) {
        return sendJson(res, 500, {
          success: false,
          error: formatSchemaError(emailCheckErr, 'Erreur vérification email dans public.profiles.'),
        });
      }
      if (Array.isArray(emailMatches) && emailMatches.length > 0) {
        return sendJson(res, 409, {
          success: false,
          error: 'Un compte utilisateur existe déjà avec cette adresse email.',
        });
      }

      const { data: usernameMatches, error: usernameCheckErr } = await adminClient
        .from('profiles')
        .select('id, username')
        .eq('tenant_id', callerTenantId)
        .ilike('username', username)
        .limit(1);

      if (usernameCheckErr) {
        return sendJson(res, 500, {
          success: false,
          error: formatSchemaError(
            usernameCheckErr,
            'Erreur vérification username dans public.profiles.'
          ),
        });
      }
      if (Array.isArray(usernameMatches) && usernameMatches.length > 0) {
        return sendJson(res, 409, {
          success: false,
          error: `L’identifiant '@${username}' est déjà utilisé dans votre organisation.`,
        });
      }

      // 2. Create fresh Supabase Auth user (strict 409 Conflict if email exists in Auth — never hijack existing accounts)
      const { data: authCreated, error: authErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          tenant_id: callerTenantId,
          display_name: displayName,
          username,
          role,
        },
      });

      if (authErr || !authCreated?.user) {
        const msg = String(authErr?.message || '');
        const alreadyRegistered =
          msg.toLowerCase().includes('already') || msg.toLowerCase().includes('registered');
        console.error('Supabase Auth createUser error:', msg || 'unknown');
        return sendJson(res, alreadyRegistered ? 409 : 400, {
          success: false,
          error: alreadyRegistered
            ? 'Cette adresse email est déjà enregistrée sur la plateforme.'
            : 'Erreur lors de la création du compte d’authentification.',
        });
      }

      const authUserId = authCreated.user.id;

      // 3. Create linked profile strictly scoped to callerTenantId
      const profilePayload = {
        id: randomUUID(),
        tenant_id: callerTenantId,
        auth_user_id: authUserId,
        email,
        username,
        display_name: displayName,
        role,
        phone,
        is_active: isActive,
        permissions,
        updated_at: new Date().toISOString(),
      };

      const { data: insertedProfile, error: profileWriteErr } = await adminClient
        .from('profiles')
        .insert([profilePayload])
        .select()
        .single();

      if (
        profileWriteErr ||
        !insertedProfile ||
        insertedProfile.auth_user_id !== authUserId ||
        insertedProfile.tenant_id !== callerTenantId
      ) {
        await rollbackAuthUserCreation(adminClient, authUserId);
        return sendJson(res, 400, {
          success: false,
          error: profileWriteErr
            ? formatSchemaError(
                profileWriteErr,
                'Échec création du profil ERP lié : compte Auth annulé pour éviter tout orphelin.'
              )
            : 'Échec création du profil ERP lié.',
        });
      }

      // 4. Create tenant_memberships entry
      const { error: memErr } = await adminClient.from('tenant_memberships').insert([
        {
          tenant_id: callerTenantId,
          auth_user_id: authUserId,
          profile_id: insertedProfile.id,
          role: role === 'admin' ? 'TENANT_ADMIN' : 'OPERATOR',
          is_primary_owner: false,
          is_active: isActive,
        },
      ]);

      if (memErr) {
        await adminClient.from('profiles').delete().eq('id', insertedProfile.id);
        await rollbackAuthUserCreation(adminClient, authUserId);
        return sendJson(res, 400, {
          success: false,
          error: formatSchemaError(memErr, 'Échec liaison organisation (tenant_memberships).'),
        });
      }

      try {
        await adminClient.from('audit_logs').insert([
          {
            id: `log-${randomUUID()}`,
            tenant_id: callerTenantId,
            user_id: authCheck.callerProfile.id,
            user_name: authCheck.callerProfile.display_name,
            action: 'CREATION_UTILISATEUR',
            module: 'SETTINGS',
            record_id: insertedProfile.id,
            details: `Création compte ${email} (@${username}, ${role}, actif=${insertedProfile.is_active})`,
          },
        ]);
      } catch {
        // Non-fatal audit write
      }

      return sendJson(res, 201, { success: true, user: insertedProfile });
    }

    if (req.method === 'PATCH') {
      let body: Record<string, any>;
      try {
        body = await readJsonBody(req);
      } catch (parseErr: any) {
        if (parseErr?.statusCode === 413) {
          return sendJson(res, 413, { success: false, error: 'Requête trop volumineuse.' });
        }
        return sendJson(res, 400, { success: false, error: 'Corps de requête JSON invalide.' });
      }

      const id = String(body.id || '').trim();
      if (!isValidSafeId(id)) {
        return sendJson(res, 400, { success: false, error: 'Identifiant utilisateur manquant ou invalide.' });
      }

      const nextPassword =
        body.password !== undefined && body.password !== null ? String(body.password) : '';
      if (
        nextPassword !== '' &&
        (!nextPassword.trim() ||
          nextPassword.length < MIN_PASSWORD_LENGTH ||
          nextPassword.length > MAX_PASSWORD_LENGTH)
      ) {
        return sendJson(res, 400, {
          success: false,
          error: `Le mot de passe doit contenir entre ${MIN_PASSWORD_LENGTH} et ${MAX_PASSWORD_LENGTH} caractères.`,
        });
      }

      if (body.display_name !== undefined) {
        const cleanDisplay = sanitizeControlChars(body.display_name, 120);
        if (cleanDisplay.length < 2 || cleanDisplay.length > 120) {
          return sendJson(res, 400, {
            success: false,
            error: 'Le nom affiché doit contenir entre 2 et 120 caractères.',
          });
        }
      }

      const { data: existingRows, error: fetchErr } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', id)
        .limit(1);

      if (fetchErr) {
        return sendJson(res, 500, {
          success: false,
          error: formatSchemaError(fetchErr, 'Erreur lecture profil utilisateur.'),
        });
      }

      const existing = Array.isArray(existingRows) ? existingRows[0] : null;
      if (!existing) {
        return sendJson(res, 404, { success: false, error: 'Profil utilisateur introuvable.' });
      }

      if (existing.tenant_id !== callerTenantId) {
        await logSecurityEvent(adminClient, {
          tenant_id: callerTenantId,
          auth_user_id: authCheck.callerProfile.auth_user_id,
          severity: 'HIGH',
          event_type: 'CROSS_TENANT_USER_TAMPER',
          ip_address: getClientIp(req),
          route: '/api/admin/users',
          details: {
            target_profile_id: id,
            target_tenant_id: existing.tenant_id,
          },
        });
        return sendJson(res, 403, {
          success: false,
          error: 'Accès interdit : cet utilisateur appartient à une autre organisation.',
        });
      }

      const nextRole: 'admin' | 'operateur' =
        body.role !== undefined
          ? String(body.role).toLowerCase() === 'admin'
            ? 'admin'
            : 'operateur'
          : String(existing.role || '').toLowerCase() === 'admin'
            ? 'admin'
            : 'operateur';
      const nextActive = body.is_active !== undefined ? Boolean(body.is_active) : existing.is_active;

      if (existing.id === authCheck.callerProfile.id && (!nextActive || nextRole !== 'admin')) {
        return sendJson(res, 400, {
          success: false,
          error: 'Vous ne pouvez pas désactiver ou rétrograder votre propre compte administrateur.',
        });
      }

      const updates: Record<string, any> = {
        role: nextRole,
        is_active: nextActive,
        updated_at: new Date().toISOString(),
      };
      if (body.display_name !== undefined) {
        updates.display_name = sanitizeControlChars(body.display_name, 120);
      }
      if (body.phone !== undefined) {
        updates.phone = body.phone ? sanitizeControlChars(body.phone, 40) || null : null;
      }
      if (body.permissions !== undefined || nextRole === 'admin') {
        updates.permissions = normalizePermissionsMatrix(
          nextRole,
          body.permissions !== undefined ? body.permissions : existing.permissions
        );
      }

      const { data: updatedProfile, error: updErr } = await adminClient
        .from('profiles')
        .update(updates)
        .eq('id', id)
        .eq('tenant_id', callerTenantId)
        .select()
        .single();

      if (updErr) {
        return sendJson(res, 400, {
          success: false,
          error: formatSchemaError(updErr, 'Erreur mise à jour profil.'),
        });
      }

      await adminClient
        .from('tenant_memberships')
        .update({
          role: nextRole === 'admin' ? 'TENANT_ADMIN' : 'OPERATOR',
          is_active: nextActive,
          updated_at: new Date().toISOString(),
        })
        .eq('tenant_id', callerTenantId)
        .eq('profile_id', id);

      if (existing.auth_user_id) {
        const authUpdates: Record<string, any> = {
          ban_duration: nextActive ? 'none' : '876000h',
        };
        if (nextPassword.length >= MIN_PASSWORD_LENGTH) {
          authUpdates.password = nextPassword;
        }
        const { error: authUpdErr } = await adminClient.auth.admin.updateUserById(
          existing.auth_user_id,
          authUpdates
        );
        if (authUpdErr) {
          console.error('Supabase Auth updateUserById error:', authUpdErr.message);
          return sendJson(res, 400, {
            success: false,
            error: 'Profil mis à jour mais échec mise à jour authentification.',
          });
        }
      }

      try {
        await adminClient.from('audit_logs').insert([
          {
            id: `log-${randomUUID()}`,
            tenant_id: callerTenantId,
            user_id: authCheck.callerProfile.id,
            user_name: authCheck.callerProfile.display_name,
            action: 'MODIFICATION_UTILISATEUR',
            module: 'SETTINGS',
            record_id: id,
            details: `Mise à jour droits/profil pour ${existing.username} (${nextRole}, actif=${nextActive})`,
          },
        ]);
      } catch {
        // ignore audit write errors
      }

      return sendJson(res, 200, { success: true, user: updatedProfile });
    }

    return sendJson(res, 405, { success: false, error: `Méthode ${req.method} non autorisée.` });
  } catch (err: any) {
    console.error('Unhandled /api/admin/users error:', err);
    return sendJson(res, 500, {
      success: false,
      error: 'Erreur serveur interne.',
    });
  }
}
