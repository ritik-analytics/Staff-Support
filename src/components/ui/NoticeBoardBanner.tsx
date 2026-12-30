import { useEffect, useState } from 'react';
import { Megaphone, Pin, X } from 'lucide-react';
import {
  filterNoticesForRole,
  loadBroadcastNotices,
  syncBroadcastNoticesFromCloud,
  type BroadcastNotice,
  type NoticeCategory,
} from '../../lib/noticeBoardStore';
import type { Lang } from '../../types';

const CATEGORY_STYLES: Record<NoticeCategory, { bg: string; badge: string; en: string; hi: string }> = {
  urgent: {
    bg: 'bg-red-50 border-red-200',
    badge: 'bg-red-600 text-white',
    en: 'Urgent',
    hi: 'अति आवश्यक',
  },
  safety: {
    bg: 'bg-amber-50 border-amber-200',
    badge: 'bg-amber-600 text-white',
    en: 'Safety',
    hi: 'सुरक्षा',
  },
  shift: {
    bg: 'bg-sky-50 border-sky-200',
    badge: 'bg-sky-700 text-white',
    en: 'Shift',
    hi: 'शिफ्ट',
  },
  payroll: {
    bg: 'bg-emerald-50 border-emerald-200',
    badge: 'bg-emerald-700 text-white',
    en: 'Payroll',
    hi: 'वेतन',
  },
  general: {
    bg: 'bg-slate-50 border-slate-200',
    badge: 'bg-[#0F1B2D] text-white',
    en: 'Notice',
    hi: 'सूचना',
  },
};

export function NoticeBoardBanner({
  lang,
  role,
  siteId,
}: {
  lang: Lang;
  role: 'worker' | 'supervisor';
  siteId?: string;
}) {
  const [notices, setNotices] = useState<BroadcastNotice[]>(() =>
    filterNoticesForRole(loadBroadcastNotices(), role, siteId)
  );
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    void syncBroadcastNoticesFromCloud().then((all) => {
      if (active) {
        setNotices(filterNoticesForRole(all, role, siteId));
      }
    });
    return () => {
      active = false;
    };
  }, [role, siteId]);

  const visible = notices.filter((n) => n.pinned || !dismissedIds.includes(n.id)).slice(0, 3);
  if (visible.length === 0) return null;

  return (
    <div className="space-y-2">
      {visible.map((n) => {
        const st = CATEGORY_STYLES[n.category] || CATEGORY_STYLES.general;
        return (
          <div
            key={n.id}
            className={`rounded-2xl border p-3.5 sm:p-4 flex items-start justify-between gap-3 ${st.bg}`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Megaphone className="w-4 h-4 text-[#0F1B2D] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${st.badge}`}>
                    {lang === 'hi' ? st.hi : st.en}
                  </span>
                  {n.pinned ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-600">
                      <Pin className="w-3 h-3" />
                      {lang === 'hi' ? 'पिन किया गया' : 'Pinned'}
                    </span>
                  ) : null}
                  <p className="text-sm font-bold text-slate-900 truncate">{n.title}</p>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 mt-1 leading-relaxed">{n.message}</p>
              </div>
            </div>
            {!n.pinned ? (
              <button
                type="button"
                onClick={() => setDismissedIds((prev) => [...prev, n.id])}
                className="p-1 text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-4 h-4" />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
