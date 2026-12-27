import { useState } from 'react';
import { Lock, PencilLine } from 'lucide-react';
import { APP_TEXT } from '../../lib/i18n';
import type { Lang, WorkerProfile, WorkerRequest } from '../../types';
import { BottomSheet, InfoBanner, SectionHeader, StatusText } from '../ui/Primitives';

export function ProfileView({
  lang,
  profile,
  requests,
  onSubmitEditRequest,
}: {
  lang: Lang;
  profile: WorkerProfile;
  requests: WorkerRequest[];
  onSubmitEditRequest: (field: string, reason: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [editField, setEditField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [busy, setBusy] = useState(false);

  const editRequests = requests.filter((r) => r.requestType === 'profile_edit');

  const rows: Array<{
    labelEn: string;
    labelHi: string;
    value: string;
    editable: boolean;
    fieldKey: string;
  }> = [
    { labelEn: 'Full Name', labelHi: 'पूरा नाम', value: profile.fullName, editable: false, fieldKey: 'fullName' },
    { labelEn: 'Labour ID', labelHi: 'लेबर आईडी', value: profile.employeeCode, editable: false, fieldKey: 'employeeCode' },
    { labelEn: 'Mobile Number', labelHi: 'मोबाइल नंबर', value: profile.mobile, editable: true, fieldKey: 'Mobile Number' },
    { labelEn: "Father's Name", labelHi: 'पिता का नाम', value: profile.fatherName, editable: false, fieldKey: 'fatherName' },
    { labelEn: 'Date of Birth', labelHi: 'जन्म तिथि', value: profile.dob, editable: false, fieldKey: 'dob' },
    { labelEn: 'Address', labelHi: 'पता', value: profile.address, editable: true, fieldKey: 'Address' },
    { labelEn: 'Designation', labelHi: 'पद', value: profile.designation, editable: false, fieldKey: 'designation' },
    { labelEn: 'Department', labelHi: 'विभाग', value: profile.department, editable: false, fieldKey: 'department' },
    { labelEn: 'Site Name', labelHi: 'साइट का नाम', value: profile.siteName, editable: false, fieldKey: 'siteName' },
    { labelEn: 'Joining Date', labelHi: 'जॉइनिंग तिथि', value: profile.joiningDate, editable: false, fieldKey: 'joiningDate' },
    { labelEn: 'Bank Details', labelHi: 'बैंक विवरण', value: `${profile.bankName} · ${profile.bankAccountMasked}`, editable: true, fieldKey: 'Bank Details' },
    { labelEn: 'Emergency Contact', labelHi: 'आपातकालीन संपर्क', value: `${profile.emergencyContactName} · ${profile.emergencyContactPhone}`, editable: true, fieldKey: 'Emergency Contact' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editField || editValue.trim().length < 3) return;
    setBusy(true);
    try {
      await onSubmitEditRequest(editField, editValue.trim());
      setEditField(null);
      setEditValue('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.profile}
        subtitle={
          lang === 'hi'
            ? 'मुख्य पहचान जानकारी लॉक रहती है। बदलाव के लिए अनुरोध भेजें।'
            : 'Core identity fields are view-only. Request changes for contact or bank info.'
        }
      />

      <InfoBanner
        text={
          lang === 'hi'
            ? 'महत्वपूर्ण: आप अपनी सैलरी, पद, साइट या व्यक्तिगत पहचान विवरण स्वयं नहीं बदल सकते। बदलाव के लिए HR अनुरोध भेजें।'
            : 'Important: Salary, designation, site, and identity fields cannot be edited directly. Submit an HR Edit Request for permitted fields.'
        }
      />

      <div className="bg-white border border-slate-200/90 rounded-2xl divide-y divide-slate-100">
        {rows.map((row) => (
          <div
            key={row.fieldKey}
            className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                {!row.editable ? <Lock className="w-3 h-3 text-slate-400" /> : null}
                <span>{lang === 'hi' ? row.labelHi : row.labelEn}</span>
              </p>
              <p className="text-sm font-medium text-slate-900 mt-0.5 break-words">{row.value}</p>
            </div>
            {row.editable ? (
              <button
                type="button"
                onClick={() => {
                  setEditField(row.fieldKey);
                  setEditValue('');
                }}
                className="self-start sm:self-center inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <PencilLine className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'बदलाव अनुरोध' : 'Request Edit'}</span>
              </button>
            ) : (
              <span className="self-start sm:self-center text-xs text-slate-400 whitespace-nowrap">
                {lang === 'hi' ? 'केवल देखें' : 'View Only'}
              </span>
            )}
          </div>
        ))}
      </div>

      {editRequests.length > 0 ? (
        <section className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            {lang === 'hi' ? 'प्रोफाइल बदलाव अनुरोध इतिहास' : 'Profile Edit Request History'}
          </h3>
          <ul className="divide-y divide-slate-100">
            {editRequests.map((req) => (
              <li key={req.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{req.category}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{req.reason}</p>
                </div>
                <StatusText status={req.status} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <BottomSheet
        open={Boolean(editField)}
        title={lang === 'hi' ? `${editField} बदलाव अनुरोध` : `Request Edit: ${editField}`}
        onClose={() => setEditField(null)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              {lang === 'hi' ? 'नया विवरण / कारण लिखें' : 'New value & reason'}
            </label>
            <textarea
              required
              minLength={3}
              maxLength={400}
              rows={4}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'कृपया नई जानकारी और बदलाव का कारण लिखें...'
                  : 'Enter updated details and reason for change...'
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1B2D]/20 focus:border-[#0F1B2D]"
            />
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setEditField(null)}
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busy || editValue.trim().length < 3}
              className="flex-1 min-h-[44px] rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold hover:bg-[#1B2D47] disabled:opacity-60 cursor-pointer"
            >
              {busy ? '...' : t.submit}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
