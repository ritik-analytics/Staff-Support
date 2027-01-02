import { useMemo } from 'react';
import { BarChart3, PieChart, TrendingUp } from 'lucide-react';
import { isWorkerActive } from '../../lib/onboardingApproval';
import { loadWorkerPayrollConfig } from '../../lib/payrollConfigStore';
import type { AttendanceRecord, Lang, SalarySlip, WorkerProfile, WorkerRequest } from '../../types';
import { formatINR } from '../ui/Primitives';

export function AdminAnalyticsPanel({
  lang,
  workers,
  attendance,
  requests,
  salarySlips,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  requests: WorkerRequest[];
  salarySlips: SalarySlip[];
}) {
  const activeCount = useMemo(() => workers.filter((w) => isWorkerActive(w)).length, [workers]);
  const monthKey = new Date().toISOString().slice(0, 7);

  // 14-day attendance trend
  const dailyTrend = useMemo(() => {
    const days: Array<{ date: string; shortLabel: string; present: number; pct: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const hits = attendance.filter(
        (a) => a.date === dateStr && (a.status === 'present' || a.status === 'half_day')
      ).length;
      const denom = Math.max(1, activeCount);
      days.push({
        date: dateStr,
        shortLabel: dateStr.slice(8),
        present: hits,
        pct: Math.min(100, Math.round((hits / denom) * 100)),
      });
    }
    return days;
  }, [attendance, activeCount]);

  // Site-wise Payroll & OT Spend (current month)
  const siteSpend = useMemo(() => {
    const map = new Map<string, { name: string; base: number; ot: number }>();
    workers.forEach((w) => {
      if (!map.has(w.siteId)) map.set(w.siteId, { name: w.siteName || w.siteId, base: 0, ot: 0 });
    });
    attendance
      .filter((a) => a.date.startsWith(monthKey))
      .forEach((a) => {
        const w = workers.find((x) => x.ownerId === a.ownerId);
        const sId = a.siteId || w?.siteId || 'site_sector18_plant';
        if (!map.has(sId)) map.set(sId, { name: a.siteName || sId, base: 0, ot: 0 });
        const row = map.get(sId)!;
        row.base += a.normalEarning || 0;
        row.ot += a.otEarning || 0;
      });
    const list = Array.from(map.values()).sort((a, b) => b.base + b.ot - (a.base + a.ot));
    const maxTotal = Math.max(1, ...list.map((x) => x.base + x.ot));
    return { list: list.slice(0, 5), maxTotal };
  }, [workers, attendance, monthKey]);

  // Advance Given vs Recovered (current month)
  const advanceStats = useMemo(() => {
    const given = requests
      .filter(
        (r) =>
          (r.requestType === 'advance' || r.requestType === 'urgent_money') &&
          r.status === 'approved' &&
          r.targetDate.startsWith(monthKey)
      )
      .reduce((s, r) => s + r.amount, 0);
    const recovered = salarySlips
      .filter((sl) => sl.monthKey === monthKey)
      .reduce((s, sl) => s + (sl.advanceDeduction || 0), 0);
    const pct = given > 0 ? Math.min(100, Math.round((recovered / given) * 100)) : 0;
    return { given, recovered, outstanding: Math.max(0, given - recovered), pct };
  }, [requests, salarySlips, monthKey]);

  // Pay Mode split
  const payModeStats = useMemo(() => {
    let fixed = 0;
    let daily = 0;
    workers.forEach((w) => {
      const cfg = loadWorkerPayrollConfig(w.ownerId);
      if (cfg.payMode === 'monthly_fixed' && cfg.fixedMonthlySalary > 0) fixed += 1;
      else daily += 1;
    });
    return { fixed, daily, total: Math.max(1, fixed + daily) };
  }, [workers]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Chart 1: 14-Day Attendance Trend */}
      <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'hi' ? '14 दिन की उपस्थिति ट्रेंड (%)' : '14-Day Attendance % Trend'}</span>
            </h3>
            <p className="text-xs text-slate-500">
              {lang === 'hi' ? 'सक्रिय वर्कर आधार पर दैनिक उपस्थिति' : 'Daily present + half-day rate across active crew'}
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
            {dailyTrend[dailyTrend.length - 1]?.pct || 0}% Today
          </span>
        </div>

        <div className="h-40 flex items-end justify-between gap-1.5 pt-4">
          {dailyTrend.map((d) => (
            <div key={d.date} className="flex-1 flex flex-col items-center gap-1 group h-full justify-end">
              <span className="text-[9px] font-mono text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                {d.pct}%
              </span>
              <div className="w-full max-w-[28px] bg-slate-100 rounded-t-md h-28 flex items-end overflow-hidden">
                <div
                  title={`${d.date}: ${d.present}/${activeCount} (${d.pct}%)`}
                  className={`w-full rounded-t-md transition-all ${
                    d.pct >= 75 ? 'bg-emerald-500' : d.pct >= 40 ? 'bg-amber-500' : 'bg-slate-300'
                  }`}
                  style={{ height: `${Math.max(4, d.pct)}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-500">{d.shortLabel}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Chart 2: Advance Recovery & Pay Mode Split */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5">
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <PieChart className="w-4 h-4 text-amber-600" />
            <span>{lang === 'hi' ? 'एडवांस वसूली (इस माह)' : 'Advance Recovery'}</span>
          </h3>
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल दिया गया' : 'Issued This Month'}</p>
              <p className="text-xl font-bold font-mono text-slate-900">{formatINR(advanceStats.given)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'वसूली' : 'Recovered'}</p>
              <p className="text-sm font-bold font-mono text-emerald-700">{advanceStats.pct}%</p>
            </div>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${advanceStats.pct}%` }}
            />
          </div>
          <p className="text-[11px] font-mono text-slate-500">
            {lang === 'hi' ? 'बाकी बैलेंस:' : 'Pending balance:'}{' '}
            <span className="font-semibold text-amber-700">{formatINR(advanceStats.outstanding)}</span>
          </p>
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-2">
          <p className="text-xs font-bold text-slate-800">
            {lang === 'hi' ? 'वेतन मोड विभाजन' : 'Pay Mode Composition'}
          </p>
          <div className="h-2.5 w-full rounded-full bg-slate-100 flex overflow-hidden">
            <div
              className="bg-sky-600 h-full"
              style={{ width: `${(payModeStats.fixed / payModeStats.total) * 100}%` }}
            />
            <div
              className="bg-[#0F1B2D] h-full"
              style={{ width: `${(payModeStats.daily / payModeStats.total) * 100}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-600 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-600" />
              Monthly Fixed ({payModeStats.fixed})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#0F1B2D]" />
              Daily Wage ({payModeStats.daily})
            </span>
          </div>
        </div>
      </div>

      {/* Chart 3: Site-wise Payroll + OT Spend */}
      <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-sky-600" />
            <span>
              {lang === 'hi'
                ? 'साइट-वार मासिक पेरोल व OT खर्च'
                : `Site-wise Payroll & OT Spend (${monthKey})`}
            </span>
          </h3>
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0F1B2D]" /> Base Wages
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Overtime (OT)
            </span>
          </div>
        </div>
        <div className="space-y-3">
          {siteSpend.list.length === 0 ? (
            <p className="text-xs text-slate-500">No attendance earnings recorded this month yet.</p>
          ) : (
            siteSpend.list.map((row) => {
              const total = row.base + row.ot;
              const basePct = (row.base / siteSpend.maxTotal) * 100;
              const otPct = (row.ot / siteSpend.maxTotal) * 100;
              return (
                <div key={row.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate">{row.name}</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {formatINR(total)}{' '}
                      <span className="text-amber-700 font-normal">({formatINR(row.ot)} OT)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 flex overflow-hidden">
                    <div className="bg-[#0F1B2D] h-full" style={{ width: `${basePct}%` }} />
                    <div className="bg-amber-500 h-full" style={{ width: `${otPct}%` }} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
