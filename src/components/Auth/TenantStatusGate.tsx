import React from 'react';
import { ShieldAlert, LogOut, RefreshCw, Globe, Building2 } from 'lucide-react';
import { TenantContextData } from '../../types/stock';
import { Language } from '../../lib/i18n';
import { NexvisionSocialLinks } from '../NexvisionSocialLinks';

interface TenantStatusGateProps {
  tenantContext: TenantContextData | null;
  lang: Language;
  onToggleLanguage: () => void;
  onRetry: () => void;
  onLogout: () => void;
}

export const TenantStatusGate: React.FC<TenantStatusGateProps> = ({
  tenantContext,
  lang,
  onToggleLanguage,
  onRetry,
  onLogout,
}) => {
  const isAr = lang === 'ar';
  const tenantStatus = tenantContext?.tenant?.status || 'SUSPENDED';
  const subStatus = tenantContext?.subscription?.status || 'SUSPENDED';
  const tenantName = tenantContext?.tenant?.name || 'OLIVERPA';

  const getStatusCopy = () => {
    if (!tenantContext?.tenant) {
      return {
        title: isAr ? 'حساب غير مرتبط بمعصرة' : 'Compte non rattaché à une organisation',
        message: isAr
          ? 'حسابك غير مرتبط بأي معصرة نشطة على منصة نيكس فيجن. يرجى التواصل مع مسؤول النظام.'
          : "Votre compte n'est rattaché à aucune huilerie active sur la plateforme Nexvision. Contactez votre administrateur.",
      };
    }
    if (tenantStatus === 'ARCHIVED') {
      return {
        title: isAr ? 'حساب المعصرة مؤرشف' : 'Compte Huilerie Archivé',
        message: isAr
          ? 'تمت أرشفة هذه المعصرة وإيقاف الوصول التشغيلي. تواصل مع فريق الدعم التجاري لنيكس فيجن.'
          : "Cet espace huilerie a été archivé. Veuillez contacter l'équipe Nexvision pour plus d'informations.",
      };
    }
    if (tenantStatus === 'SUSPENDED' || subStatus === 'SUSPENDED' || subStatus === 'CANCELLED') {
      return {
        title: isAr ? 'تم تعليق الاشتراك مؤقتاً' : 'Accès Suspendu Temporairement',
        message: isAr
          ? 'تم تعليق اشتراك هذه المعصرة. تم الحفاظ على جميع بياناتك بأمان. يرجى تسوية الوضعية مع نيكس فيجن لإعادة التفعيل الفوري.'
          : "L'accès à cet espace ERP est temporairement suspendu (abonnement suspendu ou expiré). Toutes vos données restent intactes. Contactez Nexvision pour réactiver votre compte.",
      };
    }
    return {
      title: isAr ? 'انتهت صلاحية الفترة التجريبية أو الاشتراك' : 'Période d’Essai ou Abonnement Expiré',
      message: isAr
        ? 'انتهت صلاحية الاشتراك الحالي لهذه المعصرة. يرجى تجديد الاشتراك عبر نيكس فيجن لمواصلة العمل.'
        : "La période d'essai ou la période d'abonnement en cours est arrivée à échéance. Contactez Nexvision pour renouveler votre licence Oliverpa.",
    };
  };

  const copy = getStatusCopy();

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-[100dvh] bg-[#120f1d] text-violet-50 flex flex-col items-center justify-center p-4 relative overflow-hidden"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(139,92,246,0.20),_transparent_52%),radial-gradient(circle_at_bottom_left,_rgba(244,63,94,0.12),_transparent_55%)] pointer-events-none" />
      <div className="absolute inset-0 erp-dot-grid opacity-40 pointer-events-none" />

      <div className="w-full max-w-lg erp-glass-surface rounded-3xl p-6 sm:p-8 space-y-5 relative z-10 border border-rose-400/25">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-violet-200/80">
            <Building2 className="w-4 h-4 text-violet-300" />
            <span>{tenantName}</span>
          </div>
          <button
            type="button"
            onClick={onToggleLanguage}
            className="px-3 py-1.5 bg-white/[0.06] hover:bg-violet-500/20 border border-violet-300/15 rounded-full text-xs font-bold text-violet-200 flex items-center gap-1.5 transition cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-violet-300" />
            <span>{lang === 'fr' ? 'العربية' : 'Français'}</span>
          </button>
        </div>

        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6 text-rose-300" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg sm:text-xl font-black text-white">{copy.title}</h1>
            <p className="text-xs sm:text-sm text-violet-200/80 leading-relaxed">{copy.message}</p>
          </div>
        </div>

        {tenantContext?.tenant && (
          <div className="p-4 rounded-2xl bg-[#151126]/80 border border-violet-300/12 text-xs grid grid-cols-2 gap-3">
            <div>
              <span className="text-violet-300/65 block">{isAr ? 'حالة الحساب' : 'Statut Organisation'}</span>
              <span className="font-mono font-bold text-rose-300">{tenantStatus}</span>
            </div>
            <div>
              <span className="text-violet-300/65 block">{isAr ? 'حالة الاشتراك' : 'Statut Abonnement'}</span>
              <span className="font-mono font-bold text-amber-300">{subStatus}</span>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={onRetry}
            className="flex-1 py-2.5 px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-violet-300/20 text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <RefreshCw className="w-4 h-4 text-violet-300" />
            <span>{isAr ? 'تحديث الحالة' : 'Vérifier à nouveau'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex-1 py-2.5 px-4 rounded-full bg-rose-600/85 hover:bg-rose-500 text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <LogOut className="w-4 h-4" />
            <span>{isAr ? 'تسجيل الخروج' : 'Se déconnecter'}</span>
          </button>
        </div>

        <div className="pt-3 border-t border-violet-300/10 text-center space-y-2">
          <p className="text-[11px] text-violet-300/70">
            {isAr ? 'الدعم الفني لنيكس فيجن: contact@nexvision.tn' : 'Support Nexvision : contact@nexvision.tn'}
          </p>
          <NexvisionSocialLinks compact />
        </div>
      </div>
    </div>
  );
};
