import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  CheckCircle,
  Scale,
  Calendar,
  DollarSign,
  Truck,
  User,
  UserPlus,
  AlertCircle,
  RefreshCw,
  Search,
  ChevronDown,
  Check,
} from 'lucide-react';
import { Party } from '../../types/stock';
import { translations, Language } from '../../lib/i18n';
import { getLocalTodayIsoDate } from '../../lib/dateUtils';

export interface OliveReceptionCreateInput {
  date: string;
  party_id: string;
  new_party?: { name: string; phone?: string };
  vehicle_plate?: string;
  driver_name?: string;
  gross_weight_kg: number;
  tare_weight_kg: number;
  net_weight_kg: number;
  milling_fee_per_kg: number;
  total_milling_fee_tnd: number;
  notes?: string | null;
  status: 'RECU' | 'EN_FILE';
}

interface OliveReceptionModalProps {
  parties: Party[];
  defaultMillingFeePerKg?: number;
  lang: Language;
  onClose: () => void;
  onCreateParty?: (input: { name: string; phone?: string }) => Promise<Party>;
  onSubmit: (input: OliveReceptionCreateInput) => Promise<void>;
}

export const OliveReceptionModal: React.FC<OliveReceptionModalProps> = ({
  parties,
  defaultMillingFeePerKg = 0.2,
  lang,
  onClose,
  onCreateParty,
  onSubmit,
}) => {
  const t = translations[lang];
  const activeParties = parties.filter((p) => p.is_active !== false && !p.is_deleted);
  const todayStr = getLocalTodayIsoDate();

  const [dateReception, setDateReception] = useState<string>(todayStr);
  const [selectedPartyId, setSelectedPartyId] = useState<string>(activeParties[0]?.id || '');
  const [isClientPickerOpen, setIsClientPickerOpen] = useState<boolean>(false);
  const [clientSearch, setClientSearch] = useState<string>('');
  const clientPickerRef = useRef<HTMLDivElement | null>(null);
  const clientSearchInputRef = useRef<HTMLInputElement | null>(null);

  const [showAddProducerForm, setShowAddProducerForm] = useState<boolean>(false);
  const [newPartyName, setNewPartyName] = useState<string>('');
  const [newPartyPhone, setNewPartyPhone] = useState<string>('');
  const [isCreatingParty, setIsCreatingParty] = useState<boolean>(false);
  const [vehiclePlate, setVehiclePlate] = useState<string>('');
  const [driverName, setDriverName] = useState<string>('');

  const [grossWeight, setGrossWeight] = useState<number>(1200);
  const [tareWeight, setTareWeight] = useState<number>(300);
  const [millingFeePerKg, setMillingFeePerKg] = useState<number>(defaultMillingFeePerKg || 0.2);

  const [notes, setNotes] = useState<string>('');
  const [sendDirectlyToQueue, setSendDirectlyToQueue] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const netWeight = Math.max(0, Number(grossWeight) - Number(tareWeight));
  const totalMillingFeeTnd = Math.round(netWeight * Number(millingFeePerKg) * 1000) / 1000;

  const isAr = lang === 'ar';

  const selectedParty = useMemo(
    () => activeParties.find((p) => p.id === selectedPartyId) || null,
    [activeParties, selectedPartyId]
  );

  const filteredParties = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return activeParties;
    return activeParties.filter((p) => {
      const nameMatch = p.name.toLowerCase().includes(q);
      const codeMatch = (p.code || '').toLowerCase().includes(q);
      const phoneMatch = (p.phone || '').toLowerCase().includes(q);
      return nameMatch || codeMatch || phoneMatch;
    });
  }, [activeParties, clientSearch]);

  useEffect(() => {
    if (!isClientPickerOpen) return;
    const timer = window.setTimeout(() => {
      clientSearchInputRef.current?.focus();
    }, 30);
    const handleOutside = (event: MouseEvent) => {
      if (clientPickerRef.current && !clientPickerRef.current.contains(event.target as Node)) {
        setIsClientPickerOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsClientPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isClientPickerOpen]);

  const handleCreateProducerNow = async () => {
    setErrorMsg(null);
    const trimmedName = newPartyName.trim();
    if (!trimmedName) {
      setErrorMsg(isAr ? 'يرجى إدخال الاسم الكامل للفلاح الجديد.' : 'Veuillez saisir le nom complet du nouveau producteur.');
      return;
    }
    if (!onCreateParty) {
      setErrorMsg(isAr ? 'إضافة الفلاح غير متاحة حالياً.' : "Action d'ajout producteur indisponible.");
      return;
    }
    setIsCreatingParty(true);
    try {
      const created = await onCreateParty({
        name: trimmedName,
        phone: newPartyPhone.trim() || undefined,
      });
      setSelectedPartyId(created.id);
      setNewPartyName('');
      setNewPartyPhone('');
      setShowAddProducerForm(false);
    } catch (err: any) {
      setErrorMsg(err?.message || (isAr ? 'حدث خطأ أثناء إضافة الفلاح.' : "Erreur lors de l'ajout du producteur."));
    } finally {
      setIsCreatingParty(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedPartyId) {
      setErrorMsg(isAr ? 'يرجى اختيار الفلاح أو إضافة فلاح جديد.' : 'Veuillez sélectionner un producteur ou en ajouter un nouveau.');
      return;
    }
    if (netWeight <= 0) {
      setErrorMsg(
        isAr
          ? 'يجب أن يكون الوزن الصافي أكبر من الصفر (الوزن الجملي > وزن الفارغ).'
          : 'Le poids net doit être strictement supérieur à zéro (Poids Brut > Tare).'
      );
      return;
    }
    if (millingFeePerKg <= 0) {
      setErrorMsg(isAr ? 'يجب أن يكون معلوم العصر للكغ أكبر من الصفر.' : 'Le prix de trituration par kg doit être supérieur à zéro.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        date: dateReception || todayStr,
        party_id: selectedPartyId,
        vehicle_plate: vehiclePlate.trim() || undefined,
        driver_name: driverName.trim() || undefined,
        gross_weight_kg: Number(grossWeight),
        tare_weight_kg: Number(tareWeight),
        net_weight_kg: Number(netWeight),
        milling_fee_per_kg: Number(millingFeePerKg),
        total_milling_fee_tnd: totalMillingFeeTnd,
        notes: notes.trim() || null,
        status: sendDirectlyToQueue ? 'EN_FILE' : 'RECU',
      });
    } catch (err: any) {
      setErrorMsg(err?.message || (isAr ? 'خطأ أثناء الحفظ في قاعدة البيانات.' : 'Erreur lors de l’enregistrement dans Supabase.'));
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
      <div className="erp-glass-surface rounded-t-3xl sm:rounded-3xl max-w-xl w-full overflow-hidden flex flex-col max-h-[92dvh] mobile-sheet-enter">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-[#1c1730]/95 text-white border-b border-violet-300/12 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-400/30 text-violet-300 flex items-center justify-center font-bold shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-extrabold text-sm sm:text-base truncate">
                {isAr ? 'وصل وزن واستلام الزيتون (BON-OLV)' : 'Nouveau Bon de Réception Olives'}
              </h2>
              <span className="text-[11px] text-violet-300/70 block truncate">
                {isAr
                  ? 'الوزن بالميزان الأرضي واحتساب أتعاب العصر'
                  : 'Pesée au pont-bascule & Tarification de la trituration'}
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-xl text-violet-300/70 hover:text-white transition cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5">
          {errorMsg && (
            <div className="p-3 bg-rose-500/15 border border-rose-400/30 rounded-xl text-xs text-rose-100 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Date de réception */}
          <div className="p-3.5 bg-violet-500/10 rounded-2xl border border-violet-400/20">
            <label className="block text-xs font-bold text-violet-200 mb-1 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-violet-300" />
              <span>{isAr ? 'تاريخ الاستلام *' : 'Date de Réception *'}</span>
            </label>
            <input
              type="date"
              required
              value={dateReception}
              onChange={(e) => setDateReception(e.target.value)}
              className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-mono font-bold text-white focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
            />
          </div>

          {/* Client Selection + External "Ajouter un producteur" Button */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-violet-100 flex items-center gap-1.5">
                <User className="w-4 h-4 text-violet-300" />
                <span>{isAr ? 'الفلاح / الحريف *' : 'Producteur / Déposant *'}</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setShowAddProducerForm((prev) => !prev);
                }}
                className="px-3.5 py-1.5 bg-emerald-600/85 hover:bg-emerald-500 text-white border border-emerald-400/25 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isAr ? 'إضافة فلاح جديد' : 'Ajouter un producteur'}</span>
              </button>
            </div>

            <div ref={clientPickerRef} className="relative">
              <button
                type="button"
                onClick={() => setIsClientPickerOpen((prev) => !prev)}
                aria-expanded={isClientPickerOpen}
                className="w-full min-h-[44px] px-3 py-2.5 bg-[#120f1e]/90 hover:bg-[#171329] border border-violet-300/20 hover:border-violet-400/50 rounded-xl text-xs font-semibold text-white flex items-center justify-between gap-2 transition cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Search className="w-4 h-4 text-violet-300/70 shrink-0" />
                  {selectedParty ? (
                    <span className="truncate">
                      {selectedParty.name}{' '}
                      <span className="text-violet-300/75 font-mono">({selectedParty.code})</span>
                      {selectedParty.phone ? (
                        <span className="text-violet-300/60 font-mono"> · {selectedParty.phone}</span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="text-violet-300/60 truncate">
                      {activeParties.length === 0
                        ? isAr
                          ? '-- لا يوجد فلاحون مسجلون --'
                          : '-- Aucun producteur enregistré --'
                        : isAr
                          ? 'انقر للبحث واختيار فلاح مسجّل...'
                          : 'Cliquer pour rechercher un producteur...'}
                    </span>
                  )}
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-violet-300/70 shrink-0 transition-transform ${
                    isClientPickerOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isClientPickerOpen && (
                <div className="mt-1.5 w-full rounded-2xl bg-[#161226] border border-violet-300/25 shadow-2xl overflow-hidden z-30">
                  <div className="p-2.5 border-b border-violet-300/12 bg-[#1c1730]/95">
                    <div className="relative">
                      <Search
                        className={`w-4 h-4 text-violet-300/70 absolute ${
                          isAr ? 'right-3' : 'left-3'
                        } top-1/2 -translate-y-1/2 pointer-events-none`}
                      />
                      <input
                        ref={clientSearchInputRef}
                        type="text"
                        value={clientSearch}
                        onChange={(e) => setClientSearch(e.target.value)}
                        placeholder={
                          isAr
                            ? 'ابحث بالاسم، الرمز (CLI) أو الهاتف...'
                            : 'Rechercher par nom, code (CLI) ou téléphone...'
                        }
                        className={`w-full ${
                          isAr ? 'pr-9 pl-9' : 'pl-9 pr-9'
                        } py-2 bg-[#120f1e]/95 border border-violet-300/25 focus:border-violet-400 focus:outline-none rounded-xl text-xs text-white placeholder-violet-300/45`}
                      />
                      {clientSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setClientSearch('');
                            clientSearchInputRef.current?.focus();
                          }}
                          className={`absolute ${
                            isAr ? 'left-2' : 'right-2'
                          } top-1/2 -translate-y-1/2 p-1 text-violet-300/60 hover:text-white cursor-pointer`}
                          aria-label={isAr ? 'مسح البحث' : 'Effacer la recherche'}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-violet-300/65 px-1">
                      <span>
                        {isAr
                          ? `${filteredParties.length} من أصل ${activeParties.length} حريف`
                          : `${filteredParties.length} sur ${activeParties.length} producteur(s)`}
                      </span>
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto divide-y divide-violet-300/8">
                    {filteredParties.length === 0 ? (
                      <div className="p-4 text-center space-y-2.5">
                        <p className="text-xs text-violet-300/70">
                          {isAr
                            ? 'لم يتم العثور على أي فلاح مطابق لبحثك.'
                            : 'Aucun producteur trouvé pour cette recherche.'}
                        </p>
                        {onCreateParty && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewPartyName(clientSearch.trim());
                              setShowAddProducerForm(true);
                              setIsClientPickerOpen(false);
                            }}
                            className="px-3.5 py-2 bg-emerald-600/90 hover:bg-emerald-500 text-white rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>
                              {clientSearch.trim()
                                ? isAr
                                  ? `إضافة "${clientSearch.trim()}" كفلاح جديد`
                                  : `Ajouter « ${clientSearch.trim()} »`
                                : isAr
                                  ? 'إضافة فلاح جديد'
                                  : 'Ajouter un nouveau producteur'}
                            </span>
                          </button>
                        )}
                      </div>
                    ) : (
                      filteredParties.map((p) => {
                        const isSelected = p.id === selectedPartyId;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSelectedPartyId(p.id);
                              setIsClientPickerOpen(false);
                              setClientSearch('');
                            }}
                            className={`w-full px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-2 text-start transition cursor-pointer ${
                              isSelected
                                ? 'bg-violet-500/20 text-white'
                                : 'hover:bg-white/[0.06] text-violet-100'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{p.name}</div>
                              <div className="text-[11px] font-mono text-violet-300/70 truncate">
                                {p.code}
                                {p.phone ? ` · ${p.phone}` : ''}
                              </div>
                            </div>
                            {isSelected && (
                              <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {showAddProducerForm && (
              <div className="p-3.5 bg-emerald-500/10 rounded-2xl border border-emerald-400/25 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-emerald-200 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{isAr ? 'فلاح جديد' : 'Nouveau Producteur'}</span>
                  </span>
                  <button
                    type="button"
                    disabled={isCreatingParty}
                    onClick={() => setShowAddProducerForm(false)}
                    className="text-[11px] font-semibold text-violet-300/70 hover:text-white cursor-pointer"
                  >
                    {t.close}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-violet-200/80 mb-1">
                      {isAr ? 'الاسم الكامل للفلاح *' : 'Nom Complet du Producteur *'}
                    </label>
                    <input
                      type="text"
                      value={newPartyName}
                      onChange={(e) => setNewPartyName(e.target.value)}
                      placeholder={isAr ? 'مثال: علي الطرابلسي' : 'Ex: Ali Trabelsi'}
                      className="w-full p-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-medium text-white placeholder-violet-300/40"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-violet-200/80 mb-1">
                      {isAr ? 'رقم الهاتف (اختياري)' : 'Téléphone (optionnel)'}
                    </label>
                    <input
                      type="tel"
                      value={newPartyPhone}
                      onChange={(e) => setNewPartyPhone(e.target.value)}
                      placeholder="Ex: 98 123 456"
                      className="w-full p-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-medium text-white placeholder-violet-300/40"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isCreatingParty}
                    onClick={() => setShowAddProducerForm(false)}
                    className="px-3 py-1.5 border border-violet-300/20 bg-white/[0.05] hover:bg-white/[0.1] text-violet-100 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={isCreatingParty}
                    onClick={handleCreateProducerNow}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isCreatingParty ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{isAr ? 'حفظ الفلاح' : 'Enregistrer le producteur'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Transport Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-violet-200/80 mb-1 flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 text-violet-300" />
                <span>{isAr ? 'ترقيم الشاحنة / المقطورة' : 'Matricule Véhicule / Remorque'}</span>
              </label>
              <input
                type="text"
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder="Ex: 154 TN 8900"
                className="w-full p-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-mono font-medium text-white placeholder-violet-300/40"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-violet-200/80 mb-1">
                {isAr ? 'السائق / الناقل' : 'Chauffeur / Livreur'}
              </label>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder={isAr ? 'مثال: اسم السائق' : 'Ex: Chauffeur agricole'}
                className="w-full p-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-medium text-white placeholder-violet-300/40"
              />
            </div>
          </div>

          {/* Weighing Section */}
          <div className="p-4 bg-white/[0.04] rounded-2xl border border-violet-300/12 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-violet-100 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-emerald-300" />
                <span>{isAr ? 'الوزن بالميزان (كيلوغرام)' : 'Pesée à la Bascule (Kilogrammes)'}</span>
              </span>
              <span className="text-[11px] text-violet-300/65 font-mono">
                {isAr ? 'الوحدة: كغ' : 'Unité: KG'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-violet-200/75 mb-1">
                  {t.grossWeight} *
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  value={grossWeight}
                  onChange={(e) => setGrossWeight(Number(e.target.value))}
                  required
                  className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-mono font-bold text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-violet-200/75 mb-1">
                  {isAr ? 'وزن الفارغ / الصناديق (كغ) *' : 'Tare Camion / Caisses (KG) *'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={tareWeight}
                  onChange={(e) => setTareWeight(Number(e.target.value))}
                  required
                  className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-mono font-bold text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-amber-200 mb-1">
                  {isAr ? 'الوزن الصافي للزيتون' : 'Poids Net des Olives'}
                </label>
                <div className="p-2.5 bg-amber-500/15 border border-amber-400/30 rounded-xl text-sm font-mono tabular-nums font-black text-amber-200 text-center">
                  {netWeight.toLocaleString()} {isAr ? 'كغ' : 'KG'}
                </div>
              </div>
            </div>
          </div>

          {/* Pricing Section */}
          <div className="p-4 bg-emerald-500/10 rounded-2xl border border-emerald-400/25 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-200 flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-emerald-300" />
                <span>{isAr ? 'تسعيرة العصر والمبلغ المطلوب' : 'Tarif de Trituration & Total à Payer'}</span>
              </span>
              <span className="text-[11px] font-mono text-emerald-300 font-bold">
                {isAr ? 'العملة: د.ت' : 'Devise: TND'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-bold text-violet-100 mb-1">
                  {isAr ? 'سعر العصر (د.ت / كغ) *' : 'Prix de Trituration (TND / KG) *'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={millingFeePerKg}
                    onChange={(e) => setMillingFeePerKg(Number(e.target.value))}
                    className="w-full p-2.5 bg-[#120f1e]/90 border border-emerald-400/35 rounded-xl text-sm font-mono font-black text-emerald-200"
                  />
                  <span className={`absolute ${isAr ? 'left-3' : 'right-3'} top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-violet-300/60`}>
                    {isAr ? 'د.ت/كغ' : 'TND/kg'}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-[#141022]/90 rounded-xl border border-emerald-400/25 text-center shadow-xs">
                <span className="text-[11px] font-extrabold text-violet-200/80 block uppercase">
                  {isAr ? 'المبلغ الجملي (احتساب تلقائي)' : 'Total à Payer (Calcul Automatique)'}
                </span>
                <span className="font-mono tabular-nums text-xl sm:text-2xl font-black text-emerald-300 block my-0.5">
                  {totalMillingFeeTnd.toFixed(3)} {t.currency}
                </span>
                <span className="text-[10px] text-violet-300/60 font-mono">
                  {netWeight} {isAr ? 'كغ' : 'kg'} × {Number(millingFeePerKg).toFixed(3)} {isAr ? 'د.ت/كغ' : 'TND/kg'}
                </span>
              </div>
            </div>
          </div>

          {/* Observations */}
          <div>
            <label className="block text-xs font-semibold text-violet-200/85 mb-1">
              {isAr ? 'ملاحظات / الصنف أو المنطقة (اختياري)' : 'Remarques / Parcelle (optionnel)'}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isAr ? 'مثال: صابة الصباح، شملالي...' : 'Ex: Récolte du matin, verger...'}
              className="w-full p-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-medium text-white placeholder-violet-300/40"
            />
          </div>

          {/* Direct Queue Assignment */}
          <div className="p-3.5 bg-white/[0.04] rounded-xl border border-violet-300/12 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-white block">
                {isAr
                  ? 'إحالة الدفعة مباشرة إلى طابور العصر؟'
                  : "Mettre directement en file d'attente de trituration ?"}
              </span>
              <span className="text-[11px] text-violet-300/65">
                {isAr
                  ? 'يجعل الدفعة جاهزة فوراً في وحدة العصر والطحن'
                  : 'Rend le lot immédiatement disponible dans le module Trituration'}
              </span>
            </div>
            <input
              type="checkbox"
              checked={sendDirectlyToQueue}
              onChange={(e) => setSendDirectlyToQueue(e.target.checked)}
              className="w-4 h-4 accent-violet-500 rounded cursor-pointer"
            />
          </div>

          {/* Buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-4 border-t border-violet-300/12 safe-area-bottom">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 border border-violet-300/20 hover:bg-white/[0.08] text-violet-100 rounded-full text-xs font-semibold transition cursor-pointer min-h-[44px] flex items-center justify-center"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto px-6 py-2.5 erp-pill-cta disabled:opacity-50 text-white rounded-full text-xs font-bold flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer min-h-[44px]"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{isAr ? 'جاري الحفظ...' : 'Enregistrement...'}</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>{isAr ? 'حفظ وإصدار وصل الاستلام' : 'Enregistrer & Émettre le Bon'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
