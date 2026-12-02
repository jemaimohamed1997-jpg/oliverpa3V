import React, { useEffect, useState } from 'react';
import {
  X,
  KeyRound,
  ShieldAlert,
  Loader2,
  Copy,
  Check,
  Ban,
  Play,
  Archive,
  Save,
  Eye,
} from 'lucide-react';
import {
  createTenantApiKey,
  fetchTenantDetail,
  requestAuditedSupportAccess,
  revokeTenantApiKey,
  updateSubscription,
  updateTenant,
} from '../lib/api';
import {
  BillingCycle,
  PlanCode,
  SubscriptionStatus,
  TenantDetailResponse,
} from '../types';
import { StatusBadge } from './StatusBadge';

interface TenantDetailPanelProps {
  tenantId: string;
  onClose: () => void;
  onMutated: (msg: string) => void;
}

export const TenantDetailPanel: React.FC<TenantDetailPanelProps> = ({
  tenantId,
  onClose,
  onMutated,
}) => {
  const [detail, setDetail] = useState<TenantDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Editable subscription + quotas
  const [planCode, setPlanCode] = useState<PlanCode>('STARTER');
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>('ACTIVE');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [monthlyPriceTnd, setMonthlyPriceTnd] = useState(0);
  const [maxUsers, setMaxUsers] = useState(10);
  const [maxTanks, setMaxTanks] = useState(25);
  const [enableApiKeys, setEnableApiKeys] = useState(false);

  // API keys
  const [newKeyName, setNewKeyName] = useState('');
  const [revealedSecretKey, setRevealedSecretKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Audited support access
  const [supportReason, setSupportReason] = useState('');
  const [supportSnapshot, setSupportSnapshot] = useState<any | null>(null);

  const loadDetail = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchTenantDetail(tenantId);
      setDetail(res);
      if (res.subscription) {
        setPlanCode(res.subscription.plan_code);
        setSubStatus(res.subscription.status);
        setBillingCycle(res.subscription.billing_cycle);
        setMonthlyPriceTnd(Number(res.subscription.monthly_price_tnd || 0));
      }
      if (res.settings) {
        setMaxUsers(res.settings.max_users);
        setMaxTanks(res.settings.max_tanks);
        setEnableApiKeys(Boolean(res.settings.enable_api_keys));
      }
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger les détails.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
  }, [tenantId]);

  const handleStatusChange = async (nextStatus: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED') => {
    setSaving(true);
    setError('');
    try {
      await updateTenant({
        tenant_id: tenantId,
        status: nextStatus,
        reason: `Changement statut vers ${nextStatus} depuis Console Super Admin`,
      });
      await loadDetail();
      onMutated(`Statut mis à jour : ${nextStatus}.`);
    } catch (err: any) {
      setError(err?.message || 'Erreur mise à jour statut.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQuotasAndSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await Promise.all([
        updateTenant({
          tenant_id: tenantId,
          max_users: maxUsers,
          max_tanks: maxTanks,
          enable_api_keys: enableApiKeys,
          reason: 'Mise à jour quotas organisation',
        }),
        updateSubscription({
          tenant_id: tenantId,
          plan_code: planCode,
          status: subStatus,
          billing_cycle: billingCycle,
          monthly_price_tnd: monthlyPriceTnd,
          reason: 'Mise à jour plan / facturation',
        }),
      ]);
      await loadDetail();
      onMutated('Quotas et abonnement enregistrés.');
    } catch (err: any) {
      setError(err?.message || 'Erreur enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setSaving(true);
    setError('');
    try {
      const res = await createTenantApiKey(tenantId, newKeyName.trim());
      setRevealedSecretKey(res.rawSecretKey);
      setNewKeyName('');
      await loadDetail();
    } catch (err: any) {
      setError(err?.message || 'Erreur génération clé API.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeApiKey = async (keyId: string) => {
    setSaving(true);
    setError('');
    try {
      await revokeTenantApiKey(keyId, 'Révocation manuelle Super Admin');
      await loadDetail();
    } catch (err: any) {
      setError(err?.message || 'Erreur révocation clé API.');
    } finally {
      setSaving(false);
    }
  };

  const handleSupportAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (supportReason.trim().length < 8) {
      setError('Le motif d’accès support doit contenir au moins 8 caractères.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await requestAuditedSupportAccess(tenantId, supportReason.trim());
      setSupportSnapshot(res.snapshot);
      setSupportReason('');
    } catch (err: any) {
      setError(err?.message || 'Erreur accès support audité.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end">
      <div className="bg-white w-full max-w-3xl h-full border-l border-slate-200 flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-slate-900">
                {detail?.tenant?.name || 'Chargement...'}
              </h2>
              {detail?.tenant && <StatusBadge value={detail.tenant.status} />}
            </div>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              {detail?.tenant?.slug} · {tenantId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {error}
            </div>
          )}

          {loading || !detail ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Chargement du dossier huilerie...</span>
            </div>
          ) : (
            <>
              {/* Usage Telemetry */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <span className="text-[11px] text-slate-500 block">Utilisateurs</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {detail.users.length} / {detail.settings?.max_users ?? '—'}
                  </span>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <span className="text-[11px] text-slate-500 block">Cuves actives</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {detail.stats.tanksCount} / {detail.settings?.max_tanks ?? '—'}
                  </span>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <span className="text-[11px] text-slate-500 block">Clients / Producteurs</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {detail.stats.partiesCount}
                  </span>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <span className="text-[11px] text-slate-500 block">Réceptions & Opérations</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {detail.stats.receptionsCount + detail.stats.operationsCount}
                  </span>
                </div>
              </div>

              {/* Lifecycle Controls */}
              <div className="p-4 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900">Contrôle d'Accès Tenant</h3>
                  <p className="text-slate-500">
                    La suspension bloque immédiatement toute connexion ERP en conservant les données intactes.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {detail.tenant.status !== 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleStatusChange('ACTIVE')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Activer</span>
                    </button>
                  )}
                  {detail.tenant.status !== 'SUSPENDED' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleStatusChange('SUSPENDED')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Suspendre</span>
                    </button>
                  )}
                  {detail.tenant.status !== 'ARCHIVED' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleStatusChange('ARCHIVED')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archiver</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Subscription & Quotas Form */}
              <form
                onSubmit={handleSaveQuotasAndSubscription}
                className="p-4 rounded-lg border border-slate-200 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">Abonnement & Quotas</h3>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Enregistrer</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Plan</label>
                    <select
                      value={planCode}
                      onChange={(e) => setPlanCode(e.target.value as PlanCode)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="TRIAL">TRIAL</option>
                      <option value="STARTER">STARTER</option>
                      <option value="PRO">PRO</option>
                      <option value="ENTERPRISE">ENTERPRISE</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Statut facturation</label>
                    <select
                      value={subStatus}
                      onChange={(e) => setSubStatus(e.target.value as SubscriptionStatus)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="TRIALING">TRIALING</option>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="PAST_DUE">PAST_DUE</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                      <option value="CANCELLED">CANCELLED</option>
                      <option value="EXPIRED">EXPIRED</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Cycle</label>
                    <select
                      value={billingCycle}
                      onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="MONTHLY">MONTHLY</option>
                      <option value="ANNUAL">ANNUAL</option>
                      <option value="CUSTOM">CUSTOM</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Prix mensuel (TND)</label>
                    <input
                      type="number"
                      min={0}
                      value={monthlyPriceTnd}
                      onChange={(e) => setMonthlyPriceTnd(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Max Utilisateurs</label>
                    <input
                      type="number"
                      min={1}
                      value={maxUsers}
                      onChange={(e) => setMaxUsers(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Max Cuves</label>
                    <input
                      type="number"
                      min={1}
                      value={maxTanks}
                      onChange={(e) => setMaxTanks(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableApiKeys}
                    onChange={(e) => setEnableApiKeys(e.target.checked)}
                    className="rounded accent-emerald-700"
                  />
                  <span>Autoriser l'utilisation des clés API automates (/api/movement)</span>
                </label>
              </form>

              {/* API Keys */}
              <div className="p-4 rounded-lg border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-slate-700" />
                    <h3 className="font-bold text-slate-900">Clés API Tenant (Pont-bascule / ERP)</h3>
                  </div>
                </div>

                {revealedSecretKey && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 space-y-2">
                    <p className="font-bold text-amber-900">
                      Clé secrète générée (affichée une seule fois — copiez-la maintenant) :
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 p-2 bg-white border border-amber-200 rounded font-mono text-[11px] break-all">
                        {revealedSecretKey}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(revealedSecretKey);
                          setCopiedKey(true);
                          setTimeout(() => setCopiedKey(false), 2500);
                        }}
                        className="px-3 py-2 rounded bg-amber-700 text-white font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey ? 'Copiée' : 'Copier'}</span>
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleCreateApiKey} className="flex gap-2">
                  <input
                    type="text"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="Nom clé (ex: Pont Bascule Principal)"
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={saving || !newKeyName.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
                  >
                    Émettre une clé
                  </button>
                </form>

                {detail.apiKeys.length > 0 && (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {detail.apiKeys.map((k) => (
                      <div key={k.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">{k.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {k.key_prefix}... · {k.is_active ? 'ACTIVE' : 'RÉVOQUÉE'}
                          </div>
                        </div>
                        {k.is_active && (
                          <button
                            type="button"
                            onClick={() => void handleRevokeApiKey(k.id)}
                            className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer"
                          >
                            Révoquer
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Audited Support Access */}
              <div className="p-4 rounded-lg border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-indigo-700" />
                  <h3 className="font-bold text-slate-900">Accès Support Audité (Lecture Seule)</h3>
                </div>
                <p className="text-slate-500">
                  Toute consultation diagnostique exige un motif documenté (min. 8 caractères) consigné dans{' '}
                  <code>platform_audit_logs</code>.
                </p>
                <form onSubmit={handleSupportAccess} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={supportReason}
                    onChange={(e) => setSupportReason(e.target.value)}
                    placeholder="Motif obligatoire (ex: Ticket #412 vérification séquence bons)"
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Inspecter (Audité)</span>
                  </button>
                </form>

                {supportSnapshot && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <div className="font-semibold text-slate-800">
                      Instantané audité par {supportSnapshot.auditedBy} — Motif : {supportSnapshot.reason}
                    </div>
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-200 bg-white border border-slate-200 rounded">
                      {(supportSnapshot.recentAuditLogs || []).length === 0 ? (
                        <div className="p-3 text-slate-400">Aucun événement ERP récent.</div>
                      ) : (
                        supportSnapshot.recentAuditLogs.map((log: any) => (
                          <div key={log.id} className="px-3 py-1.5 flex justify-between gap-2">
                            <span>
                              <strong className="font-mono">{log.action}</strong> — {log.details}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 shrink-0">
                              {log.user_name}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Tenant Users Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">
                  Comptes Utilisateurs de l'Huilerie ({detail.users.length})
                </div>
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Nom</th>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Rôle</th>
                      <th className="px-3 py-2">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {detail.users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2 font-semibold text-slate-900">{u.display_name}</td>
                        <td className="px-3 py-2 font-mono text-slate-600">{u.email || '—'}</td>
                        <td className="px-3 py-2 font-mono uppercase">{u.role}</td>
                        <td className="px-3 py-2">
                          <StatusBadge value={u.is_active ? 'ACTIVE' : 'SUSPENDED'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
