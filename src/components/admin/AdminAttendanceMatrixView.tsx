import { useMemo, useState } from 'react';
import { CalendarDays, Download, History, MessageCircle, Printer, ShieldCheck } from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import {
  loadEnterpriseV3State,
  logAttendanceCorrection,
} from '../../lib/enterpriseV3Store';
import { isWorkerActive } from '../../lib/onboardingApproval';
import {
  buildAttendanceAlertWhatsAppMessage,
  openWhatsAppMessage,
} from '../../lib/whatsappShare';
import type { AttendanceRecord, Lang, WorkerProfile } from '../../types';
import { formatINR } from '../ui/Primitives';

type CellStatus = 'present' | 'half_day' | 'absent' | 'weekly_off';

const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function getDaysInMonth(monthKey: string): number {
  const [yr, mo] = monthKey.split('-').map(Number);
  if (!yr || !mo) return 30;
  return new Date(yr, mo, 0).getDate();
}

function getMonthLabel(monthKey: string): string {
  const [yr, mo] = monthKey.split('-').map(Number);
  if (yr && mo >= 1 && mo <= 12) return `${MONTH_LABELS[mo - 1]} ${yr}`;
  return monthKey;
}

export function AdminAttendanceMatrixView({
  lang,
  workers,
  attendance,
  supervisorName,
  onPunchAttendance,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  supervisorName: string;
  onPunchAttendance: (input: {
    worker: WorkerProfile;
    date: string;
    punchIn: string;
    punchOut: string;
    dutyHours: number;
    otHours: number;
    status: CellStatus;
    punchedBy: string;
  }) => Promise<void>;
}) {
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [busyCell, setBusyCell] = useState<string>('');
  const [otDraft, setOtDraft] = useState<string>('0');
  const [corrTick, setCorrTick] = useState(0);
  const v3State = useMemo(() => {
    void corrTick;
    return loadEnterpriseV3State();
  }, [corrTick]);
  const settings = v3State.settings;

  const daysCount = getDaysInMonth(monthKey);
  const dayNumbers = useMemo(
    () => Array.from({ length: daysCount }, (_, i) => i + 1),
    [daysCount]
  );

  const visibleWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers.filter((w) => {
      if (!showInactive && !isWorkerActive(w)) return false;
      if (!q) return true;
      return (
        w.fullName.toLowerCase().includes(q) ||
        w.employeeCode.toLowerCase().includes(q) ||
        w.siteName.toLowerCase().includes(q)
      );
    });
  }, [workers, search, showInactive]);

  const attMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendance.forEach((a) => {
      if (a.date.startsWith(monthKey)) {
        map.set(`${a.ownerId}_${a.date}`, a);
      }
    });
    return map;
  }, [attendance, monthKey]);

  const cycleOrder: CellStatus[] = ['present', 'half_day', 'absent', 'weekly_off'];

  const handleCellClick = async (worker: WorkerProfile, day: number) => {
    const dateStr = `${monthKey}-${String(day).padStart(2, '0')}`;
    const cellKey = `${worker.ownerId}_${dateStr}`;
    const existing = attMap.get(cellKey);
    const nextStatus: CellStatus = existing
      ? cycleOrder[(cycleOrder.indexOf(existing.status) + 1) % cycleOrder.length]
      : 'present';
    const otHrs = nextStatus === 'present' ? Math.max(0, Math.min(12, Number(otDraft || 0))) : 0;
    const dutyHours = nextStatus === 'present' ? settings.workingHoursPerDay : nextStatus === 'half_day' ? settings.halfDayThresholdHours : 0;

    setBusyCell(cellKey);
    try {
      await onPunchAttendance({
        worker,
        date: dateStr,
        punchIn: nextStatus === 'present' || nextStatus === 'half_day' ? '08:00' : '00:00',
        punchOut: nextStatus === 'present' ? '17:00' : nextStatus === 'half_day' ? '12:00' : '00:00',
        dutyHours,
        otHours: otHrs,
        status: nextStatus,
        punchedBy: supervisorName || 'Admin Web',
      });
      if (existing) {
        logAttendanceCorrection({
          workerId: worker.ownerId,
          workerName: worker.fullName,
          date: dateStr,
          oldStatus: existing.status,
          newStatus: nextStatus,
          oldOtHours: existing.otHours || 0,
          newOtHours: otHrs,
          editor: supervisorName || 'Admin Web',
          reason: 'Muster roll cell updated (duplicate overwrite prevented silently)',
        });
        setCorrTick((n) => n + 1);
      }
    } finally {
      setBusyCell('');
    }
  };

  const handleExportMusterCsv = () => {
    const headers = [
      'Employee Code',
      'Worker Name',
      'Site',
      ...dayNumbers.map((d) => String(d)),
      'Present',
      'Half',
      'Absent',
      'OT Hrs',
      'Est. Earning (INR)',
    ];
    const rows = visibleWorkers.map((w) => {
      let p = 0;
      let h = 0;
      let a = 0;
      let ot = 0;
      let earn = 0;
      const dayCells = dayNumbers.map((d) => {
        const rec = attMap.get(`${w.ownerId}_${monthKey}-${String(d).padStart(2, '0')}`);
        if (!rec) return '';
        if (rec.status === 'present') p += 1;
        else if (rec.status === 'half_day') h += 1;
        else if (rec.status === 'absent') a += 1;
        ot += rec.otHours || 0;
        earn += rec.grossEarning || 0;
        return rec.status === 'present'
          ? rec.otHours > 0 ? `P+${rec.otHours}` : 'P'
          : rec.status === 'half_day'
            ? 'H'
            : rec.status === 'absent'
              ? 'A'
              : 'WO';
      });
      return [w.employeeCode, w.fullName, w.siteName, ...dayCells, p, h, a, ot, Math.round(earn)];
    });
    downloadCsv(`svr-muster-roll-${monthKey}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-amber-600" />
            <span>
              {lang === 'hi' ? 'मासिक हाजिरी शीट (Muster Roll)' : 'Monthly Attendance Sheet'}
            </span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'किसी भी बॉक्स पर क्लिक करके P → ½ → A → WO बदलें — डेटा सीधे Firestore में लाइव सेव होता है'
              : 'Click any cell to cycle P → ½ → A → WO (saves live to Firestore and syncs to SVR Labour)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono font-semibold"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF / Print</span>
          </button>
          <button
            type="button"
            onClick={handleExportMusterCsv}
            className="h-9 px-3.5 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'hi' ? 'Excel CSV डाउनलोड' : 'Export Muster CSV'}</span>
          </button>
        </div>
      </div>

      {/* Filter & Quick OT Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'hi' ? 'वर्कर नाम या कोड...' : 'Filter worker name or code...'}
            className="h-8 w-56 rounded-lg border border-slate-200 px-3 text-xs"
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>{lang === 'hi' ? 'Inactive भी दिखाएं' : 'Show Inactive'}</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 text-slate-600">
            <span>{lang === 'hi' ? 'नए P पर OT (hrs):' : 'Default OT on P (hrs):'}</span>
            <input
              type="number"
              min={0}
              max={12}
              step={0.5}
              value={otDraft}
              onChange={(e) => setOtDraft(e.target.value)}
              className="w-14 h-7 rounded-md border border-slate-300 px-2 text-xs font-mono text-center"
            />
          </label>
          <div className="flex items-center gap-2 font-semibold text-[10px]">
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">P Present</span>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">½ Half</span>
            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800">A Absent</span>
            <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700">WO Off</span>
          </div>
        </div>
      </div>

      {/* Excel-Style Scrollable Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-600">
                <th className="sticky left-0 z-10 bg-slate-50 py-2.5 px-3 text-left min-w-[180px] border-r border-slate-200">
                  {lang === 'hi' ? 'वर्कर' : 'Worker'}
                </th>
                {dayNumbers.map((d) => (
                  <th key={d} className="py-2 px-1 text-center min-w-[28px] font-mono border-r border-slate-100">
                    {d}
                  </th>
                ))}
                <th className="py-2.5 px-2 text-right bg-emerald-50/70 text-emerald-800 border-l border-slate-200">P</th>
                <th className="py-2.5 px-2 text-right bg-amber-50/70 text-amber-800">½</th>
                <th className="py-2.5 px-2 text-right bg-red-50/70 text-red-800">A</th>
                <th className="py-2.5 px-2 text-right bg-sky-50/70 text-sky-800">OT</th>
                <th className="py-2.5 px-3 text-right bg-slate-100 text-slate-900 min-w-[82px]">
                  {lang === 'hi' ? 'कमाई' : 'Earning'}
                </th>
                <th className="py-2.5 px-2 text-center bg-slate-100 no-print">WA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleWorkers.map((w) => {
                let p = 0;
                let h = 0;
                let a = 0;
                let ot = 0;
                let earn = 0;
                dayNumbers.forEach((d) => {
                  const rec = attMap.get(`${w.ownerId}_${monthKey}-${String(d).padStart(2, '0')}`);
                  if (!rec) return;
                  if (rec.status === 'present') p += 1;
                  else if (rec.status === 'half_day') h += 1;
                  else if (rec.status === 'absent') a += 1;
                  ot += rec.otHours || 0;
                  earn += rec.grossEarning || 0;
                });

                return (
                  <tr key={w.ownerId} className="hover:bg-slate-50/60">
                    <td className="sticky left-0 z-10 bg-white py-2 px-3 border-r border-slate-200">
                      <p className="font-semibold text-slate-900 truncate max-w-[165px]">
                        {w.fullName}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400">
                        {w.employeeCode} · {formatINR(w.dailyWage)}/d
                      </p>
                    </td>
                    {dayNumbers.map((d) => {
                      const dateStr = `${monthKey}-${String(d).padStart(2, '0')}`;
                      const cellKey = `${w.ownerId}_${dateStr}`;
                      const rec = attMap.get(cellKey);
                      const isBusy = busyCell === cellKey;
                      const style = !rec
                        ? 'text-slate-300 hover:bg-slate-100'
                        : rec.status === 'present'
                          ? 'bg-emerald-100 text-emerald-800 font-bold hover:bg-emerald-200'
                          : rec.status === 'half_day'
                            ? 'bg-amber-100 text-amber-900 font-bold hover:bg-amber-200'
                            : rec.status === 'absent'
                              ? 'bg-red-100 text-red-800 font-bold hover:bg-red-200'
                              : 'bg-slate-200 text-slate-700 font-bold hover:bg-slate-300';
                      const label = isBusy
                        ? '·'
                        : !rec
                          ? '-'
                          : rec.status === 'present'
                            ? 'P'
                            : rec.status === 'half_day'
                              ? '½'
                              : rec.status === 'absent'
                                ? 'A'
                                : 'W';
                      return (
                        <td key={d} className="p-0.5 border-r border-slate-100 text-center">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCellClick(w, d)}
                            title={`${w.fullName} · ${dateStr}${rec?.otHours ? ` (+${rec.otHours}h OT)` : ''}`}
                            className={`w-6 h-7 rounded text-[10px] font-mono transition-colors cursor-pointer ${style}`}
                          >
                            {label}
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-2 px-2 text-right font-mono font-bold text-emerald-700 border-l border-slate-200 bg-emerald-50/40">
                      {p}
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-bold text-amber-700 bg-amber-50/40">
                      {h}
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-bold text-red-700 bg-red-50/40">
                      {a}
                    </td>
                    <td className="py-2 px-2 text-right font-mono text-sky-800 bg-sky-50/40">
                      {ot}h
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 bg-slate-50">
                      {formatINR(earn)}
                    </td>
                    <td className="py-2 px-2 text-center bg-slate-50 no-print">
                      <button
                        type="button"
                        onClick={() =>
                          openWhatsAppMessage(
                            w.mobile,
                            buildAttendanceAlertWhatsAppMessage({
                              fullName: w.fullName,
                              monthLabel: getMonthLabel(monthKey),
                              presentDays: p,
                              absentDays: a,
                              siteName: w.siteName,
                            })
                          )
                        }
                        title={lang === 'hi' ? 'WhatsApp अलर्ट भेजें' : 'Send WhatsApp Attendance Summary'}
                        className="h-6 w-6 rounded bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center cursor-pointer"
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

      {/* Attendance Rules & Duplicate Punch Protection Summary (PDF §5) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'hi' ? 'हाजिरी नियम व जियोफेंस नियंत्रण' : 'Active Attendance Rules & Controls'}</span>
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] text-slate-500">Full Day</p>
              <p className="font-mono font-bold text-slate-900">{settings.workingHoursPerDay}h</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] text-slate-500">Half Day</p>
              <p className="font-mono font-bold text-slate-900">{settings.halfDayThresholdHours}h</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] text-slate-500">Late Grace</p>
              <p className="font-mono font-bold text-slate-900">{settings.graceMinutes}m</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] text-slate-500">Geofence</p>
              <p className="font-mono font-bold text-slate-900">{settings.defaultGeofenceRadius}m</p>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            {lang === 'hi'
              ? 'डुप्लीकेट पंच रोकथाम सक्रिय है — किसी भी पुराने पंच को बदलने पर नीचे ऑडिट लॉग बनता है।'
              : 'Duplicate punch protection active — overwriting any existing punch records an audit entry below.'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <History className="w-4 h-4 text-amber-600" />
            <span>{lang === 'hi' ? 'हाजिरी सुधार ऑडिट लॉग' : 'Attendance Correction Audit Log'} ({v3State.attendanceCorrections.length})</span>
          </h3>
          {v3State.attendanceCorrections.length === 0 ? (
            <p className="text-xs text-slate-500">No attendance overrides recorded yet.</p>
          ) : (
            <ul className="max-h-28 overflow-y-auto divide-y divide-slate-100 text-[11px] font-mono">
              {v3State.attendanceCorrections.slice(0, 10).map((c) => (
                <li key={c.id} className="py-1 flex justify-between gap-2 text-slate-700">
                  <span className="truncate">
                    {c.workerName} ({c.date}): <strong className="text-red-700">{c.oldStatus}</strong> → <strong className="text-emerald-700">{c.newStatus}</strong>
                  </span>
                  <span className="text-slate-400 shrink-0">{c.editor}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
