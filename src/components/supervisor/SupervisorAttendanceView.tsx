import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  IndianRupee,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import {
  getMonthDates,
  getWeekDates,
  loadSuperlaborState,
  recordSalaryPayment,
  recordWorkerAdvance,
  setWorkerExtraDay,
} from '../../lib/superlaborStore';
import type { AttendanceRecord, Lang, WorkerProfile } from '../../types';
import { BottomSheet, formatINR } from '../ui/Primitives';

type ViewGranularity = 'daily' | 'weekly' | 'monthly';

function formatMonthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

function formatDayShort(iso: string): { dayNum: string; weekDay: string; isSun: boolean } {
  const d = new Date(`${iso}T00:00:00`);
  return {
    dayNum: String(d.getDate()).padStart(2, '0'),
    weekDay: d.toLocaleDateString('en-IN', { weekday: 'short' }),
    isSun: d.getDay() === 0,
  };
}

export function SupervisorAttendanceView({
  lang,
  supervisorName,
  workers,
  attendance,
  onPunchAttendance,
}: {
  lang: Lang;
  supervisorName: string;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  onPunchAttendance: (input: {
    worker: WorkerProfile;
    date: string;
    status: AttendanceRecord['status'];
    punchIn: string;
    punchOut: string;
    dutyHours: number;
    otHours: number;
    supervisorName: string;
  }) => Promise<void>;
}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const nowDate = new Date();

  const [mode, setMode] = useState<ViewGranularity>('daily');
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [monthYear, setMonthYear] = useState({ year: nowDate.getFullYear(), month: nowDate.getMonth() });
  const [teamFilter, setTeamFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState<string | null>(null);

  // Selected worker opens Superlabor Page 8 (Date-by-Date Register) or Page 6-7 (Report)
  const [activeWorkerId, setActiveWorkerId] = useState<string | null>(null);
  const [reportMode, setReportMode] = useState<'week' | 'month' | null>(null);

  // Local Superlabor store mirror (triggers re-render on update)
  const [slVersion, setSlVersion] = useState(0);
  const slState = useMemo(() => loadSuperlaborState(), [slVersion]);

  // Inline modals/sheets
  const [otSheet, setOtSheet] = useState<{ worker: WorkerProfile; date: string; currentOt: number; currentStatus: AttendanceRecord['status'] } | null>(null);
  const [advSheet, setAdvSheet] = useState<{ worker: WorkerProfile; date: string; amount: string; note: string } | null>(null);
  const [multSheet, setMultSheet] = useState<{ worker: WorkerProfile; date: string; currentMult: number } | null>(null);
  const [paySheet, setPaySheet] = useState<{ worker: WorkerProfile; periodKey: string; defaultPay: number; defaultRecover: number; mode: 'cash' | 'upi' | 'bank' } | null>(null);
  const [toast, setToast] = useState('');

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2500);
  };

  const teams = useMemo(
    () => Array.from(new Set(workers.map((w) => w.teamId))).sort(),
    [workers]
  );

  const attMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendance.forEach((rec) => {
      map.set(`${rec.ownerId}_${rec.date}`, rec);
    });
    return map;
  }, [attendance]);

  const advMap = useMemo(() => {
    const map = new Map<string, number>();
    slState.advances.forEach((a) => {
      map.set(`${a.workerId}_${a.date}`, a.amount);
    });
    return map;
  }, [slState.advances]);

  const filteredWorkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workers.filter((w) => {
      if (teamFilter !== 'all' && w.teamId !== teamFilter) return false;
      if (!q) return true;
      return (
        w.fullName.toLowerCase().includes(q) ||
        w.employeeCode.toLowerCase().includes(q) ||
        w.mobile.toLowerCase().includes(q) ||
        w.designation.toLowerCase().includes(q)
      );
    });
  }, [workers, teamFilter, searchQuery]);

  const activeWorker = useMemo(
    () => workers.find((w) => w.ownerId === activeWorkerId) || null,
    [workers, activeWorkerId]
  );

  // Instant 1-tap attendance mark (NO punch in/out fields — saves directly to Firebase)
  const markAttendance = async (
    worker: WorkerProfile,
    date: string,
    status: AttendanceRecord['status'],
    otHours = 0
  ) => {
    const key = `${worker.ownerId}_${date}`;
    setSavingKey(key);
    try {
      const dutyHours = status === 'present' ? 8 : status === 'half_day' ? 4 : 0;
      await onPunchAttendance({
        worker,
        date,
        status,
        punchIn: status === 'absent' || status === 'weekly_off' ? '' : '08:00',
        punchOut: status === 'absent' || status === 'weekly_off' ? '' : status === 'half_day' ? '12:00' : '16:00',
        dutyHours,
        otHours: status === 'present' || status === 'half_day' ? otHours : 0,
        supervisorName,
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleMarkAllPresentToday = async () => {
    const targets = filteredWorkers.filter((w) => !attMap.has(`${w.ownerId}_${selectedDate}`));
    if (targets.length === 0) {
      flash(lang === 'hi' ? 'आज की सभी हाजिरी पहले ही दर्ज है' : 'Everyone is already marked');
      return;
    }
    setBatchBusy(`0/${targets.length}`);
    let done = 0;
    for (const w of targets) {
      try {
        await markAttendance(w, selectedDate, 'present', 0);
        done += 1;
      } catch {
        // continue remaining
      }
      setBatchBusy(`${done}/${targets.length}`);
    }
    setBatchBusy(null);
    flash(lang === 'hi' ? `${done} वर्कर उपस्थित चिह्नित हुए` : `Marked ${done} workers Present`);
  };

  const shiftMonth = (delta: number) => {
    setMonthYear((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const shiftDay = (delta: number) => {
    const d = new Date(`${selectedDate}T00:00:00`);
    d.setDate(d.getDate() + delta);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const computeSummary = (worker: WorkerProfile, dates: string[], periodKey: string) => {
    let present = 0;
    let half = 0;
    let absent = 0;
    let off = 0;
    let otHrs = 0;
    let extraDays = 0;
    let advanceTotal = 0;

    dates.forEach((dt) => {
      const rec = attMap.get(`${worker.ownerId}_${dt}`);
      const mult = slState.extraDays[`${worker.ownerId}_${dt}`] || 1;
      const adv = advMap.get(`${worker.ownerId}_${dt}`) || 0;
      advanceTotal += adv;
      if (!rec) return;
      if (rec.status === 'present') {
        present += 1;
        if (mult > 1) extraDays += mult - 1;
        otHrs += rec.otHours || 0;
      } else if (rec.status === 'half_day') {
        half += 1;
        otHrs += rec.otHours || 0;
      } else if (rec.status === 'absent') {
        absent += 1;
      } else if (rec.status === 'weekly_off') {
        off += 1;
      }
    });

    const presentPay = present * worker.dailyWage;
    const halfPay = half * Math.round(worker.dailyWage / 2);
    const extraPay = extraDays * worker.dailyWage;
    const otPay = Math.round(otHrs * worker.otRatePerHour);
    const grossSalary = presentPay + halfPay + extraPay + otPay;

    const matchingPayments = slState.salaryPayments.filter(
      (p) => p.workerId === worker.ownerId && p.periodKey === periodKey
    );
    const salaryPaid = matchingPayments.reduce((s, p) => s + p.salaryPaid, 0);
    const advanceRecovered = matchingPayments.reduce((s, p) => s + p.advanceRecovered, 0);
    const totalPaidOut = salaryPaid + advanceRecovered;
    const remainingAdvance = Math.max(0, advanceTotal - advanceRecovered);
    const netSalary = Math.max(0, grossSalary - remainingAdvance);
    const unpaidSalary = Math.max(0, grossSalary - salaryPaid - advanceRecovered);

    return {
      present,
      half,
      absent,
      off,
      otHrs,
      extraDays,
      totalWorkingDays: present + half * 0.5,
      presentPay,
      halfPay,
      extraPay,
      otPay,
      grossSalary,
      advanceTotal,
      salaryPaid,
      advanceRecovered,
      totalPaidOut,
      remainingAdvance,
      netSalary,
      unpaidSalary,
    };
  };

  // Daily global KPI summary (for Daily view)
  const dailyStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let ot = 0;
    let advance = 0;
    filteredWorkers.forEach((w) => {
      const rec = attMap.get(`${w.ownerId}_${selectedDate}`);
      if (rec?.status === 'present' || rec?.status === 'half_day') present += 1;
      else if (rec?.status === 'absent') absent += 1;
      ot += rec?.otHours || 0;
      advance += advMap.get(`${w.ownerId}_${selectedDate}`) || 0;
    });
    return { present, absent, ot, advance };
  }, [filteredWorkers, attMap, advMap, selectedDate]);

  // =========================================================================
  // REPORT VIEW (Exact Superlabor Pages 6 & 7: Net Salary & Settlement)
  // =========================================================================
  if (activeWorker && reportMode) {
    const dates =
      reportMode === 'month'
        ? getMonthDates(monthYear.year, monthYear.month)
        : getWeekDates(selectedDate);
    const periodKey =
      reportMode === 'month'
        ? `${monthYear.year}-${String(monthYear.month + 1).padStart(2, '0')}`
        : `W${dates[0]}`;
    const periodLabel =
      reportMode === 'month'
        ? formatMonthLabel(monthYear.year, monthYear.month)
        : `${dates[0]} → ${dates[6]}`;
    const sum = computeSummary(activeWorker, dates, periodKey);

    const handleDownloadReport = () => {
      downloadCsv(
        `svr-report-${activeWorker.employeeCode}-${periodKey}.csv`,
        ['Worker', 'Code', 'Site', 'Period', 'Present', 'Half Day', 'Absent', 'Off', 'Extra Days', 'OT Hrs', 'Gross', 'Advance', 'Net Salary', 'Paid', 'Unpaid'],
        [[
          activeWorker.fullName,
          activeWorker.employeeCode,
          activeWorker.siteName,
          periodLabel,
          sum.present,
          sum.half,
          sum.absent,
          sum.off,
          sum.extraDays,
          sum.otHrs,
          sum.grossSalary,
          sum.advanceTotal,
          sum.netSalary,
          sum.totalPaidOut,
          sum.unpaidSalary,
        ]]
      );
    };

    const handleShareReport = async () => {
      const text = [
        `SVR ENGINEERING — ${activeWorker.fullName} (${periodLabel})`,
        `Present: ${sum.present}d | Extra: +${sum.extraDays}d | Half: ${sum.half}d | Absent: ${sum.absent}d | OT: ${sum.otHrs}h`,
        `Gross: ${formatINR(sum.grossSalary)} | Advance: ${formatINR(sum.advanceTotal)}`,
        `Net Salary: ${formatINR(sum.netSalary)} | Unpaid: ${formatINR(sum.unpaidSalary)}`,
      ].join('\n');
      if (navigator.share) {
        try {
          await navigator.share({ title: `${activeWorker.fullName} Salary Report`, text });
          return;
        } catch {
          // fallback copy
        }
      }
      try {
        await navigator.clipboard.writeText(text);
        flash(lang === 'hi' ? 'रिपोर्ट कॉपी हो गई — WhatsApp पर पेस्ट करें' : 'Report copied to clipboard');
      } catch {
        handleDownloadReport();
      }
    };

    return (
      <div className="space-y-4">
        {/* Dark Superlabor Header */}
        <div className="bg-[#080D1A] text-white rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setReportMode(null)}
              className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{activeWorker.fullName}</p>
              <p className="text-[11px] text-slate-300 truncate uppercase">{activeWorker.siteName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleShareReport()}
            className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Share"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        {/* Week / Month Toggle */}
        <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl">
          {(['week', 'month'] as const).map((rm) => (
            <button
              key={rm}
              type="button"
              onClick={() => setReportMode(rm)}
              className={`min-h-[42px] rounded-xl text-sm font-semibold cursor-pointer transition-colors ${
                reportMode === rm ? 'bg-[#080D1A] text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              {rm === 'week' ? (lang === 'hi' ? 'सप्ताह' : 'Week') : lang === 'hi' ? 'महीना' : 'Month'}
            </button>
          ))}
        </div>

        {/* Period Switcher */}
        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => (reportMode === 'month' ? shiftMonth(-1) : shiftDay(-7))}
            className="w-9 h-9 rounded-xl border border-slate-200 bg-white flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-slate-900">{periodLabel}</span>
          <button
            type="button"
            onClick={() => (reportMode === 'month' ? shiftMonth(1) : shiftDay(7))}
            className="w-9 h-9 rounded-xl border border-slate-200 bg-white flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Hero Net Salary Card (Exact Page 6 gradient card!) */}
        <div className="rounded-3xl bg-gradient-to-br from-[#060919] via-[#0B1B5E] to-[#0A1344] text-white px-6 py-7 text-center shadow-lg">
          <p className="text-xs font-medium text-slate-200">
            {lang === 'hi' ? 'कुल देय वेतन (Net Salary)' : 'Net Salary'}
          </p>
          <p className="text-4xl font-extrabold tabular-nums mt-1.5 tracking-tight">
            {formatINR(sum.netSalary)}
          </p>
          <p className="text-xs mt-2 font-medium">
            <span className="text-rose-300">
              {lang === 'hi' ? 'बकाया:' : 'Unpaid:'} {formatINR(sum.unpaidSalary)}
            </span>
            <span className="mx-2 text-slate-400">·</span>
            <span className="text-amber-300">
              {lang === 'hi' ? 'एडवांस:' : 'Advance:'} {formatINR(sum.remainingAdvance)}
            </span>
          </p>
        </div>

        {/* 6-Tile Attendance Summary */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'हाजिरी सारांश' : 'Attendance Summary'}
          </h3>
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl bg-emerald-50 py-3 px-2">
              <p className="text-lg font-extrabold text-emerald-700 tabular-nums">{sum.present}</p>
              <p className="text-[11px] font-medium text-emerald-700">{lang === 'hi' ? 'उपस्थित' : 'Present'}</p>
            </div>
            <div className="rounded-xl bg-amber-50 py-3 px-2">
              <p className="text-lg font-extrabold text-amber-700 tabular-nums">{sum.half}</p>
              <p className="text-[11px] font-medium text-amber-700">{lang === 'hi' ? 'आधा दिन' : 'Half Day'}</p>
            </div>
            <div className="rounded-xl bg-rose-50 py-3 px-2">
              <p className="text-lg font-extrabold text-rose-700 tabular-nums">{sum.absent}</p>
              <p className="text-[11px] font-medium text-rose-700">{lang === 'hi' ? 'अनुपस्थित' : 'Absent'}</p>
            </div>
            <div className="rounded-xl bg-slate-100 py-3 px-2">
              <p className="text-lg font-extrabold text-slate-700 tabular-nums">{sum.off}</p>
              <p className="text-[11px] font-medium text-slate-600">{lang === 'hi' ? 'छुट्टी' : 'Off'}</p>
            </div>
            <div className="rounded-xl bg-amber-50 py-3 px-2">
              <p className="text-lg font-extrabold text-amber-800 tabular-nums">{sum.otHrs}</p>
              <p className="text-[11px] font-medium text-amber-800">{lang === 'hi' ? 'OT घंटे' : 'OT Hrs'}</p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 py-3 px-2">
              <p className="text-lg font-extrabold text-emerald-800 tabular-nums">+{sum.extraDays}</p>
              <p className="text-[11px] font-medium text-emerald-800">{lang === 'hi' ? 'एक्स्ट्रा दिन' : 'Extra Days'}</p>
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm">
            <span className="font-semibold text-slate-800">
              {lang === 'hi' ? 'कुल कार्य दिवस' : 'Total Working Days'}
            </span>
            <span className="font-extrabold text-slate-900 tabular-nums">{sum.totalWorkingDays}</span>
          </div>
        </div>

        {/* Salary Breakdown */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 text-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-1">
            {lang === 'hi' ? 'वेतन विवरण (Salary Breakdown)' : 'Salary Breakdown'}
          </h3>
          <div className="flex justify-between text-slate-600">
            <span>{lang === 'hi' ? 'उपस्थित वेतन' : 'Present Pay'}</span>
            <span className="tabular-nums font-medium">{formatINR(sum.presentPay)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>{lang === 'hi' ? 'आधा दिन वेतन' : 'Half Day Pay'}</span>
            <span className="tabular-nums font-medium">{formatINR(sum.halfPay)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>{lang === 'hi' ? 'एक्स्ट्रा दिन वेतन' : 'Extra Pay'}</span>
            <span className="tabular-nums font-medium">{formatINR(sum.extraPay)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>{lang === 'hi' ? 'ओवरटाइम वेतन' : 'Overtime Pay'}</span>
            <span className="tabular-nums font-medium">{formatINR(sum.otPay)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-slate-900">
            <span>{lang === 'hi' ? 'सकल वेतन (Gross)' : 'Gross Salary'}</span>
            <span className="tabular-nums">{formatINR(sum.grossSalary)}</span>
          </div>
          <div className="rounded-xl bg-emerald-50 px-3 py-2 flex justify-between text-emerald-800 font-semibold text-xs">
            <span>{lang === 'hi' ? 'दिया गया एडवांस' : 'Advance Credited'}</span>
            <span className="tabular-nums">+ {formatINR(sum.advanceTotal)}</span>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5 flex justify-between text-base font-extrabold text-slate-900">
            <span>{lang === 'hi' ? 'नेट सैलरी' : 'Net Salary'}</span>
            <span className="tabular-nums">{formatINR(sum.netSalary)}</span>
          </div>
          <div className="rounded-xl bg-amber-50 px-3 py-2 flex justify-between text-amber-900 font-semibold text-xs">
            <span>{lang === 'hi' ? 'शेष एडवांस' : 'Remaining Advance'}</span>
            <span className="tabular-nums">{formatINR(sum.remainingAdvance)}</span>
          </div>
        </div>

        {/* Payments Made & Outstanding */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 text-sm">
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'किया गया भुगतान (Payments Made)' : 'Payments Made'}
          </h3>
          <div className="flex justify-between text-slate-600">
            <span>{lang === 'hi' ? 'वेतन भुगतान' : 'Salary Paid'}</span>
            <span className="tabular-nums">{formatINR(sum.salaryPaid)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>{lang === 'hi' ? 'एडवांस कटौती' : 'Advance Recovered'}</span>
            <span className="tabular-nums">{formatINR(sum.advanceRecovered)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-100 font-bold text-slate-900">
            <span>{lang === 'hi' ? 'कुल भुगतान' : 'Total Paid Out'}</span>
            <span className="tabular-nums">{formatINR(sum.totalPaidOut)}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 text-sm">
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'बकाया राशि (Outstanding)' : 'Outstanding'}
          </h3>
          <div className="flex justify-between font-bold text-rose-700">
            <span>{lang === 'hi' ? 'बकाया वेतन' : 'Unpaid Salary'}</span>
            <span className="tabular-nums">{formatINR(sum.unpaidSalary)}</span>
          </div>
          <div className="rounded-xl bg-amber-50 px-3 py-2 flex justify-between text-amber-900 font-semibold text-xs">
            <span>{lang === 'hi' ? 'शेष एडवांस' : 'Remaining Advance'}</span>
            <span className="tabular-nums">{formatINR(sum.remainingAdvance)}</span>
          </div>
        </div>

        {/* Bottom Actions: Pay Salary + Download & Share */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() =>
              setPaySheet({
                worker: activeWorker,
                periodKey,
                defaultPay: sum.netSalary,
                defaultRecover: sum.remainingAdvance,
                mode: 'upi',
              })
            }
            className="w-full min-h-[50px] rounded-2xl bg-[#080D1A] hover:bg-[#131C33] text-white text-sm font-bold cursor-pointer"
          >
            {lang === 'hi' ? 'वेतन भुगतान दर्ज करें (Pay Salary)' : 'Pay Salary'}
          </button>
          <button
            type="button"
            onClick={handleDownloadReport}
            className="w-full min-h-[46px] rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{lang === 'hi' ? 'रिपोर्ट डाउनलोड / शेयर करें' : 'Download & Share Report'}</span>
          </button>
        </div>

        {toast ? (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-[#080D1A] text-white text-xs font-semibold px-4 py-2.5 rounded-full shadow-lg z-50">
            {toast}
          </div>
        ) : null}

        {/* Pay Salary Bottom Sheet -> Auto-logs to Cashbook */}
        <BottomSheet
          open={Boolean(paySheet)}
          title={lang === 'hi' ? 'वेतन भुगतान (Cashbook में ऑटो सेव)' : 'Pay Salary (Auto-logs to Cashbook)'}
          onClose={() => setPaySheet(null)}
        >
          {paySheet ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                recordSalaryPayment({
                  workerId: paySheet.worker.ownerId,
                  workerName: paySheet.worker.fullName,
                  siteId: paySheet.worker.siteId,
                  siteName: paySheet.worker.siteName,
                  periodKey: paySheet.periodKey,
                  salaryPaid: paySheet.defaultPay,
                  advanceRecovered: paySheet.defaultRecover,
                  date: todayIso,
                  mode: paySheet.mode,
                });
                setSlVersion((v) => v + 1);
                setPaySheet(null);
                flash(
                  lang === 'hi'
                    ? 'भुगतान दर्ज हुआ और Cashbook में ऑटो-सेव हो गया!'
                    : 'Payment recorded & auto-added to Cashbook!'
                );
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'भुगतान राशि (₹)' : 'Salary Paid (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={paySheet.defaultPay}
                  onChange={(e) =>
                    setPaySheet({ ...paySheet, defaultPay: Number(e.target.value || 0) })
                  }
                  className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'एडवांस कटौती (₹)' : 'Advance Recovered (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={paySheet.defaultRecover}
                  onChange={(e) =>
                    setPaySheet({ ...paySheet, defaultRecover: Number(e.target.value || 0) })
                  }
                  className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm tabular-nums"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['upi', 'cash', 'bank'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaySheet({ ...paySheet, mode: m })}
                    className={`min-h-[40px] rounded-xl text-xs font-bold uppercase border cursor-pointer ${
                      paySheet.mode === m
                        ? 'bg-[#080D1A] text-white border-[#080D1A]'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold cursor-pointer"
              >
                {lang === 'hi' ? 'भुगतान पक्का करें' : 'Confirm Payment'}
              </button>
            </form>
          ) : null}
        </BottomSheet>
      </div>
    );
  }

  // =========================================================================
  // WORKER DATE-BY-DATE REGISTER (Exact Superlabor Page 8 — NO PUNCH TIMES!)
  // =========================================================================
  if (activeWorker) {
    const dates =
      mode === 'weekly'
        ? getWeekDates(selectedDate)
        : getMonthDates(monthYear.year, monthYear.month);
    const periodKey =
      mode === 'weekly'
        ? `W${dates[0]}`
        : `${monthYear.year}-${String(monthYear.month + 1).padStart(2, '0')}`;
    const sum = computeSummary(activeWorker, dates, periodKey);

    return (
      <div className="space-y-4">
        <div className="bg-[#080D1A] text-white rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveWorkerId(null);
                setMode('daily');
              }}
              className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{activeWorker.fullName}</p>
              <p className="text-[11px] text-slate-300 font-mono truncate">
                {activeWorker.mobile || activeWorker.employeeCode} · {formatINR(activeWorker.dailyWage)}/d
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReportMode(mode === 'weekly' ? 'week' : 'month')}
            className="min-h-[36px] px-3 rounded-xl bg-amber-500 text-[#080D1A] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'रिपोर्ट' : 'Report'}</span>
          </button>
        </div>

        {/* Top 4 Stats Strip */}
        <div className="grid grid-cols-4 bg-white border border-slate-200 rounded-2xl divide-x divide-slate-100 text-center py-3">
          <div>
            <p className="text-lg font-extrabold text-emerald-700 tabular-nums">{sum.present + sum.extraDays}</p>
            <p className="text-[11px] text-emerald-700 font-medium">{lang === 'hi' ? 'उपस्थित' : 'Present'}</p>
          </div>
          <div>
            <p className="text-lg font-extrabold text-rose-700 tabular-nums">{sum.absent}</p>
            <p className="text-[11px] text-rose-700 font-medium">{lang === 'hi' ? 'अनुपस्थित' : 'Absent'}</p>
          </div>
          <div>
            <p className="text-lg font-extrabold text-amber-700 tabular-nums">{sum.otHrs}</p>
            <p className="text-[11px] text-amber-700 font-medium">OT</p>
          </div>
          <div>
            <p className="text-lg font-extrabold text-amber-800 tabular-nums">₹{sum.advanceTotal}</p>
            <p className="text-[11px] text-amber-800 font-medium">{lang === 'hi' ? 'एडवांस' : 'Advance'}</p>
          </div>
        </div>

        {/* Monthly / Weekly / Daily Toggle */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex bg-slate-100 p-1 rounded-2xl flex-1">
            {(['monthly', 'weekly', 'daily'] as ViewGranularity[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setMode(g);
                  if (g === 'daily') setActiveWorkerId(null);
                }}
                className={`flex-1 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer ${
                  mode === g ? 'bg-[#080D1A] text-white' : 'text-slate-600'
                }`}
              >
                {g === 'monthly'
                  ? lang === 'hi' ? 'मासिक' : 'Monthly'
                  : g === 'weekly'
                    ? lang === 'hi' ? 'साप्ताहिक' : 'Weekly'
                    : lang === 'hi' ? 'दैनिक' : 'Daily'}
              </button>
            ))}
          </div>
        </div>

        {/* Period Header + Open Report */}
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => (mode === 'weekly' ? shiftDay(-7) : shiftMonth(-1))}
            className="w-9 h-9 rounded-xl border border-slate-200 bg-white flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-slate-900">
            {mode === 'weekly'
              ? `${dates[0]} – ${dates[6]}`
              : formatMonthLabel(monthYear.year, monthYear.month)}
          </span>
          <button
            type="button"
            onClick={() => (mode === 'weekly' ? shiftDay(7) : shiftMonth(1))}
            className="w-9 h-9 rounded-xl border border-slate-200 bg-white flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setReportMode(mode === 'weekly' ? 'week' : 'month')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F1B2D] hover:underline cursor-pointer"
          >
            <BarChart3 className="w-4 h-4" />
            <span>{lang === 'hi' ? 'वेतन रिपोर्ट खोलें' : 'Open Report'}</span>
          </button>
        </div>

        {/* Date-by-Date 1-Tap Register */}
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {dates.map((dt) => {
            const { dayNum, weekDay, isSun } = formatDayShort(dt);
            const rec = attMap.get(`${activeWorker.ownerId}_${dt}`);
            const mult = slState.extraDays[`${activeWorker.ownerId}_${dt}`] || 1;
            const adv = advMap.get(`${activeWorker.ownerId}_${dt}`) || 0;
            const busy = savingKey === `${activeWorker.ownerId}_${dt}`;

            return (
              <div key={dt} className={`px-3 py-2.5 flex items-center gap-2 ${dt === todayIso ? 'bg-amber-50/40' : ''}`}>
                <div className="w-9 shrink-0 text-center">
                  <p className={`text-sm font-bold leading-none tabular-nums ${isSun ? 'text-rose-600' : 'text-slate-900'}`}>
                    {dayNum}
                  </p>
                  <p className={`text-[10px] mt-0.5 ${isSun ? 'text-rose-600' : 'text-slate-500'}`}>
                    {weekDay}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-1 flex-wrap">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (rec?.status === 'present') {
                        setMultSheet({ worker: activeWorker, date: dt, currentMult: mult });
                      } else {
                        void markAttendance(activeWorker, dt, 'present', rec?.otHours || 0);
                      }
                    }}
                    className={`min-w-[36px] h-9 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      rec?.status === 'present'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {rec?.status === 'present' ? mult : 'P'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void markAttendance(activeWorker, dt, 'half_day', rec?.otHours || 0)}
                    className={`min-w-[34px] h-9 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      rec?.status === 'half_day'
                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    ½
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void markAttendance(activeWorker, dt, 'absent', 0)}
                    className={`min-w-[34px] h-9 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      rec?.status === 'absent'
                        ? 'bg-rose-100 text-rose-700 border-rose-300'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setOtSheet({
                        worker: activeWorker,
                        date: dt,
                        currentOt: rec?.otHours || 0,
                        currentStatus: rec?.status === 'half_day' ? 'half_day' : 'present',
                      })
                    }
                    className={`min-w-[36px] h-9 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      rec && rec.otHours > 0
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {rec && rec.otHours > 0 ? `${rec.otHours}h` : 'OT'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void markAttendance(activeWorker, dt, 'weekly_off', 0)}
                    className={`min-w-[38px] h-9 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      rec?.status === 'weekly_off'
                        ? 'bg-slate-700 text-white border-slate-700'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    Off
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setAdvSheet({
                      worker: activeWorker,
                      date: dt,
                      amount: adv > 0 ? String(adv) : '',
                      note: '',
                    })
                  }
                  className={`min-w-[58px] h-9 px-2.5 rounded-lg text-xs font-bold border shrink-0 cursor-pointer tabular-nums ${
                    adv > 0
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {adv > 0 ? `₹${adv}` : 'Adv'}
                </button>
              </div>
            );
          })}
        </div>

        {/* Shared Sheets */}
        {renderSheets()}
      </div>
    );
  }

  function renderSheets() {
    return (
      <>
        <BottomSheet
          open={Boolean(otSheet)}
          title={lang === 'hi' ? 'ओवरटाइम (OT घंटे) जोड़ें' : 'Add Overtime Hours'}
          onClose={() => setOtSheet(null)}
        >
          {otSheet ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-600">
                <strong>{otSheet.worker.fullName}</strong> · {otSheet.date}
              </p>
              <div className="grid grid-cols-4 gap-2">
                {[0, 1, 2, 3, 4, 5, 6, 8].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={async () => {
                      await markAttendance(otSheet.worker, otSheet.date, otSheet.currentStatus, h);
                      setOtSheet(null);
                    }}
                    className={`min-h-[44px] rounded-xl text-sm font-bold border cursor-pointer ${
                      otSheet.currentOt === h
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-slate-50 text-slate-800 border-slate-200'
                    }`}
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </BottomSheet>

        <BottomSheet
          open={Boolean(multSheet)}
          title={lang === 'hi' ? 'एक्स्ट्रा दिन / डबल शिफ्ट' : 'Days Worked Multiplier'}
          onClose={() => setMultSheet(null)}
        >
          {multSheet ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">
                {lang === 'hi'
                  ? 'यदि वर्कर ने 1 से अधिक शिफ्ट/हाजिरी की है तो चुनें:'
                  : 'Select shift count if worker completed extra day(s):'}
              </p>
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setWorkerExtraDay(multSheet.worker.ownerId, multSheet.date, m);
                      setSlVersion((v) => v + 1);
                      setMultSheet(null);
                    }}
                    className={`min-h-[48px] rounded-xl text-base font-extrabold border cursor-pointer ${
                      multSheet.currentMult === m
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-800 border-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </BottomSheet>

        <BottomSheet
          open={Boolean(advSheet)}
          title={lang === 'hi' ? 'एडवांस दर्ज करें (Cashbook में ऑटो सेव)' : 'Record Advance (Auto-Cashbook)'}
          onClose={() => setAdvSheet(null)}
        >
          {advSheet ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                recordWorkerAdvance({
                  workerId: advSheet.worker.ownerId,
                  workerName: advSheet.worker.fullName,
                  siteId: advSheet.worker.siteId,
                  siteName: advSheet.worker.siteName,
                  date: advSheet.date,
                  amount: Number(advSheet.amount || 0),
                  note: advSheet.note || 'Site advance',
                });
                setSlVersion((v) => v + 1);
                setAdvSheet(null);
                flash(
                  lang === 'hi'
                    ? 'एडवांस सेव हुआ और Cashbook में जुड़ गया'
                    : 'Advance saved & synced to Cashbook'
                );
              }}
              className="space-y-4"
            >
              <p className="text-xs text-slate-600">
                <strong>{advSheet.worker.fullName}</strong> · {advSheet.date}
              </p>
              <div className="relative">
                <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="number"
                  min={0}
                  placeholder="500"
                  value={advSheet.amount}
                  onChange={(e) => setAdvSheet({ ...advSheet, amount: e.target.value })}
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 text-sm font-bold tabular-nums"
                />
              </div>
              <input
                type="text"
                placeholder={lang === 'hi' ? 'नोट (वैकल्पिक)' : 'Note (optional)'}
                value={advSheet.note}
                onChange={(e) => setAdvSheet({ ...advSheet, note: e.target.value })}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    recordWorkerAdvance({
                      workerId: advSheet.worker.ownerId,
                      workerName: advSheet.worker.fullName,
                      siteId: advSheet.worker.siteId,
                      siteName: advSheet.worker.siteName,
                      date: advSheet.date,
                      amount: 0,
                    });
                    setSlVersion((v) => v + 1);
                    setAdvSheet(null);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-red-200 text-red-700 text-xs font-semibold cursor-pointer"
                >
                  {lang === 'hi' ? 'हटाएं' : 'Clear'}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[#080D1A] text-white text-sm font-bold cursor-pointer"
                >
                  {lang === 'hi' ? 'एडवांस सेव करें' : 'Save Advance'}
                </button>
              </div>
            </form>
          ) : null}
        </BottomSheet>
      </>
    );
  }

  // =========================================================================
  // DAILY ALL-WORKERS SUPERLABOR REGISTER (NO PUNCH IN/OUT FIELDS!)
  // =========================================================================
  return (
    <div className="space-y-4">
      {/* Superlabor Dark Header Strip */}
      <div className="bg-[#080D1A] text-white rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">
              {lang === 'hi' ? 'हाजिरी रजिस्टर' : 'Attendance'}
            </h2>
            <p className="text-[11px] text-slate-300">
              {lang === 'hi'
                ? '1-टैप P / ½ / A / OT / Off / Adv — सीधे वर्कर ऐप में लाइव अपडेट'
                : '1-tap P / ½ / A / OT / Off / Adv — live sync to SVR Labour'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftDay(-1)}
              className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="h-8 rounded-lg bg-white/10 border border-white/20 px-2 text-xs font-mono text-white"
            />
            <button
              type="button"
              onClick={() => shiftDay(1)}
              className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4 Summary Pills inside Dark Header */}
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="bg-white/10 rounded-xl py-2">
            <p className="text-lg font-extrabold text-emerald-400 tabular-nums">{dailyStats.present}</p>
            <p className="text-[10px] text-slate-300">{lang === 'hi' ? 'उपस्थित' : 'Present'}</p>
          </div>
          <div className="bg-white/10 rounded-xl py-2">
            <p className="text-lg font-extrabold text-rose-400 tabular-nums">{dailyStats.absent}</p>
            <p className="text-[10px] text-slate-300">{lang === 'hi' ? 'अनुपस्थित' : 'Absent'}</p>
          </div>
          <div className="bg-white/10 rounded-xl py-2">
            <p className="text-lg font-extrabold text-amber-300 tabular-nums">{dailyStats.ot}h</p>
            <p className="text-[10px] text-slate-300">OT</p>
          </div>
          <div className="bg-white/10 rounded-xl py-2">
            <p className="text-lg font-extrabold text-amber-200 tabular-nums">₹{dailyStats.advance}</p>
            <p className="text-[10px] text-slate-300">{lang === 'hi' ? 'एडवांस' : 'Advance'}</p>
          </div>
        </div>

        {/* Search inside Dark Header */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang === 'hi' ? 'वर्कर नाम, फोन या ID खोजें...' : 'Search labors...'}
            className="w-full h-10 pl-9 pr-8 rounded-xl bg-white/10 border border-white/10 text-sm text-white placeholder:text-slate-400 outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Team Filter + Mark All Present */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {teams.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => setTeamFilter('all')}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                  teamFilter === 'all' ? 'bg-[#080D1A] text-white border-[#080D1A]' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {lang === 'hi' ? 'सभी' : 'All'} ({workers.length})
              </button>
              {teams.map((tm) => (
                <button
                  key={tm}
                  type="button"
                  onClick={() => setTeamFilter(tm)}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                    teamFilter === tm ? 'bg-[#080D1A] text-white border-[#080D1A]' : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {tm}
                </button>
              ))}
            </>
          ) : null}
        </div>

        <button
          type="button"
          disabled={Boolean(batchBusy) || filteredWorkers.length === 0}
          onClick={() => void handleMarkAllPresentToday()}
          className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <CheckCheck className="w-4 h-4" />
          <span>
            {batchBusy
              ? batchBusy
              : lang === 'hi'
                ? 'सभी शेष को P लगाएं'
                : 'Mark All Pending P'}
          </span>
        </button>
      </div>

      {/* Superlabor 1-Tap Worker Rows */}
      {filteredWorkers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          {lang === 'hi'
            ? 'कोई वर्कर नहीं मिला। Labors टैब से नया वर्कर जोड़ें।'
            : 'No labors found. Add workers from the Labors tab.'}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {filteredWorkers.map((worker) => {
            const rec = attMap.get(`${worker.ownerId}_${selectedDate}`);
            const mult = slState.extraDays[`${worker.ownerId}_${selectedDate}`] || 1;
            const adv = advMap.get(`${worker.ownerId}_${selectedDate}`) || 0;
            const busy = savingKey === `${worker.ownerId}_${selectedDate}`;

            return (
              <div key={worker.ownerId} className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveWorkerId(worker.ownerId);
                      setMode('monthly');
                    }}
                    className="text-left min-w-0 flex-1 cursor-pointer group"
                  >
                    <p className="text-sm font-bold text-slate-900 group-hover:text-amber-700 truncate">
                      {worker.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      {worker.employeeCode} · {worker.designation} · {formatINR(worker.dailyWage)}/d
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveWorkerId(worker.ownerId);
                      setReportMode('month');
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'रिपोर्ट' : 'Report'}</span>
                  </button>
                </div>

                {/* 1-Tap P / ½ / A / OT / Off / Adv Strip */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (rec?.status === 'present') {
                        setMultSheet({ worker, date: selectedDate, currentMult: mult });
                      } else {
                        void markAttendance(worker, selectedDate, 'present', rec?.otHours || 0);
                      }
                    }}
                    className={`min-w-[42px] h-9 px-2.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      rec?.status === 'present'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                    }`}
                  >
                    {rec?.status === 'present' ? (mult > 1 ? mult : 'P (1)') : 'P'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void markAttendance(worker, selectedDate, 'half_day', rec?.otHours || 0)}
                    className={`min-w-[38px] h-9 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      rec?.status === 'half_day'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                    }`}
                  >
                    ½
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void markAttendance(worker, selectedDate, 'absent', 0)}
                    className={`min-w-[38px] h-9 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      rec?.status === 'absent'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                    }`}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setOtSheet({
                        worker,
                        date: selectedDate,
                        currentOt: rec?.otHours || 0,
                        currentStatus: rec?.status === 'half_day' ? 'half_day' : 'present',
                      })
                    }
                    className={`min-w-[40px] h-9 px-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      rec && rec.otHours > 0
                        ? 'bg-amber-100 text-amber-900 border-amber-400'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {rec && rec.otHours > 0 ? `+${rec.otHours}h` : 'OT'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void markAttendance(worker, selectedDate, 'weekly_off', 0)}
                    className={`min-w-[42px] h-9 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      rec?.status === 'weekly_off'
                        ? 'bg-slate-700 text-white border-slate-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Off
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAdvSheet({
                        worker,
                        date: selectedDate,
                        amount: adv > 0 ? String(adv) : '',
                        note: '',
                      })
                    }
                    className={`ml-auto min-w-[60px] h-9 px-2.5 rounded-lg text-xs font-bold border cursor-pointer tabular-nums ${
                      adv > 0
                        ? 'bg-amber-100 text-amber-900 border-amber-400'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                    }`}
                  >
                    {adv > 0 ? `₹${adv}` : 'Adv'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {toast ? (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-[#080D1A] text-white text-xs font-semibold px-4 py-2.5 rounded-full shadow-lg z-50">
          {toast}
        </div>
      ) : null}

      {renderSheets()}
    </div>
  );
}
