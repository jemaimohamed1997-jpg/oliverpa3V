import React, { useState, useRef, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Save,
  Shield,
  CheckCircle2,
  Upload,
  Image as ImageIcon,
  Users,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Building2,
} from 'lucide-react';
import { AppSettings, UserProfile, TenantContextData } from '../../types/stock';
import { AuditLog } from '../../types/production';
import { Language } from '../../lib/i18n';
import {
  OIL_KG_TO_LITRES_FACTOR,
  DEFAULT_LOGO_URL,
  isSupabaseConfigured,
  saveLiveAppSettings,
  uploadCompanyLogo,
} from '../../lib/supabase';
import { canPerformAction } from '../../lib/permissions';
import { sanitizeSafeUrl } from '../../lib/sanitize';
import { UsersPermissionsManager } from './UsersPermissionsManager';

interface SettingsViewProps {
  settings: AppSettings;
  currentProfile: UserProfile;
  tenantContext?: TenantContextData | null;
  isOnline?: boolean;
  auditLogs: AuditLog[];
  lang: Language;
  onSaveSettings: (updated: AppSettings) => void;
  onSyncSupabase?: () => void;
}

type SettingsTab = 'COMPANY' | 'USERS';

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  currentProfile,
  tenantContext,
  auditLogs,
  lang,
  onSaveSettings,
}) => {
  const activeTenantId = tenantContext?.tenant?.id || currentProfile.tenant_id || undefined;
  const canEditSettings = canPerformAction(currentProfile, 'SETTINGS', 'edit');
  const canAdminSettings = canPerformAction(currentProfile, 'SETTINGS', 'admin');

  const [activeTab, setActiveTab] = useState<SettingsTab>('COMPANY');

  const [companyName, setCompanyName] = useState(settings.company_name);
  const [arabicSubtitle, setArabicSubtitle] = useState(settings.arabic_subtitle);
  const [phone, setPhone] = useState(settings.phone);
  const [address, setAddress] = useState(settings.address);
  const [email, setEmail] = useState(
    settings.email || String(settings.settings_json?.email || '')
  );
  const [website, setWebsite] = useState(
    settings.website || String(settings.settings_json?.website || '')
  );
  const [threshold, setThreshold] = useState(settings.threshold || 85);
  const [defaultFeeRate, setDefaultFeeRate] = useState(
    settings.default_milling_fee_per_kg || 0.2
  );
  const [logoUrl, setLogoUrl] = useState<string | null>(settings.logo_url || DEFAULT_LOGO_URL);

  useEffect(() => {
    setCompanyName(settings.company_name);
    setArabicSubtitle(settings.arabic_subtitle);
    setPhone(settings.phone);
    setAddress(settings.address);
    setEmail(settings.email || String(settings.settings_json?.email || ''));
    setWebsite(settings.website || String(settings.settings_json?.website || ''));
    setThreshold(settings.threshold || 85);
    setDefaultFeeRate(settings.default_milling_fee_per_kg || 0.2);
    setLogoUrl(settings.logo_url || DEFAULT_LOGO_URL);
  }, [settings]);

  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploadingLogo(true);
    try {
      const publicUrl = await uploadCompanyLogo(file, activeTenantId);
      setLogoUrl(publicUrl);
      onSaveSettings({ ...settings, logo_url: publicUrl });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (lang === 'ar' ? 'تعذر تحميل الشعار.' : "Erreur lors de l'upload du logo.")
      );
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleResetDefaultLogo = async () => {
    if (!canEditSettings) return;
    setErrorMsg('');
    setLogoUrl(DEFAULT_LOGO_URL);
    if (!isSupabaseConfigured && import.meta.env.DEV) {
      onSaveSettings({ ...settings, logo_url: DEFAULT_LOGO_URL });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
      return;
    }
    setUploadingLogo(true);
    try {
      const saved = await saveLiveAppSettings({ logo_url: DEFAULT_LOGO_URL }, activeTenantId);
      onSaveSettings(saved);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (lang === 'ar'
            ? 'تعذر استعادة الشعار الافتراضي.'
            : 'Erreur lors de la réinitialisation du logo.')
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings) return;
    setErrorMsg('');
    const nextPayload: Partial<AppSettings> = {
      company_name: companyName.trim() || 'OLIVERPA',
      arabic_subtitle: arabicSubtitle.trim(),
      phone: phone.trim(),
      address: address.trim(),
      email: email.trim(),
      website: website.trim(),
      threshold: Number(threshold),
      default_milling_fee_per_kg: Number(defaultFeeRate),
      logo_url: logoUrl || DEFAULT_LOGO_URL,
      settings_json: {
        ...(settings.settings_json || {}),
        email: email.trim(),
        website: website.trim(),
        threshold: Number(threshold),
        alertSeuilRemplissage: Number(threshold),
        default_milling_fee_per_kg: Number(defaultFeeRate),
      },
    };
    if (!isSupabaseConfigured && import.meta.env.DEV) {
      onSaveSettings({ ...settings, ...nextPayload });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
      return;
    }
    setSaving(true);
    try {
      const saved = await saveLiveAppSettings(nextPayload, activeTenantId);
      onSaveSettings(saved);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (lang === 'ar'
            ? 'تعذر حفظ الإعدادات.'
            : 'Erreur lors de la sauvegarde des paramètres.')
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Navigation Onglets Paramètres */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none sm:flex-wrap border-b border-violet-300/12 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('COMPANY')}
          className={`shrink-0 px-4 py-2 min-h-[40px] rounded-full text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'COMPANY'
              ? 'erp-pill-cta text-white'
              : 'bg-white/[0.06] border border-violet-300/15 text-violet-200/80 hover:text-white hover:bg-white/[0.12]'
          }`}
        >
          <SettingsIcon className="w-4 h-4" />
          <span>{lang === 'ar' ? 'المعصرة والشعار' : 'Entreprise, Logo & Audit'}</span>
        </button>

        {canAdminSettings && (
          <button
            type="button"
            onClick={() => setActiveTab('USERS')}
            className={`shrink-0 px-4 py-2 min-h-[40px] rounded-full text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'USERS'
                ? 'erp-pill-cta text-white'
                : 'bg-white/[0.06] border border-violet-300/15 text-violet-200/80 hover:text-white hover:bg-white/[0.12]'
            }`}
          >
            <Users className="w-4 h-4 text-amber-300" />
            <span>{lang === 'ar' ? 'المستخدمون والصلاحيات' : 'Utilisateurs & Permissions'}</span>
          </button>
        )}
      </div>

      {activeTab === 'COMPANY' && (
        <div className="space-y-6">
          {tenantContext?.tenant && (
            <div className="erp-glass-card p-5 rounded-2xl border border-violet-300/18 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5 text-violet-200" />
                </div>
                <div>
                  <div className="text-xs text-violet-300/75 font-semibold">
                    {lang === 'ar' ? 'اشتراك المنظمة على منصة أوليفيربا' : 'Licence & Abonnement SaaS Oliverpa'}
                  </div>
                  <div className="text-sm font-black text-white">
                    {tenantContext.tenant.name}{' '}
                    <span className="font-mono text-xs text-violet-300/80">
                      ({tenantContext.tenant.slug})
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-violet-300/65">
                    {lang === 'ar' ? 'الخطة' : 'Plan'}
                  </span>
                  <span className="font-mono font-bold text-amber-300">
                    {tenantContext.subscription?.plan_code || 'STARTER'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-violet-300/65">
                    {lang === 'ar' ? 'الحالة' : 'Statut'}
                  </span>
                  <span className="font-mono font-bold text-emerald-300">
                    {tenantContext.subscription?.status || tenantContext.tenant.status}
                  </span>
                </div>
                {tenantContext.tenant_settings && (
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-violet-300/65">
                      {lang === 'ar' ? 'الحد الأقصى' : 'Quotas'}
                    </span>
                    <span className="font-mono font-bold text-violet-100">
                      {tenantContext.tenant_settings.max_users} {lang === 'ar' ? 'مستخدمين' : 'users'} ·{' '}
                      {tenantContext.tenant_settings.max_tanks} {lang === 'ar' ? 'خزانات' : 'cuves'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-500/15 border border-rose-400/30 text-rose-200 rounded-xl text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Logo Officiel de l'Huilerie */}
          <div className="erp-glass-card p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-violet-300/12 pb-3">
              <div className="flex items-center gap-2.5">
                <ImageIcon className="w-5 h-5 text-amber-300" />
                <div>
                  <h3 className="font-bold text-sm text-white">
                    {lang === 'ar' ? 'الشعار الرسمي للمعصرة' : "Logo Officiel de l'Entreprise"}
                  </h3>
                  <p className="text-xs text-violet-200/70">
                    {lang === 'ar'
                      ? 'يظهر في الشريط العلوي وعلى جميع الوصولات والمطبوعات (A4 والتذاكر).'
                      : 'Affiché dans la barre supérieure et sur tous les bons imprimables (A4 & Cuverie).'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-violet-300/30 bg-white/95 flex items-center justify-center overflow-hidden shrink-0">
                {sanitizeSafeUrl(logoUrl) ? (
                  <img src={sanitizeSafeUrl(logoUrl) as string} alt="Logo Huilerie" className="w-full h-full object-contain p-1.5" />
                ) : (
                  <ImageIcon className="w-8 h-8 text-violet-400" />
                )}
              </div>

              <div className="space-y-2 text-xs">
                <p className="text-violet-200/80">
                  {lang === 'ar' ? (
                    <>
                      الصيغ المقبولة: <strong className="text-white">PNG, JPG, WEBP</strong> (الحد الأقصى 3 ميغابايت) محفوظة بأمان على السحابة.
                    </>
                  ) : (
                    <>
                      Formats acceptés : <strong className="text-white">PNG, JPG, WEBP</strong> (max 3 Mo). Stockage cloud sécurisé.
                    </>
                  )}
                </p>
                {canEditSettings && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      className="hidden"
                      id="company-logo-upload"
                    />
                    <label
                      htmlFor="company-logo-upload"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500/90 hover:bg-amber-400 text-slate-950 font-bold rounded-full cursor-pointer shadow-md transition"
                    >
                      {uploadingLogo ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>
                        {uploadingLogo
                          ? lang === 'ar'
                            ? 'جاري الرفع...'
                            : 'Téléversement...'
                          : lang === 'ar'
                            ? 'اختيار ورفع الشعار'
                            : 'Choisir & Téléverser un Logo'}
                      </span>
                    </label>

                    {logoUrl !== DEFAULT_LOGO_URL && (
                      <button
                        type="button"
                        onClick={handleResetDefaultLogo}
                        disabled={uploadingLogo}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/[0.06] hover:bg-white/[0.12] border border-violet-300/18 text-violet-200 hover:text-white font-bold rounded-full cursor-pointer transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'ar' ? 'الشعار الافتراضي' : 'Logo par défaut'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Formulaire Paramètres Entreprise */}
          <div className="erp-glass-card p-6 rounded-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-violet-300/12 pb-3">
              <div className="flex items-center gap-2.5">
                <SettingsIcon className="w-5 h-5 text-violet-300" />
                <h3 className="font-bold text-sm text-white">
                  {lang === 'ar'
                    ? 'هوية المؤسسة وضوابط التشغيل'
                    : "Identité de l'Établissement & Règles Métier"}
                </h3>
              </div>
              {savedSuccess && (
                <span className="text-xs font-bold text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  {lang === 'ar' ? 'تم الحفظ بنجاح!' : 'Enregistré avec succès !'}
                </span>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-violet-200/80 mb-1">
                    {lang === 'ar' ? 'الاسم الرسمي للمعصرة *' : 'Nom Officiel de la Huilerie *'}
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!canEditSettings}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl font-bold text-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-violet-200/80 mb-1">
                    {lang === 'ar' ? 'العنوان الفرعي بالعربية *' : 'Sous-titre en Arabe *'}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    required
                    disabled={!canEditSettings}
                    value={arabicSubtitle}
                    onChange={(e) => setArabicSubtitle(e.target.value)}
                    className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl font-arabic font-bold text-amber-200 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-violet-200/80 mb-1">
                    {lang === 'ar' ? 'هاتف التواصل' : 'Téléphone de Contact'}
                  </label>
                  <input
                    type="text"
                    disabled={!canEditSettings}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl font-mono text-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-violet-200/80 mb-1">
                    {lang === 'ar' ? 'العنوان والجهة' : 'Adresse & Localité'}
                  </label>
                  <input
                    type="text"
                    disabled={!canEditSettings}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-violet-200/80 mb-1">
                    {lang === 'ar' ? 'البريد الإلكتروني المهني' : 'Adresse E-mail'}
                  </label>
                  <input
                    type="email"
                    disabled={!canEditSettings}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contact@exemple.tn"
                    className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl font-mono text-white placeholder-violet-300/40 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-violet-200/80 mb-1">
                    {lang === 'ar' ? 'الموقع الإلكتروني' : 'Site Web'}
                  </label>
                  <input
                    type="text"
                    disabled={!canEditSettings}
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="www.exemple.tn"
                    className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl font-mono text-white placeholder-violet-300/40 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                  />
                </div>
              </div>

              <div className="p-4 bg-[#151126]/80 rounded-2xl border border-violet-300/12 space-y-3">
                <h4 className="font-bold text-violet-200 uppercase tracking-wider text-[11px]">
                  {lang === 'ar' ? 'الإعدادات الفنية والتسعيرات' : 'Paramètres Techniques & Tarifs'}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-semibold text-violet-300/75 mb-1">
                      {lang === 'ar' ? 'عتبة تنبيه الخزان (%)' : "Seuil d'Alerte Cuve (%)"}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="50"
                        max="98"
                        disabled={!canEditSettings}
                        value={threshold}
                        onChange={(e) => setThreshold(Number(e.target.value))}
                        className="w-full p-2.5 pr-7 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl font-mono font-bold text-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-violet-300/60 font-bold">
                        %
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-violet-300/75 mb-1">
                      {lang === 'ar' ? 'معامل التحويل القياسي للزيت' : 'Conversion Fixe Trituration'}
                    </label>
                    <div className="w-full p-2.5 bg-amber-500/10 border border-amber-400/25 rounded-xl font-mono font-bold text-amber-200">
                      {lang === 'ar'
                        ? `1 كغ = ${OIL_KG_TO_LITRES_FACTOR} ل`
                        : `1 KG = ${OIL_KG_TO_LITRES_FACTOR} L (Fixe)`}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-violet-300/75 mb-1">
                      {lang === 'ar'
                        ? 'تعريفة العصر الافتراضية / كغ (د.ت)'
                        : 'Tarif Trituration Défaut / KG (TND)'}
                    </label>
                    <input
                      type="number"
                      step="0.005"
                      min="0.01"
                      disabled={!canEditSettings}
                      value={defaultFeeRate}
                      onChange={(e) => setDefaultFeeRate(Number(e.target.value))}
                      className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl font-mono font-bold text-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                    />
                  </div>
                </div>
              </div>

              {canEditSettings && (
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full sm:w-auto justify-center erp-pill-cta px-6 py-2.5 min-h-[44px] disabled:opacity-50 text-white rounded-full font-bold flex items-center gap-2 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>
                      {lang === 'ar' ? 'حفظ الإعدادات' : 'Enregistrer les Paramètres'}
                    </span>
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* Journal d'Audit */}
          <div className="erp-glass-surface p-4 sm:p-6 rounded-2xl space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-amber-300" />
              <h3 className="font-bold text-sm text-white">
                {lang === 'ar' ? 'سجل التدقيق والمتابعة' : "Journal d'Audit & Traçabilité"}
              </h3>
            </div>

            <div className="hidden md:block border border-violet-300/12 rounded-2xl overflow-hidden max-h-60 overflow-y-auto">
              <table className={`w-full text-xs ${lang === 'ar' ? 'text-right' : 'text-left'}`}>
                <thead className="bg-[#251f3f]/95 text-violet-200/80 border-b border-violet-300/12 sticky top-0">
                  <tr>
                    <th className="p-2.5">{lang === 'ar' ? 'التاريخ والساعة' : 'Date & Heure'}</th>
                    <th className="p-2.5">{lang === 'ar' ? 'المستخدم' : 'Utilisateur'}</th>
                    <th className="p-2.5">{lang === 'ar' ? 'الوحدة' : 'Module'}</th>
                    <th className="p-2.5">{lang === 'ar' ? 'العملية والتفاصيل' : 'Action & Détails'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-300/8">
                  {auditLogs.length > 0 ? (
                    auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-violet-400/[0.06] transition-colors">
                        <td className="p-2.5 font-mono text-violet-300/70 text-[11px]">
                          {new Date(log.timestamp).toLocaleString('fr-TN')}
                        </td>
                        <td className="p-2.5 font-semibold text-white">{log.user}</td>
                        <td className="p-2.5 text-violet-200/75">{log.module}</td>
                        <td className="p-2.5 text-violet-100">
                          <strong className="text-amber-300">{log.action}</strong>: {log.details}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="p-4 text-center text-violet-300/55 italic">
                        {lang === 'ar'
                          ? 'لم تُسجّل أي عملية تدقيق حتى الآن.'
                          : "Aucune action d'audit consignée pour le moment."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-violet-300/10 border border-violet-300/12 rounded-2xl overflow-hidden max-h-80 overflow-y-auto">
              {auditLogs.length > 0 ? (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-amber-300">{log.action}</span>
                      <span className="font-mono text-[10px] text-violet-300/60" dir="ltr">
                        {new Date(log.timestamp).toLocaleString('fr-TN')}
                      </span>
                    </div>
                    <p className="text-violet-100">{log.details}</p>
                    <div className="text-[11px] text-violet-300/65">
                      {log.user} &bull; {log.module}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-violet-300/55 italic">
                  {lang === 'ar'
                    ? 'لم تُسجّل أي عملية تدقيق حتى الآن.'
                    : "Aucune action d'audit consignée pour le moment."}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'USERS' && canAdminSettings && (
        <UsersPermissionsManager
          currentProfile={currentProfile}
          maxUsers={tenantContext?.tenant_settings?.max_users}
          lang={lang}
        />
      )}
    </div>
  );
};
