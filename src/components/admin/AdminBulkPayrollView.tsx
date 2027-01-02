import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  MessageCircle,
  Play,
  Unlock,
  Upload,
} from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import { loadExtendedProfile } from '../../lib/employeeProfileStore';
import {
  getPayrollLock,
  loadEnterpriseV3State,
  saveEnterpriseV3State,
  type PayrollMonthLock,
} from '../../lib/enterpriseV3Store';
import { isWorkerActive } from '../../lib/onboardingApproval';
import { loadWorkerPayrollConfig } from '../../lib/payrollConfigStore';
import { downloadSalarySlipPdf } from '../../lib/salaryPdfGenerator';
import {
  buildSalaryCreditWhatsAppMessage,
  openWhatsAppMessage,
} from '../../lib/whatsappShare';
import type {
  AttendanceRecord,
  Lang,
  SalarySlip,
  WorkerComplaint,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { formatINR } from '../ui/Primitives';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatMonthLabel(monthKey: string): string {
  const [yr, mo] = monthKey.split('-');
  const idx = Number(mo) - 1;
  return idx >= 0 && idx < 12 ? `${MONTH_NAMES[idx]} ${yr}` : monthKey;
}

interface ComputedPayrollRow {
  worker: WorkerProfile;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  totalWorkingHours: number;
  totalOtHours: number;
  baseSalary: number;
  otAmount: number;
  bonus: number;
  grossSalary: number;
  advanceDeduction: number;
  netPayable: number;
  isFixed: boolean;
  existingSlip?: SalarySlip;
}

export function AdminBulkPayrollView({
  lang,
  workers,
  attendance,
  requests,
  complaints = [],
  salarySlips,
  onPublishSlip,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  requests: WorkerRequest[];
  complaints?: WorkerComplaint[];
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
}) {
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [utrPreview, setUtrPreview] = useState<Array<{ empCode: string; worker?: WorkerProfile; utr: string; date: string; duplicate?: boolean }>>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [lockTick, setLockTick] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const monthLabel = formatMonthLabel(monthKey);
  const monthLock: PayrollMonthLock = useMemo(() => {
    void lockTick;
    return getPayrollLock(monthKey);
  }, [monthKey, lockTick]);
  const isLocked = monthLock.status === 'locked';

  const persistLock = async (updatedLock: PayrollMonthLock) => {
    const state = loadEnterpriseV3State();
    await saveEnterpriseV3State({
      ...state,
      payrollLocks: {
        ...state.payrollLocks,
        [monthKey]: updatedLock,
      },
    });
    setLockTick((n) => n + 1);
  };

  const handleBonusChange = async (workerId: string, val: number) => {
    if (isLocked) return;
    await persistLock({
      ...monthLock,
      bonusByWorker: {
        ...monthLock.bonusByWorker,
        [workerId]: Math.max(0, Number(val) || 0),
      },
    });
  };

  const handleLockPayroll = async () => {
    await persistLock({
      ...monthLock,
      status: 'locked',
      lockedBy: 'Admin Finance',
      lockedAt: new Date().toISOString(),
    });
    setStatusMsg(`Payroll ${monthLabel} LOCKED after approval.`);
  };

  const handleUnlockPayroll = async () => {
    const reason = window.prompt('Enter mandatory reason to unlock approved payroll:');
    if (!reason || !reason.trim()) return;
    await persistLock({
      ...monthLock,
      status: 'draft',
      reopenHistory: [
        { actor: 'Admin Finance', reason: reason.trim(), timestamp: new Date().toISOString() },
        ...(monthLock.reopenHistory || []),
      ],
    });
    setStatusMsg(`Payroll ${monthLabel} unlocked for revision.`);
  };

  const salaryDisputes = useMemo(
    () => complaints.filter((c) => c.category === 'salary_problem' && c.status !== 'resolved'),
    [complaints]
  );

  const rows: ComputedPayrollRow[] = useMemo(() => {
    return workers
      .filter((w) => isWorkerActive(w))
      .map((worker) => {
        const monthAtt = attendance.filter(
          (a) => a.ownerId === worker.ownerId && a.date.startsWith(monthKey)
        );
        const presentDays = monthAtt.filter((a) => a.status === 'present').length;
        const halfDays = monthAtt.filter((a) => a.status === 'half_day').length;
        const absentDays = monthAtt.filter((a) => a.status === 'absent').length;
        const totalWorkingHours = monthAtt.reduce((s, a) => s + a.dutyHours, 0);
        const totalOtHours = monthAtt.reduce((s, a) => s + a.otHours, 0);
        const attBase = monthAtt.reduce((s, a) => s + a.normalEarning, 0);
        const otAmount = monthAtt.reduce((s, a) => s + a.otEarning, 0);

        const cfg = loadWorkerPayrollConfig(worker.ownerId);
        const allowSum =
          (cfg.hraMonthly || 0) +
          (cfg.mobileAllowance || 0) +
          (cfg.performancePay || 0) +
          (cfg.monthlyIncentive || 0) +
          (cfg.leavePay || 0) +
          (cfg.customComponents || [])
            .filter((c) => c.type === 'earning')
            .reduce((s, c) => s + (c.monthlyRate || 0), 0);
        const isFixed = cfg.payMode === 'monthly_fixed' && cfg.fixedMonthlySalary > 0;
        const baseSalary = isFixed ? cfg.fixedMonthlySalary + allowSum : attBase;
        const bonus = Number(monthLock.bonusByWorker?.[worker.ownerId] || 0);

        const advanceDeduction = requests
          .filter(
            (r) =>
              r.ownerId === worker.ownerId &&
              (r.requestType === 'advance' || r.requestType === 'urgent_money') &&
              r.status === 'approved' &&
              r.targetDate.startsWith(monthKey)
          )
          .reduce((s, r) => s + r.amount, 0);

        const grossSalary = baseSalary + otAmount + bonus;
        const netPayable = Math.max(0, grossSalary - advanceDeduction);
        const existingSlip = salarySlips.find(
          (s) => s.ownerId === worker.ownerId && s.monthKey === monthKey
        );

        return {
          worker,
          presentDays,
          halfDays,
          absentDays,
          totalWorkingHours,
          totalOtHours,
          baseSalary,
          otAmount,
          bonus,
          grossSalary,
          advanceDeduction,
          netPayable,
          isFixed,
          existingSlip,
        };
      });
  }, [workers, attendance, requests, salarySlips, monthKey, monthLock]);

  const totalNet = rows.reduce((s, r) => s + r.netPayable, 0);
  const totalPaidCount = rows.filter((r) => r.existingSlip?.paymentStatus === 'paid').length;
  const totalPendingCount = rows.filter((r) => r.existingSlip?.paymentStatus === 'pending').length;

  const toggleAll = () => {
    if (selectedIds.size === rows.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(rows.map((r) => r.worker.ownerId)));
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkGenerate = async () => {
    if (isLocked) return;
    const targets = selectedIds.size > 0 ? rows.filter((r) => selectedIds.has(r.worker.ownerId)) : rows;
    if (targets.length === 0) return;
    setRunning(true);
    setProgress({ done: 0, total: targets.length });
    setStatusMsg('');
    const today = new Date().toISOString().slice(0, 10);
    let count = 0;
    for (const r of targets) {
      await onPublishSlip({
        worker: r.worker,
        monthKey,
        monthLabel,
        presentDays: r.presentDays,
        halfDays: r.halfDays,
        absentDays: r.absentDays,
        totalWorkingHours: r.totalWorkingHours,
        totalOtHours: r.totalOtHours,
        baseSalary: r.baseSalary + r.bonus,
        otAmount: r.otAmount,
        advanceDeduction: r.advanceDeduction,
        otherDeductions: 0,
        paymentStatus: r.existingSlip?.paymentStatus === 'paid' ? 'paid' : 'pending',
        paymentDate: r.existingSlip?.paymentDate || today,
        paymentReference: r.existingSlip?.paymentReference || 'PENDING-CYCLE',
      });
      count += 1;
      setProgress({ done: count, total: targets.length });
    }
    setRunning(false);
    setStatusMsg(
      lang === 'hi'
        ? `${count} वर्कर की सैलरी स्लिप जारी हो गई!`
        : `Successfully published ${count} salary slip(s) for ${monthLabel}!`
    );
  };

  const handleExportPendingReport = () => {
    const pendingRows = rows.filter((r) => r.existingSlip?.paymentStatus !== 'paid');
    downloadCsv(
      `svr-pending-salary-${monthKey}.csv`,
      ['Code', 'Worker', 'Site', 'Base', 'OT', 'Bonus', 'Advance Ded', 'Net Payable', 'Status'],
      pendingRows.map((r) => [
        r.worker.employeeCode,
        r.worker.fullName,
        r.worker.siteName,
        r.baseSalary,
        r.otAmount,
        r.bonus,
        r.advanceDeduction,
        r.netPayable,
        r.existingSlip?.paymentStatus || 'not_generated',
      ])
    );
  };

  const handleExportNeftCsv = () => {
    downloadCsv(
      `svr-neft-payout-${monthKey}.csv`,
      [
        'Employee Code',
        'Beneficiary Name',
        'Bank Name',
        'Account Number',
        'IFSC Code',
        'Net Payable (INR)',
        'Narration',
        'Mobile',
        'Status',
      ],
      rows.map((r) => [
        r.worker.employeeCode,
        r.worker.fullName,
        r.worker.bankName || '',
        r.worker.bankAccountMasked || '',
        '',
        Math.round(r.netPayable),
        `SVR Salary ${monthLabel}`,
        r.worker.mobile || '',
        r.existingSlip?.paymentStatus || 'pending',
      ])
    );
  };

  const handleDownloadUtrTemplate = () => {
    downloadCsv(
      `svr-utr-upload-template-${monthKey}.csv`,
      ['Employee Code', 'UTR Number', 'Payment Date'],
      rows.map((r) => [
        r.worker.employeeCode,
        r.existingSlip?.paymentReference !== 'PENDING-CYCLE' ? r.existingSlip?.paymentReference || '' : '',
        new Date().toISOString().slice(0, 10),
      ])
    );
  };

  const handleUtrCsvSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const existingUtrs = new Set(salarySlips.map((s) => s.paymentReference).filter((u) => u && u !== 'PENDING-CYCLE'));
    const seenUtrs = new Set<string>();
    const parsed: Array<{ empCode: string; worker?: WorkerProfile; utr: string; date: string; duplicate?: boolean }> = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      const [code, utr, date] = cols;
      if (!code || !utr || utr.length < 4) continue;
      const worker = workers.find((w) => w.employeeCode.toUpperCase() === code.toUpperCase());
      const duplicate = existingUtrs.has(utr) || seenUtrs.has(utr);
      seenUtrs.add(utr);
      parsed.push({
        empCode: code.toUpperCase(),
        worker,
        utr,
        date: date || new Date().toISOString().slice(0, 10),
        duplicate,
      });
    }
    setUtrPreview(parsed);
    e.target.value = '';
  };

  const handleApplyBulkUtrs = async () => {
    const matched = utrPreview.filter((x) => x.worker);
    if (matched.length === 0) return;
    setRunning(true);
    setProgress({ done: 0, total: matched.length });
    let count = 0;
    for (const item of matched) {
      const r = rows.find((x) => x.worker.ownerId === item.worker!.ownerId);
      if (!r) continue;
      await onPublishSlip({
        worker: r.worker,
        monthKey,
        monthLabel,
        presentDays: r.presentDays,
        halfDays: r.halfDays,
        absentDays: r.absentDays,
        totalWorkingHours: r.totalWorkingHours,
        totalOtHours: r.totalOtHours,
        baseSalary: r.baseSalary,
        otAmount: r.otAmount,
        advanceDeduction: r.advanceDeduction,
        otherDeductions: r.existingSlip?.otherDeductions || 0,
        paymentStatus: 'paid',
        paymentDate: item.date,
        paymentReference: item.utr,
      });
      count += 1;
      setProgress({ done: count, total: matched.length });
    }
    setRunning(false);
    setUtrPreview([]);
    setStatusMsg(
      lang === 'hi'
        ? `${count} वर्कर को Paid मार्क कर UTR क्रेडिट अलर्ट भेज दिया गया!`
        : `Updated ${count} worker(s) to PAID and sent live bank credit alerts!`
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
            <span>{lang === 'hi' ? 'बल्क पेरोल, NEFT और UTR अपलोड' : 'Bulk Payroll Run & UTR Dispatch'}</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'एक क्लिक में सभी वर्कर की स्लिप जनरेट करें, बैंक NEFT शीट डाउनलोड करें और UTR CSV अपलोड करके क्रेडिट अलर्ट भेजें'
              : 'Generate all monthly slips in 1 click, export bank NEFT payout CSV, and upload bank UTR CSV to trigger live credit alerts'}
          </p>
        </div>
        <input
          type="month"
          value={monthKey}
          onChange={(e) => setMonthKey(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono font-semibold"
        />
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'सक्रिय पेरोल वर्कर' : 'Active Payroll Crew'}</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1">{rows.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल शुद्ध पेरोल' : 'Total Net Payable'}</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1">{formatINR(totalNet)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'भुगतान हो चुका (Paid)' : 'Paid (With UTR)'}</p>
          <p className="text-2xl font-bold font-mono text-emerald-700 mt-1">{totalPaidCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'UTR लंबित (Pending)' : 'Pending UTR'}</p>
          <p className="text-2xl font-bold font-mono text-amber-700 mt-1">{totalPendingCount}</p>
        </div>
      </div>

      {/* Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={running || rows.length === 0 || isLocked}
            onClick={handleBulkGenerate}
            className="h-9 px-4 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {running
                ? `${progress.done}/${progress.total}...`
                : isLocked
                  ? 'Payroll Locked'
                  : selectedIds.size > 0
                    ? `Generate ${selectedIds.size} Selected Slips`
                    : `Generate All (${rows.length}) Slips`}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExportNeftCsv}
            className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Bank NEFT CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportPendingReport}
            className="h-9 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Pending CSV</span>
          </button>
          {isLocked ? (
            <button
              type="button"
              onClick={handleUnlockPayroll}
              className="h-9 px-3 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Unlock (Reason)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLockPayroll}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock Payroll</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadUtrTemplate}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>UTR Template</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={handleUtrCsvSelected}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'UTR CSV अपलोड करें' : 'Upload UTR CSV'}</span>
          </button>
        </div>
      </div>

      {isLocked ? (
        <div className="rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-semibold">
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            Payroll {monthLabel} is LOCKED after approval ({monthLock.lockedBy || 'Admin'}). Edits disabled.
          </span>
          {monthLock.lockedAt ? <span className="font-mono text-[11px] text-slate-300">{new Date(monthLock.lockedAt).toLocaleString('en-IN')}</span> : null}
        </div>
      ) : null}

      {statusMsg ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{statusMsg}</span>
        </div>
      ) : null}

      {utrPreview.length > 0 ? (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-amber-950">
              UTR Upload Preview: {utrPreview.filter((x) => x.worker).length}/{utrPreview.length} matched ·{' '}
              <span className="text-red-700">{utrPreview.filter((x) => x.duplicate).length} duplicate UTR(s)</span>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUtrPreview([])}
                className="h-8 px-3 rounded-lg border border-amber-300 bg-white text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={running}
                onClick={handleApplyBulkUtrs}
                className="h-8 px-4 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Apply UTRs & Send Credit Alerts
              </button>
            </div>
          </div>
          <div className="max-h-36 overflow-y-auto divide-y divide-amber-200/70 text-xs font-mono">
            {utrPreview.map((item, idx) => (
              <div key={idx} className="py-1 flex items-center justify-between gap-2">
                <span>
                  {item.empCode} — {item.worker?.fullName || 'UNMATCHED'}
                  {item.duplicate ? <span className="ml-2 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold">DUPLICATE UTR</span> : null}
                </span>
                <span className={item.worker ? 'text-emerald-800 font-bold' : 'text-red-700'}>
                  {item.utr} ({item.date})
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Bulk Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && selectedIds.size === rows.length}
                    onChange={toggleAll}
                    className="rounded border-slate-300"
                  />
                </th>
                <th className="py-3 px-3">Employee</th>
                <th className="py-3 px-3">Mode</th>
                <th className="py-3 px-3 text-right">P / H / OT</th>
                <th className="py-3 px-3 text-right">Bonus (₹)</th>
                <th className="py-3 px-3 text-right">Gross</th>
                <th className="py-3 px-3 text-right">Advance Ded.</th>
                <th className="py-3 px-3 text-right">Net Payable</th>
                <th className="py-3 px-3">Status / UTR</th>
                <th className="py-3 px-4 text-right">PDF / WA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const isPaid = r.existingSlip?.paymentStatus === 'paid';
                return (
                  <tr key={r.worker.ownerId} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(r.worker.ownerId)}
                        onChange={() => toggleOne(r.worker.ownerId)}
                        className="rounded border-slate-300"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-slate-900">{r.worker.fullName}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {r.worker.employeeCode} · {r.worker.bankAccountMasked || 'No A/C'}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.isFixed ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {r.isFixed ? 'Monthly Fixed' : 'Daily Wage'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {r.presentDays}P / {r.halfDays}H / {r.totalOtHours}h
                    </td>
                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        disabled={isLocked}
                        value={r.bonus}
                        onChange={(e) => void handleBonusChange(r.worker.ownerId, Number(e.target.value))}
                        className="w-20 h-7 rounded border border-slate-300 px-2 text-right font-mono text-xs disabled:bg-slate-100"
                      />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {formatINR(r.grossSalary)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-red-700 tabular-nums">
                      -{formatINR(r.advanceDeduction)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {formatINR(r.netPayable)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {r.existingSlip ? (
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            isPaid
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {isPaid ? `Paid · ${r.existingSlip.paymentReference}` : 'Pending UTR'}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">Not generated</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          const slip: SalarySlip = r.existingSlip || {
                            id: `tmp_${r.worker.ownerId}_${monthKey}`,
                            ownerId: r.worker.ownerId,
                            siteId: r.worker.siteId,
                            monthKey,
                            monthLabel,
                            presentDays: r.presentDays,
                            halfDays: r.halfDays,
                            absentDays: r.absentDays,
                            totalWorkingHours: r.totalWorkingHours,
                            totalOtHours: r.totalOtHours,
                            baseSalary: r.baseSalary + r.bonus,
                            otAmount: r.otAmount,
                            grossSalary: r.grossSalary,
                            advanceDeduction: r.advanceDeduction,
                            otherDeductions: 0,
                            netPayable: r.netPayable,
                            paymentStatus: 'pending',
                            paymentDate: new Date().toISOString().slice(0, 10),
                            paymentReference: 'DRAFT',
                            createdAt: new Date().toISOString(),
                          };
                          void downloadSalarySlipPdf({
                            profile: r.worker,
                            ext: loadExtendedProfile(r.worker.ownerId, r.worker),
                            cfg: loadWorkerPayrollConfig(r.worker.ownerId),
                            slip,
                          });
                        }}
                        title="Download PDF Payslip"
                        className="h-7 px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-semibold inline-flex items-center cursor-pointer"
                      >
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openWhatsAppMessage(
                            r.worker.mobile,
                            buildSalaryCreditWhatsAppMessage({
                              fullName: r.worker.fullName,
                              monthLabel,
                              netPayable: r.netPayable,
                              status: isPaid ? 'paid' : 'pending',
                              utr: r.existingSlip?.paymentReference,
                              bankMasked: r.worker.bankAccountMasked,
                            })
                          )
                        }
                        title="Send WhatsApp Salary Summary"
                        className="h-7 w-7 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Salary Dispute Requests Panel (PDF §6) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <span>{lang === 'hi' ? 'सैलरी विवाद अनुरोध (Salary Disputes)' : 'Open Salary Dispute Requests'} ({salaryDisputes.length})</span>
        </h3>
        {salaryDisputes.length === 0 ? (
          <p className="text-xs text-slate-500">No open salary dispute complaints.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {salaryDisputes.map((d) => (
              <li key={d.id} className="py-2 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-slate-800 mr-2">{d.trackingCode}</span>
                  <span className="font-semibold text-slate-900">{d.workerName || 'Worker'}</span>
                  <p className="text-slate-600 mt-0.5">{d.description}</p>
                </div>
                <span className="px-2 py-0.5 h-fit rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold uppercase">
                  {d.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
