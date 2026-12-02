# Guide de Déploiement Multi-Tenant — Plateforme SaaS Nexvision & Oliverpa ERP

## 1. Garantie d'Indépendance Absolue (Système 1 Intouché)
Ce dépôt correspond à la **nouvelle plateforme SaaS multi-tenant Nexvision** (Système 2).  
Votre installation existante (**Huilerie Jemai / Oliverpa** sur `jemaimohamed1997-jpg/final1`, son projet Vercel existant, son projet Supabase existant, ses comptes Auth et ses données historiques) **reste 100 % indépendante et inchangée** :
- Ne connectez **jamais** les anciennes clés Supabase à ce dépôt.
- N'exécutez **aucune** des migrations `001`–`005` sur l'ancien projet Supabase.
- Créez un **nouveau dépôt GitHub**, un **nouveau projet Supabase** et **trois nouveaux projets Vercel**.

---

## 2. Architecture du Monorepo (3 Applications Vercel, 1 Nouveau Projet Supabase)

| Application | Dossier dans le dépôt | Domaine cible | Rôle |
|---|---|---|---|
| **Oliverpa SaaS ERP** | `/` (racine) | `erp.nexvision.tn` | ERP multi-tenant des huileries clientes (11 modules, hors-ligne FIFO, FR/AR, A4/RP80) |
| **Nexvision Super Admin** | `/apps/super-admin` | `admin.nexvision.tn` | Console réservée aux `platform_admins` Nexvision (onboarding, plans, quotas, clés API, audit) |
| **Nexvision Website** | `/apps/website` | `nexvision.tn` | Site vitrine corporate + capture de demandes de démo (`POST /api/contact` → `website_leads`) |

---

## 3. Initialisation du Nouveau Projet Supabase (Base Vierge)

1. Créez un **nouveau projet Supabase** dans votre organisation cloud.
2. Dans **SQL Editor**, exécutez les 5 scripts dans l'ordre exact :
   1. `supabase/migrations/001_saas_platform_core.sql`
   2. `supabase/migrations/002_erp_multi_tenant_schema.sql`
   3. `supabase/migrations/003_tenant_triggers_and_rpcs.sql`
   4. `supabase/migrations/004_multi_tenant_rls_and_storage.sql`
   5. `supabase/migrations/005_bootstrap_super_admin.sql` *(adaptez l'email/nom du premier Super Admin avant exécution après avoir créé son utilisateur dans Supabase Auth)*
3. Vérifiez l'isolation RLS en exécutant `supabase/scripts/verify_rls_isolation.sql` dans le SQL Editor ou via le script de test en direct :
   ```bash
   SUPABASE_URL="https://NOUVEAU_PROJET.supabase.co" \
   SUPABASE_ANON_KEY="sb_publishable_..." \
   SUPABASE_SECRET_KEY="sb_secret_..." \
   npx tsx scripts/verify-live-supabase.ts
   ```
4. Dans **Supabase Storage**, vérifiez la présence du bucket `company-assets` créé par la migration `004` (les logos d'huilerie sont stockés dans `logos/<tenant_id>/...`).

---

## 4. Configuration des 3 Projets Vercel

Importez ce nouveau dépôt GitHub **3 fois** sur votre nouveau compte/espace Vercel :

### Projet A — Oliverpa SaaS ERP (`erp.nexvision.tn`)
- **Root Directory :** `.` *(racine)*
- **Build Command :** `npm run build`
- **Output Directory :** `dist`
- **Variables d'environnement Vercel :**
  - `VITE_SUPABASE_URL` = `https://NOUVEAU_PROJET.supabase.co`
  - `VITE_SUPABASE_ANON_KEY` = `sb_publishable_...`
  - `SUPABASE_URL` = `https://NOUVEAU_PROJET.supabase.co`
  - `SUPABASE_SECRET_KEY` = `sb_secret_...` *(serveur uniquement, ne jamais préfixer par `VITE_`)*
  - `APP_URL` = `https://erp.nexvision.tn`

### Projet B — Nexvision Super Admin (`admin.nexvision.tn`)
- **Root Directory :** `apps/super-admin`
- **Build Command :** `npm run build`
- **Output Directory :** `dist`
- **Variables d'environnement Vercel :**
  - `VITE_SUPABASE_URL` = `https://NOUVEAU_PROJET.supabase.co`
  - `VITE_SUPABASE_ANON_KEY` = `sb_publishable_...`
  - `SUPABASE_URL` = `https://NOUVEAU_PROJET.supabase.co`
  - `SUPABASE_SECRET_KEY` = `sb_secret_...` *(serveur uniquement)*
  - `APP_URL` = `https://admin.nexvision.tn`

### Projet C — Nexvision Website (`nexvision.tn`)
- **Root Directory :** `apps/website`
- **Build Command :** `npm run build`
- **Output Directory :** `dist`
- **Variables d'environnement Vercel :**
  - `SUPABASE_URL` = `https://NOUVEAU_PROJET.supabase.co`
  - `SUPABASE_SECRET_KEY` = `sb_secret_...` *(serveur uniquement pour `/api/contact`)*
  - `APP_URL` = `https://nexvision.tn`

---

## 5. Premier Démarrage Opérationnel
1. Connectez-vous sur `https://admin.nexvision.tn` avec le compte `platform_admins` créé à l'étape 3.
2. Cliquez sur **Nouveau Client (Onboarding)** pour provisionner votre première huilerie cliente (création atomique `tenants` + `tenant_settings` + `tenant_subscriptions` + `init_tenant_erp_defaults` + administrateur Auth/profil).
3. Remettez les identifiants à l'huilerie cliente pour qu'elle se connecte sur `https://erp.nexvision.tn`.
4. (Optionnel) Générez une clé API dédiée (`nxs_...`) depuis le panneau Super Admin pour connecter un pont-bascule ou automate via `POST https://erp.nexvision.tn/api/movement`.

---

## 6. Prévisualisation Locale & Vérifications Automatisées

### Prévisualisation unifiée sur un seul port (`3000`, idéal dans Google AI Studio Preview)
```bash
npm run dev
```
- **Oliverpa SaaS ERP :** `http://localhost:3000/`
- **Nexvision Super Admin :** `http://localhost:3000/super-admin/` (ou `/admin`)
- **Nexvision Website :** `http://localhost:3000/website/`

### Lancement et build indépendants de chaque application
```bash
# 1. Oliverpa SaaS ERP (racine) — port 3000
npm run dev:erp
npm run build

# 2. Nexvision Super Admin (/apps/super-admin) — port 3001
npm run dev:admin
npm --prefix apps/super-admin run build

# 3. Nexvision Website (/apps/website) — port 3002
npm run dev:website
npm --prefix apps/website run build

# Tout vérifier et compiler d'un coup
npm run lint:all && npm run build:all
```

### Suites de tests automatisés
```bash
npm run test:erp        # 16/16 scénarios métier & invariants cuverie Oliverpa
npm run test:security   # Isolation multi-tenant, RBAC, quota, SHA-256 API, hors-ligne FIFO & scan statique
```
