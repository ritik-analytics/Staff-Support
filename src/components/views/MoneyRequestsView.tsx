import { useState } from 'react';
import { AlertTriangle, Clock, Zap } from 'lucide-react';
import { APP_TEXT, URGENT_CATEGORIES } from '../../lib/i18n';
import { getMillis, type Lang, type WorkerRequest } from '../../types';
import { formatINR, InfoBanner, SectionHeader, StatusText } from '../ui/Primitives';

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
  onCreateAdvance: (amount: number, reason: string) => Promise<void>;
  onCreateUrgent: (amount: number, category: string, reason: string) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
  onEscalate: (id: string, note: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const isUrgent = mode === 'urgent_money';
  const [amount, setAmount] = useState(isUrgent ? '1500' : '5000');
  const [category, setCategory] = useState<string>(URGENT_CATEGORIES[0].key);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');

  const list = requests.filter((r) => r.requestType === mode);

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
        await onCreateUrgent(num, category, reason.trim());
      } else {
        await onCreateAdvance(num, reason.trim());
      }
      setReason('');
    } finally {
      setBusy(false);
    }
  };

  const getSlaStatus = (req: WorkerRequest) => {
    const elapsedMin = Math.max(0, Math.floor((Date.now() - getMillis(req.createdAt)) / 60000));
    const remainingMin = 60 - elapsedMin;
    if (remainingMin <= 0) return { overdue: true, text: lang === 'hi' ? '1 घंटे से अधिक समय हो गया' : 'Past 1-hr SLA target' };
    return { overdue: false, text: lang === 'hi' ? `लक्ष्य शेष: ${remainingMin} मिनट` : `SLA target: ${remainingMin} min left` };
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={isUrgent ? t.urgent_money : t.advance}
        subtitle={
          isUrgent
            ? lang === 'hi'
              ? 'विशेष प्राथमिकता सहायता · 1 घंटे में समाधान लक्ष्य'
              : 'Special priority emergency payout · 1-hour resolution target'
            : lang === 'hi'
              ? 'अपनी जरूरत के अनुसार एडवांस राशि के लिए आवेदन करें'
              : 'Request a salary advance and track approval & deductions'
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
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            {isUrgent
              ? lang === 'hi'
                ? 'इमरजेंसी कारण (अनिवार्य)'
                : 'Emergency Reason (Required)'
              : lang === 'hi'
                ? 'एडवांस का कारण'
                : 'Reason for Advance'}
          </label>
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
              const sla = isUrgent && req.status === 'pending' ? getSlaStatus(req) : null;
              return (
                <li key={req.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                        {formatINR(req.amount)}
                      </p>
                      <p className="text-sm text-slate-700 mt-0.5">{req.reason}</p>
                      <p className="text-xs text-slate-500 mt-1 font-mono">
                        {req.targetDate}
                        {req.expectedDate ? ` · Expected: ${req.expectedDate}` : ''}
                      </p>
                    </div>
                    <StatusText status={req.status} lang={lang} />
                  </div>

                  {req.adminNote ? (
                    <p className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2">
                      {req.adminNote}
                    </p>
                  ) : null}

                  {sla ? (
                    <p className={`text-xs flex items-center gap-1.5 ${sla.overdue ? 'text-red-700 font-semibold' : 'text-amber-700'}`}>
                      {sla.overdue ? <AlertTriangle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                      <span>{sla.text}</span>
                    </p>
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
                      {isUrgent ? (
                        <button
                          type="button"
                          onClick={() =>
                            onEscalate(
                              req.id,
                              'Worker escalated urgent money request to Admin for 1-hr SLA review.'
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
