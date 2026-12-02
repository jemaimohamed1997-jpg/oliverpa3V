import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Database,
  Layers,
  Lock,
  Printer,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';

interface ContactFormState {
  full_name: string;
  company_name: string;
  email: string;
  phone: string;
  product_interest: 'OLIVERPA_ERP' | 'MULTI_SITE_ENTERPRISE' | 'PARTENARIAT_INTEGRATEUR';
  message: string;
}

const INITIAL_FORM: ContactFormState = {
  full_name: '',
  company_name: '',
  email: '',
  phone: '',
  product_interest: 'OLIVERPA_ERP',
  message: '',
};

const CAPABILITIES = [
  {
    index: '01',
    title: 'Isolation Multi-Tenant & RLS PostgreSQL',
    summary:
      'Chaque huilerie dispose d’un périmètre cryptographique strict : tenant_id injecté au niveau base, Row Level Security active sur chaque table et stockage isolé par client.',
    metricLabel: 'Isolation',
    metricValue: '100% RLS',
    icon: Lock,
  },
  {
    index: '02',
    title: 'Chaîne Métier Complète de l’Huilerie',
    summary:
      'Pesage et réceptions d’olives, ordres de trituration, suivi des cuves en temps réel, ventes directes, valorisation des grignons, achats, trésorerie et paie du personnel.',
    metricLabel: 'Modules intégrés',
    metricValue: '11 Modules',
    icon: Layers,
  },
  {
    index: '03',
    title: 'Continuité Terrain & Mode Hors-Ligne FIFO',
    summary:
      'En zone rurale ou en pic de campagne oléicole, les opérations continuent localement avec file d’attente séquentielle FIFO et vérification d’identité du tenant à la resynchronisation.',
    metricLabel: 'Synchronisation',
    metricValue: 'FIFO Sécurisée',
    icon: WifiOff,
  },
  {
    index: '04',
    title: 'Impression Industrielle A4 / RP80 & Bilingue',
    summary:
      'Bons de réception, tickets thermiques 80mm, factures clients, fiches de paie et journaux comptables générés instantanément en français et en arabe.',
    metricLabel: 'Formats',
    metricValue: 'A4 + RP80',
    icon: Printer,
  },
];

const OLIVERPA_MODULES = [
  { code: 'MOD-01', name: 'Réceptions & Pesage', detail: 'Tarage brut/net, lots clients, tickets immédiats' },
  { code: 'MOD-02', name: 'Trituration & Production', detail: 'Rendement réel, frais de mouture, contrôle qualité' },
  { code: 'MOD-03', name: 'Gestion des Cuves', detail: 'Capacités, transferts, acidité, traçabilité par lot' },
  { code: 'MOD-04', name: 'Ventes & Facturation', detail: 'Bons de vente, règlements partiels, encaissements' },
  { code: 'MOD-05', name: 'Grignons & Sous-produits', detail: 'Suivi enlèvements, pesées camions et facturation' },
  { code: 'MOD-06', name: 'Achats & Fournisseurs', detail: 'Achats d’olives et d’huile, intégration cuve mill' },
  { code: 'MOD-07', name: 'Trésorerie & Finances', detail: 'Caisse, dépenses, soldes clients et marges nettes' },
  { code: 'MOD-08', name: 'Historique Client', detail: 'Relevé consolidé olives, huile stockée et créances' },
  { code: 'MOD-09', name: 'Personnel & Paie', detail: 'Pointage équipe campagne, avances et fiches de paie' },
  { code: 'MOD-10', name: 'Droits & Rôles Granulaires', detail: 'Matrice de permissions par module et par employé' },
  { code: 'MOD-11', name: 'API Balances & Automates', detail: 'Clés API dédiées hachées SHA-256 pour ponts-bascules' },
];

