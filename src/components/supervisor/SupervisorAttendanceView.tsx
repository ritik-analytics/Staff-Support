import { useMemo, useState } from 'react';
import { CalendarDays, Check, CheckCheck, Clock, Search, X } from 'lucide-react';
import type { AttendanceRecord, Lang, WorkerProfile } from '../../types';
import { formatINR, SectionHeader, StatusText } from '../ui/Primitives';

interface DraftPunch {
  status: AttendanceRecord['status'];
  punchIn: string;
  punchOut: string;
  dutyHours: number;
  otHours: number;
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
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DraftPunch>>({});
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [batchStatus, setBatchStatus] = useState<{ done: number; total: number } | null>(null);
  const [batchMsg, setBatchMsg] = useState('');

  const teams = useMemo(
    () => Array.from(new Set(workers.map((w) => w.teamId))).sort(),
    [workers]
  );

  const attendanceByWorker = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendance.forEach((rec) => {
      if (rec.date === date) {
        map.set(rec.ownerId, rec);
      }
    });
    return map;
  }, [attendance, date]);

  const filteredWorkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workers.filter((w) => {
      if (teamFilter !== 'all' && w.teamId !== teamFilter) return false;
      if (!q) return true;
      return (
        w.fullName.toLowerCase().includes(q) ||
        w.employeeCode.toLowerCase().includes(q) ||
        w.designation.toLowerCase().includes(q) ||
        w.teamId.toLowerCase().includes(q)
      );
    });
  }, [workers, teamFilter, searchQuery]);

  const stats = useMemo(() => {
    let present = 0;
    let half = 0;
    let absent = 0;
    let pending = 0;
    filteredWorkers.forEach((w) => {
      const rec = attendanceByWorker.get(w.ownerId);
      if (!rec) pending += 1;
      else if (rec.status === 'present') present += 1;
      else if (rec.status === 'half_day') half += 1;
      else absent += 1;
    });
    return { present, half, absent, pending };
  }, [filteredWorkers, attendanceByWorker]);

  const getDraft = (worker: WorkerProfile): DraftPunch => {
    const custom = drafts[worker.ownerId];
    if (custom) return custom;
    const saved = attendanceByWorker.get(worker.ownerId);
    if (saved) {
      return {
        status: saved.status,
        punchIn: saved.punchIn || '08:00 AM',
        punchOut: saved.punchOut || '05:00 PM',
        dutyHours: saved.dutyHours,
        otHours: saved.otHours,
      };
    }
    return {
      status: 'present',
      punchIn: '08:00 AM',
      punchOut: '05:00 PM',
      dutyHours: 9,
      otHours: 0,
    };
  };

  const updateDraft = (uid: string, worker: WorkerProfile, patch: Partial<DraftPunch>) => {
    const current = getDraft(worker);
    const next = { ...current, ...patch };
    if (patch.status === 'present' && current.dutyHours === 0) {
      next.dutyHours = 9;
      next.punchIn = next.punchIn || '08:00 AM';
      next.punchOut = next.punchOut || '05:00 PM';
    } else if (patch.status === 'half_day') {
      next.dutyHours = 4.5;
      next.punchIn = '08:00 AM';
      next.punchOut = '01:00 PM';
    } else if (patch.status === 'absent' || patch.status === 'weekly_off') {
      next.dutyHours = 0;
      next.otHours = 0;
    }
    setDrafts((prev) => ({ ...prev, [uid]: next }));
  };

  const handleSave = async (worker: WorkerProfile) => {
    const d = getDraft(worker);
    setSavingUid(worker.ownerId);
    try {
      await onPunchAttendance({
        worker,
        date,
        status: d.status,
        punchIn: d.punchIn,
        punchOut: d.punchOut,
        dutyHours: d.dutyHours,
        otHours: d.otHours,
        supervisorName,
      });
    } finally {
      setSavingUid(null);
    }
  };

  const handleMarkAllPresentDraft = () => {
    const next: Record<string, DraftPunch> = { ...drafts };
    filteredWorkers.forEach((w) => {
      const existing = getDraft(w);
      next[w.ownerId] = {
        ...existing,
        status: 'present',
        punchIn: existing.punchIn || '08:00 AM',
        punchOut: existing.punchOut || '05:00 PM',
        dutyHours: existing.dutyHours > 0 ? existing.dutyHours : 9,
      };
    });
    setDrafts(next);
    setBatchMsg(
      lang === 'hi'
        ? `${filteredWorkers.length} वर्कर ड्राफ्ट में उपस्थित सेट हुए — अब "Save All Pending" दबाएं`
        : `${filteredWorkers.length} workers set to Present in draft — tap "Save All Pending"`
    );
  };

  const handleSaveAllPending = async () => {
    const targets = filteredWorkers.filter((w) => !attendanceByWorker.has(w.ownerId));
    if (targets.length === 0) return;
    setBatchStatus({ done: 0, total: targets.length });
    setBatchMsg('');
    let ok = 0;
    for (const worker of targets) {
      const d = getDraft(worker);
      try {
        await onPunchAttendance({
          worker,
          date,
          status: d.status,
          punchIn: d.punchIn,
          punchOut: d.punchOut,
          dutyHours: d.dutyHours,
          otHours: d.otHours,
          supervisorName,
        });
        ok += 1;
      } catch {
        // Continue saving remaining workers
      }
      setBatchStatus({ done: ok, total: targets.length });
    }
    setBatchStatus(null);
    setBatchMsg(
      lang === 'hi'
        ? `${ok}/${targets.length} वर्कर की हाजिरी एक साथ सेव हो गई`
        : `Saved attendance for ${ok}/${targets.length} workers`
    );
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'दैनिक हाजिरी व ओवरटाइम पंच' : 'Daily Roll-Call & Overtime'}
        subtitle={
          lang === 'hi'
            ? 'यहाँ पंच करते ही लेबर के SVR Labour ऐप में लाइव अपडेट और सूचना पहुंच जाएगी'
            : 'Every punch updates the worker SVR Labour app and notifications in real time'
        }
        action={
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-slate-500" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
            />
          </div>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'उपस्थित' : 'Present'}</p>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
            {stats.present}
          </p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'आधा दिन' : 'Half Day'}</p>
          <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-1">
            {stats.half}
          </p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'अनुपस्थित / अवकाश' : 'Absent / Off'}</p>
          <p className="text-2xl font-bold text-slate-700 font-mono tabular-nums mt-1">
            {stats.absent}
          </p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'पंच शेष' : 'Pending Punch'}</p>
          <p className="text-2xl font-bold text-[#0F1B2D] font-mono tabular-nums mt-1">
            {stats.pending}
          </p>
        </div>
      </div>

      {/* Search + Bulk Roll-Call Toolbar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'नाम, ID, ट्रेड या टीम से खोजें...'
                  : 'Search worker name, ID, trade, or team...'
              }
              className="w-full h-10 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#0F1B2D] outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={filteredWorkers.length === 0 || Boolean(batchStatus)}
              onClick={handleMarkAllPresentDraft}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'hi' ? 'सभी को उपस्थित चुनें' : 'Mark All Present'}</span>
            </button>
            <button
              type="button"
              disabled={stats.pending === 0 || Boolean(batchStatus)}
              onClick={handleSaveAllPending}
              className="min-h-[40px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              <span>
                {batchStatus
                  ? `${batchStatus.done}/${batchStatus.total}...`
                  : lang === 'hi'
                    ? `सभी शेष सेव (${stats.pending})`
                    : `Save All Pending (${stats.pending})`}
              </span>
            </button>
          </div>
        </div>
        {batchMsg ? (
          <p className="text-xs font-medium text-emerald-700">{batchMsg}</p>
        ) : null}
      </div>

      {/* Team filter chips */}
      {teams.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTeamFilter('all')}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border cursor-pointer ${
              teamFilter === 'all'
                ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {lang === 'hi' ? 'सभी टीम' : 'All Teams'} ({workers.length})
          </button>
          {teams.map((tm) => (
            <button
              key={tm}
              type="button"
              onClick={() => setTeamFilter(tm)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border font-mono cursor-pointer ${
                teamFilter === tm
                  ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              {tm}
            </button>
          ))}
        </div>
      ) : null}

      {filteredWorkers.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-slate-700">
            {searchQuery.trim()
              ? lang === 'hi'
                ? 'इस खोज से कोई वर्कर नहीं मिला।'
                : 'No workers match your search.'
              : lang === 'hi'
                ? 'इस साइट पर अभी कोई वर्कर सक्रिय नहीं है। Crew टैब से वर्कर जोड़ें या लेबर ऐप में लॉगिन कराएं।'
                : 'No active workers registered on this site yet. Pre-register workers in the Crew tab or have them sign in to SVR Labour.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredWorkers.map((worker) => {
            const saved = attendanceByWorker.get(worker.ownerId);
            const d = getDraft(worker);
            const normalPay =
              d.status === 'present'
                ? worker.dailyWage
                : d.status === 'half_day'
                  ? Math.round(worker.dailyWage / 2)
                  : 0;
            const otPay =
              d.status === 'present' || d.status === 'half_day'
                ? Math.round(d.otHours * worker.otRatePerHour)
                : 0;
            const totalPay = normalPay + otPay;

            return (
              <div
                key={worker.ownerId}
                className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-bold text-slate-900 truncate">{worker.fullName}</p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono truncate">
                      {worker.employeeCode} · {worker.designation} · {worker.teamId}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    {saved ? (
                      <StatusText status={saved.status} lang={lang} />
                    ) : (
                      <span className="text-xs font-medium text-slate-400">
                        {lang === 'hi' ? 'पंच शेष' : 'Not punched'}
                      </span>
                    )}
                    <p className="text-xs font-mono text-slate-600 mt-1 tabular-nums">
                      {formatINR(worker.dailyWage)}/d · {formatINR(worker.otRatePerHour)}/hr OT
                    </p>
                  </div>
                </div>

                {/* Status Switcher */}
                <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  {(
                    [
                      { k: 'present', en: 'Present', hi: 'उपस्थित' },
                      { k: 'half_day', en: 'Half', hi: 'आधा दिन' },
                      { k: 'absent', en: 'Absent', hi: 'अनुपस्थित' },
                      { k: 'weekly_off', en: 'Off', hi: 'अवकाश' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.k}
                      type="button"
                      onClick={() => updateDraft(worker.ownerId, worker, { status: opt.k })}
                      className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        d.status === opt.k
                          ? 'bg-[#0F1B2D] text-white shadow-sm'
                          : 'text-slate-700 hover:bg-white/70'
                      }`}
                    >
                      {lang === 'hi' ? opt.hi : opt.en}
                    </button>
                  ))}
                </div>

                {/* OT & Time Controls */}
                {d.status === 'present' || d.status === 'half_day' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-600" />
                        <span>{lang === 'hi' ? 'ओवरटाइम (OT घंटे)' : 'Overtime Hours'}</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {[0, 1, 2, 3, 4].map((hrs) => (
                          <button
                            key={hrs}
                            type="button"
                            onClick={() => updateDraft(worker.ownerId, worker, { otHours: hrs })}
                            className={`min-h-[36px] min-w-[38px] px-2 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                              d.otHours === hrs
                                ? 'bg-amber-600 text-white border-amber-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            +{hrs}h
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          {lang === 'hi' ? 'पंच इन' : 'Punch In'}
                        </label>
                        <input
                          type="text"
                          value={d.punchIn}
                          onChange={(e) =>
                            updateDraft(worker.ownerId, worker, { punchIn: e.target.value })
                          }
                          className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          {lang === 'hi' ? 'पंच आउट' : 'Punch Out'}
                        </label>
                        <input
                          type="text"
                          value={d.punchOut}
                          onChange={(e) =>
                            updateDraft(worker.ownerId, worker, { punchOut: e.target.value })
                          }
                          className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <p className="text-[11px] text-slate-500">
                      {lang === 'hi' ? 'कुल दैनिक कमाई' : 'Calculated Pay'}
                    </p>
                    <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
                      {formatINR(totalPay)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingUid === worker.ownerId}
                    onClick={() => handleSave(worker)}
                    className="min-h-[44px] px-5 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-amber-400" />
                    <span>
                      {savingUid === worker.ownerId
                        ? '...'
                        : saved
                          ? lang === 'hi'
                            ? 'पंच अपडेट करें'
                            : 'Update Punch'
                          : lang === 'hi'
                            ? 'हाजिरी सेव करें'
                            : 'Save Punch'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
