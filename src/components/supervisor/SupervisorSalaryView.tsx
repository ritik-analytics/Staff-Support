import { useEffect, useMemo, useState } from 'react';
import { Download, Receipt, Send } from 'lucide-react';
import type { AttendanceRecord, Lang, SalarySlip, WorkerProfile, WorkerRequest } from '../../types';
import { formatINR, SectionHeader, StatusText } from '../ui/Primitives';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatMonthLabel(monthKey: string): string {
  const [yr, mo] = monthKey.split('-');
  const idx = Number(mo) - 1;
  if (idx >= 0 && idx < 12) return `${MONTH_NAMES[idx]} ${yr}`;
  return monthKey;
}

export function SupervisorSalaryView({
  lang,
  workers,
  attendance,
  requests,
  salarySlips,
  onPublishSlip,
  onExportCsv,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  requests: WorkerRequest[];
  salarySlips: SalarySlip[];
  onPublishSlip: (input: {
    worker: WorkerProfile;
    monthKey: string;
    monthLabel: string;
    presentDays: number;
    halfDays: number;
    absentDays: number;
    totalWorkingHours: number;
    totalOtHours: number;
    baseSalary: number;
    otAmount: number;
    advanceDeduction: number;
    otherDeductions: number;
    paymentStatus: 'pending' | 'paid';
    paymentDate: string;
    paymentReference: string;
  }) => Promise<void>;
  onExportCsv?: () => void;
}) {
  const [selectedUid, setSelectedUid] = useState(workers[0]?.ownerId || '');
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [otherDeductions, setOtherDeductions] = useState('0');
  const [paymentStatus, setPaymentStatus] = useState<'pending' | 'paid'>('pending');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentReference, setPaymentReference] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!selectedUid && workers[0]?.ownerId) {
      setSelectedUid(workers[0].ownerId);
    }
  }, [selectedUid, workers]);

  const activeWorker = useMemo(
    () => workers.find((w) => w.ownerId === selectedUid) || workers[0],
    [workers, selectedUid]
  );

  const tally = useMemo(() => {
    if (!activeWorker) {
      return {
        presentDays: 0,
        halfDays: 0,
        absentDays: 0,
        totalWorkingHours: 0,
        totalOtHours: 0,
        baseSalary: 0,
        otAmount: 0,
        advanceDeduction: 0,
      };
    }
    const monthAtt = attendance.filter(
      (a) => a.ownerId === activeWorker.ownerId && a.date.startsWith(monthKey)
    );
    const presentDays = monthAtt.filter((a) => a.status === 'present').length;
    const halfDays = monthAtt.filter((a) => a.status === 'half_day').length;
    const absentDays = monthAtt.filter((a) => a.status === 'absent').length;
    const totalWorkingHours = monthAtt.reduce((s, a) => s + a.dutyHours, 0);
    const totalOtHours = monthAtt.reduce((s, a) => s + a.otHours, 0);
    const baseSalary = monthAtt.reduce((s, a) => s + a.normalEarning, 0);
    const otAmount = monthAtt.reduce((s, a) => s + a.otEarning, 0);

    const advanceDeduction = requests
      .filter(
        (r) =>
          r.ownerId === activeWorker.ownerId &&
          (r.requestType === 'advance' || r.requestType === 'urgent_money') &&
          r.status === 'approved' &&
          r.targetDate.startsWith(monthKey)
      )
      .reduce((s, r) => s + r.amount, 0);

    return {
      presentDays,
      halfDays,
      absentDays,
      totalWorkingHours,
      totalOtHours,
      baseSalary,
      otAmount,
      advanceDeduction,
    };
  }, [activeWorker, attendance, requests, monthKey]);

  const gross = tally.baseSalary + tally.otAmount;
  const netPayable = Math.max(
    0,
    gross - tally.advanceDeduction - Math.max(0, Number(otherDeductions || 0))
  );

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorker) return;
    setBusy(true);
    try {
      await onPublishSlip({
        worker: activeWorker,
        monthKey,
        monthLabel: formatMonthLabel(monthKey),
        presentDays: tally.presentDays,
        halfDays: tally.halfDays,
        absentDays: tally.absentDays,
        totalWorkingHours: tally.totalWorkingHours,
        totalOtHours: tally.totalOtHours,
        baseSalary: tally.baseSalary,
        otAmount: tally.otAmount,
        advanceDeduction: tally.advanceDeduction,
        otherDeductions: Math.max(0, Number(otherDeductions || 0)),
        paymentStatus,
        paymentDate,
        paymentReference: paymentReference || (paymentStatus === 'paid' ? 'UTR-PAID' : 'PENDING-CYCLE'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'मासिक सैलरी स्लिप जनरेटर' : 'Monthly Salary Slip Generator'}
        subtitle={
          lang === 'hi'
            ? 'हाजिरी व एडवांस से स्वतः गणना होकर लेबर के SVR Labour ऐप में तुरंत दिखेगी'
            : 'Auto-calculates from live attendance & approved advances and publishes straight to SVR Labour'
        }
        action={
          onExportCsv ? (
            <button
              type="button"
              onClick={onExportCsv}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'पेरोल CSV' : 'Export Payroll CSV'}</span>
            </button>
          ) : undefined
        }
      />

      {!activeWorker ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-sm text-slate-500">
          {lang === 'hi' ? 'पहले साइट पर कोई वर्कर जोड़ें।' : 'Add a site worker first to generate slips.'}
        </div>
      ) : (
        <form
          onSubmit={handlePublish}
          className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {lang === 'hi' ? 'वर्कर चुनें' : 'Select Worker'}
              </label>
              <select
                value={activeWorker.ownerId}
                onChange={(e) => setSelectedUid(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                {workers.map((w) => (
                  <option key={w.ownerId} value={w.ownerId}>
                    {w.fullName} ({w.employeeCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {lang === 'hi' ? 'माह चुनें' : 'Month'}
              </label>
              <input
                type="month"
                required
                value={monthKey}
                onChange={(e) => setMonthKey(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'उपस्थित / आधा' : 'Present / Half'}</p>
              <p className="text-lg font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                {tally.presentDays}d / {tally.halfDays}h
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल घंटे + OT' : 'Hours + OT'}</p>
              <p className="text-lg font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                {tally.totalWorkingHours}h (+{tally.totalOtHours}h)
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'एडवांस कटौती' : 'Advance Ded.'}</p>
              <p className="text-lg font-bold font-mono text-red-700 mt-0.5 tabular-nums">
                {formatINR(tally.advanceDeduction)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'शुद्ध देय (Net)' : 'Net Payable'}</p>
              <p className="text-lg font-bold font-mono text-emerald-700 mt-0.5 tabular-nums">
                {formatINR(netPayable)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'अन्य कटौती (₹)' : 'Other Deductions (₹)'}
              </label>
              <input
                type="number"
                min={0}
                value={otherDeductions}
                onChange={(e) => setOtherDeductions(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'भुगतान स्थिति' : 'Payment Status'}
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as 'pending' | 'paid')}
                className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="pending">{lang === 'hi' ? 'लंबित (Pending)' : 'Pending'}</option>
                <option value="paid">{lang === 'hi' ? 'भुगतान हो गया (Paid)' : 'Paid'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'भुगतान तिथि' : 'Payment Date'}
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'UTR / रेफरेंस' : 'UTR / Reference'}
              </label>
              <input
                type="text"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="UTR6339..."
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <Send className="w-4 h-4 text-amber-400" />
            <span>
              {busy
                ? '...'
                : lang === 'hi'
                  ? 'सैलरी स्लिप जारी करें'
                  : 'Publish Salary Slip to Worker'}
            </span>
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-slate-500" />
          <span>{lang === 'hi' ? 'जारी की गई स्लिप्स' : 'Published Site Salary Slips'}</span>
        </h3>
        {salarySlips.length === 0 ? (
          <p className="text-sm text-slate-500">
            {lang === 'hi' ? 'अभी कोई स्लिप जारी नहीं हुई है।' : 'No salary slips published yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {salarySlips.slice(0, 12).map((slip) => {
              const w = workers.find((x) => x.ownerId === slip.ownerId);
              return (
                <li
                  key={`${slip.ownerId}_${slip.id}`}
                  className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {w?.fullName || 'Worker'} · {slip.monthLabel}
                    </p>
                    <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                      Net {formatINR(slip.netPayable)} · {slip.presentDays}P / {slip.halfDays}H · +
                      {slip.totalOtHours}h OT · {slip.paymentReference}
                    </p>
                  </div>
                  <StatusText status={slip.paymentStatus === 'paid' ? 'approved' : 'pending'} lang={lang} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
