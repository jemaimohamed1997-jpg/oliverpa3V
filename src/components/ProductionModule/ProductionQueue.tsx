import React, { useState } from 'react';
import {
  Cog,
  Play,
  CheckCircle,
  Clock,
  Lock,
  Printer,
  Receipt,
  FileSpreadsheet,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
  Droplets,
  ArrowRight,
} from 'lucide-react';
import { OliveReception, ProductionBatch } from '../../types/production';
import { translations, Language } from '../../lib/i18n';

interface ProductionQueueProps {
  queueReceptions: OliveReception[];
  inProgressReceptions: OliveReception[];
  productionBatches: ProductionBatch[];
  canCreate: boolean;
  canEdit?: boolean;
  canConfirm: boolean;
  canExport: boolean;
  lang: Language;
  onStartMilling: (reception: OliveReception) => void;
  onEditBatchOil?: (batch: ProductionBatch) => void;
  onConfirmBatch: (batchId: string) => Promise<void>;
  onPrintBatch: (batch: ProductionBatch) => void;
  onPrintBatchTicket?: (batch: ProductionBatch) => void;
  onExportExcel: () => void;
}

function formatDateSafe(val?: string | null): string {
  if (!val) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const [y, m, d] = val.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(val);
  return Number.isNaN(dt.getTime()) ? val : dt.toLocaleDateString('fr-TN');
}

