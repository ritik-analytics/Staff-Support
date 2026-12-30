import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Paperclip, Receipt, Zap } from 'lucide-react';
import { tryUploadPrivateEvidence } from '../../lib/cloudSync';
import { compressImageToDataUrl, loadEvidencePreview, saveEvidencePreview } from '../../lib/evidenceStore';
import { APP_TEXT, URGENT_CATEGORIES } from '../../lib/i18n';
import { evaluateRequestSla, loadSlaConfig, parsePaymentMeta } from '../../lib/slaEngine';
import type { Lang, WorkerRequest } from '../../types';
import { formatINR, InfoBanner, SectionHeader, StatusText } from '../ui/Primitives';
import { VoiceInputButton } from '../ui/VoiceInputButton';

export function MoneyRequestsView({
  mode,
  lang,
  requests,
  onCreateAdvance,
  onCreateUrgent,
  onCancel,
  onEscalate,
}: {
  mode: 'advance' | 'urgent_money';
  lang: Lang;
  requests: WorkerRequest[];
  onCreateAdvance: (amount: number, reason: string, attachmentName?: string) => Promise<void>;
  onCreateUrgent: (
    amount: number,
    category: string,
    reason: string,
    attachmentName?: string
  ) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
  onEscalate: (id: string, note: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const isUrgent = mode === 'urgent_money';
  const [amount, setAmount] = useState(isUrgent ? '1500' : '5000');
  const [category, setCategory] = useState<string>(URGENT_CATEGORIES[0].key);
  const [reason, setReason] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentPreview, setAttachmentPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const list = requests.filter((r) => r.requestType === mode);
  const slaConfig = loadSlaConfig();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const cleanName = file.name.slice(0, 120);
    setAttachmentName(cleanName);
    const owner = requests[0]?.ownerId || 'worker';
    void tryUploadPrivateEvidence(owner, 'bills', file);
    if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageToDataUrl(file, 480, 0.65);
        setAttachmentPreview(compressed);
        saveEvidencePreview(cleanName, compressed);
      } catch {
        setAttachmentPreview('');
      }
    } else {
      setAttachmentPreview('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setFormErr(lang === 'hi' ? 'सही राशि दर्ज करें।' : 'Enter a valid amount.');
      return;
    }
    if (isUrgent && (num < 1000 || num > 2000)) {
      setFormErr(
        lang === 'hi'
          ? 'तत्काल सहायता केवल ₹1,000 से ₹2,000 के बीच मान्य है।'
          : 'Urgent money must be between ₹1,000 and ₹2,000.'
      );
      return;
    }
    if (reason.trim().length < 5) {
      setFormErr(lang === 'hi' ? 'कृपया स्पष्ट कारण लिखें।' : 'Please enter a clear reason.');
      return;
    }
    setBusy(true);
    try {
      if (isUrgent) {
        await onCreateUrgent(num, category, reason.trim(), attachmentName);
      } else {
        await onCreateAdvance(num, reason.trim(), attachmentName);
      }
      setReason('');
      setAttachmentName('');
      setAttachmentPreview('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={isUrgent ? t.urgent_money : t.advance}
        subtitle={
          isUrgent
            ? lang === 'hi'
              ? `विशेष प्राथमिकता सहायता · ${slaConfig.emergencyMoneyHours} घंटे में समाधान लक्ष्य · बिल/फोटो सबूत सहित`
              : `Priority emergency payout · ${slaConfig.emergencyMoneyHours}-hr target SLA · Bill/photo evidence supported`
            : lang === 'hi'
              ? 'अपनी जरूरत के अनुसार एडवांस राशि के लिए आवेदन करें और UTR/भुगतान स्थिति ट्रैक करें'
              : 'Request a salary advance, attach supporting proof, and track UTR / payment status'
        }
      />

      {isUrgent ? <InfoBanner text={t.urgentPolicyBanner} tone="amber" /> : null}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          {isUrgent ? <Zap className="w-4 h-4 text-amber-600" /> : null}
          <span>
            {isUrgent
              ? lang === 'hi'
                ? 'तत्काल सहायता आवेदन (₹1,000 – ₹2,000)'
                : 'New Urgent Money Request (₹1,000 – ₹2,000)'
              : lang === 'hi'
                ? 'नया एडवांस आवेदन'
                : 'New Advance Request'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {lang === 'hi' ? 'राशि (₹)' : 'Amount (₹)'}
            </label>
            <input
              type="number"
              required
              min={isUrgent ? 1000 : 100}
              max={isUrgent ? 2000 : 50000}
              step={100}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F1B2D]"
            />
          </div>

          {isUrgent ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {lang === 'hi' ? 'इमरजेंसी प्रकार' : 'Emergency Type'}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm bg-white focus:outline-none focus:border-[#0F1B2D]"
              >
                {URGENT_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {lang === 'hi' ? c.hi : c.en}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-medium text-slate-700">
              {isUrgent
                ? lang === 'hi'
                  ? 'इमरजेंसी कारण (अनिवार्य)'
                  : 'Emergency Reason (Required)'
                : lang === 'hi'
                  ? 'एडवांस का कारण'
                  : 'Reason for Advance'}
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
              isUrgent
                ? lang === 'hi'
                  ? 'तुरंत मदद की जरूरत का कारण लिखें...'
                  : 'Explain why urgent funds are needed within 1 hour...'
                : lang === 'hi'
                  ? 'उदाहरण: घर खर्च या बच्चों की फीस के लिए।'
                  : 'Example: Household rent or family expense.'
            }
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
          />
        </div>

        {/* Supporting Bill / Photo Evidence (PDF §4.4) */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            {isUrgent
              ? lang === 'hi'
                ? 'बिल / फोटो सबूत संलग्न करें (दवाई/अस्पताल/रसीद)'
                : 'Supporting Bill / Photo Evidence (optional / recommended)'
              : lang === 'hi'
                ? 'सहायक रसीद / दस्तावेज (वैकल्पिक)'
                : 'Supporting Receipt / Document (optional)'}
          </label>
          <label className="flex items-center gap-3 min-h-[48px] px-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-sm text-slate-700">
            <Paperclip className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="truncate">
              {attachmentName
                ? attachmentName
                : lang === 'hi'
                  ? 'बिल या फोटो चुनें / कैमरा से खींचें'
                  : 'Choose bill photo or capture image'}
            </span>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          {attachmentPreview ? (
            <div className="mt-2.5 flex items-center gap-3 p-2 rounded-xl bg-slate-50 border border-slate-200">
              <img
                src={attachmentPreview}
                alt="Bill preview"
                className="w-12 h-12 rounded-lg object-cover border border-slate-300"
              />
              <p className="text-xs text-slate-600 truncate flex-1">{attachmentName}</p>
              <button
                type="button"
                onClick={() => {
                  setAttachmentName('');
                  setAttachmentPreview('');
                }}
                className="text-xs font-semibold text-red-700 px-2 cursor-pointer"
              >
                {lang === 'hi' ? 'हटाएं' : 'Remove'}
              </button>
            </div>
          ) : null}
        </div>

        {formErr ? (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2">
            {formErr}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className={`w-full sm:w-auto min-h-[44px] px-6 rounded-xl text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
            isUrgent ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#0F1B2D] hover:bg-[#1B2D47]'
          }`}
        >
          {busy ? '...' : t.submit}
        </button>
      </form>

      {/* History */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          {isUrgent
            ? lang === 'hi'
              ? 'तत्काल सहायता इतिहास'
              : 'Urgent Money History'
            : lang === 'hi'
              ? 'एडवांस इतिहास'
              : 'Advance Request History'}
        </h3>
        {list.length === 0 ? (
          <p className="text-sm text-slate-500 py-3">{t.noRecords}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((req) => {
              const sla = evaluateRequestSla(req, slaConfig, nowMs);
              const meta = parsePaymentMeta(req.adminNote);
              const preview = req.attachmentName ? loadEvidencePreview(req.attachmentName) : '';
              return (
                <li key={req.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                          {formatINR(req.amount)}
                        </p>
                        {meta.stage ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                            {meta.stage}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-sm text-slate-700 mt-0.5">{req.reason}</p>
                      <p className="text-xs text-slate-500 mt-1 font-mono">
                        {req.targetDate}
                        {req.expectedDate ? ` · Expected: ${req.expectedDate}` : ''}
                        {req.attachmentName ? ` · 📎 ${req.attachmentName}` : ''}
                      </p>
                    </div>
                    <StatusText status={req.status} lang={lang} />
                  </div>

                  {preview ? (
                    <img
                      src={preview}
                      alt={req.attachmentName}
                      className="w-20 h-20 rounded-xl object-cover border border-slate-200"
                    />
                  ) : null}

                  {(meta.approvedAmount || meta.utr) ? (
                    <div className="flex flex-wrap items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs text-emerald-900 font-mono">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      {meta.approvedAmount ? (
                        <span>
                          {lang === 'hi' ? 'स्वीकृत राशि:' : 'Approved:'}{' '}
                          <strong>{formatINR(meta.approvedAmount)}</strong>
                        </span>
                      ) : null}
                      {meta.utr ? (
                        <span className="inline-flex items-center gap-1">
                          <Receipt className="w-3.5 h-3.5" />
                          UTR: <strong>{meta.utr}</strong>
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {meta.cleanNote ? (
                    <p className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2">
                      {meta.cleanNote}
                    </p>
                  ) : null}

                  {['pending', 'escalated'].includes(req.status) ? (
                    <div className="space-y-1">
                      <p
                        className={`text-xs flex items-center gap-1.5 font-medium ${
                          sla.isOverdue || sla.needsSupervisorEscalation
                            ? 'text-red-700'
                            : 'text-amber-700'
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
                          className={`h-full rounded-full transition-all ${
                            sla.isOverdue ? 'bg-red-600' : isUrgent ? 'bg-amber-500' : 'bg-[#0F1B2D]'
                          }`}
                          style={{ width: `${sla.progressPct}%` }}
                        />
                      </div>
                      {sla.needsSupervisorEscalation ? (
                        <p className="text-[11px] text-red-700 font-semibold">
                          {lang === 'hi'
                            ? `सुपरवाइजर द्वारा ${slaConfig.supervisorAutoEscalateHours} घंटे में फॉरवर्ड नहीं हुआ — एडमिन को एस्केलेट करने योग्य!`
                            : `Not forwarded by supervisor within ${slaConfig.supervisorAutoEscalateHours}h — eligible for Admin escalation!`}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {req.status === 'pending' ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onCancel(req.id)}
                        className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {t.cancel}
                      </button>
                      {(isUrgent || sla.isOverdue || sla.needsSupervisorEscalation) ? (
                        <button
                          type="button"
                          onClick={() =>
                            onEscalate(
                              req.id,
                              `[FWD:ADMIN] Worker escalated ${mode} request to Admin (SLA breach / urgent review).`
                            )
                          }
                          className="min-h-[38px] px-3.5 rounded-xl bg-amber-100 text-amber-900 text-xs font-semibold hover:bg-amber-200 cursor-pointer"
                        >
                          {lang === 'hi' ? 'एडमिन को एस्केलेट करें' : 'Escalate to Admin'}
                        </button>
                      ) : null}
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
