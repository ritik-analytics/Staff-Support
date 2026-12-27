import { useMemo, useState } from 'react';
import { HardHat, KeyRound, ShieldCheck } from 'lucide-react';
import type { Lang, RequestStatus, WorkerProfile, WorkerRequest } from '../../types';
import { SectionHeader, StatusText } from '../ui/Primitives';

export function SupervisorSafetyView({
  lang,
  workers,
  requests,
  onProcessRequest,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  requests: WorkerRequest[];
  onProcessRequest: (input: {
    worker: WorkerProfile | undefined;
    request: WorkerRequest;
    nextStatus: RequestStatus;
    adminNote: string;
    expectedDate?: string;
    otpCode?: string;
  }) => Promise<void>;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const workerMap = useMemo(() => {
    const m = new Map<string, WorkerProfile>();
    workers.forEach((w) => m.set(w.ownerId, w));
    return m;
  }, [workers]);

  const safetyRequests = useMemo(
    () => requests.filter((r) => r.requestType === 'safety_ppe'),
    [requests]
  );

  const markReadyWithOtp = async (req: WorkerRequest) => {
    setBusyId(req.id);
    const otp = req.otpCode || String(Math.floor(1000 + Math.random() * 9000));
    try {
      await onProcessRequest({
        worker: workerMap.get(req.ownerId),
        request: req,
        nextStatus: 'ready',
        adminNote:
          notes[req.id] ||
          `Ready at Site Store Counter. Confirm pickup in SVR Labour using OTP ${otp}.`,
        expectedDate: new Date().toISOString().slice(0, 10),
        otpCode: otp,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'सेफ्टी PPE व 4-अंकीय OTP जारी करें' : 'Safety PPE & Pickup OTP Desk'}
        subtitle={
          lang === 'hi'
            ? '24 घंटे के अंदर सेफ्टी सामान तैयार कर OTP भेजें — लेबर ऐप में OTP पुष्टि होते ही रिकॉर्ड अपडेट होगा'
            : 'Mark PPE gear ready and dispatch a 4-digit OTP synced live to the worker SVR Labour app'
        }
      />

      {safetyRequests.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-sm text-slate-500">
          {lang === 'hi' ? 'अभी कोई सेफ्टी सामान अनुरोध नहीं है।' : 'No safety equipment requests yet.'}
        </div>
      ) : (
        <div className="space-y-3">
          {safetyRequests.map((req) => {
            const w = workerMap.get(req.ownerId);
            const isPending = ['pending', 'escalated'].includes(req.status);
            const isReady = req.status === 'ready';

            return (
              <div
                key={req.id}
                className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {w?.fullName || req.workerName || 'Worker'} · {w?.employeeCode || ''} ·{' '}
                      {req.targetDate}
                    </p>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5 flex items-center gap-2">
                      <HardHat className="w-4 h-4 text-amber-600" />
                      <span>
                        {req.title} (×{req.quantity})
                      </span>
                    </h3>
                    <p className="text-sm text-slate-700 mt-1">{req.reason}</p>
                  </div>
                  <StatusText status={req.status} lang={lang} />
                </div>

                {isReady ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-amber-950">
                      <KeyRound className="w-5 h-5 text-amber-700 shrink-0" />
                      <div className="text-xs">
                        <p className="font-semibold">
                          {lang === 'hi'
                            ? 'वर्कर को यह OTP भेज दिया गया है'
                            : 'OTP Dispatched to Worker App'}
                        </p>
                        <p className="text-amber-800 mt-0.5">
                          {lang === 'hi'
                            ? 'सामान देने पर वर्कर अपने ऐप में OTP से पुष्टि करेगा'
                            : 'Worker confirms delivery in SVR Labour upon collection'}
                        </p>
                      </div>
                    </div>
                    <span className="text-2xl font-bold font-mono tracking-widest text-[#0F1B2D] bg-white border border-amber-300 rounded-xl px-3.5 py-1.5">
                      {req.otpCode}
                    </span>
                  </div>
                ) : null}

                {req.otpConfirmed ? (
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {lang === 'hi'
                        ? `वर्कर ने OTP (${req.otpCode}) से सामान प्राप्त होने की पुष्टि कर दी`
                        : `Worker confirmed pickup via OTP (${req.otpCode})`}
                    </span>
                  </div>
                ) : null}

                {isPending ? (
                  <>
                    <input
                      type="text"
                      value={notes[req.id] ?? ''}
                      onChange={(e) => setNotes((p) => ({ ...p, [req.id]: e.target.value }))}
                      placeholder={
                        lang === 'hi'
                          ? 'स्टोर काउंटर या मिलने का स्थान लिखें...'
                          : 'Store counter or pickup location note...'
                      }
                      className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm"
                    />
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => markReadyWithOtp(req)}
                      className="min-h-[44px] px-5 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4 text-amber-400" />
                      <span>
                        {busyId === req.id
                          ? '...'
                          : lang === 'hi'
                            ? 'तैयार चिह्नित करें व OTP भेजें'
                            : 'Mark Ready & Send 4-Digit OTP'}
                      </span>
                    </button>
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
