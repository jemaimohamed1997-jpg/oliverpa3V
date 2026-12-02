import React from 'react';

const STYLE_MAP: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TRIAL: 'bg-sky-50 text-sky-700 border-sky-200',
  TRIALING: 'bg-sky-50 text-sky-700 border-sky-200',
  PAST_DUE: 'bg-amber-50 text-amber-800 border-amber-200',
  SUSPENDED: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  EXPIRED: 'bg-rose-50 text-rose-700 border-rose-200',
  ARCHIVED: 'bg-slate-100 text-slate-600 border-slate-200',
  NEW: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  CONTACTED: 'bg-amber-50 text-amber-800 border-amber-200',
  QUALIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  HIGH: 'bg-rose-50 text-rose-700 border-rose-200',
  CRITICAL: 'bg-rose-100 text-rose-900 border-rose-300',
  WARN: 'bg-amber-50 text-amber-800 border-amber-200',
  INFO: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const StatusBadge: React.FC<{ value?: string | null }> = ({ value }) => {
  const key = String(value || 'INFO').toUpperCase();
  const cls = STYLE_MAP[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-mono font-semibold uppercase tracking-wide ${cls}`}
    >
      {key}
    </span>
  );
};
