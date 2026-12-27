import { useMemo, useState } from 'react';
import { CalendarDays, FileWarning, Lock } from 'lucide-react';
import { APP_TEXT } from '../../lib/i18n';
import type { AttendanceRecord, Lang, WorkerRequest } from '../../types';
import { BottomSheet, formatINR, InfoBanner, SectionHeader, StatusText } from '../ui/Primitives';

export function AttendanceView({
  lang,
  attendance,
  requests,
  onSubmitCorrection,
}: {
  lang: Lang;
  attendance: AttendanceRecord[];
  requests: WorkerRequest[];
  onSubmitCorrection: (date: string, reason: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [selectedDate, setSelectedDate] = useState<string>(
    attendance[0]?.date || new Date().toISOString().slice(0, 10)
  );
  const [showModal, setShowModal] = useState(false);
  const [corrDate, setCorrDate] = useState(selectedDate);
  const [corrReason, setCorrReason] = useState('');
  const [busy, setBusy] = useState(false);

  const byDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendance.forEach((a) => map.set(a.date, a));
    return map;
  }, [attendance]);

  const activeRecord = byDate.get(selectedDate) || attendance[0];

  const stats = useMemo(() => {
    let present = 0;
    let half = 0;
    let absent = 0;
    let off = 0;
    let totalOt = 0;
    attendance.forEach((a) => {
      if (a.status === 'present') present++;
      else if (a.status === 'half_day') half++;
      else if (a.status === 'absent') absent++;
      else if (a.status === 'weekly_off') off++;
      totalOt += a.otHours;
    });
    return { present, half, absent, off, totalOt };
  }, [attendance]);

  const calendarDays = useMemo(() => {
    const ref = new Date();
    const year = ref.getFullYear();
    const month = ref.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const list: Array<{ date: string; dayNum: number; record?: AttendanceRecord }> = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      list.push({ date: dateStr, dayNum: d, record: byDate.get(dateStr) });
    }
    return list;
  }, [byDate]);

  const correctionRequests = requests.filter((r) => r.requestType === 'attendance_correction');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (corrReason.trim().length < 5) return;
    setBusy(true);
    try {
      await onSubmitCorrection(corrDate, corrReason.trim());
      setShowModal(false);
      setCorrReason('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.attendance}
        subtitle={
          lang === 'hi'
            ? 'पंच इन/आउट, ड्यूटी घंटे और ओवरटाइम इतिहास'
            : 'Punch in/out, duty hours, and monthly attendance calendar'
        }
        action={
          <button
            type="button"
            onClick={() => {
              setCorrDate(activeRecord?.date || new Date().toISOString().slice(0, 10));
              setShowModal(true);
            }}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0F1B2D] text-white text-sm font-medium hover:bg-[#1B2D47] whitespace-nowrap cursor-pointer"
          >
            <FileWarning className="w-4 h-4 text-amber-400" />
            <span>{lang === 'hi' ? 'सुधार अनुरोध' : 'Correction Request'}</span>
          </button>
        }
      />

      <InfoBanner text={t.supervisorPunchNotice} tone="amber" />

      {/* Summary Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'उपस्थित' : 'Full Day'}</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 font-mono tabular-nums">{stats.present}</p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'हाफ डे' : 'Half Day'}</p>
          <p className="text-2xl font-bold text-amber-700 mt-1 font-mono tabular-nums">{stats.half}</p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'अनुपस्थित / अवकाश' : 'Absent / Off'}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {stats.absent} / {stats.off}
          </p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल ओवरटाइम' : 'Total OT'}</p>
          <p className="text-2xl font-bold text-[#0F1B2D] mt-1 font-mono tabular-nums">{stats.totalOt}h</p>
        </div>
      </div>

      {/* Selected Day Attendance Detail */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'सुपरवाइजर पंच विवरण (Read-Only)' : 'Supervisor Punch Detail (Read-Only)'}</span>
            </p>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5 font-mono">
              {activeRecord ? activeRecord.date : selectedDate}
            </h3>
          </div>
          {activeRecord ? <StatusText status={activeRecord.status} lang={lang} /> : null}
        </div>

        {activeRecord ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 border-t border-slate-100 pt-4">
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'पंच इन' : 'Punch In'}</p>
              <p className="text-sm font-semibold text-slate-900 mt-1 font-mono">{activeRecord.punchIn || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'पंच आउट' : 'Punch Out'}</p>
              <p className="text-sm font-semibold text-slate-900 mt-1 font-mono">{activeRecord.punchOut || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.dutyTime}</p>
              <p className="text-sm font-semibold text-slate-900 mt-1 font-mono">{activeRecord.dutyHours} hrs</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.overtime}</p>
              <p className="text-sm font-semibold text-amber-700 mt-1 font-mono">{activeRecord.otHours} hrs</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'कमाई' : 'Earning'}</p>
              <p className="text-sm font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {formatINR(activeRecord.grossEarning)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500 py-3">{t.noRecords}</p>
        )}
      </div>

      {/* Monthly Attendance Calendar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <CalendarDays className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'hi' ? 'मासिक हाजिरी कैलेंडर' : 'Monthly Attendance Calendar'}
          </h3>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {calendarDays.map((day) => {
            const st = day.record?.status;
            const isActive = day.date === selectedDate;
            let cls = 'bg-slate-50 text-slate-500 border-slate-100';
            if (st === 'present') cls = 'bg-emerald-50 text-emerald-800 border-emerald-200';
            else if (st === 'half_day') cls = 'bg-amber-50 text-amber-800 border-amber-200';
            else if (st === 'absent') cls = 'bg-red-50 text-red-800 border-red-200';
            else if (st === 'weekly_off') cls = 'bg-slate-200/70 text-slate-700 border-slate-300';

            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDate(day.date)}
                className={`min-h-[44px] rounded-xl border text-xs font-mono font-semibold flex flex-col items-center justify-center transition-colors cursor-pointer ${cls} ${
                  isActive ? 'ring-2 ring-[#0F1B2D] ring-offset-1' : ''
                }`}
              >
                <span>{day.dayNum}</span>
                {st ? (
                  <span className="text-[10px] leading-none mt-0.5">
                    {st === 'present' ? 'P' : st === 'half_day' ? 'H' : st === 'absent' ? 'A' : 'O'}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-slate-500 mt-3">
          P = {lang === 'hi' ? 'उपस्थित' : 'Present'} · H = {lang === 'hi' ? 'हाफ डे' : 'Half Day'} · A = {lang === 'hi' ? 'अनुपस्थित' : 'Absent'} · O = {lang === 'hi' ? 'साप्ताहिक अवकाश' : 'Weekly Off'}
        </p>
      </div>

      {/* History Table */}
      <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">{t.attendanceHistory}</h3>
        </div>
        {attendance.length === 0 ? (
          <p className="text-sm text-slate-500 p-5">{t.noRecords}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4 font-medium">{lang === 'hi' ? 'तिथि' : 'Date'}</th>
                  <th className="py-3 px-4 font-medium">{lang === 'hi' ? 'इन / आउट' : 'In / Out'}</th>
                  <th className="py-3 px-4 font-medium">{lang === 'hi' ? 'ड्यूटी / OT' : 'Duty / OT'}</th>
                  <th className="py-3 px-4 font-medium">{lang === 'hi' ? 'स्थिति' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendance.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-900 whitespace-nowrap">{rec.date}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {rec.punchIn ? `${rec.punchIn} – ${rec.punchOut}` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {rec.dutyHours}h · +{rec.otHours}h OT
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={rec.status} lang={lang} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {correctionRequests.length > 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            {lang === 'hi' ? 'भेजे गए सुधार अनुरोध' : 'Submitted Correction Requests'}
          </h3>
          <ul className="divide-y divide-slate-100">
            {correctionRequests.map((r) => (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 font-mono">{r.targetDate}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{r.reason}</p>
                </div>
                <StatusText status={r.status} lang={lang} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <BottomSheet
        open={showModal}
        title={lang === 'hi' ? 'हाजिरी सुधार अनुरोध' : 'Attendance Correction Request'}
        onClose={() => setShowModal(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              {lang === 'hi' ? 'तिथि चुनें' : 'Select Date'}
            </label>
            <input
              type="date"
              required
              value={corrDate}
              onChange={(e) => setCorrDate(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:outline-none focus:border-[#0F1B2D]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              {lang === 'hi' ? 'क्या गलती है? विस्तार से लिखें' : 'Describe correction needed'}
            </label>
            <textarea
              required
              minLength={5}
              maxLength={500}
              rows={4}
              value={corrReason}
              onChange={(e) => setCorrReason(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'उदाहरण: मैंने शाम 7:00 बजे तक 2 घंटे ओवरटाइम किया था।'
                  : 'Example: Worked until 7:00 PM with 2 hours overtime.'
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
            />
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busy || corrReason.trim().length < 5}
              className="flex-1 min-h-[44px] rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {busy ? '...' : t.submit}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
