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
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [otpErr, setOtpErr] = useState<Record<string, string>>({});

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
          `Ready at Site Store Counter. Share your 4-digit OTP with Supervisor upon receiving PPE.`,
        expectedDate: new Date().toISOString().slice(0, 10),
        otpCode: otp,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyWorkerOtp = async (req: WorkerRequest) => {
    const typed = (otpInputs[req.id] || '').trim();
    if (!req.otpCode || typed !== req.otpCode) {
      setOtpErr((prev) => ({
        ...prev,
        [req.id]:
          lang === 'hi'
            ? 'गलत OTP। वर्कर से उसके ऐप में दिख रहा सही 4-अंकीय OTP पूछें।'
            : 'Invalid OTP. Ask the worker for the 4-digit OTP shown in their app.',
      }));
      return;
    }
    setOtpErr((prev) => ({ ...prev, [req.id]: '' }));
    setBusyId(req.id);
    try {
      await onProcessRequest({
        worker: workerMap.get(req.ownerId),
        request: req,
        nextStatus: 'confirmed',
        adminNote: `Handover confirmed by Supervisor after verifying worker OTP ${req.otpCode}.`,
        otpCode: req.otpCode,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'सेफ्टी PPE व OTP सत्यापन डेस्क' : 'Safety PPE & OTP Verification Desk'}
        subtitle={
          lang === 'hi'
            ? '24 घंटे में PPE तैयार करें → सामान देते समय वर्कर से OTP पूछें → यहाँ OTP डालकर डिलीवरी पुष्टि करें'
            : 'Mark PPE ready → ask worker for their 4-digit OTP on handover → enter OTP here to confirm'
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
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-3">
                    <div className="flex items-start gap-2.5 text-amber-950">
                      <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <p className="font-bold">
                          {lang === 'hi'
                            ? 'वर्कर द्वारा बताया गया 4-अंकीय OTP डालें'
                            : 'Enter 4-Digit OTP Shared by Worker'}
                        </p>
                        <p className="text-amber-800 mt-0.5">
                          {lang === 'hi'
                            ? 'सामान सौंपने पर वर्कर अपने SVR Labour ऐप से OTP बताएगा — यहाँ डालकर पुष्टि करें।'
                            : 'Ask the worker for the OTP shown on their SVR Labour app to confirm handover.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="4-digit OTP"
                        value={otpInputs[req.id] || ''}
                        onChange={(e) =>
                          setOtpInputs((prev) => ({
                            ...prev,
                            [req.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                          }))
                        }
                        className="h-11 sm:w-40 rounded-xl border border-amber-300 bg-white px-3 text-base font-bold font-mono tracking-widest focus:outline-none focus:border-[#0F1B2D]"
                      />
                      <button
                        type="button"
                        disabled={busyId === req.id || (otpInputs[req.id] || '').length !== 4}
                        onClick={() => void handleVerifyWorkerOtp(req)}
                        className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {busyId === req.id
                            ? '...'
                            : lang === 'hi'
                              ? 'OTP सत्यापित कर पुष्टि करें'
                              : 'Verify OTP & Confirm Handover'}
                        </span>
                      </button>
                    </div>
                    {otpErr[req.id] ? (
                      <p className="text-xs font-semibold text-red-700">{otpErr[req.id]}</p>
                    ) : null}
                  </div>
                ) : null}

                {req.otpConfirmed || req.status === 'confirmed' ? (
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {lang === 'hi'
                        ? `OTP (${req.otpCode}) से हैंडओवर पुष्टि हो चुकी है`
                        : `PPE handover confirmed via OTP (${req.otpCode})`}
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
