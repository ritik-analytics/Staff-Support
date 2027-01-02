import { useEffect, useState } from 'react';
import { AlertTriangle, Clock, HardHat, KeyRound, ShieldAlert } from 'lucide-react';
import { PPE_KIT_BANNER_URL } from '../../lib/firebase';
import { APP_TEXT, SAFETY_ITEMS } from '../../lib/i18n';
import { evaluateRequestSla, loadSlaConfig } from '../../lib/slaEngine';
import type { Lang, WorkerRequest } from '../../types';
import { ImageWithFallback, InfoBanner, SectionHeader, StatusText } from '../ui/Primitives';

export function SafetyPpeView({
  lang,
  requests,
  onCreateSafetyRequest,
  onReportNotReceived,
}: {
  lang: Lang;
  requests: WorkerRequest[];
  onCreateSafetyRequest: (itemKey: string, itemLabel: string, qty: number, reason: string) => Promise<void>;
  onConfirmOtp?: (requestId: string) => Promise<void>;
  onReportNotReceived: (requestId: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [selectedKey, setSelectedKey] = useState<string>(SAFETY_ITEMS[0].key);
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const safetyRequests = requests.filter((r) => r.requestType === 'safety_ppe');
  const slaConfig = loadSlaConfig();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = SAFETY_ITEMS.find((i) => i.key === selectedKey) || SAFETY_ITEMS[0];
    if (reason.trim().length < 5) return;
    setBusy(true);
    try {
      await onCreateSafetyRequest(item.key, item.en, qty, reason.trim());
      setReason('');
      setQty(1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.safety}
        subtitle={
          lang === 'hi'
            ? `Safety First · ${slaConfig.ppeHours} घंटे में उपकरण और OTP से प्राप्ति पुष्टि`
            : `Safety First · ${slaConfig.ppeHours}-hour issuance SLA with OTP delivery confirmation`
        }
      />

      {/* Generated PPE Kit Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-[#0F1B2D] h-40 sm:h-52">
        <ImageWithFallback
          src={PPE_KIT_BANNER_URL}
          alt="Industrial safety PPE equipment kit"
          className="w-full h-full object-cover"
          fallbackTitle="Safety First PPE"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A1320]/85 via-[#0A1320]/30 to-transparent" />
        <div className="absolute bottom-4 left-5 right-5 text-white">
          <p className="text-xs font-medium text-amber-300">
            {lang === 'hi' ? `${slaConfig.ppeHours} घंटे की समय सीमा` : `${slaConfig.ppeHours}-Hour Issuance Guarantee`}
          </p>
          <p className="text-base sm:text-lg font-semibold mt-0.5">
            {lang === 'hi'
              ? 'सही सुरक्षा उपकरण हर कामगार का अधिकार है'
              : 'Every worker receives certified PPE on duty'}
          </p>
        </div>
      </div>

      <InfoBanner text={t.safetyPolicyBanner} tone="amber" />

      {/* Equipment Request Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4"
      >
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <HardHat className="w-4 h-4 text-amber-600" />
          <span>{lang === 'hi' ? 'सेफ्टी सामान चुनें' : 'Select Safety Equipment'}</span>
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {SAFETY_ITEMS.map((item) => {
            const active = selectedKey === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSelectedKey(item.key)}
                className={`min-h-[48px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {lang === 'hi' ? item.hi : item.en}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-1">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {lang === 'hi' ? 'मात्रा (Qty)' : 'Quantity'}
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
              className="w-full h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:outline-none focus:border-[#0F1B2D]"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {lang === 'hi' ? 'कारण (टूट गया / नया चाहिए / साइज़)' : 'Reason (Damaged / Replacement / Size)'}
            </label>
            <input
              type="text"
              required
              minLength={5}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'उदाहरण: पुराने हेलमेट का स्ट्रैप टूट गया है।'
                  : 'Example: Existing shoe sole cracked, size 9 needed.'
              }
              className="w-full h-11 rounded-xl border border-slate-300 px-3.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy || reason.trim().length < 5}
          className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold hover:bg-[#1B2D47] disabled:opacity-60 cursor-pointer"
        >
          {busy ? '...' : t.submit}
        </button>
      </form>

      {/* Requests + OTP Receiving Workflow */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          {lang === 'hi' ? 'सेफ्टी अनुरोध और OTP पुष्टि' : 'Equipment Requests & OTP Confirmation'}
        </h3>
        {safetyRequests.length === 0 ? (
          <p className="text-sm text-slate-500 py-3">{t.noRecords}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {safetyRequests.map((req) => {
              const sla = evaluateRequestSla(req, slaConfig, nowMs);
              const showTimer = ['pending', 'ready', 'escalated'].includes(req.status);
              return (
                <li key={req.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {req.title} · Qty {req.quantity}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">{req.reason}</p>
                      {req.adminNote ? (
                        <p className="text-xs text-slate-500 mt-1">{req.adminNote}</p>
                      ) : null}
                    </div>
                    <StatusText status={req.status} lang={lang} />
                  </div>

                  {showTimer ? (
                    <div className="space-y-1.5">
                      <p
                        className={`text-xs flex items-center gap-1.5 font-medium ${
                          sla.isOverdue ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {sla.isOverdue ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{lang === 'hi' ? sla.labelHi : sla.labelEn}</span>
                      </p>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${sla.isOverdue ? 'bg-red-600' : 'bg-amber-500'}`}
                          style={{ width: `${sla.progressPct}%` }}
                        />
                      </div>
                      {sla.isOverdue && req.status === 'pending' ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                          <span className="text-xs text-red-800 font-medium">
                            {lang === 'hi'
                              ? '24 घंटे की सीमा पार हो गई — सुपरवाइजर जवाबदेही अलर्ट'
                              : '24-hour PPE SLA overdue — Supervisor accountability alert'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onReportNotReceived(req.id)}
                            className="min-h-[32px] px-3 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 cursor-pointer"
                          >
                            {lang === 'hi' ? 'एडमिन को भेजें' : 'Escalate to Admin'}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {req.status === 'ready' && !req.otpConfirmed ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 text-amber-950 min-w-0">
                          <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <p className="font-bold text-sm">
                              {lang === 'hi'
                                ? 'सुपरवाइजर को यह OTP बताएं'
                                : 'Share This OTP With Your Supervisor'}
                            </p>
                            <p className="text-amber-900 mt-0.5 leading-relaxed">
                              {lang === 'hi'
                                ? 'PPE सामान मिल जाने के बाद यह 4-अंकीय OTP सुपरवाइजर को बताएं — सुपरवाइजर अपने ऐप में OTP डालकर पुष्टि करेगा।'
                                : 'Once you receive your PPE kit, tell this 4-digit OTP to your supervisor. The supervisor will enter it in their app to confirm handover.'}
                            </p>
                          </div>
                        </div>
                        <span className="text-2xl font-extrabold font-mono tracking-widest text-[#0F1B2D] bg-white border-2 border-amber-400 rounded-xl px-4 py-2 shrink-0">
                          {req.otpCode || '—'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onReportNotReceived(req.id)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-red-200 bg-white text-red-700 text-xs font-semibold hover:bg-red-50 whitespace-nowrap cursor-pointer"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>{lang === 'hi' ? 'सामान नहीं मिला रिपोर्ट करें' : 'Report Not Received'}</span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
