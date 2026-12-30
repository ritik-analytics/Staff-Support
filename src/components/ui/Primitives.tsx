import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  HardHat,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import type { Lang } from '../../types';
import { getStatusLabel } from '../../lib/i18n';

export function ImageWithFallback({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F1B2D] via-[#1B2D47] to-[#294163] text-white/90 ${className}`}
        role="img"
        aria-label={alt}
      >
        <HardHat className="w-7 h-7 mb-1.5 text-amber-400" />
        {fallbackTitle ? (
          <span className="text-xs font-medium text-white/80 px-2 text-center">{fallbackTitle}</span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function StatusText({ status, lang }: { status: string; lang: Lang }) {
  const label = getStatusLabel(status, lang);
  let colorClass = 'text-slate-600';
  let Icon = Clock;

  if (['approved', 'confirmed', 'resolved', 'paid', 'present', 'verified'].includes(status)) {
    colorClass = 'text-emerald-700';
    Icon = CheckCircle2;
  } else if (['rejected', 'absent', 'cancelled'].includes(status)) {
    colorClass = 'text-red-700';
    Icon = XCircle;
  } else if (['escalated'].includes(status)) {
    colorClass = 'text-amber-800';
    Icon = ShieldAlert;
  } else if (['ready', 'submitted_to_officer', 'under_independent_review'].includes(status)) {
    colorClass = 'text-blue-700';
    Icon = AlertCircle;
  } else if (['pending', 'open', 'in_review', 'half_day'].includes(status)) {
    colorClass = 'text-amber-700';
    Icon = Clock;
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div className="min-w-0">
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
          {title}
        </h2>
        {subtitle ? <p className="text-sm text-slate-600 mt-1">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function InfoBanner({
  text,
  tone = 'neutral',
}: {
  text: string;
  tone?: 'neutral' | 'amber' | 'navy' | 'red';
}) {
  const styles = {
    neutral: 'bg-slate-100 text-slate-700 border-slate-200/80',
    amber: 'bg-amber-50 text-amber-950 border-amber-200/90',
    navy: 'bg-[#0F1B2D] text-slate-100 border-[#0F1B2D]',
    red: 'bg-red-50 text-red-900 border-red-200/90',
  };
  return (
    <div className={`rounded-2xl border px-4 py-3.5 text-sm leading-relaxed ${styles[tone]}`}>
      {text}
    </div>
  );
}

export function BottomSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative w-full sm:max-w-lg max-h-[88vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 overflow-hidden flex flex-col animate-sheet-up"
      >
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mt-3 sm:hidden" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900 truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ToastNotice({
  notice,
  onClose,
}: {
  notice: { text: string; tone: 'success' | 'error' } | null;
  onClose: () => void;
}) {
  if (!notice) return null;
  const cls =
    notice.tone === 'success'
      ? 'bg-[#0F1B2D] text-white border-slate-800'
      : 'bg-red-700 text-white border-red-800';
  return (
    <div
      role="status"
      className={`fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium animate-sheet-up ${cls}`}
    >
      <span className="leading-snug">{notice.text}</span>
      <button
        type="button"
        onClick={onClose}
        className="shrink-0 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-white/15"
        aria-label="Dismiss"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function LanguageSwitcher({
  lang,
  onSelectLang,
  fullWidth = false,
}: {
  lang: Lang;
  onSelectLang: (next: Lang) => void;
  fullWidth?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="Language selection"
      className={`inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0 ${
        fullWidth ? 'w-full grid grid-cols-2' : ''
      }`}
    >
      <button
        type="button"
        onClick={() => onSelectLang('en')}
        aria-pressed={lang === 'en'}
        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
          lang === 'en'
            ? 'bg-[#0F1B2D] text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        English
      </button>
      <button
        type="button"
        onClick={() => onSelectLang('hi')}
        aria-pressed={lang === 'hi'}
        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
          lang === 'hi'
            ? 'bg-[#0F1B2D] text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        हिन्दी
      </button>
    </div>
  );
}
