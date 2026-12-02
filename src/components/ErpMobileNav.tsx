import React from 'react';
import { LayoutGrid, X, RefreshCw, LogOut, Shield, UserCheck, ChevronRight } from 'lucide-react';
import { Language } from '../lib/i18n';
import { AppSettings, UserProfile } from '../types/stock';
import { ActiveModule } from './Sidebar';
import { NexvisionSocialLinks } from './NexvisionSocialLinks';

export interface ErpNavItem {
  id: ActiveModule;
  num: number;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeColor?: string;
}

interface ErpMobileNavProps {
  activeModule: ActiveModule;
  navItems: ErpNavItem[];
  currentProfile: UserProfile;
  settings: AppSettings;
  lang: Language;
  isSheetOpen: boolean;
  isRefreshing?: boolean;
  onSetSheetOpen: (open: boolean) => void;
  onSelectModule: (m: ActiveModule) => void;
  onRefresh: () => void;
  onLogout: () => void;
}

const PRIORITY_MOBILE_TABS: ActiveModule[] = ['RECEPTIONS', 'PRODUCTION', 'BON_VENTE', 'CUVES'];

function getShortTabLabel(id: ActiveModule, fallback: string, lang: Language): string {
  if (lang === 'ar') {
    switch (id) {
      case 'RECEPTIONS':
        return 'الاستلام';
      case 'PRODUCTION':
        return 'العصر';
      case 'BON_VENTE':
        return 'البيع';
      case 'GRIGNONS':
        return 'الفيتورة';
      case 'PURCHASES':
        return 'المشتريات';
      case 'CUVES':
        return 'المخزون';
      case 'FINANCES':
        return 'الصندوق';
      case 'CUSTOMER_HISTORY':
        return 'السجل';
      case 'CLIENTS':
        return 'الحرفاء';
      case 'PERSONNEL':
        return 'العمال';
      case 'SETTINGS':
        return 'الإعدادات';
      default:
        return fallback;
    }
  }
  switch (id) {
    case 'RECEPTIONS':
      return 'Récept.';
    case 'PRODUCTION':
      return 'Tritur.';
    case 'BON_VENTE':
      return 'Ventes';
    case 'GRIGNONS':
      return 'Grignons';
    case 'PURCHASES':
      return 'Achats';
    case 'CUVES':
      return 'Stock';
    case 'FINANCES':
      return 'Caisse';
    case 'CUSTOMER_HISTORY':
      return 'Hist.';
    case 'CLIENTS':
      return 'Clients';
    case 'PERSONNEL':
      return 'Paie';
    case 'SETTINGS':
      return 'Param.';
    default:
      return fallback;
  }
}