const PLANS = [
  {
    code: 'STARTER',
    name: 'Starter Moulin',
    price: '190',
    period: 'TND / mois',
    summary: 'Pour les huileries indépendantes structurant leur campagne oléicole.',
    specs: [
      'Jusqu’à 5 utilisateurs actifs',
      'Réceptions, Trituration, Cuves & Ventes',
      'Impression A4 & Thermique RP80',
      'Sauvegarde cloud quotidienne',
    ],
  },
  {
    code: 'PRO',
    name: 'Pro Industriel',
    price: '390',
    period: 'TND / mois',
    featured: true,
    summary: 'Le standard complet pour huileries à fort débit et équipes multi-postes.',
    specs: [
      'Jusqu’à 20 utilisateurs avec matrice RBAC',
      '11 modules complets dont Grignons, Paie & Finances',
      'File hors-ligne FIFO & interface bilingue FR/AR',
      'Accès API matériel (pont-bascule & automate)',
    ],
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise Multi-Sites',
    price: '790',
    period: 'TND / mois',
    summary: 'Pour groupes oléicoles, coopératives et exportateurs multi-unités.',
    specs: [
      'Utilisateurs & rôles illimités (jusqu’à 100+)',
      'Intégration API personnalisée & audit étendu',
      'Accompagnement déploiement campagne dédié',
      'SLA prioritaire Nexvision Engineering',
    ],
  },
];