export const ProductionQueue: React.FC<ProductionQueueProps> = ({
  queueReceptions,
  inProgressReceptions,
  productionBatches,
  canCreate,
  canEdit = false,
  canConfirm,
  canExport,
  lang,
  onStartMilling,
  onEditBatchOil,
  onConfirmBatch,
  onPrintBatch,
  onPrintBatchTicket,
  onExportExcel,
}) => {
  const t = translations[lang];
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<'QUEUE' | 'IN_PROGRESS' | 'COMPLETED'>('QUEUE');
  const [selectedInProgressId, setSelectedInProgressId] = useState<string | null>(null);
  const [confirmPromptBatchId, setConfirmPromptBatchId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const totalOlivesInQueue = queueReceptions.reduce((sum, r) => sum + Number(r.net_weight_kg || 0), 0);
  const confirmedBatches = productionBatches.filter((b) => b.is_confirmed);
  const totalConfirmedOil = confirmedBatches.reduce((sum, b) => sum + Number(b.oil_quantity_litres || 0), 0);

  const handleConfirmClick = async (batchId: string) => {
    setConfirmError(null);
    setConfirmingId(batchId);
    try {
      await onConfirmBatch(batchId);
      setConfirmPromptBatchId(null);
    } catch (err: any) {
      setConfirmError(err?.message || (isAr ? 'حدث خطأ أثناء تأكيد الدفعة.' : 'Erreur lors de la confirmation du lot.'));
    } finally {
      setConfirmingId(null);
    }
  };

  const handleOpenInProgressFromQueue = (rec: OliveReception) => {
    setSelectedInProgressId(rec.id);
    setActiveTab('IN_PROGRESS');
    onStartMilling(rec);
  };

  return (
    <div className="space-y-6">
      {/* Metrics Header */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="erp-glass-card p-4 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs text-violet-300/75 font-medium block">{t.queueWaiting}</span>
            <span className="font-mono tabular-nums text-2xl font-black text-amber-200">
              {queueReceptions.length} {isAr ? 'دفعة' : 'lots'} ({totalOlivesInQueue.toLocaleString()} {isAr ? 'كغ' : 'KG'})
            </span>
          </div>
          <div className="p-2.5 bg-amber-500/15 border border-amber-400/25 text-amber-300 rounded-xl">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="erp-glass-card p-4 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs text-violet-300/75 font-medium block">
              {isAr ? 'الزيت المستخرج المؤكد' : 'Huile Extraite Confirmée'}
            </span>
            <span className="font-mono tabular-nums text-2xl font-black text-emerald-300">
              {totalConfirmedOil.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} {isAr ? 'ل' : 'L'}
            </span>
            <span className="text-[11px] text-violet-300/60 block">
              {isAr
                ? `${inProgressReceptions.length} استلام زيتون قيد العصر`
                : `${inProgressReceptions.length} réception(s) olive en cours`}
            </span>
          </div>
          <div className="p-2.5 bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 rounded-xl">
            <Cog className="w-5 h-5" />
          </div>
        </div>

        <div className="erp-glass-card p-4 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs text-violet-300/75 font-medium block">
              {isAr ? 'الدفعات المؤكدة والمقفلة' : 'Lots Confirmés & Verrouillés'}
            </span>
            <span className="font-mono tabular-nums text-2xl font-black text-white">
              {confirmedBatches.length} {isAr ? 'بطاقة' : 'fiches'}
            </span>
          </div>
          <div className="p-2.5 bg-violet-500/15 border border-violet-400/25 text-violet-300 rounded-xl">
            <Lock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Tabs & Actions */}
      <div className="erp-glass-card flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl">
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('QUEUE')}
            className={`min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-full transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'QUEUE'
                ? 'bg-amber-500/25 text-amber-100 border border-amber-400/35 shadow-sm'
                : 'bg-white/[0.05] text-violet-200/80 hover:bg-white/[0.1] border border-violet-300/10'
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>{isAr ? `طابور العصر (${queueReceptions.length})` : `File d'Attente (${queueReceptions.length})`}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('IN_PROGRESS')}
            className={`min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-full transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'IN_PROGRESS'
                ? 'bg-sky-500/25 text-sky-100 border border-sky-400/35 shadow-sm'
                : 'bg-white/[0.05] text-violet-200/80 hover:bg-white/[0.1] border border-violet-300/10'
            }`}
          >
            <Cog className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? `استلام زيتون قيد العصر (${inProgressReceptions.length})`
                : `En cours (${inProgressReceptions.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('COMPLETED')}
            className={`min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-full transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'COMPLETED'
                ? 'bg-violet-600 text-white border border-violet-400/35 shadow-sm'
                : 'bg-white/[0.05] text-violet-200/80 hover:bg-white/[0.1] border border-violet-300/10'
            }`}
          >
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? `سجل عمليات العصر (${productionBatches.length})`
                : `Historique (${productionBatches.length})`}
            </span>
          </button>
        </div>

        {canExport && (
          <button
            type="button"
            onClick={onExportExcel}
            className="min-h-[42px] justify-center px-4 py-2 bg-white/[0.06] hover:bg-white/[0.12] border border-violet-300/15 text-violet-100 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
            <span>{isAr ? 'تصدير سجل العصر (إكسل)' : 'Exporter Production Excel'}</span>
          </button>
        )}
      </div>

      {confirmError && (
        <div className="p-3 bg-rose-500/15 border border-rose-400/30 rounded-2xl text-xs text-rose-100 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
          <span>{confirmError}</span>
        </div>
      )}

      {/* Content for TAB 1: Queue awaiting milling */}
      {activeTab === 'QUEUE' && (
        <div className="erp-glass-surface rounded-2xl overflow-hidden">
          <div className="p-4 bg-[#251f3f]/70 border-b border-violet-300/12 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-white text-sm">
                {isAr ? 'دفعات الزيتون الموزونة في انتظار العصر' : "Lots d'olives pesés en attente de trituration"}
              </h3>
              <p className="text-xs text-violet-300/70">
                {isAr
                  ? 'اضغط على «إدخال كمية الزيت» للانتقال إلى استلام الزيتون قيد العصر وتسجيل الزيت المستخرج (كغ أو لتر)'
                  : "Cliquez sur « Saisir huile » pour passer à la réception olive en cours et enregistrer l'huile obtenue (KG ou L)"}
              </p>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 bg-amber-500/15 text-amber-200 border border-amber-400/25 rounded-full">
              {isAr ? `${queueReceptions.length} دفعة جاهزة` : `${queueReceptions.length} lot(s) prêt(s)`}
            </span>
          </div>

          {/* Mobile Queue Cards (< md) */}
          <div className="md:hidden divide-y divide-violet-300/10">
            {queueReceptions.length > 0 ? (
              queueReceptions.map((rec) => (
                <div key={rec.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-xs text-white">{rec.ticket_number}</span>
                      <span className="text-[11px] font-mono text-violet-300/65">{formatDateSafe(rec.date)}</span>
                    </div>
                    <div className="font-bold text-sm text-violet-50 truncate mt-0.5">{rec.party_name}</div>
                    <div className="font-mono font-black text-amber-200 text-sm mt-0.5 tabular-nums">
                      {Number(rec.net_weight_kg).toLocaleString()} {isAr ? 'كغ' : 'KG'}
                    </div>
                  </div>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => handleOpenInProgressFromQueue(rec)}
                      className="min-h-[42px] px-3.5 py-2 erp-pill-cta text-white rounded-full font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isAr ? 'إدخال الزيت' : 'Saisir huile'}</span>
                    </button>
                  )}
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-violet-300/55 italic text-xs">
                {isAr
                  ? 'طابور العصر فارغ حالياً.'
                  : "La file d'attente de trituration est vide."}
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className={`w-full ${isAr ? 'text-right' : 'text-left'} text-xs`}>
              <thead className="bg-[#251f3f]/90 text-violet-200/80 font-bold border-b border-violet-300/12 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3.5">{isAr ? 'رقم وصل الاستلام' : 'N° Ticket Réception'}</th>
                  <th className="p-3.5">{isAr ? 'الفلاح / الحريف' : 'Producteur / Client'}</th>
                  <th className="p-3.5">{isAr ? 'تاريخ الاستلام' : 'Date Réception'}</th>
                  <th className="p-3.5 text-right">{isAr ? 'الوزن الصافي للزيتون' : "Poids Net d'Olives"}</th>
                  <th className="p-3.5 text-right">{isAr ? 'إجراء المشغّل' : 'Action Opérateur'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-300/8">
                {queueReceptions.length > 0 ? (
                  queueReceptions.map((rec) => (
                    <tr key={rec.id} className="hover:bg-violet-400/[0.06] transition-colors">
                      <td className="p-3.5">
                        <span className="font-mono font-bold text-white block">
                          {rec.ticket_number}
                        </span>
                        {rec.vehicle_plate && (
                          <span className="text-[10px] text-violet-300/60 font-mono">
                            {rec.vehicle_plate}
                          </span>
                        )}
                      </td>

                      <td className="p-3.5">
                        <span className="font-bold text-violet-50 block">
                          {rec.party_name}
                        </span>
                        <span className="text-[11px] text-violet-300/65 font-mono">
                          {rec.party_code || 'CLI'}
                        </span>
                      </td>

                      <td className="p-3.5 text-violet-200/80 font-mono text-[11px]">
                        {formatDateSafe(rec.date)}
                      </td>

                      <td className="p-3.5 text-right tabular-nums">
                        <span className="font-mono font-black text-amber-200 text-base">
                          {Number(rec.net_weight_kg).toLocaleString()} {isAr ? 'كغ' : 'KG'}
                        </span>
                      </td>

                      <td className="p-3.5 text-right">
                        {canCreate ? (
                          <button
                            type="button"
                            onClick={() => handleOpenInProgressFromQueue(rec)}
                            className="px-3.5 py-1.5 erp-pill-cta text-white rounded-full font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>{isAr ? 'إدخال كمية الزيت' : 'Saisir huile'}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-violet-300/50 italic">
                            {isAr ? 'قراءة فقط' : 'Lecture seule'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="p-12 text-center text-violet-300/55 italic">
                      {isAr
                        ? 'طابور العصر فارغ حالياً. قم بتسجيل وصولات استلام زيتون جديدة لتزويد خط العصر.'
                        : "La file d'attente de trituration est vide. Enregistrez de nouvelles réceptions d'olives pour alimenter la presse."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Content for TAB 2: Réception olive en cours */}
      {activeTab === 'IN_PROGRESS' && (
        <div className="erp-glass-surface rounded-2xl overflow-hidden">
          <div className="p-4 bg-sky-500/10 border-b border-sky-400/20 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sky-200 text-sm">
                {isAr ? 'استلام زيتون قيد العصر' : 'Réception olive en cours'}
              </h3>
              <p className="text-xs text-sky-200/75">
                {isAr
                  ? 'المعالجة المباشرة لدفعات الزيتون قيد العصر وتسجيل كمية الزيت المستخرجة'
                  : "Traitement direct des lots d'olives en cours de trituration (sans redirection vers l'attente de confirmation)"}
              </p>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 bg-sky-500/20 text-sky-200 border border-sky-400/30 rounded-full">
              {isAr ? `${inProgressReceptions.length} دفعة قيد العصر` : `${inProgressReceptions.length} lot(s) en cours`}
            </span>
          </div>

          {/* Mobile In-Progress Cards (< md) */}
          <div className="md:hidden divide-y divide-violet-300/10">
            {inProgressReceptions.length > 0 ? (
              inProgressReceptions.map((rec) => (
                <div key={rec.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-xs text-white">{rec.ticket_number}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-200 bg-sky-500/15 px-2 py-0.5 rounded-full border border-sky-400/25">
                        {isAr ? 'قيد العصر' : 'En cours'}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-violet-50 truncate mt-0.5">{rec.party_name}</div>
                    <div className="font-mono font-black text-amber-200 text-sm mt-0.5 tabular-nums">
                      {Number(rec.net_weight_kg).toLocaleString()} {isAr ? 'كغ' : 'KG'} · {formatDateSafe(rec.date)}
                    </div>
                  </div>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => onStartMilling(rec)}
                      className="min-h-[42px] px-3.5 py-2 bg-sky-600/90 hover:bg-sky-500 text-white rounded-full font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Droplets className="w-3.5 h-3.5" />
                      <span>{isAr ? 'إدخال الزيت' : 'Saisir huile'}</span>
                    </button>
                  )}
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-violet-300/55 italic text-xs">
                {isAr
                  ? 'لا توجد دفعات زيتون قيد العصر حالياً.'
                  : "Aucune réception d'olive en cours pour le moment."}
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className={`w-full ${isAr ? 'text-right' : 'text-left'} text-xs`}>
              <thead className="bg-[#251f3f]/90 text-violet-200/80 font-bold border-b border-violet-300/12 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3.5">{isAr ? 'رقم وصل الاستلام' : 'N° Ticket Réception'}</th>
                  <th className="p-3.5">{isAr ? 'الفلاح / الحريف' : 'Producteur / Client'}</th>
                  <th className="p-3.5">{isAr ? 'تاريخ الاستلام' : 'Date Réception'}</th>
                  <th className="p-3.5 text-right">{isAr ? 'صافي الزيتون' : 'Olives Net'}</th>
                  <th className="p-3.5 text-center">{t.status}</th>
                  <th className="p-3.5 text-right">{isAr ? 'الإجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-300/8">
                {inProgressReceptions.length > 0 ? (
                  inProgressReceptions.map((rec) => {
                    const isFocused = selectedInProgressId === rec.id;
                    return (
                      <tr
                        key={rec.id}
                        className={`transition-colors ${
                          isFocused ? 'bg-sky-500/12' : 'hover:bg-violet-400/[0.06]'
                        }`}
                      >
                        <td className="p-3.5">
                          <span className="font-mono font-bold text-white block">
                            {rec.ticket_number}
                          </span>
                          {rec.vehicle_plate && (
                            <span className="text-[10px] text-violet-300/60 font-mono">
                              {rec.vehicle_plate}
                            </span>
                          )}
                        </td>
                        <td className="p-3.5">
                          <span className="font-bold text-violet-50 block">{rec.party_name}</span>
                          <span className="text-[11px] text-violet-300/65 font-mono">
                            {rec.party_code || 'CLI'}
                          </span>
                        </td>
                        <td className="p-3.5 font-mono text-violet-200/80 text-[11px]">
                          {formatDateSafe(rec.date)}
                        </td>
                        <td className="p-3.5 text-right font-mono tabular-nums font-black text-amber-200 text-base">
                          {Number(rec.net_weight_kg).toLocaleString()} {isAr ? 'كغ' : 'KG'}
                        </td>
                        <td className="p-3.5 text-center">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-200 bg-sky-500/15 px-2.5 py-0.5 rounded-full border border-sky-400/25">
                            <Cog className="w-3 h-3" />
                            {isAr ? 'قيد العصر' : 'En cours'}
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          {canCreate ? (
                            <button
                              type="button"
                              onClick={() => onStartMilling(rec)}
                              className="px-3.5 py-1.5 bg-sky-600/90 hover:bg-sky-500 text-white rounded-full font-bold text-xs inline-flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                            >
                              <Droplets className="w-3.5 h-3.5" />
                              <span>{isAr ? 'إدخال كمية الزيت' : 'Saisir huile'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <span className="text-[11px] text-violet-300/50 italic">
                              {isAr ? 'قراءة فقط' : 'Lecture seule'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-violet-300/55 italic">
                      {isAr
                        ? 'لا توجد دفعات زيتون قيد العصر حالياً. اضغط على «إدخال كمية الزيت» من طابور العصر للبدء.'
                        : "Aucune réception d'olive en cours pour le moment. Cliquez sur « Saisir huile » dans la file d'attente pour démarrer une trituration."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Content for TAB 3: Production Batches (Historique des Triturations) */}
      {activeTab === 'COMPLETED' && (
        <div className="erp-glass-surface rounded-2xl overflow-hidden">
          {/* Mobile Completed Cards (< md) */}
          <div className="md:hidden divide-y divide-violet-300/10">
            {productionBatches.length > 0 ? (
              productionBatches.map((b) => {
                const isAwaitingPrompt = confirmPromptBatchId === b.id;
                const isCurrentlyConfirming = confirmingId === b.id;
                const canEnterOil = (canCreate || canEdit) && b.oil_destination !== 'STOCKAGE_CUVE';

                return (
                  <div key={b.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-xs text-white">{b.ticket_number}</span>
                          <span className="text-[10px] text-violet-300/60">{formatDateSafe(b.started_at)}</span>
                        </div>
                        <div className="font-bold text-sm text-violet-50 truncate mt-0.5">{b.party_name}</div>
                        <div className="text-[10px] text-violet-300/65">{isAr ? 'مرجع:' : 'Réf:'} {b.reception_ticket}</div>
                      </div>
                      {b.is_confirmed ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-200 bg-emerald-500/15 px-2 py-0.5 rounded-md border border-emerald-400/25 shrink-0">
                          <Lock className="w-3 h-3 text-emerald-300" />
                          {isAr ? 'مقفل' : 'Verrouillé'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-200 bg-sky-500/15 px-2 py-0.5 rounded-md border border-sky-400/25 shrink-0">
                          <Cog className="w-3 h-3" />
                          {isAr ? 'مسجّل' : 'Enregistré'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-[#130f21]/75 border border-violet-300/10 rounded-xl p-2.5 text-xs tabular-nums">
                      <div>
                        <span className="text-[10px] text-violet-300/60 block">{isAr ? 'الزيتون' : 'Olives'}</span>
                        <span className="font-mono font-bold text-violet-100">
                          {Number(b.olives_net_kg).toLocaleString()} kg
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-violet-300/60 block">{isAr ? 'الزيت' : 'Huile'}</span>
                        <span className="font-mono font-black text-amber-200">
                          {Number(b.oil_quantity_litres).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} L
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-violet-300/60 block">{isAr ? 'المردود' : 'Rendement'}</span>
                        <span className="font-mono font-black text-emerald-300">
                          {Number(b.yield_percentage).toFixed(2)}%
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {canEnterOil && onEditBatchOil && (
                        <button
                          type="button"
                          onClick={() => onEditBatchOil(b)}
                          className="min-h-[40px] px-3 py-1.5 bg-amber-500/20 text-amber-200 border border-amber-400/30 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Droplets className="w-3.5 h-3.5" />
                          <span>{isAr ? 'إدخال الزيت' : 'Saisie huile'}</span>
                        </button>
                      )}
                      {!b.is_confirmed && canConfirm && !isAwaitingPrompt && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmError(null);
                            setConfirmPromptBatchId(b.id);
                          }}
                          className="min-h-[40px] px-3 py-1.5 bg-emerald-600/90 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{t.confirm}</span>
                        </button>
                      )}
                      {!b.is_confirmed && canConfirm && isAwaitingPrompt && (
                        <div className="inline-flex items-center gap-1.5 bg-amber-500/15 border border-amber-400/30 rounded-xl px-2.5 py-1">
                          <button
                            type="button"
                            disabled={isCurrentlyConfirming}
                            onClick={() => handleConfirmClick(b.id)}
                            className="min-h-[34px] px-2.5 bg-emerald-600 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {isCurrentlyConfirming ? <RefreshCw className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3" />}
                            <span>{isAr ? 'تثبيت' : 'Valider'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isCurrentlyConfirming}
                            onClick={() => setConfirmPromptBatchId(null)}
                            className="min-h-[34px] px-2 text-violet-200/80 text-xs font-semibold cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => onPrintBatch(b)}
                        className="min-h-[40px] px-3 py-1.5 bg-white/[0.06] text-violet-100 border border-violet-300/15 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-violet-300" />
                        <span>A4</span>
                      </button>
                      {onPrintBatchTicket && (
                        <button
                          type="button"
                          onClick={() => onPrintBatchTicket(b)}
                          className="min-h-[40px] px-3 py-1.5 bg-violet-500/15 text-violet-200 border border-violet-400/30 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5 text-violet-300" />
                          <span>{isAr ? 'تذكرة' : 'Ticket'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-violet-300/55 italic text-xs">
                {isAr ? 'لم يتم تسجيل أي عملية عصر بعد.' : 'Aucune trituration enregistrée pour le moment.'}
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className={`w-full ${isAr ? 'text-right' : 'text-left'} text-xs`}>
              <thead className="bg-[#251f3f]/90 text-violet-200/80 font-bold border-b border-violet-300/12 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3.5">{isAr ? 'وصل العصر' : 'Bon Trituration'}</th>
                  <th className="p-3.5">{isAr ? 'الفلاح' : 'Producteur'}</th>
                  <th className="p-3.5 text-right">{isAr ? 'صافي الزيتون' : 'Olives Net'}</th>
                  <th className="p-3.5 text-right">{isAr ? 'الكمية المدخلة' : 'Quantité Saisie'}</th>
                  <th className="p-3.5 text-right">{isAr ? 'الزيت (كغ / لتر)' : 'Huile (KG / L)'}</th>
                  <th className="p-3.5 text-right">{isAr ? 'نسبة الاستخراج (%)' : 'Rendement (%)'}</th>
                  <th className="p-3.5 text-right">{isAr ? 'المردود (لتر/100كغ)' : 'Rendement (L/100kg)'}</th>
                  <th className="p-3.5">{t.status}</th>
                  <th className="p-3.5 text-right">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-300/8">
                {productionBatches.length > 0 ? (
                  productionBatches.map((b) => {
                    const isAwaitingPrompt = confirmPromptBatchId === b.id;
                    const isCurrentlyConfirming = confirmingId === b.id;
                    const enteredQty =
                      b.oil_quantity_entered ||
                      (b.oil_input_unit === 'L' ? b.oil_quantity_litres : b.oil_quantity_kg);
                    const enteredUnit = b.oil_input_unit === 'L' ? (isAr ? 'ل' : 'L') : isAr ? 'كغ' : 'KG';
                    const canEnterOil = (canCreate || canEdit) && b.oil_destination !== 'STOCKAGE_CUVE';

                    return (
                      <tr key={b.id} className="hover:bg-violet-400/[0.06] transition-colors">
                        <td className="p-3.5">
                          <span className="font-mono font-bold text-white block">
                            {b.ticket_number}
                          </span>
                          <span className="text-[10px] text-violet-300/60">
                            {formatDateSafe(b.started_at)}
                          </span>
                        </td>

                        <td className="p-3.5">
                          <span className="font-bold text-violet-50 block">{b.party_name}</span>
                          <span className="text-[10px] text-violet-300/65">
                            {isAr ? 'مرجع:' : 'Réf:'} {b.reception_ticket}
                          </span>
                        </td>

                        <td className="p-3.5 text-right font-mono tabular-nums text-violet-100">
                          {Number(b.olives_net_kg).toLocaleString()} {isAr ? 'كغ' : 'KG'}
                        </td>

                        <td className="p-3.5 text-right tabular-nums">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/25 text-amber-200 font-mono font-black text-xs">
                            {Number(enteredQty).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}{' '}
                            {enteredUnit}
                          </span>
                        </td>

                        <td className="p-3.5 text-right font-mono tabular-nums">
                          <span className="font-bold text-white block">
                            {Number(b.oil_quantity_kg).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} {isAr ? 'كغ' : 'KG'}
                          </span>
                          <span className="text-[11px] font-black text-amber-200">
                            {Number(b.oil_quantity_litres).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} {isAr ? 'ل' : 'L'}
                          </span>
                        </td>

                        <td className="p-3.5 text-right font-mono tabular-nums font-black text-emerald-300 text-sm">
                          {Number(b.yield_percentage).toFixed(2)} %
                        </td>

                        <td className="p-3.5 text-right font-mono tabular-nums font-bold text-violet-100">
                          {Number(b.yield_litres_per_100kg).toFixed(2)} {isAr ? 'ل' : 'L'}
                        </td>

                        <td className="p-3.5">
                          {b.is_confirmed ? (
                            <div>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-200 bg-emerald-500/15 px-2 py-0.5 rounded-md border border-emerald-400/25">
                                <Lock className="w-3 h-3 text-emerald-300" />
                                {isAr ? 'مقفل ومؤكد' : 'Verrouillé'}
                              </span>
                              {b.confirmed_by && (
                                <span className="block text-[10px] text-violet-300/60 mt-0.5">
                                  {isAr ? `من طرف ${b.confirmed_by}` : `Par ${b.confirmed_by}`}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-200 bg-sky-500/15 px-2 py-0.5 rounded-md border border-sky-400/25">
                              <Cog className="w-3 h-3" />
                              {isAr ? 'مسجّل' : 'Enregistré'}
                            </span>
                          )}
                        </td>

                        <td className="p-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            {canEnterOil && onEditBatchOil && (
                              <button
                                type="button"
                                onClick={() => onEditBatchOil(b)}
                                className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/30 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                title={
                                  isAr
                                    ? 'إدخال أو تعديل كمية الزيت المستخرجة (كغ أو لتر)'
                                    : "Saisir ou modifier la quantité d'huile obtenue (KG ou L)"
                                }
                              >
                                <Droplets className="w-3.5 h-3.5" />
                                <span>{isAr ? 'إدخال الزيت' : 'Saisie huile'}</span>
                              </button>
                            )}

                            {!b.is_confirmed && canConfirm && !isAwaitingPrompt && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmError(null);
                                  setConfirmPromptBatchId(b.id);
                                }}
                                className="px-2.5 py-1 bg-emerald-600/90 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                title={isAr ? 'تأكيد وقفل الدفعة نهائياً' : 'Confirmer et verrouiller définitivement ce lot'}
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{t.confirm}</span>
                              </button>
                            )}

                            {!b.is_confirmed && canConfirm && isAwaitingPrompt && (
                              <div className="inline-flex items-center gap-1 bg-amber-500/15 border border-amber-400/30 rounded-lg px-2 py-1">
                                <button
                                  type="button"
                                  disabled={isCurrentlyConfirming}
                                  onClick={() => handleConfirmClick(b.id)}
                                  className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  {isCurrentlyConfirming ? (
                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <CheckCircle className="w-3 h-3" />
                                  )}
                                  <span>{isAr ? 'تثبيت' : 'Valider'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isCurrentlyConfirming}
                                  onClick={() => setConfirmPromptBatchId(null)}
                                  className="px-1.5 py-0.5 text-violet-200/75 hover:text-white text-[10px] font-semibold cursor-pointer"
                                >
                                  {t.cancel}
                                </button>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => onPrintBatch(b)}
                              className="px-2 py-1 bg-white/[0.05] hover:bg-white/[0.12] text-violet-100 border border-violet-300/15 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title={isAr ? 'طباعة وصل العصر (A4)' : 'Imprimer le bon de trituration (A4)'}
                            >
                              <Printer className="w-3.5 h-3.5 text-violet-300" />
                              <span>A4</span>
                            </button>

                            {onPrintBatchTicket && (
                              <button
                                type="button"
                                onClick={() => onPrintBatchTicket(b)}
                                className="px-2 py-1 bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border border-violet-400/30 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                title={isAr ? 'طباعة تذكرة' : 'Imprimer Ticket'}
                              >
                                <Receipt className="w-3.5 h-3.5 text-violet-300" />
                                <span>{isAr ? 'تذكرة' : 'Ticket'}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-violet-300/55 italic">
                      {isAr ? 'لم يتم تسجيل أي عملية عصر بعد.' : 'Aucune trituration enregistrée pour le moment.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

