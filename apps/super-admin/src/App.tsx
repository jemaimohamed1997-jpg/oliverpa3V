import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  ShieldCheck,
  Inbox,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Loader2,
  Lock,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  fetchOverview,
  fetchPlatformLogs,
  fetchTenants,
  updateLeadStatus,
  updateSubscription,
} from './lib/api';
import {
  LeadStatus,
  OverviewResponse,
  PlanCode,
  PlatformAuditLog,
  SecurityEvent,
  SubscriptionStatus,
  TenantItem,
  WebsiteLead,
} from './types';
import { StatusBadge } from './components/StatusBadge';
import { OnboardingModal } from './components/OnboardingModal';
import { TenantDetailPanel } from './components/TenantDetailPanel';

type NavTab = 'OVERVIEW' | 'TENANTS' | 'SUBSCRIPTIONS' | 'SECURITY' | 'LEADS';

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState<NavTab>('OVERVIEW');
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformAuditLog[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);
  const [leads, setLeads] = useState<WebsiteLead[]>([]);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);

  const notifySuccess = (msg: string) => {
    setSuccessBanner(msg);
    setTimeout(() => setSuccessBanner((prev) => (prev === msg ? '' : prev)), 5000);
  };

  const loadConsoleData = useCallback(async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const [ov, tn, lg] = await Promise.all([
        fetchOverview(),
        fetchTenants(),
        fetchPlatformLogs(),
      ]);
      setOverview(ov);
      setTenants(tn.tenants);
      setAuditLogs(lg.auditLogs);
      setSecurityEvents(lg.securityEvents);
      setLeads(lg.leads);
    } catch (err: any) {
      const msg = err?.message || 'Accès plateforme refusé.';
      setErrorBanner(msg);
      if (msg.includes('Super Admin') || msg.includes('Session')) {
        setOverview(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthChecking(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      const active = Boolean(data.session);
      setHasSession(active);
      setAuthChecking(false);
      if (active) {
        void loadConsoleData();
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const active = Boolean(session);
      setHasSession(active);
      if (active) {
        void loadConsoleData();
      } else {
        setOverview(null);
        setTenants([]);
      }
    });

    return () => subscription.unsubscribe();
  }, [loadConsoleData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setLoginError('');
    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw new Error(error.message);
      await fetchOverview();
      setHasSession(true);
    } catch (err: any) {
      await supabase.auth.signOut().catch(() => {});
      setHasSession(false);
      setLoginError(
        err?.message || 'Authentification refusée. Compte Super Admin Nexvision requis.'
      );
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut();
    setHasSession(false);
    setOverview(null);
  };

  const filteredTenants = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.contact_email.toLowerCase().includes(q)
      );
    });
  }, [tenants, searchTerm, statusFilter]);

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Vérification session Nexvision Super Admin...</span>
      </div>
    );
  }

  if (!isSupabaseConfigured || !hasSession || (!overview && errorBanner)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <img
                src="/assets/nexvision-logo.png"
                alt="Nexvision"
                className="h-8 w-auto object-contain"
              />
              <div>
                <h1 className="text-sm font-extrabold text-slate-900 tracking-tight">
                  NEXVISION ADMIN
                </h1>
                <p className="text-[11px] font-mono text-slate-500">admin.nexvision.tn</p>
              </div>
            </div>
            <Lock className="w-4 h-4 text-slate-400" />
          </div>

          {!isSupabaseConfigured && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Connexion Supabase SaaS en attente</span>
              </div>
              <p className="leading-relaxed">
                Configurez <code>VITE_SUPABASE_URL</code> et <code>VITE_SUPABASE_ANON_KEY</code>{' '}
                (plus les variables serveur) sur votre nouveau projet Supabase pour activer
                l’authentification.
              </p>
            </div>
          )}

          {(loginError || errorBanner) && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {loginError || errorBanner}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email Super Admin</label>
              <input
                type="email"
                required
                disabled={!isSupabaseConfigured}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@nexvision.tn"
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-slate-900 disabled:bg-slate-100 focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mot de passe</label>
              <input
                type="password"
                required
                disabled={!isSupabaseConfigured}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg font-mono text-slate-900 disabled:bg-slate-100 focus:outline-none focus:border-emerald-700"
              />
            </div>
            <button
              type="submit"
              disabled={!isSupabaseConfigured || loginLoading}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {loginLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Accéder à la Console Plateforme</span>
            </button>
          </form>

          <p className="text-[11px] text-slate-500 border-t border-slate-200 pt-3">
            Accès strictement réservé aux comptes inscrits dans <code>public.platform_admins</code>.
          </p>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'OVERVIEW', label: 'Vue Plateforme', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'TENANTS', label: 'Huileries Clients', icon: <Building2 className="w-4 h-4" /> },
    { id: 'SUBSCRIPTIONS', label: 'Abonnements', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'SECURITY', label: 'Sécurité & Audits', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'LEADS', label: 'Prospects Web', icon: <Inbox className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex text-slate-900">
      {/* Left Rail (240px) */}
      <aside className="w-60 bg-white border-r border-slate-200 flex flex-col shrink-0">
        <div className="h-14 px-4 border-b border-slate-200 flex items-center gap-2.5">
          <img
            src="/assets/nexvision-logo.png"
            alt="Nexvision"
            className="h-7 w-auto object-contain"
          />
          <div className="leading-tight">
            <div className="text-xs font-extrabold tracking-tight text-slate-900">NEXVISION</div>
            <div className="text-[10px] font-mono text-slate-500">SUPER ADMIN</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 text-xs">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3 py-2 rounded-lg flex items-center gap-2.5 font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 text-xs space-y-2">
          <div className="px-2">
            <div className="font-bold text-slate-900 truncate">
              {overview?.admin?.display_name || 'Super Admin'}
            </div>
            <div className="font-mono text-[11px] text-slate-500 truncate">
              {overview?.admin?.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header (56px) */}
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4">
          <div className="text-sm font-bold text-slate-900">
            {navItems.find((n) => n.id === activeTab)?.label}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadConsoleData()}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={() => setShowOnboarding(true)}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nouvelle Huilerie</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 space-y-6 max-w-7xl w-full mx-auto">
          {successBanner && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successBanner}</span>
            </div>
          )}
          {errorBanner && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
          )}

          {/* OVERVIEW */}
          {activeTab === 'OVERVIEW' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Huileries Actives / Essai</div>
                  <div className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                    {overview.kpis.activeTenants + overview.kpis.trialTenants}
                    <span className="text-xs font-normal text-slate-500 ml-2">
                      / {overview.kpis.totalTenants} total
                    </span>
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">MRR Récurrent</div>
                  <div className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                    {overview.kpis.mrrTnd.toFixed(3)} TND
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Utilisateurs ERP Actifs</div>
                  <div className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                    {overview.kpis.activeUsersCount}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Alertes Sécurité / Prospects</div>
                  <div className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                    {overview.kpis.highSecurityCount}
                    <span className="text-xs font-normal text-slate-500 ml-2">
                      · {overview.kpis.newLeadsCount} leads
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 font-bold text-xs text-slate-900">
                    Journal Plateforme Récent
                  </div>
                  <div className="divide-y divide-slate-200 text-xs">
                    {overview.recentAudits.length === 0 ? (
                      <div className="p-6 text-center text-slate-400">Aucune action consignée.</div>
                    ) : (
                      overview.recentAudits.map((a) => (
                        <div key={a.id} className="px-4 py-3 flex items-start justify-between gap-3">
                          <div>
                            <div className="font-mono font-semibold text-slate-900">{a.action}</div>
                            <div className="text-slate-600 mt-0.5">{a.reason || '—'}</div>
                          </div>
                          <div className="text-right shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                            <div>{a.admin_email}</div>
                            <div>{new Date(a.created_at).toLocaleString('fr-TN')}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 font-bold text-xs text-slate-900">
                    Événements de Sécurité
                  </div>
                  <div className="divide-y divide-slate-200 text-xs">
                    {overview.recentSecurityEvents.length === 0 ? (
                      <div className="p-6 text-center text-slate-400">
                        Aucune anomalie de sécurité détectée.
                      </div>
                    ) : (
                      overview.recentSecurityEvents.map((ev) => (
                        <div key={ev.id} className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <StatusBadge value={ev.severity} />
                            <span className="font-mono font-semibold text-slate-900">
                              {ev.event_type}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {new Date(ev.created_at).toLocaleString('fr-TN')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TENANTS */}
          {activeTab === 'TENANTS' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Rechercher huilerie, slug ou email..."
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-semibold text-slate-700"
                >
                  <option value="ALL">Tous les statuts</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="TRIAL">TRIAL</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Organisation</th>
                      <th className="px-4 py-3 font-semibold">Plan</th>
                      <th className="px-4 py-3 font-semibold">Statut</th>
                      <th className="px-4 py-3 font-semibold">Utilisateurs</th>
                      <th className="px-4 py-3 font-semibold">Tarif Mensuel</th>
                      <th className="px-4 py-3 font-semibold text-right">Dossier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredTenants.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          Aucune huilerie enregistrée pour ce filtre.
                        </td>
                      </tr>
                    ) : (
                      filteredTenants.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{t.name}</div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {t.slug} · {t.contact_email}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                            {t.subscription?.plan_code || 'STARTER'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge value={t.status} />
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                            {t.usersCount} / {t.settings?.max_users ?? 10}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums font-semibold text-slate-900">
                            {Number(t.subscription?.monthly_price_tnd || 0).toFixed(3)} TND
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedTenantId(t.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 font-semibold text-slate-800 cursor-pointer"
                            >
                              <span>Gérer</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUBSCRIPTIONS */}
          {activeTab === 'SUBSCRIPTIONS' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Huilerie</th>
                      <th className="px-4 py-3 font-semibold">Plan</th>
                      <th className="px-4 py-3 font-semibold">Statut Facturation</th>
                      <th className="px-4 py-3 font-semibold">Cycle</th>
                      <th className="px-4 py-3 font-semibold">Prix (TND/mois)</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions Rapides</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {tenants.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-bold text-slate-900">{t.name}</td>
                        <td className="px-4 py-3">
                          <select
                            value={t.subscription?.plan_code || 'STARTER'}
                            onChange={(e) =>
                              void updateSubscription({
                                tenant_id: t.id,
                                plan_code: e.target.value as PlanCode,
                              }).then(() => {
                                notifySuccess(`Plan mis à jour pour ${t.name}.`);
                                void loadConsoleData();
                              })
                            }
                            className="px-2 py-1 border border-slate-300 rounded bg-white font-mono"
                          >
                            <option value="TRIAL">TRIAL</option>
                            <option value="STARTER">STARTER</option>
                            <option value="PRO">PRO</option>
                            <option value="ENTERPRISE">ENTERPRISE</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={t.subscription?.status || 'ACTIVE'} />
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600">
                          {t.subscription?.billing_cycle || 'MONTHLY'}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums font-semibold">
                          {Number(t.subscription?.monthly_price_tnd || 0).toFixed(3)} TND
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() =>
                              void updateSubscription({
                                tenant_id: t.id,
                                status:
                                  t.subscription?.status === 'ACTIVE'
                                    ? ('SUSPENDED' as SubscriptionStatus)
                                    : ('ACTIVE' as SubscriptionStatus),
                              }).then(() => {
                                notifySuccess(`Facturation mise à jour pour ${t.name}.`);
                                void loadConsoleData();
                              })
                            }
                            className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 font-semibold cursor-pointer"
                          >
                            {t.subscription?.status === 'ACTIVE' ? 'Suspendre' : 'Activer'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECURITY & AUDITS */}
          {activeTab === 'SECURITY' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 font-bold text-xs text-slate-900">
                  Journal d'Audit Plateforme Immuable ({auditLogs.length})
                </div>
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Administrateur</th>
                        <th className="px-4 py-2.5">Action</th>
                        <th className="px-4 py-2.5">Motif / Détails</th>
                        <th className="px-4 py-2.5">IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {auditLogs.map((l) => (
                        <tr key={l.id}>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                            {new Date(l.created_at).toLocaleString('fr-TN')}
                          </td>
                          <td className="px-4 py-2.5 font-semibold">{l.admin_email}</td>
                          <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{l.action}</td>
                          <td className="px-4 py-2.5 text-slate-700">{l.reason || '—'}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-500">{l.ip_address || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 font-bold text-xs text-slate-900">
                  Événements de Sécurité ({securityEvents.length})
                </div>
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Sévérité</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Route</th>
                        <th className="px-4 py-2.5">IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {securityEvents.map((s) => (
                        <tr key={s.id}>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                            {new Date(s.created_at).toLocaleString('fr-TN')}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge value={s.severity} />
                          </td>
                          <td className="px-4 py-2.5 font-mono font-semibold">{s.event_type}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-600">{s.route || '—'}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-500">{s.ip_address || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* WEBSITE LEADS */}
          {activeTab === 'LEADS' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 font-bold text-xs text-slate-900">
                Demandes de Démo & Contacts depuis nexvision.tn ({leads.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Contact & Huilerie</th>
                      <th className="px-4 py-3">Produit</th>
                      <th className="px-4 py-3">Message</th>
                      <th className="px-4 py-3">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {leads.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          Aucune demande reçue pour le moment.
                        </td>
                      </tr>
                    ) : (
                      leads.map((lead) => (
                        <tr key={lead.id}>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                            {new Date(lead.created_at).toLocaleDateString('fr-TN')}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{lead.full_name}</div>
                            <div className="text-slate-600">{lead.company_name || '—'}</div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {lead.email} {lead.phone ? `· ${lead.phone}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold">{lead.product_interest}</td>
                          <td className="px-4 py-3 max-w-md text-slate-700">{lead.message}</td>
                          <td className="px-4 py-3">
                            <select
                              value={lead.status}
                              onChange={(e) =>
                                void updateLeadStatus(lead.id, e.target.value as LeadStatus).then(() => {
                                  notifySuccess('Statut prospect mis à jour.');
                                  void loadConsoleData();
                                })
                              }
                              className="px-2 py-1 border border-slate-300 rounded bg-white font-mono text-[11px]"
                            >
                              <option value="NEW">NEW</option>
                              <option value="CONTACTED">CONTACTED</option>
                              <option value="QUALIFIED">QUALIFIED</option>
                              <option value="ARCHIVED">ARCHIVED</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {showOnboarding && (
        <OnboardingModal
          onClose={() => setShowOnboarding(false)}
          onCreated={(msg) => {
            setShowOnboarding(false);
            notifySuccess(msg);
            void loadConsoleData();
          }}
        />
      )}

      {selectedTenantId && (
        <TenantDetailPanel
          tenantId={selectedTenantId}
          onClose={() => setSelectedTenantId(null)}
          onMutated={(msg) => {
            notifySuccess(msg);
            void loadConsoleData();
          }}
        />
      )}
    </div>
  );
}