export default function App() {
  const [form, setForm] = useState<ContactFormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (form.full_name.trim().length < 2) {
      setSubmitError('Veuillez saisir votre nom complet.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      setSubmitError('Veuillez saisir une adresse email valide.');
      return;
    }
    if (form.message.trim().length < 10) {
      setSubmitError('Merci de décrire brièvement votre huilerie ou votre besoin.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          source_domain: window.location.hostname || 'nexvision.tn',
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setSubmitError(payload.error || 'Une erreur est survenue lors de l’envoi.');
        return;
      }
      setSubmitSuccess(
        'Votre demande a bien été enregistrée. L’équipe Nexvision vous contactera sous 24 heures ouvrées.'
      );
      setForm(INITIAL_FORM);
    } catch {
      setSubmitError(
        'Connexion impossible au serveur de formulaire. Écrivez-nous directement à contact@nexvision.tn.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-[#0F172A]">
      {/* Strict 3-Zone Editorial Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E7E5E4] bg-[#FAFAF9]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <a href="#top" className="flex items-center gap-3 focus:outline-none">
            <img
              src="/assets/nexvision-logo.png"
              alt="Logo Nexvision"
              className="h-8 w-8 rounded object-contain border border-[#E7E5E4] bg-white p-0.5"
            />
            <span className="text-sm font-semibold tracking-[0.14em] uppercase text-[#0F172A]">
              Nexvision
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#475569]">
            <a href="#solutions" className="hover:text-[#0F172A] transition-colors">
              Solutions
            </a>
            <a href="#capacites" className="hover:text-[#0F172A] transition-colors">
              Capacités
            </a>
            <a href="#oliverpa" className="hover:text-[#0F172A] transition-colors">
              Oliverpa ERP
            </a>
            <a href="#contact" className="hover:text-[#0F172A] transition-colors">
              Contact
            </a>
          </nav>

          <a
            href="#contact"
            className="inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-sm font-medium text-white hover:bg-[#166534] transition-colors"
          >
            Demander une démo
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="border-b border-[#E7E5E4] bg-white">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24 lg:items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#B45309]">
                INGÉNIERIE SAAS &amp; ERP AGRO-INDUSTRIEL — TUNISIE
              </p>

              <h1 className="text-4xl font-semibold tracking-tight text-[#0F172A] sm:text-5xl leading-[1.08]">
                Des plateformes SaaS rigoureuses pour piloter l’industrie oléicole.
              </h1>

              <p className="text-base leading-relaxed text-[#475569] sm:text-lg">
                Nexvision développe des logiciels métiers multi-tenant isolés de bout en bout. Notre
                suite phare <strong className="font-semibold text-[#0F172A]">Oliverpa ERP</strong>{' '}
                unifie pesage, trituration, cuves, facturation, paie et traçabilité sur une
                infrastructure cloud sécurisée.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 rounded-md bg-[#14532D] px-5 py-3 text-sm font-semibold text-white hover:bg-[#166534] transition-colors"
                >
                  Planifier une démonstration
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="https://erp.nexvision.tn"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-5 py-3 text-sm font-semibold text-[#0F172A] hover:border-[#0F172A] transition-colors"
                >
                  Portail Oliverpa ERP
                  <ArrowUpRight className="h-4 w-4 text-[#475569]" />
                </a>
              </div>

              <div className="grid grid-cols-3 gap-6 border-t border-[#E7E5E4] pt-6">
                <div>
                  <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                    11
                  </div>
                  <div className="text-xs text-[#64748B]">Modules ERP intégrés</div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-semibold text-[#14532D] tabular-nums">
                    RLS
                  </div>
                  <div className="text-xs text-[#64748B]">Isolation stricte par huilerie</div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                    FR / AR
                  </div>
                  <div className="text-xs text-[#64748B]">Opérations &amp; impression</div>
                </div>
              </div>
            </div>

            {/* Clean Architectural Schematic Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] p-6">
                <div className="flex items-center justify-between border-b border-[#E7E5E4] pb-3">
                  <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#475569]">
                    ARCHITECTURE PLATEFORME NEXVISION
                  </span>
                  <span className="font-mono text-xs text-[#14532D]">MULTI-TENANT ISOLÉ</span>
                </div>

                <svg
                  viewBox="0 0 560 330"
                  className="mt-4 w-full h-auto"
                  role="img"
                  aria-label="Schéma d'architecture Nexvision Cloud, Super Admin et Oliverpa ERP"
                >
                  {/* Grid lines */}
                  <defs>
                    <pattern id="nxGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                      <path
                        d="M 24 0 L 0 0 0 24"
                        fill="none"
                        stroke="#E7E5E4"
                        strokeWidth="0.8"
                      />
                    </pattern>
                  </defs>
                  <rect width="560" height="330" fill="url(#nxGrid)" rx="6" />

                  {/* Top Node: Client Apps */}
                  <rect
                    x="28"
                    y="24"
                    width="156"
                    height="72"
                    rx="6"
                    fill="#FFFFFF"
                    stroke="#CBD5E1"
                    strokeWidth="1.2"
                  />
                  <text x="42" y="48" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    NEXVISION.TN
                  </text>
                  <text x="42" y="68" fill="#0F172A" fontSize="13" fontWeight="600">
                    Vitrine &amp; Leads
                  </text>
                  <text x="42" y="84" fill="#475569" fontSize="10.5">
                    Acquisition &amp; démos
                  </text>

                  <rect
                    x="202"
                    y="24"
                    width="156"
                    height="72"
                    rx="6"
                    fill="#FFFFFF"
                    stroke="#14532D"
                    strokeWidth="1.5"
                  />
                  <text x="216" y="48" fill="#14532D" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    ERP.NEXVISION.TN
                  </text>
                  <text x="216" y="68" fill="#0F172A" fontSize="13" fontWeight="600">
                    Oliverpa SaaS ERP
                  </text>
                  <text x="216" y="84" fill="#475569" fontSize="10.5">
                    Huileries &amp; employés
                  </text>

                  <rect
                    x="376"
                    y="24"
                    width="156"
                    height="72"
                    rx="6"
                    fill="#FFFFFF"
                    stroke="#B45309"
                    strokeWidth="1.2"
                  />
                  <text x="390" y="48" fill="#B45309" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    ADMIN.NEXVISION.TN
                  </text>
                  <text x="390" y="68" fill="#0F172A" fontSize="13" fontWeight="600">
                    Super Admin
                  </text>
                  <text x="390" y="84" fill="#475569" fontSize="10.5">
                    Tenants, licences &amp; audit
                  </text>

                  {/* Connectors */}
                  <line x1="106" y1="96" x2="106" y2="132" stroke="#94A3B8" strokeWidth="1.2" />
                  <line x1="280" y1="96" x2="280" y2="132" stroke="#14532D" strokeWidth="1.6" />
                  <line x1="454" y1="96" x2="454" y2="132" stroke="#B45309" strokeWidth="1.2" />

                  {/* Security Gateway Bar */}
                  <rect
                    x="28"
                    y="132"
                    width="504"
                    height="56"
                    rx="6"
                    fill="#0F172A"
                  />
                  <text
                    x="44"
                    y="156"
                    fill="#F8FAFC"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    AUTH JWT + QUOTAS + TENANT STATUS GATE + API SHA-256
                  </text>
                  <text x="44" y="174" fill="#CBD5E1" fontSize="10.5">
                    Vérification systématique de l’organisation, de l’abonnement et des permissions RBAC
                  </text>

                  <line x1="160" y1="188" x2="160" y2="218" stroke="#14532D" strokeWidth="1.4" />
                  <line x1="280" y1="188" x2="280" y2="218" stroke="#14532D" strokeWidth="1.4" />
                  <line x1="400" y1="188" x2="400" y2="218" stroke="#14532D" strokeWidth="1.4" />

                  {/* Tenant Pods */}
                  <rect
                    x="28"
                    y="218"
                    width="156"
                    height="84"
                    rx="6"
                    fill="#FFFFFF"
                    stroke="#E7E5E4"
                    strokeWidth="1.2"
                  />
                  <text x="42" y="242" fill="#14532D" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    TENANT #A
                  </text>
                  <text x="42" y="262" fill="#0F172A" fontSize="12.5" fontWeight="600">
                    Huilerie Nord
                  </text>
                  <text x="42" y="280" fill="#64748B" fontSize="10">
                    Cuves, bons &amp; stock isolés
                  </text>

                  <rect
                    x="202"
                    y="218"
                    width="156"
                    height="84"
                    rx="6"
                    fill="#FFFFFF"
                    stroke="#E7E5E4"
                    strokeWidth="1.2"
                  />
                  <text x="216" y="242" fill="#14532D" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    TENANT #B
                  </text>
                  <text x="216" y="262" fill="#0F172A" fontSize="12.5" fontWeight="600">
                    Moulin Sahel
                  </text>
                  <text x="216" y="280" fill="#64748B" fontSize="10">
                    Storage &amp; RLS indépendants
                  </text>

                  <rect
                    x="376"
                    y="218"
                    width="156"
                    height="84"
                    rx="6"
                    fill="#FFFFFF"
                    stroke="#E7E5E4"
                    strokeWidth="1.2"
                  />
                  <text x="390" y="242" fill="#14532D" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    TENANT #C
                  </text>
                  <text x="390" y="262" fill="#0F172A" fontSize="12.5" fontWeight="600">
                    Domaine Centre
                  </text>
                  <text x="390" y="280" fill="#64748B" fontSize="10">
                    Quotas &amp; API dédiés
                  </text>
                </svg>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-[#475569]">
                  <div className="flex items-center gap-2 rounded border border-[#E7E5E4] bg-white px-3 py-2">
                    <ShieldCheck className="h-4 w-4 text-[#14532D] shrink-0" />
                    <span>Aucune donnée partagée entre locataires</span>
                  </div>
                  <div className="flex items-center gap-2 rounded border border-[#E7E5E4] bg-white px-3 py-2">
                    <Database className="h-4 w-4 text-[#B45309] shrink-0" />
                    <span>Triggers DB &amp; séquence bons par tenant</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Solutions Overview */}
        <section id="solutions" className="border-b border-[#E7E5E4] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-3">
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#14532D]">
                ÉCOSYSTÈME NEXVISION
              </p>
              <h2 className="text-3xl font-semibold tracking-tight text-[#0F172A]">
                Trois applications spécialisées, zéro couplage fragile.
              </h2>
              <p className="text-sm sm:text-base text-[#475569]">
                Notre architecture sépare strictement l’exploitation quotidienne des huileries, la
                gouvernance commerciale Nexvision et l’acquisition client.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              <article className="flex flex-col justify-between rounded-lg border border-[#E7E5E4] bg-white p-6">
                <div className="space-y-3">
                  <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#14532D]">
                    ERP.NEXVISION.TN
                  </span>
                  <h3 className="text-xl font-semibold text-[#0F172A]">Oliverpa SaaS ERP</h3>
                  <p className="text-sm leading-relaxed text-[#475569]">
                    L’espace de travail quotidien des huileries : pesage, production, cuves, ventes,
                    grignons, caisse, paie et mode hors-ligne avec contrôle des permissions par poste.
                  </p>
                </div>
                <a
                  href="https://erp.nexvision.tn"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#14532D] hover:underline"
                >
                  Ouvrir l’ERP
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </article>

              <article className="flex flex-col justify-between rounded-lg border border-[#E7E5E4] bg-white p-6">
                <div className="space-y-3">
                  <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#B45309]">
                    ADMIN.NEXVISION.TN
                  </span>
                  <h3 className="text-xl font-semibold text-[#0F172A]">Nexvision Super Admin</h3>
                  <p className="text-sm leading-relaxed text-[#475569]">
                    Console d’administration réservée aux opérateurs Nexvision : création de nouveaux
                    tenants, gestion des plans et suspensions, clés API et journaux d’audit sécurité.
                  </p>
                </div>
                <a
                  href="https://admin.nexvision.tn"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F172A] hover:underline"
                >
                  Console administrateur
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </article>

              <article className="flex flex-col justify-between rounded-lg border border-[#E7E5E4] bg-white p-6">
                <div className="space-y-3">
                  <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#475569]">
                    INTÉGRATIONS MATÉRIELLES
                  </span>
                  <h3 className="text-xl font-semibold text-[#0F172A]">API Ponts-Bascules</h3>
                  <p className="text-sm leading-relaxed text-[#475569]">
                    Endpoints sécurisés par clés tenant hachées SHA-256 pour remonter automatiquement
                    les pesées et mouvements de cuves depuis vos automates industriels.
                  </p>
                </div>
                <a
                  href="#contact"
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F172A] hover:underline"
                >
                  Demander la documentation API
                  <ArrowRight className="h-4 w-4" />
                </a>
              </article>
            </div>
          </div>
        </section>

        {/* Numbered Capabilities + Impact Metrics */}
        <section id="capacites" className="border-b border-[#E7E5E4] bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-4 space-y-4">
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#B45309]">
                  CAPACITÉS TECHNIQUES
                </p>
                <h2 className="text-3xl font-semibold tracking-tight text-[#0F172A]">
                  Conçu pour la réalité du terrain en campagne.
                </h2>
                <p className="text-sm leading-relaxed text-[#475569]">
                  En période de récolte, l’arrêt d’un poste de pesage ou une erreur de cuve coûte
                  cher. Chaque brique d’Oliverpa garantit la cohérence mathématique des stocks et la
                  disponibilité continue.
                </p>

                <div className="border-t border-[#E7E5E4] pt-5 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#64748B]">Contrôle d’accès</span>
                    <span className="font-mono text-sm font-semibold text-[#0F172A]">
                      RBAC par module
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#64748B]">Numérotation des bons</span>
                    <span className="font-mono text-sm font-semibold text-[#0F172A]">
                      Atomique par tenant
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#64748B]">Export comptable</span>
                    <span className="font-mono text-sm font-semibold text-[#0F172A]">
                      Excel XLSX &amp; PDF
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8 grid gap-5 sm:grid-cols-2">
                {CAPABILITIES.map((cap) => {
                  const Icon = cap.icon;
                  return (
                    <div
                      key={cap.index}
                      className="rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] p-6 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm font-semibold text-[#14532D]">
                            {cap.index}.
                          </span>
                          <Icon className="h-4 w-4 text-[#475569]" />
                        </div>
                        <h3 className="text-lg font-semibold text-[#0F172A]">{cap.title}</h3>
                        <p className="text-sm leading-relaxed text-[#475569]">{cap.summary}</p>
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-[#E7E5E4] pt-3">
                        <span className="text-xs text-[#64748B]">{cap.metricLabel}</span>
                        <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                          {cap.metricValue}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Oliverpa ERP Flagship Modules & Pricing */}
        <section id="oliverpa" className="border-b border-[#E7E5E4] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-14">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="flex items-center gap-4">
                <img
                  src="/assets/oliverpa-mark.png"
                  alt="Oliverpa ERP"
                  className="h-14 w-14 rounded-lg border border-[#E7E5E4] bg-white p-1.5 object-contain"
                />
                <div>
                  <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#14532D]">
                    PRODUIT PHARE — OLIVERPA ERP
                  </p>
                  <h2 className="text-3xl font-semibold tracking-tight text-[#0F172A]">
                    11 modules spécialisés pour chaque atelier de votre huilerie.
                  </h2>
                </div>
              </div>
              <a
                href="https://erp.nexvision.tn"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-md border border-[#14532D] bg-white px-4 py-2.5 text-sm font-semibold text-[#14532D] hover:bg-[#14532D] hover:text-white transition-colors shrink-0"
              >
                Accéder à erp.nexvision.tn
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {OLIVERPA_MODULES.map((mod) => (
                <div
                  key={mod.code}
                  className="rounded-md border border-[#E7E5E4] bg-white px-4 py-3.5"
                >
                  <div className="font-mono text-[11px] text-[#B45309]">{mod.code}</div>
                  <div className="mt-1 text-sm font-semibold text-[#0F172A]">{mod.name}</div>
                  <div className="mt-0.5 text-xs text-[#64748B]">{mod.detail}</div>
                </div>
              ))}
            </div>

            {/* Pricing Grid */}
            <div className="space-y-6">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#64748B]">
                  TARIFICATION TRANSPARENTE SAAS
                </p>
                <h3 className="mt-1 text-2xl font-semibold text-[#0F172A]">
                  Des formules adaptées à la capacité de votre moulin.
                </h3>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                {PLANS.map((plan) => (
                  <div
                    key={plan.code}
                    className={`flex flex-col justify-between rounded-lg border bg-white p-6 ${
                      plan.featured
                        ? 'border-[#14532D] ring-1 ring-[#14532D]/20'
                        : 'border-[#E7E5E4]'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#475569]">
                          {plan.code}
                        </span>
                        {plan.featured && (
                          <span className="border border-[#14532D] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#14532D] rounded">
                            Recommandé
                          </span>
                        )}
                      </div>

                      <div>
                        <h4 className="text-lg font-semibold text-[#0F172A]">{plan.name}</h4>
                        <div className="mt-2 flex items-baseline gap-2">
                          <span className="font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
                            {plan.price}
                          </span>
                          <span className="text-xs text-[#64748B]">{plan.period}</span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                          {plan.summary}
                        </p>
                      </div>

                      <ul className="space-y-2 border-t border-[#E7E5E4] pt-4 text-sm text-[#334155]">
                        {plan.specs.map((spec) => (
                          <li key={spec} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#14532D] shrink-0" />
                            <span>{spec}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <a
                      href="#contact"
                      className={`mt-6 inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${
                        plan.featured
                          ? 'bg-[#14532D] text-white hover:bg-[#166534]'
                          : 'border border-[#CBD5E1] bg-[#FAFAF9] text-[#0F172A] hover:border-[#0F172A]'
                      }`}
                    >
                      Choisir {plan.name}
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Contact & Demo Form */}
        <section id="contact" className="bg-white py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#14532D]">
                MISE EN SERVICE &amp; DÉMONSTRATION
              </p>
              <h2 className="text-3xl font-semibold tracking-tight text-[#0F172A]">
                Déployez votre espace Oliverpa ERP avant la prochaine campagne.
              </h2>
              <p className="text-sm leading-relaxed text-[#475569]">
                Notre équipe provisionne votre environnement dédié, configure vos cuves et forme
                vos équipes de pesage, production et facturation.
              </p>

              <div className="space-y-3 border-t border-[#E7E5E4] pt-5 text-sm text-[#334155]">
                <div>
                  <span className="block font-mono text-xs uppercase text-[#64748B]">
                    Contact commercial
                  </span>
                  <a
                    href="mailto:contact@nexvision.tn"
                    className="font-medium text-[#0F172A] hover:underline"
                  >
                    contact@nexvision.tn
                  </a>
                </div>
                <div>
                  <span className="block font-mono text-xs uppercase text-[#64748B]">
                    Accès plateformes
                  </span>
                  <div className="mt-1 flex flex-wrap gap-4 font-mono text-xs">
                    <a
                      href="https://erp.nexvision.tn"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#14532D] hover:underline"
                    >
                      erp.nexvision.tn
                    </a>
                    <a
                      href="https://admin.nexvision.tn"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#B45309] hover:underline"
                    >
                      admin.nexvision.tn
                    </a>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form
                onSubmit={handleSubmit}
                className="rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] p-6 sm:p-8 space-y-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="full_name"
                      className="block text-xs font-medium text-[#334155] mb-1.5"
                    >
                      Nom complet *
                    </label>
                    <input
                      id="full_name"
                      type="text"
                      required
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      placeholder="Ex. Karim Ben Salah"
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="company_name"
                      className="block text-xs font-medium text-[#334155] mb-1.5"
                    >
                      Huilerie / Société
                    </label>
                    <input
                      id="company_name"
                      type="text"
                      value={form.company_name}
                      onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                      placeholder="Ex. Huilerie El Baraka"
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="email"
                      className="block text-xs font-medium text-[#334155] mb-1.5"
                    >
                      Email professionnel *
                    </label>
                    <input
                      id="email"
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="direction@votrehuilerie.tn"
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="phone"
                      className="block text-xs font-medium text-[#334155] mb-1.5"
                    >
                      Téléphone
                    </label>
                    <input
                      id="phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+216 20 000 000"
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="product_interest"
                    className="block text-xs font-medium text-[#334155] mb-1.5"
                  >
                    Objet de la demande
                  </label>
                  <select
                    id="product_interest"
                    value={form.product_interest}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        product_interest: e.target.value as ContactFormState['product_interest'],
                      })
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="OLIVERPA_ERP">Démonstration Oliverpa ERP (Huilerie)</option>
                    <option value="MULTI_SITE_ENTERPRISE">
                      Déploiement Enterprise Multi-Sites &amp; API
                    </option>
                    <option value="PARTENARIAT_INTEGRATEUR">
                      Partenariat Intégrateur / Matériel Pesage
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="message"
                    className="block text-xs font-medium text-[#334155] mb-1.5"
                  >
                    Votre besoin *
                  </label>
                  <textarea
                    id="message"
                    rows={4}
                    required
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="Nombre de postes, capacité des cuves, besoin pont-bascule ou calendrier de mise en service..."
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                {submitError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                    {submitError}
                  </div>
                )}

                {submitSuccess && (
                  <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
                    {submitSuccess}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-[#64748B]">
                    Réponse directe par l’équipe technique Nexvision.
                  </span>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-md bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-60 transition-colors"
                  >
                    {submitting ? 'Envoi en cours...' : 'Envoyer la demande'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Compact Editorial Footer */}
      <footer className="border-t border-[#E7E5E4] bg-[#FAFAF9]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/assets/nexvision-logo.png"
              alt="Nexvision"
              className="h-6 w-6 rounded border border-[#E7E5E4] bg-white p-0.5 object-contain"
            />
            <span className="font-medium text-[#0F172A]">Nexvision</span>
            <span>— Plateformes SaaS Multi-Tenant &amp; Oliverpa ERP</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a href="https://erp.nexvision.tn" target="_blank" rel="noreferrer" className="hover:text-[#0F172A]">
              erp.nexvision.tn
            </a>
            <a href="https://admin.nexvision.tn" target="_blank" rel="noreferrer" className="hover:text-[#0F172A]">
              admin.nexvision.tn
            </a>
            <a href="mailto:contact@nexvision.tn" className="hover:text-[#0F172A]">
              contact@nexvision.tn
            </a>
            <span>© {new Date().getFullYear()} Nexvision</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
