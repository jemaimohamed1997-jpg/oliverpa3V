import React, { useState } from 'react';
import { X, Loader2, Building2 } from 'lucide-react';
import { BillingCycle, PlanCode } from '../types';
import { createTenant } from '../lib/api';

interface OnboardingModalProps {
  onClose: () => void;
  onCreated: (message: string) => void;
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [arabicName, setArabicName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('+216 ');
  const [address, setAddress] = useState('');
  const [ownerDisplayName, setOwnerDisplayName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [planCode, setPlanCode] = useState<PlanCode>('STARTER');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [monthlyPriceTnd, setMonthlyPriceTnd] = useState(190);
  const [maxUsers, setMaxUsers] = useState(10);
  const [maxTanks, setMaxTanks] = useState(25);
  const [defaultLanguage, setDefaultLanguage] = useState<'fr' | 'ar'>('fr');
  const [enableApiKeys, setEnableApiKeys] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handlePlanChange = (nextPlan: PlanCode) => {
    setPlanCode(nextPlan);
    if (nextPlan === 'TRIAL') {
      setMonthlyPriceTnd(0);
      setMaxUsers(5);
      setMaxTanks(15);
    } else if (nextPlan === 'STARTER') {
      setMonthlyPriceTnd(190);
      setMaxUsers(10);
      setMaxTanks(25);
    } else if (nextPlan === 'PRO') {
      setMonthlyPriceTnd(340);
      setMaxUsers(25);
      setMaxTanks(60);
      setEnableApiKeys(true);
    } else if (nextPlan === 'ENTERPRISE') {
      setMonthlyPriceTnd(590);
      setMaxUsers(100);
      setMaxTanks(200);
      setEnableApiKeys(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (ownerPassword.length < 8) {
      setError('Le mot de passe initial doit contenir au moins 8 caractères.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await createTenant({
        name: name.trim(),
        arabic_name: arabicName.trim() || undefined,
        slug: slug.trim() || slugify(name),
        contact_email: contactEmail.trim().toLowerCase(),
        contact_phone: contactPhone.trim() || '+216 98 000 000',
        address: address.trim() || 'Tunisie',
        owner_display_name: ownerDisplayName.trim() || `Admin ${name.trim()}`,
        owner_email: (ownerEmail || contactEmail).trim().toLowerCase(),
        owner_password: ownerPassword,
        plan_code: planCode,
        billing_cycle: billingCycle,
        monthly_price_tnd: Number(monthlyPriceTnd),
        max_users: Number(maxUsers),
        max_tanks: Number(maxTanks),
        default_language: defaultLanguage,
        enable_api_keys: enableApiKeys,
      });
      onCreated(`Huilerie ${res.tenant.name} créée et compte ${res.owner.email} activé.`);
    } catch (err: any) {
      setError(err?.message || 'Échec création huilerie.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-emerald-700" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Provisionner une Nouvelle Huilerie</h2>
              <p className="text-xs text-slate-500">
                Création atomique du tenant, des séquences ERP, des quotas et du compte administrateur.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 text-xs max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nom de l'huilerie *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (!slugEdited) setSlug(slugify(val));
                }}
                placeholder="Ex: Huilerie El Baraka Sfax"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nom arabe (optionnel)</label>
              <input
                type="text"
                dir="rtl"
                value={arabicName}
                onChange={(e) => setArabicName(e.target.value)}
                placeholder="معصرة البركة"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Identifiant Slug *</label>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(slugify(e.target.value));
                }}
                placeholder="huilerie-el-baraka"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Téléphone</label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email Contact *</label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => {
                  setContactEmail(e.target.value);
                  if (!ownerEmail) setOwnerEmail(e.target.value);
                }}
                placeholder="contact@huilerie.tn"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Adresse / Gouvernorat</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Route de Gabès Km 12, Sfax"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
              Compte Administrateur Principal (ERP)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nom affiché *</label>
                <input
                  type="text"
                  required
                  value={ownerDisplayName}
                  onChange={(e) => setOwnerDisplayName(e.target.value)}
                  placeholder="Karim Ben Ali"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email de connexion *</label>
                <input
                  type="email"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="admin@huilerie.tn"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mot de passe initial *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Min. 8 caractères"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
              Plan SaaS, Facturation & Quotas
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Plan</label>
                <select
                  value={planCode}
                  onChange={(e) => handlePlanChange(e.target.value as PlanCode)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold text-slate-900"
                >
                  <option value="TRIAL">TRIAL (14j)</option>
                  <option value="STARTER">STARTER</option>
                  <option value="PRO">PRO</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cycle</label>
                <select
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="MONTHLY">Mensuel</option>
                  <option value="ANNUAL">Annuel</option>
                  <option value="CUSTOM">Sur mesure</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tarif (TND/mois)</label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={monthlyPriceTnd}
                  onChange={(e) => setMonthlyPriceTnd(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Langue défaut</label>
                <select
                  value={defaultLanguage}
                  onChange={(e) => setDefaultLanguage(e.target.value as 'fr' | 'ar')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="fr">Français</option>
                  <option value="ar">Arabe</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Quota Utilisateurs</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={maxUsers}
                  onChange={(e) => setMaxUsers(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Quota Cuves</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={maxTanks}
                  onChange={(e) => setMaxTanks(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums text-slate-900"
                />
              </div>

              <div className="col-span-2 flex items-end pb-2">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableApiKeys}
                    onChange={(e) => setEnableApiKeys(e.target.checked)}
                    className="rounded accent-emerald-700"
                  />
                  <span>Activer clés API pont-bascule / IoT</span>
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg font-semibold flex items-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Créer et Activer l'Huilerie</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
