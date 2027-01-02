import { useEffect, useState } from 'react';
import { AlertTriangle, Clock, Lock, Paperclip, ShieldCheck } from 'lucide-react';
import { tryUploadPrivateEvidence } from '../../lib/cloudSync';
import { compressImageToDataUrl, loadEvidencePreview, saveEvidencePreview } from '../../lib/evidenceStore';
import {
  APP_TEXT,
  CONFIDENTIAL_COMPLAINT_CATEGORIES,
  GENERAL_COMPLAINT_CATEGORIES,
} from '../../lib/i18n';
import { evaluateComplaintSla, loadSlaConfig } from '../../lib/slaEngine';
import type { ConfidentialComplaint, Lang, WorkerComplaint } from '../../types';
import { InfoBanner, SectionHeader, StatusText } from '../ui/Primitives';
import { VoiceInputButton } from '../ui/VoiceInputButton';

export function ComplaintsView({
  lang,
  complaints,
  confidentialComplaints,
  onCreateGeneral,
  onCreateConfidential,
  onEscalateGeneral,
}: {
  lang: Lang;
  complaints: WorkerComplaint[];
  confidentialComplaints: ConfidentialComplaint[];
  onCreateGeneral: (payload: {
    category: string;
    description: string;
    evidenceType: 'none' | 'photo' | 'video' | 'audio';
    evidenceName: string;
    slaHours: number;
  }) => Promise<void>;
  onCreateConfidential: (payload: {
    category: ConfidentialComplaint['category'];
    description: string;
    evidenceType: 'none' | 'photo' | 'video' | 'audio';
    evidenceName: string;
    retaliationProtectionRequested: boolean;
  }) => Promise<void>;
  onEscalateGeneral: (complaintId: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [mode, setMode] = useState<'general' | 'confidential'>('general');
  const [genCat, setGenCat] = useState<string>(GENERAL_COMPLAINT_CATEGORIES[0].key);
  const [confCat, setConfCat] = useState<ConfidentialComplaint['category']>('supervisor_misbehaviour');
  const [description, setDescription] = useState('');
  const [evidenceType, setEvidenceType] = useState<'none' | 'photo' | 'video' | 'audio'>('none');
  const [evidenceName, setEvidenceName] = useState('');
  const [evidencePreview, setEvidencePreview] = useState('');
  const [protectRetaliation, setProtectRetaliation] = useState(true);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const slaConfig = loadSlaConfig();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const cleanName = file.name.slice(0, 120);
    setEvidenceName(cleanName);
    const owner = complaints[0]?.ownerId || confidentialComplaints[0]?.ownerId || 'worker';
    void tryUploadPrivateEvidence(owner, 'complaints', file);
    if (file.type.startsWith('video/')) {
      setEvidenceType('video');
      setEvidencePreview('');
    } else if (file.type.startsWith('audio/')) {
      setEvidenceType('audio');
      setEvidencePreview('');
    } else {
      setEvidenceType('photo');
      try {
        const compressed = await compressImageToDataUrl(file, 480, 0.65);
        setEvidencePreview(compressed);
        saveEvidencePreview(cleanName, compressed);
      } catch {
        setEvidencePreview('');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const minLen = mode === 'confidential' ? 10 : 5;
    if (description.trim().length < minLen) return;
    setBusy(true);
    try {
      if (mode === 'confidential') {
        await onCreateConfidential({
          category: confCat,
          description: description.trim(),
          evidenceType,
          evidenceName,
          retaliationProtectionRequested: protectRetaliation,
        });
      } else {
        const meta = GENERAL_COMPLAINT_CATEGORIES.find((c) => c.key === genCat);
        await onCreateGeneral({
          category: genCat,
          description: description.trim(),
          evidenceType,
          evidenceName,
          slaHours: meta?.sla || slaConfig.complaintHours,
        });
      }
      setDescription('');
      setEvidenceName('');
      setEvidencePreview('');
      setEvidenceType('none');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.complaints}
        subtitle={
          lang === 'hi'
            ? 'रूम/साइट समस्याएं और सुपरवाइजर के खिलाफ पूर्ण गोपनीय शिकायत प्रणाली'
            : 'Report general issues or submit an anonymous-to-supervisor confidential complaint'
        }
      />

      {/* Mode Switch */}
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-2xl max-w-md">
        <button
          type="button"
          onClick={() => setMode('general')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            mode === 'general' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          {lang === 'hi' ? 'सामान्य शिकायत' : 'General Complaint'}
        </button>
        <button
          type="button"
          onClick={() => setMode('confidential')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
            mode === 'confidential' ? 'bg-[#0F1B2D] text-white shadow-sm' : 'text-slate-600'
          }`}
        >
          <Lock className="w-3.5 h-3.5 text-amber-400" />
          <span>{lang === 'hi' ? 'गोपनीय शिकायत' : 'Confidential'}</span>
        </button>
      </div>

      {mode === 'confidential' ? (
        <InfoBanner text={t.confidentialBanner} tone="navy" />
      ) : (
        <InfoBanner
          text={
            lang === 'hi'
              ? `सामान्य रूम/सुरक्षा शिकायत का लक्ष्य ${slaConfig.complaintHours} घंटे में समाधान है। अनसुलझे केस स्वतः एडमिन / HR को एस्केलेट हो सकते हैं।`
              : `General room/safety complaints carry a ${slaConfig.complaintHours}-hour resolution SLA. Unresolved cases can be escalated to Company / HR / Admin.`
          }
        />
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4"
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            {lang === 'hi' ? 'शिकायत श्रेणी' : 'Complaint Category'}
          </label>
          {mode === 'confidential' ? (
            <select
              value={confCat}
              onChange={(e) => setConfCat(e.target.value as ConfidentialComplaint['category'])}
              className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm bg-white focus:outline-none focus:border-[#0F1B2D]"
            >
              {CONFIDENTIAL_COMPLAINT_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {lang === 'hi' ? c.hi : c.en}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={genCat}
              onChange={(e) => setGenCat(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm bg-white focus:outline-none focus:border-[#0F1B2D]"
            >
              {GENERAL_COMPLAINT_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {lang === 'hi' ? c.hi : c.en}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-medium text-slate-700">
              {lang === 'hi' ? 'लिखित विवरण' : 'Written Description'}
            </label>
            <VoiceInputButton
              lang={lang}
              onTranscript={(txt) => setDescription((prev) => (prev ? `${prev} ${txt}` : txt))}
            />
          </div>
          <textarea
            required
            minLength={mode === 'confidential' ? 10 : 5}
            maxLength={mode === 'confidential' ? 1400 : 900}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              mode === 'confidential'
                ? lang === 'hi'
                  ? 'घटना की तिथि, समय और विवरण लिखें। सुपरवाइजर को आपका नाम नहीं दिखेगा...'
                  : 'Include date, time, and details. Your name is strictly hidden from your supervisor...'
                : lang === 'hi'
                  ? 'समस्या का स्पष्ट विवरण लिखें...'
                  : 'Describe the issue clearly...'
            }
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            {lang === 'hi' ? 'सबूत अपलोड (फोटो / वीडियो / ऑडियो)' : 'Evidence Attachment (Photo / Video / Audio)'}
          </label>
          <label className="flex items-center gap-3 min-h-[48px] px-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-sm text-slate-700">
            <Paperclip className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="truncate">
              {evidenceName
                ? `${evidenceType.toUpperCase()} · ${evidenceName}`
                : lang === 'hi'
                  ? 'फ़ाइल चुनें (वैकल्पिक)'
                  : 'Select file reference (optional)'}
            </span>
            <input
              type="file"
              accept="image/*,video/*,audio/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          {evidencePreview ? (
            <div className="mt-2.5 flex items-center gap-3 p-2 rounded-xl bg-slate-50 border border-slate-200">
              <img
                src={evidencePreview}
                alt="Complaint evidence"
                className="w-12 h-12 rounded-lg object-cover border border-slate-300"
              />
              <p className="text-xs text-slate-600 truncate flex-1">{evidenceName}</p>
              <button
                type="button"
                onClick={() => {
                  setEvidenceName('');
                  setEvidencePreview('');
                  setEvidenceType('none');
                }}
                className="text-xs font-semibold text-red-700 px-2 cursor-pointer"
              >
                {lang === 'hi' ? 'हटाएं' : 'Remove'}
              </button>
            </div>
          ) : null}
        </div>

        {mode === 'confidential' ? (
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={protectRetaliation}
              onChange={(e) => setProtectRetaliation(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#0F1B2D]"
            />
            <span className="text-xs sm:text-sm text-slate-800 leading-snug">
              <ShieldCheck className="w-4 h-4 inline mr-1.5 text-emerald-700 -mt-0.5" />
              {lang === 'hi'
                ? 'बदले की कार्रवाई से सुरक्षा अनुरोध (Retaliation Protection) सक्रिय रखें'
                : 'Keep anti-retaliation protection active and hide my identity from my supervisor'}
            </span>
          </label>
        ) : null}

        <button
          type="submit"
          disabled={busy || description.trim().length < (mode === 'confidential' ? 10 : 5)}
          className={`w-full sm:w-auto min-h-[44px] px-6 rounded-xl text-white text-sm font-semibold disabled:opacity-60 cursor-pointer ${
            mode === 'confidential'
              ? 'bg-[#0F1B2D] hover:bg-[#1B2D47]'
              : 'bg-amber-600 hover:bg-amber-700'
          }`}
        >
          {busy
            ? '...'
            : mode === 'confidential'
              ? lang === 'hi'
                ? 'गोपनीय शिकायत भेजें'
                : 'Submit Confidentially'
              : t.submit}
        </button>
      </form>

      {/* Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            {lang === 'hi' ? 'सामान्य शिकायत स्थिति' : 'General Complaints'}
          </h3>
          {complaints.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">{t.noRecords}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {complaints.map((c) => {
                const sla = evaluateComplaintSla(c, slaConfig, nowMs);
                const preview = c.evidenceName ? loadEvidencePreview(c.evidenceName) : '';
                return (
                  <li key={c.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-900">{c.trackingCode}</span>
                      <StatusText status={c.status} lang={lang} />
                    </div>
                    <p className="text-sm text-slate-700">{c.description}</p>
                    {preview ? (
                      <img
                        src={preview}
                        alt={c.evidenceName}
                        className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                      />
                    ) : null}
                    <p className="text-xs text-slate-500">
                      {c.category.replaceAll('_', ' ')} · {c.slaHours}h SLA
                      {c.evidenceName ? ` · 📎 ${c.evidenceName}` : ''}
                    </p>
                    {c.resolutionNote ? (
                      <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5">
                        {c.resolutionNote}
                      </p>
                    ) : null}
                    {c.status === 'open' || c.status === 'in_review' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <span
                          className={`text-xs inline-flex items-center gap-1 font-medium ${
                            sla.isOverdue ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {sla.isOverdue ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {lang === 'hi' ? sla.labelHi : sla.labelEn}
                        </span>
                        <button
                          type="button"
                          onClick={() => onEscalateGeneral(c.id)}
                          className="min-h-[32px] px-3 rounded-lg bg-amber-100 text-amber-900 text-xs font-semibold hover:bg-amber-200 cursor-pointer"
                        >
                          {lang === 'hi' ? 'एडमिन को भेजें' : 'Escalate to Admin'}
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-[#0F1B2D]" />
            <span>{lang === 'hi' ? 'गोपनीय शिकायत ट्रैकर' : 'Confidential Tracker'}</span>
          </h3>
          {confidentialComplaints.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">{t.noRecords}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {confidentialComplaints.map((c) => {
                const preview = c.evidenceName ? loadEvidencePreview(c.evidenceName) : '';
                return (
                  <li key={c.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold text-[#0F1B2D]">{c.trackingCode}</span>
                      <StatusText status={c.status} lang={lang} />
                    </div>
                    <p className="text-sm text-slate-700">{c.description}</p>
                    {preview ? (
                      <img
                        src={preview}
                        alt={c.evidenceName}
                        className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                      />
                    ) : null}
                    {c.officerNote ? (
                      <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                        {c.officerNote}
                      </p>
                    ) : null}
                    <p className="text-xs text-emerald-700 font-medium">
                      {lang === 'hi'
                        ? 'पहचान सुपरवाइजर से छिपी हुई · सीधे अधिकृत HR/अधिकारी को भेजा गया'
                        : 'Identity hidden from supervisor · Direct to Authorized HR / Officer'}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
