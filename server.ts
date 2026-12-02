import 'dotenv/config';
import http from 'http';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import adminUsersHandler from './api/admin/users.ts';
import movementHandler from './api/movement.ts';
import healthHandler from './api/health.ts';
import saOverviewHandler from './apps/super-admin/api/super-admin/overview.ts';
import saTenantsHandler from './apps/super-admin/api/super-admin/tenants.ts';
import saTenantDetailHandler from './apps/super-admin/api/super-admin/tenant-detail.ts';
import saSubscriptionsHandler from './apps/super-admin/api/super-admin/subscriptions.ts';
import saSupportAccessHandler from './apps/super-admin/api/super-admin/support-access.ts';
import saApiKeysHandler from './apps/super-admin/api/super-admin/api-keys.ts';
import saLogsHandler from './apps/super-admin/api/super-admin/logs.ts';
import websiteContactHandler from './apps/website/api/contact.ts';
import { checkRateLimit, verifyAllowedOrigin } from './api/_security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getHealthSupabaseClient() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/, '');
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (!url || !key) return null;
  return { url, client: createClient(url, key, { auth: { persistSession: false } }) };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  const PORT = Number(process.env.PORT) || (isProd ? 8080 : Number(process.env.DEV_PORT) || 3000);

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-ancestors 'self' https://aistudio.google.com https://*.google.com; object-src 'none'; base-uri 'self'; form-action 'self'"
      );
    }
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
      const rl = checkRateLimit(req, 'global_api', 120, 60_000);
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSec));
        return res.status(429).json({
          success: false,
          error: `Trop de requêtes API. Veuillez réessayer dans ${rl.retryAfterSec}s.`,
        });
      }
      if (req.method !== 'OPTIONS') {
        const originCheck = verifyAllowedOrigin(req);
        if (!originCheck.ok) {
          return res.status(403).json({
            success: false,
            error: 'Origine de requête non autorisée.',
          });
        }
      }
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'oliverpa-saas-erp',
      apps: ['erp (/)', 'super-admin (/super-admin/)', 'website (/website/)'],
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/health', (req, res) => healthHandler(req, res));

  app.get('/api/supabase/status', async (_req, res) => {
    const supa = getHealthSupabaseClient();
    if (!supa) {
      return res.status(200).json({
        success: false,
        configured: false,
        canRead: false,
        timestamp: new Date().toISOString(),
      });
    }
    try {
      const { error } = await supa.client.from('tanks').select('id').limit(1);
      if (error) {
        console.error('Supabase status check error:', error.message);
      }
      return res.status(200).json({
        success: !error,
        configured: true,
        canRead: !error,
        timestamp: new Date().toISOString(),
      });
    } catch (e: any) {
      console.error('Supabase status network error:', e?.message || e);
      return res.status(200).json({
        success: false,
        configured: true,
        canRead: false,
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Oliverpa ERP APIs
  app.all('/api/admin/users', (req, res) => adminUsersHandler(req, res));
  app.post(['/api/movement', '/api/mouvement', '/api/mouvements', '/api/movements'], (req, res) =>
    movementHandler(req, res)
  );

  // Nexvision Super Admin APIs (mounted for unified preview alongside Vercel standalone deployment)
  app.all('/api/super-admin/overview', (req, res) => saOverviewHandler(req, res));
  app.all('/api/super-admin/tenants', (req, res) => saTenantsHandler(req, res));
  app.all('/api/super-admin/tenant-detail', (req, res) => saTenantDetailHandler(req, res));
  app.all('/api/super-admin/subscriptions', (req, res) => saSubscriptionsHandler(req, res));
  app.all('/api/super-admin/support-access', (req, res) => saSupportAccessHandler(req, res));
  app.all('/api/super-admin/api-keys', (req, res) => saApiKeysHandler(req, res));
  app.all('/api/super-admin/logs', (req, res) => saLogsHandler(req, res));

  // Nexvision Website Contact Lead API
  app.all('/api/contact', (req, res) => websiteContactHandler(req, res));

  if (!isProd) {
    const superAdminDir = path.join(__dirname, 'apps/super-admin');
    const websiteDir = path.join(__dirname, 'apps/website');

    const viteSuperAdmin = await createViteServer({
      configFile: path.join(superAdminDir, 'vite.config.ts'),
      root: superAdminDir,
      base: '/super-admin/',
      envDir: __dirname,
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });

    const viteWebsite = await createViteServer({
      configFile: path.join(websiteDir, 'vite.config.ts'),
      root: websiteDir,
      base: '/website/',
      envDir: __dirname,
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });

    const viteErp = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });

    // Subpath mounts first so Super Admin (/super-admin/) and Website (/website/) resolve before root ERP (/)
    app.use((req, res, next) => {
      if (req.path === '/super-admin' || req.path === '/admin' || req.path === '/admin/') {
        return res.redirect(302, '/super-admin/');
      }
      if (req.path === '/website') {
        return res.redirect(302, '/website/');
      }
      if (req.url.startsWith('/super-admin/')) {
        return viteSuperAdmin.middlewares(req, res, next);
      }
      if (req.url.startsWith('/website/')) {
        return viteWebsite.middlewares(req, res, next);
      }
      return next();
    });

    app.use(viteErp.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          setHeaders(res, filePath) {
            if (
              filePath.endsWith(`${path.sep}sw.js`) ||
              filePath.endsWith(`${path.sep}manifest.webmanifest`)
            ) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            }
          },
        })
      );
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          return res.status(404).json({ success: false, error: 'Endpoint API non trouvé' });
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Serveur Nexvision / Oliverpa démarré sur http://0.0.0.0:${PORT} (ERP: /, Super Admin: /super-admin/, Website: /website/)`
    );
  });
}

startServer().catch((err) => {
  console.error('Erreur démarrage serveur:', err);
  process.exit(1);
});
