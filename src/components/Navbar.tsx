import React from 'react';
import { Globe, UserCheck, Shield, Droplet, LogOut } from 'lucide-react';
import { AppSettings, UserProfile } from '../types/stock';
import { Language } from '../lib/i18n';
import { sanitizeSafeUrl } from '../lib/sanitize';
import { DEFAULT_LOGO_URL } from '../lib/supabase';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  settings: AppSettings;
  currentProfile: UserProfile;
  lang: Language;
  isOnline: boolean;
  browserOnline?: boolean;
  pendingOfflineCount?: number;
  onToggleLanguage: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  settings,
  currentProfile,
  lang,
  isOnline,
  browserOnline = true,
  pendingOfflineCount = 0,
  onToggleLanguage,
  onLogout,
}) => {
  const effectiveOnline = browserOnline && isOnline;
  const safeLogoUrl = sanitizeSafeUrl(settings.logo_url) || DEFAULT_LOGO_URL;

  return (
    <header className="no-print safe-area-top bg-[#171326]/90 backdrop-blur-xl text-violet-50 border-b border-violet-300/10 sticky top-0 z-40 px-3 sm:px-6 py-2 sm:py-3 flex items-center justify-between gap-2 shadow-[0_10px_30px_-14px_rgba(5,3,15,0.8)]">
      {/* Brand Identity */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-300 font-black shadow-[0_0_20px_-6px_rgba(139,92,246,0.45)] overflow-hidden shrink-0">
          {safeLogoUrl ? (
            <img
              src={safeLogoUrl}
              alt={settings.company_name}
              className="w-full h-full object-contain p-0.5 bg-white rounded-lg"
            />
          ) : (
            <Droplet className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <h1 className="font-extrabold text-sm sm:text-base tracking-tight text-white truncate max-w-[145px] sm:max-w-none">
              {settings.company_name}
            </h1>
            <span className="text-[9px] sm:text-[10px] uppercase font-mono px-1.5 py-0.5 bg-violet-500/20 text-violet-200 border border-violet-400/30 rounded-md font-bold shrink-0">
              ERP
            </span>
          </div>
          <p className="hidden sm:block text-xs font-arabic text-violet-300 font-bold" dir="rtl">
            {settings.arabic_subtitle}
          </p>
        </div>
      </div>

      {/* Right Controls Pill Cluster */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 bg-[#221d38]/80 backdrop-blur-md border border-violet-300/12 rounded-full px-1.5 py-1 sm:px-2 sm:py-1.5 shadow-[0_6px_20px_-8px_rgba(0,0,0,0.65)] shrink-0">
        <PWAInstallButton lang={lang} />

        <button
          onClick={onToggleLanguage}
          className="min-h-[36px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 bg-white/[0.05] hover:bg-violet-500/20 border border-violet-300/15 hover:border-violet-400/35 rounded-full text-xs font-bold text-violet-200 flex items-center gap-1.5 transition-all cursor-pointer"
          title={lang === 'ar' ? 'تغيير اللغة / Changer de langue' : 'Changer de langue / تغيير اللغة'}
        >
          <Globe className="w-3.5 h-3.5 text-violet-300 shrink-0" />
          <span className="sm:hidden">{lang === 'fr' ? 'AR' : 'FR'}</span>
          <span className="hidden sm:inline">{lang === 'fr' ? 'العربية' : 'Français'}</span>
        </button>

        {/* Authenticated User Badge */}
        <div className="flex items-center gap-2 px-2 sm:px-3 py-1 bg-white/[0.04] border border-violet-300/10 rounded-full text-xs">
          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-violet-500/35 to-indigo-500/35 border border-violet-300/25 flex items-center justify-center shrink-0">
            {currentProfile.role === 'admin' ? (
              <Shield className="w-3.5 h-3.5 text-violet-300" />
            ) : (
              <UserCheck className="w-3.5 h-3.5 text-emerald-300" />
            )}
          </div>
          <div className={`${lang === 'ar' ? 'text-right' : 'text-left'} hidden sm:block`}>
            <span className="font-bold text-violet-50 block text-[11px] leading-tight">
              {currentProfile.display_name}
            </span>
            <span className="text-[10px] text-violet-300/70">
              {currentProfile.role === 'admin'
                ? lang === 'ar'
                  ? 'مدير النظام'
                  : 'Administrateur'
                : lang === 'ar'
                ? 'مشغّل'
                : 'Opérateur'}
            </span>
          </div>
        </div>

        <button
          onClick={onLogout}
          className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 bg-white/[0.04] hover:bg-rose-500/20 text-violet-200/80 hover:text-rose-200 border border-violet-300/12 hover:border-rose-400/35 rounded-full text-xs font-bold transition-all cursor-pointer"
          title={lang === 'ar' ? 'تسجيل الخروج' : 'Se déconnecter'}
          aria-label={lang === 'ar' ? 'تسجيل الخروج' : 'Se déconnecter'}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{lang === 'ar' ? 'خروج' : 'Déconnexion'}</span>
        </button>
      </div>
    </header>
  );
};
