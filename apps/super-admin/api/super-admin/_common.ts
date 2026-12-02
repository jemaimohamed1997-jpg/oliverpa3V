import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';

const MAX_BODY_BYTES = 256 * 1024;
const RATE_BUCKETS = new Map<string, number[]>();

export const ADMIN_FULL_PERMISSIONS = {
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

export function sendJson(res: any, statusCode: number, payload: Record<string, any>) {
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

export function sanitizeText(raw: unknown, maxLen: number): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isValidUuid(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    raw.trim()
  );
}

export function getClientIp(req: any): string {
  const xff = req?.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  const realIp = req?.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  return String(req?.socket?.remoteAddress || req?.ip || 'unknown').slice(0, 64);
}

export function checkRateLimit(req: any, bucket: string, maxReq = 60, windowMs = 60_000) {
  const now = Date.now();
  const key = `${bucket}:${getClientIp(req)}`;
  const recent = (RATE_BUCKETS.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= maxReq) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil(((recent[0] || now) + windowMs - now) / 1000)),
    };
  }
  recent.push(now);
  RATE_BUCKETS.set(key, recent);
  return { allowed: true, retryAfterSec: 0 };
}

export function verifyAllowedOrigin(req: any): boolean {
  const rawOrigin = String(req?.headers?.origin || '').trim();
  if (!rawOrigin) return true;
  if (rawOrigin === 'null') return false;
  try {
    const parsedOrigin = new URL(rawOrigin);
    if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') return false;
    const allowedHosts = new Set<string>();
    const fwdHost = String(req?.headers?.['x-forwarded-host'] || '').trim().toLowerCase();
    const directHost = String(req?.headers?.host || '').trim().toLowerCase();
    if (fwdHost) allowedHosts.add(fwdHost.split(',')[0].trim());
    if (directHost) allowedHosts.add(directHost.split(',')[0].trim());
    for (const candidate of [
      process.env.APP_URL,
      process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
      process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : '',
    ]) {
      if (!candidate) continue;
      try {
        allowedHosts.add(new URL(candidate.startsWith('http') ? candidate : `https://${candidate}`).host.toLowerCase());
      } catch {
        // ignore invalid optional URL
      }
    }
    return allowedHosts.has(parsedOrigin.host.toLowerCase());
  } catch {
    return false;
  }
}

export async function readJsonBody(req: any): Promise<Record<string, any>> {
  const rawBody = req?.body;
  if (rawBody !== undefined && rawBody !== null) {
    if (typeof rawBody === 'string') {
      if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) throw new Error('PAYLOAD_TOO_LARGE');
      return rawBody.trim() ? JSON.parse(rawBody) : {};
    }
    if (typeof rawBody === 'object') return rawBody;
    return {};
  }
  if (req && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks: Uint8Array[] = [];
    let totalLen = 0;
    for await (const chunk of req) {
      const buf = typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk;
      totalLen += buf.byteLength;
      if (totalLen > MAX_BODY_BYTES) throw new Error('PAYLOAD_TOO_LARGE');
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

export function getAdminSupabaseClient(): { client: any | null; error?: string } {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/, '');
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ''
  ).trim();

  if (!url || !secretKey) {
    return {
      client: null,
      error: 'Variables serveur SUPABASE_URL / SUPABASE_SECRET_KEY non configurées.',
    };
  }

  return {
    client: createClient(url, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  };
}

export async function verifyPlatformAdmin(
  req: any,
  adminClient: any
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  admin?: {
    id: string;
    auth_user_id: string;
    email: string;
    display_name: string;
    role: 'SUPER_ADMIN' | 'SUPPORT_ADMIN';
  };
}> {
  const authHeader = String(req?.headers?.authorization || req?.headers?.Authorization || '').trim();
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Jeton authentification plateforme manquant.' };
  }

  const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
  if (userErr || !userData?.user) {
    return { ok: false, status: 401, error: 'Session administrateur invalide ou expirée.' };
  }

  const { data: adminRow, error: admErr } = await adminClient
    .from('platform_admins')
    .select('id, auth_user_id, email, display_name, role, is_active')
    .eq('auth_user_id', userData.user.id)
    .limit(1)
    .maybeSingle();

  if (admErr) {
    return { ok: false, status: 500, error: 'Erreur vérification platform_admins.' };
  }

  if (!adminRow || !adminRow.is_active) {
    return {
      ok: false,
      status: 403,
      error: 'Accès refusé : compte non autorisé en tant que Super Admin Nexvision.',
    };
  }

  return {
    ok: true,
    status: 200,
    admin: adminRow,
  };
}

export async function writePlatformAuditLog(
  adminClient: any,
  params: {
    admin: { id: string; email: string };
    action: string;
    targetTenantId?: string | null;
    reason?: string | null;
    ipAddress?: string | null;
    metadata?: Record<string, any>;
  }
): Promise<void> {
  try {
    await adminClient.from('platform_audit_logs').insert([
      {
        admin_id: params.admin.id,
        admin_email: params.admin.email,
        action: sanitizeText(params.action, 80),
        target_tenant_id: params.targetTenantId || null,
        reason: params.reason ? sanitizeText(params.reason, 400) : null,
        ip_address: params.ipAddress ? sanitizeText(params.ipAddress, 64) : null,
        metadata: params.metadata || {},
      },
    ]);
  } catch (err) {
    console.error('platform_audit_logs insert error:', err);
  }
}

export function sha256Hex(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}
