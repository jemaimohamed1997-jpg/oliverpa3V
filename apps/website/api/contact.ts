import { createClient } from '@supabase/supabase-js';

const MAX_BODY_BYTES = 64 * 1024;
const RATE_BUCKETS = new Map<string, number[]>();
const VALID_INTERESTS = new Set([
  'OLIVERPA_ERP',
  'MULTI_SITE_ENTERPRISE',
  'PARTENARIAT_INTEGRATEUR',
]);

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

function sanitizeText(raw: unknown, maxLen: number): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function getClientIp(req: any): string {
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

function checkRateLimit(req: any, maxReq = 12, windowMs = 60_000) {
  const now = Date.now();
  const key = `website-contact:${getClientIp(req)}`;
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

function verifyAllowedOrigin(req: any): boolean {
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
        allowedHosts.add(
          new URL(candidate.startsWith('http') ? candidate : `https://${candidate}`).host.toLowerCase()
        );
      } catch {
        // ignore invalid env URL
      }
    }
    return allowedHosts.has(parsedOrigin.host.toLowerCase());
  } catch {
    return false;
  }
}

async function readJsonBody(req: any): Promise<Record<string, any>> {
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

function getSupabaseServerClient() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/, '');
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ''
  ).trim();
  if (!url || !secretKey) return null;
  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export default async function handler(req: any, res: any, injectedClient?: any) {
  if (!verifyAllowedOrigin(req)) {
    return sendJson(res, 403, { error: 'Origine non autorisée.' });
  }
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Méthode non autorisée.' });
  }

  const rl = checkRateLimit(req);
  if (!rl.allowed) {
    return sendJson(res, 429, {
      error: `Trop de demandes. Veuillez réessayer dans ${rl.retryAfterSec}s.`,
    });
  }

  let body: Record<string, any>;
  try {
    body = await readJsonBody(req);
  } catch (err: any) {
    if (err?.message === 'PAYLOAD_TOO_LARGE') {
      return sendJson(res, 413, { error: 'Requête trop volumineuse.' });
    }
    return sendJson(res, 400, { error: 'Corps JSON invalide.' });
  }

  const fullName = sanitizeText(body.full_name, 120);
  const companyName = sanitizeText(body.company_name, 140) || null;
  const email = sanitizeText(body.email, 160).toLowerCase();
  const phone = sanitizeText(body.phone, 40) || null;
  const rawInterest = sanitizeText(body.product_interest || 'OLIVERPA_ERP', 60).toUpperCase();
  const productInterest = VALID_INTERESTS.has(rawInterest) ? rawInterest : 'OLIVERPA_ERP';
  const message = sanitizeText(body.message, 2000);
  const sourceDomain =
    sanitizeText(body.source_domain || req?.headers?.host || 'nexvision.tn', 120) || 'nexvision.tn';

  if (fullName.length < 2) {
    return sendJson(res, 400, { error: 'Veuillez renseigner votre nom complet.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return sendJson(res, 400, { error: 'Adresse email professionnelle invalide.' });
  }
  if (message.length < 10) {
    return sendJson(res, 400, {
      error: 'Veuillez préciser votre besoin (au moins 10 caractères).',
    });
  }

  const client = injectedClient || getSupabaseServerClient();
  if (!client) {
    return sendJson(res, 503, {
      error: 'Service de réception temporairement indisponible. Contactez contact@nexvision.tn.',
    });
  }

  try {
    const { data, error } = await client
      .from('website_leads')
      .insert([
        {
          full_name: fullName,
          company_name: companyName,
          email,
          phone,
          product_interest: productInterest,
          message,
          source_domain: sourceDomain,
          status: 'NEW',
        },
      ])
      .select('id, status, created_at')
      .single();

    if (error) {
      return sendJson(res, 500, {
        error: "Impossible d'enregistrer votre demande pour le moment.",
      });
    }

    return sendJson(res, 201, {
      ok: true,
      id: data?.id || null,
      status: data?.status || 'NEW',
    });
  } catch {
    return sendJson(res, 500, { error: 'Erreur interne lors de l’envoi de la demande.' });
  }
}
