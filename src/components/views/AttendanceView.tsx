import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  FileWarning,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { tryUploadPrivateEvidence } from '../../lib/cloudSync';
import {
  captureCurrentGps,
  compressImageToDataUrl,
  loadLocalPunch,
  saveLocalPunch,
  type GpsFix,
  type LocalPunchRecord,
} from '../../lib/evidenceStore';
import { evaluateGeofence, syncGeofencesFromCloud } from '../../lib/geofence';
import { APP_TEXT } from '../../lib/i18n';
import { appendAuditLog } from '../../lib/slaEngine';
import type { AttendanceRecord, Lang, WorkerProfile, WorkerRequest } from '../../types';
import { BottomSheet, formatINR, InfoBanner, SectionHeader, StatusText } from '../ui/Primitives';

export function AttendanceView({
  lang,
  profile,
  attendance,
  requests,
  onSubmitCorrection,
  onSubmitSelfPunch,
}: {
  lang: Lang;
  profile: WorkerProfile;
  attendance: AttendanceRecord[];
  requests: WorkerRequest[];
  onSubmitCorrection: (date: string, reason: string, attachmentName?: string) => Promise<void>;
  onSubmitSelfPunch: (payload: {
    action: 'punch_in' | 'punch_out';
    date: string;
    timeLabel: string;
    gps: GpsFix;
    attachmentName: string;
  }) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState<string>(attendance[0]?.date || todayStr);
  const [showModal, setShowModal] = useState(false);
  const [corrDate, setCorrDate] = useState(selectedDate);
  const [corrReason, setCorrReason] = useState('');
  const [busy, setBusy] = useState(false);

  // Worker GPS + Selfie self-punch state (PDF §4.2)
  const [localPunch, setLocalPunch] = useState<LocalPunchRecord | null>(() =>
    loadLocalPunch(profile.ownerId, todayStr)
  );
  const [gps, setGps] = useState<GpsFix | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [selfieDataUrl, setSelfieDataUrl] = useState('');
  const [selfieName, setSelfieName] = useState('');
  const [punchBusy, setPunchBusy] = useState(false);
  const [punchMsg, setPunchMsg] = useState('');

  useEffect(() => {
    setLocalPunch(loadLocalPunch(profile.ownerId, todayStr));
  }, [profile.ownerId, todayStr]);

  useEffect(() => {
    void syncGeofencesFromCloud();
  }, [profile.siteId]);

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

  const handleCaptureGps = async () => {
    setGpsBusy(true);
    setGpsError('');
    try {
      const fix = await captureCurrentGps();
      setGps(fix);
    } catch (e) {
      const raw = e instanceof Error ? e.message : '';
      setGpsError(
        raw === 'GPS_UNSUPPORTED'
          ? lang === 'hi'
            ? 'इस डिवाइस में GPS उपलब्ध नहीं है।'
            : 'GPS is not supported on this device.'
          : lang === 'hi'
            ? 'लोकेशन अनुमति चालू करें और दोबारा प्रयास करें।'
            : 'Enable Location permission and try capturing GPS again.'
      );
    } finally {
      setGpsBusy(false);
    }
  };

  const handleSelfieSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelfieName(file.name.slice(0, 80) || `selfie_${todayStr}.jpg`);
    void tryUploadPrivateEvidence(profile.ownerId, 'selfies', file);
    try {
      const compressed = await compressImageToDataUrl(file, 360, 0.62);
      setSelfieDataUrl(compressed);
    } catch {
      setSelfieDataUrl('');
    }
  };

  const handleSelfPunch = async (action: 'punch_in' | 'punch_out') => {
    setPunchMsg('');
    setGpsError('');
    let activeGps = gps;
    if (!activeGps) {
      setGpsBusy(true);
      try {
        activeGps = await captureCurrentGps();
        setGps(activeGps);
      } catch {
        setGpsError(
          lang === 'hi'
            ? 'पंच करने के लिए पहले GPS लोकेशन कैप्चर करें।'
            : 'Please capture your live GPS location before punching.'
        );
        setGpsBusy(false);
        return;
      } finally {
        setGpsBusy(false);
      }
    }
    if (!selfieDataUrl) {
      setPunchMsg(
        lang === 'hi'
          ? 'कृपया पहचान सत्यापन के लिए सेल्फी फोटो लें।'
          : 'Please capture a selfie photo for identity verification.'
      );
      return;
    }

    setPunchBusy(true);
    const timeLabel = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const attachName = `selfie_${action}_${todayStr}.jpg`;

    try {
      await onSubmitSelfPunch({
        action,
        date: todayStr,
        timeLabel,
        gps: activeGps,
        attachmentName: attachName,
      });

      const nextRecord: LocalPunchRecord = {
        date: todayStr,
        workerUid: profile.ownerId,
        siteId: profile.siteId,
        siteName: profile.siteName,
        ...(localPunch || {}),
        ...(action === 'punch_in'
          ? { punchInTime: timeLabel, punchInGps: activeGps, punchInSelfie: selfieDataUrl }
          : { punchOutTime: timeLabel, punchOutGps: activeGps, punchOutSelfie: selfieDataUrl }),
      };
      saveLocalPunch(nextRecord);
      setLocalPunch(nextRecord);
      setSelfieDataUrl('');
      setSelfieName('');
      appendAuditLog({
        actor: profile.fullName,
        role: 'worker',
        action: action === 'punch_in' ? 'SELF_PUNCH_IN' : 'SELF_PUNCH_OUT',
        entityType: 'attendance',
        entityId: `${profile.ownerId}_${todayStr}`,
        details: `${timeLabel} @ ${activeGps.latitude},${activeGps.longitude} (±${activeGps.accuracyMeters}m) · ${profile.siteName}`,
      });
      setPunchMsg(
        lang === 'hi'
          ? `${action === 'punch_in' ? 'पंच-इन' : 'पंच-आउट'} (${timeLabel}) सुपरवाइजर वेरिफिकेशन के लिए भेजा गया!`
          : `${action === 'punch_in' ? 'Punch-In' : 'Punch-Out'} (${timeLabel}) sent for supervisor verification!`
      );
    } finally {
      setPunchBusy(false);
    }
  };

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
            ? 'GPS + सेल्फी ऑन-साइट पंच इन/आउट, ड्यूटी घंटे और मासिक हाजिरी कैलेंडर'
            : 'GPS + Selfie on-site punch in/out, duty hours, and monthly attendance calendar'
        }
        action={
          <button
            type="button"
            onClick={() => {
              setCorrDate(activeRecord?.date || todayStr);
              setShowModal(true);
            }}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0F1B2D] text-white text-sm font-medium hover:bg-[#1B2D47] whitespace-nowrap cursor-pointer"
          >
            <FileWarning className="w-4 h-4 text-amber-400" />
            <span>{lang === 'hi' ? 'सुधार अनुरोध' : 'Correction Request'}</span>
          </button>
        }
      />

      {/* NEW: On-Site GPS + Selfie Self-Punch Card (PDF §4.2) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-amber-700 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'ऑन-साइट GPS + सेल्फी हाजिरी' : 'On-Site GPS + Selfie Punch'}</span>
            </p>
            <h3 className="text-base font-bold text-slate-900 mt-0.5">
              {profile.siteName} · <span className="font-mono text-sm text-slate-600">{todayStr}</span>
            </h3>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono">
            {localPunch?.punchInTime ? (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                IN {localPunch.punchInTime}
              </span>
            ) : null}
            {localPunch?.punchOutTime ? (
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200">
                OUT {localPunch.punchOutTime}
              </span>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* GPS Step */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-700" />
                <span>{lang === 'hi' ? '1. GPS लोकेशन कैप्चर' : '1. Live GPS Location'}</span>
              </span>
              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={gpsBusy}
                className="min-h-[34px] px-3 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${gpsBusy ? 'animate-spin' : ''}`} />
                <span>{gps ? (lang === 'hi' ? 'अपडेट करें' : 'Refresh') : lang === 'hi' ? 'लोकेशन लें' : 'Get GPS'}</span>
              </button>
            </div>
            {gps ? (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold tabular-nums text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                  {gps.latitude}, {gps.longitude} (±{gps.accuracyMeters}m)
                </p>
                {(() => {
                  const geo = evaluateGeofence(profile.siteId, gps.latitude, gps.longitude);
                  if (!geo.configured) return null;
                  return (
                    <p
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                        geo.inside
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-900 border-amber-300'
                      }`}
                    >
                      {geo.inside ? '✓ ' : '⚠ '}
                      {lang === 'hi' ? geo.labelHi : geo.labelEn}
                    </p>
                  );
                })()}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {lang === 'hi' ? 'साइट उपस्थिति सत्यापन के लिए GPS निर्देशांक।' : 'Captures site coordinates for presence verification.'}
              </p>
            )}
            {gpsError ? <p className="text-xs text-red-700 font-medium">{gpsError}</p> : null}
          </div>

          {/* Selfie Step */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-amber-700" />
                <span>{lang === 'hi' ? '2. सेल्फी फोटो लें' : '2. Capture Selfie'}</span>
              </span>
              <label className="min-h-[34px] px-3 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#1B2D47]">
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                <span>{selfieDataUrl ? (lang === 'hi' ? 'बदलें' : 'Retake') : lang === 'hi' ? 'कैमरा खोलें' : 'Take Selfie'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handleSelfieSelect}
                  className="hidden"
                />
              </label>
            </div>
            {selfieDataUrl ? (
              <div className="flex items-center gap-2.5">
                <img
                  src={selfieDataUrl}
                  alt="Selfie preview"
                  className="w-12 h-12 rounded-xl object-cover border border-slate-300 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'सेल्फी तैयार' : 'Selfie ready'}</span>
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 truncate">{selfieName}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {lang === 'hi' ? 'पहचान की पुष्टि के लिए फ्रंट कैमरा से फोटो लें।' : 'Front camera selfie attached for identity check.'}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={punchBusy || gpsBusy}
            onClick={() => handleSelfPunch('punch_in')}
            className="flex-1 min-w-[140px] min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{punchBusy ? '...' : lang === 'hi' ? 'पंच-इन करें' : 'Punch In'}</span>
          </button>
          <button
            type="button"
            disabled={punchBusy || gpsBusy}
            onClick={() => handleSelfPunch('punch_out')}
            className="flex-1 min-w-[140px] min-h-[44px] px-4 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-amber-400" />
            <span>{punchBusy ? '...' : lang === 'hi' ? 'पंच-आउट करें' : 'Punch Out'}</span>
          </button>
        </div>

        {punchMsg ? (
          <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
            {punchMsg}
          </p>
        ) : null}

        {(localPunch?.punchInSelfie || localPunch?.punchOutSelfie) ? (
          <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100">
            {localPunch?.punchInSelfie ? (
              <div className="flex items-center gap-2.5">
                <img
                  src={localPunch.punchInSelfie}
                  alt="Punch In selfie"
                  className="w-10 h-10 rounded-lg object-cover border border-emerald-200"
                />
                <div className="text-[11px] font-mono text-slate-600">
                  <p className="font-semibold text-emerald-800">IN · {localPunch.punchInTime}</p>
                  {localPunch.punchInGps ? (
                    <p>{localPunch.punchInGps.latitude}, {localPunch.punchInGps.longitude}</p>
                  ) : null}
                </div>
              </div>
            ) : null}
            {localPunch?.punchOutSelfie ? (
              <div className="flex items-center gap-2.5">
                <img
                  src={localPunch.punchOutSelfie}
                  alt="Punch Out selfie"
                  className="w-10 h-10 rounded-lg object-cover border border-blue-200"
                />
                <div className="text-[11px] font-mono text-slate-600">
                  <p className="font-semibold text-blue-800">OUT · {localPunch.punchOutTime}</p>
                  {localPunch.punchOutGps ? (
                    <p>{localPunch.punchOutGps.latitude}, {localPunch.punchOutGps.longitude}</p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <InfoBanner
        text={
          lang === 'hi'
            ? 'आपका GPS + सेल्फी पंच सुपरवाइजर वेरिफिकेशन के लिए तुरंत सिंक होता है। अंतिम स्वीकृत हाजिरी रिकॉर्ड सुपरवाइजर लॉक करता है।'
            : 'Your GPS + selfie punch syncs immediately to Supervisor verification. Final payroll-locked attendance is confirmed by your assigned Supervisor.'
        }
        tone="amber"
      />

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
              <span>{lang === 'hi' ? 'सुपरवाइजर पंच विवरण (Verified)' : 'Supervisor Punch Detail (Verified)'}</span>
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
            {lang === 'hi' ? 'भेजे गए पंच व सुधार अनुरोध' : 'Submitted Punches & Correction Requests'}
          </h3>
          <ul className="divide-y divide-slate-100">
            {correctionRequests.map((r) => (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {r.title} <span className="font-mono text-xs text-slate-500">· {r.targetDate}</span>
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{r.reason}</p>
                  {r.attachmentName ? (
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">{r.attachmentName}</p>
                  ) : null}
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