export const ErpMobileNav: React.FC<ErpMobileNavProps> = ({
  activeModule,
  navItems,
  currentProfile,
  settings,
  lang,
  isSheetOpen,
  isRefreshing = false,
  onSetSheetOpen,
  onSelectModule,
  onRefresh,
  onLogout,
}) => {
  const isAr = lang === 'ar';

  // Pick up to 4 quick-access tabs from user's permitted modules
  const priorityItems: ErpNavItem[] = [];
  for (const key of PRIORITY_MOBILE_TABS) {
    const found = navItems.find((i) => i.id === key);
    if (found) priorityItems.push(found);
  }
  for (const item of navItems) {
    if (priorityItems.length >= 4) break;
    if (!priorityItems.some((p) => p.id === item.id)) {
      priorityItems.push(item);
    }
  }

  const isMenuModuleActive = !priorityItems.some((p) => p.id === activeModule);

  return (
    <>
      {/* Fixed Bottom Tab Bar (< md) */}
      <nav
        aria-label={isAr ? 'التنقل السريع للمنظومة' : 'Navigation rapide ERP'}
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#171326]/95 backdrop-blur-xl border-t border-violet-300/15 shadow-[0_-10px_30px_-10px_rgba(4,2,12,0.85)] safe-area-bottom"
      >
        <div className="grid grid-cols-5 items-center h-[58px] px-1">
          {priorityItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            const shortLabel = getShortTabLabel(item.id, item.label, lang);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectModule(item.id);
                  onSetSheetOpen(false);
                }}
                className={`relative flex flex-col items-center justify-center h-full min-h-[44px] px-1 transition cursor-pointer select-none active:scale-95 ${
                  isActive ? 'text-white font-bold' : 'text-violet-300/65 hover:text-violet-100'
                }`}
              >
                <div
                  className={`px-2.5 py-1 rounded-xl transition ${
                    isActive
                      ? 'bg-violet-500/25 border border-violet-400/35 shadow-[0_0_12px_-4px_rgba(139,92,246,0.7)]'
                      : ''
                  }`}
                >
                  <Icon className={`w-[18px] h-[18px] ${isActive ? 'text-violet-200' : ''}`} />
                </div>
                <span className="text-[10px] leading-tight mt-0.5 truncate max-w-full">
                  {shortLabel}
                </span>
                {item.badge && (
                  <span className="absolute top-1 end-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black flex items-center justify-center leading-none">
                    {item.badge.replace(/\D+/g, '') || '!'}
                  </span>
                )}
              </button>
            );
          })}

          {/* 5th Tab: All Modules Sheet */}
          <button
            type="button"
            onClick={() => onSetSheetOpen(!isSheetOpen)}
            className={`relative flex flex-col items-center justify-center h-full min-h-[44px] px-1 transition cursor-pointer select-none active:scale-95 ${
              isSheetOpen || isMenuModuleActive
                ? 'text-white font-bold'
                : 'text-violet-300/70 hover:text-white'
            }`}
          >
            <div
              className={`px-2.5 py-1 rounded-xl transition ${
                isSheetOpen || isMenuModuleActive
                  ? 'bg-violet-500/25 border border-violet-400/35'
                  : 'bg-white/[0.04]'
              }`}
            >
              <LayoutGrid className="w-[18px] h-[18px]" />
            </div>
            <span className="text-[10px] leading-tight mt-0.5">
              {isAr ? 'الوحدات' : 'Modules'}
            </span>
          </button>
        </div>
      </nav>

      {/* Bottom Sheet Drawer for All 11 Modules (< md) */}
      {isSheetOpen && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="no-print fixed inset-0 z-50 md:hidden bg-black/75 backdrop-blur-xs flex items-end"
        >
          <div
            className="absolute inset-0"
            onClick={() => onSetSheetOpen(false)}
          />
          <div className="relative z-10 w-full max-h-[88dvh] bg-[#171326] border-t border-violet-300/20 rounded-t-3xl shadow-2xl flex flex-col overflow-hidden mobile-sheet-enter safe-area-bottom">
            {/* Drag Handle */}
            <div className="flex justify-center pt-2.5 pb-1 shrink-0">
              <div className="w-10 h-1 rounded-full bg-violet-300/30" />
            </div>

            {/* Header */}
            <div className="px-4 py-3 border-b border-violet-300/12 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-violet-300/70 block">
                  {settings.company_name} · {settings.arabic_subtitle}
                </span>
                <h3 className="text-sm font-black text-white">
                  {isAr ? `جميع الوحدات (${navItems.length})` : `Tous les Modules (${navItems.length})`}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onRefresh();
                    onSetSheetOpen(false);
                  }}
                  disabled={isRefreshing}
                  className="min-h-[40px] px-3 py-1.5 rounded-full bg-white/[0.07] border border-violet-300/20 text-xs font-bold text-violet-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-violet-300 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>{isAr ? 'تحديث' : 'Actualiser'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetSheetOpen(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] text-violet-200 hover:text-white cursor-pointer"
                  aria-label={isAr ? 'إغلاق' : 'Fermer'}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Module List */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectModule(item.id);
                      onSetSheetOpen(false);
                    }}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer active:scale-[0.99] ${
                      isActive
                        ? 'erp-pill-cta text-white font-bold shadow-md'
                        : 'bg-white/[0.03] hover:bg-white/[0.07] text-violet-100 border border-violet-300/10'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                          isActive ? 'bg-white/20 text-white' : 'bg-violet-500/15 text-violet-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="truncate text-start">
                        {item.num}. {item.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.badge && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${
                            isActive ? 'bg-white/20 text-white' : item.badgeColor || 'bg-violet-500/20 text-violet-200'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight
                        className={`w-4 h-4 opacity-60 ${isAr ? 'rotate-180' : ''}`}
                      />
                    </div>
                  </button>
                );
              })}

              {/* User Profile & Nexvision Branding inside drawer */}
              <div className="pt-3 mt-2 border-t border-violet-300/12 space-y-3">
                <div className="px-3.5 py-2.5 rounded-2xl bg-[#120f1e]/85 border border-violet-300/12 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-violet-500/20 border border-violet-400/30 flex items-center justify-center shrink-0">
                      {currentProfile.role === 'admin' ? (
                        <Shield className="w-4 h-4 text-violet-300" />
                      ) : (
                        <UserCheck className="w-4 h-4 text-emerald-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-white block truncate">
                        {currentProfile.display_name}
                      </span>
                      <span className="text-[10px] text-violet-300/70">
                        {currentProfile.role === 'admin'
                          ? isAr
                            ? 'مدير النظام'
                            : 'Administrateur'
                          : isAr
                          ? 'مشغّل'
                          : 'Opérateur'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSetSheetOpen(false);
                      onLogout();
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{isAr ? 'خروج' : 'Déconnexion'}</span>
                  </button>
                </div>

                <a
                  href="https://nexvision.taplink.bio/"
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="ltr"
                  title="NEXVISION"
                  className="flex flex-col items-center gap-1.5 px-3 py-2.5 rounded-2xl bg-[#130f21]/85 border border-violet-300/12"
                >
                  <span className="block text-[9px] font-bold uppercase tracking-[0.22em] text-violet-300/70">
                    POWERED BY
                  </span>
                  <img
                    src="/assets/aistudio/Gemini_Generated_Image_u4eitzu4eitzu4ei_bea64e2d.jfif"
                    alt="NEXVISION - Next Generation Vision"
                    className="w-full max-w-[155px] h-auto rounded-lg object-contain"
                  />
                </a>
                <NexvisionSocialLinks compact />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
