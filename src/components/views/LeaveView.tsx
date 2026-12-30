import { useMemo, useState } from 'react';
import { CalendarDays, Users } from 'lucide-react';
import { APP_TEXT } from '../../lib/i18n';
import type { Lang, TeamLeaveSlot, WorkerProfile, WorkerRequest } from '../../types';
import { InfoBanner, SectionHeader, StatusText } from '../ui/Primitives';
import { VoiceInputButton } from '../ui/VoiceInputButton';

export function LeaveView({
  lang,
  profile,
  requests,
  teamLeaves = [],
  onSubmitLeave,
  onCancel,
}: {
  lang: Lang;
  profile: WorkerProfile;
  requests: WorkerRequest[];
  teamLeaves?: TeamLeaveSlot[];
  onSubmitLeave: (
    date: string,
    duration: 'full_day' | 'half_day',
    isEmergency: boolean,
    reason: string
  ) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [date, setDate] = useState(tomorrow);
  const [duration, setDuration] = useState<'full_day' | 'half_day'>('full_day');
  const [isEmergency, setIsEmergency] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const leaveRequests = requests.filter((r) => r.requestType === 'leave');

  // 10-member team availability check (max 1 normal leave per date)
  const teamMaxNormalLeaves = Math.max(1, Math.floor(profile.teamSize / 10));
  const usedOnSelectedDate = useMemo(() => {
    const slotMatch = teamLeaves.find(
      (s) => s.teamId === profile.teamId && s.date === date
    );
    const approvedCount = slotMatch ? slotMatch.approvedCount : 0;
    const ownPendingCount = leaveRequests.filter(
      (r) => r.targetDate === date && !r.isEmergency && r.status === 'pending'
    ).length;
    const ownApprovedCount = leaveRequests.filter(
      (r) => r.targetDate === date && !r.isEmergency && r.status === 'approved'
    ).length;
    return Math.max(approvedCount, ownApprovedCount) + ownPendingCount;
  }, [leaveRequests, teamLeaves, profile.teamId, date]);

  const normalSlotFull = usedOnSelectedDate >= teamMaxNormalLeaves;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) return;
    if (normalSlotFull && !isEmergency) return;
    setBusy(true);
    try {
      await onSubmitLeave(date, duration, isEmergency, reason.trim());
      setReason('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.leave}
        subtitle={
          lang === 'hi'
            ? 'शेष छुट्टियां, टीम उपलब्धता जांच और छुट्टी आवेदन'
            : 'Leave balance, team-wise 1-of-10 availability check, and applications'
        }
      />

      <InfoBanner text={`${t.teamLeaveRuleTitle}: ${t.teamLeaveRuleDesc}`} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'शेष छुट्टी बैलेंस' : 'Remaining Balance'}</p>
          <p className="text-2xl font-bold text-[#0F1B2D] font-mono tabular-nums mt-1">
            {profile.leaveBalance} {lang === 'hi' ? 'दिन' : 'days'}
          </p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'टीम आकार' : 'Team Size'}</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1 flex items-center gap-2">
            <Users className="w-5 h-5 text-slate-500" />
            <span>{profile.teamSize}</span>
          </p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <p className="text-xs text-slate-500">
            {lang === 'hi' ? `${date} सामान्य स्लॉट` : `Normal Slot (${date})`}
          </p>
          <p
            className={`text-lg font-bold mt-1.5 font-mono ${
              normalSlotFull ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {usedOnSelectedDate}/{teamMaxNormalLeaves} {lang === 'hi' ? 'उपयोग' : 'used'}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'छुट्टी की तिथि' : 'Leave Date'}</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:outline-none focus:border-[#0F1B2D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {lang === 'hi' ? 'अवधि' : 'Duration'}
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setDuration('full_day')}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  duration === 'full_day' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {lang === 'hi' ? 'पूरा दिन (Full)' : 'Full Day'}
              </button>
              <button
                type="button"
                onClick={() => setDuration('half_day')}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  duration === 'half_day' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {lang === 'hi' ? 'आधा दिन (Half)' : 'Half Day'}
              </button>
            </div>
          </div>
        </div>

        <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={isEmergency}
            onChange={(e) => setIsEmergency(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded accent-amber-600"
          />
          <div className="text-sm">
            <p className="font-semibold text-slate-900">
              {lang === 'hi' ? 'इमरजेंसी छुट्टी (Emergency Leave)' : 'Emergency Leave'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {lang === 'hi'
                ? 'टीम स्लॉट पूरा होने पर भी इमरजेंसी के लिए अलग स्वीकृति नीति से आवेदन कर सकते हैं।'
                : 'Uses separate urgent approval policy when normal team slot is full.'}
            </p>
          </div>
        </label>

        {normalSlotFull && !isEmergency ? (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
            {lang === 'hi'
              ? 'इस तिथि पर आपकी 10 सदस्य टीम का 1 सामान्य छुट्टी स्लॉट पहले से भरा है। अन्य तिथि चुनें या इमरजेंसी छुट्टी विकल्प चुनें।'
              : 'Normal leave slot (1 of 10 workers) is already occupied for this date. Pick another date or switch to Emergency Leave.'}
          </p>
        ) : null}

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-medium text-slate-700">
              {lang === 'hi' ? 'छुट्टी का कारण' : 'Leave Reason'}
            </label>
            <VoiceInputButton
              lang={lang}
              onTranscript={(txt) => setReason((prev) => (prev ? `${prev} ${txt}` : txt))}
            />
          </div>
          <textarea
            required
            minLength={5}
            maxLength={500}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              lang === 'hi'
                ? 'उदाहरण: परिवार में जरूरी काम या स्वास्थ्य समस्या।'
                : 'State reason clearly for supervisor review...'
            }
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
          />
        </div>

        <button
          type="submit"
          disabled={busy || (normalSlotFull && !isEmergency)}
          className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold hover:bg-[#1B2D47] disabled:opacity-50 cursor-pointer"
        >
          {busy ? '...' : t.submit}
        </button>
      </form>

      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          {lang === 'hi' ? 'छुट्टी इतिहास' : 'Leave History'}
        </h3>
        {leaveRequests.length === 0 ? (
          <p className="text-sm text-slate-500 py-3">{t.noRecords}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {leaveRequests.map((req) => (
              <li key={req.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 font-mono">
                    {req.targetDate} · {req.leaveDuration === 'half_day' ? 'Half Day' : 'Full Day'}
                    {req.isEmergency ? ' · Emergency' : ''}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{req.reason}</p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusText status={req.status} lang={lang} />
                  {req.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => onCancel(req.id)}
                      className="text-xs font-medium text-slate-600 hover:text-red-700 underline cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
