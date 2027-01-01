import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  HeartPulse,
  Landmark,
  Lock,
  PencilLine,
  Phone,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  Users,
} from 'lucide-react';
import {
  calculateProfileCompleteness,
  loadExtendedProfile,
  saveExtendedProfile,
  type ExtendedEmployeeProfile,
  type FamilyMember,
} from '../../lib/employeeProfileStore';
import { compressImageToDataUrl } from '../../lib/evidenceStore';
import { APP_TEXT } from '../../lib/i18n';
import { loadLocalWorkerPhoto, saveLocalWorkerPhoto } from '../../lib/payrollConfigStore';
import type { Lang, WorkerProfile, WorkerRequest } from '../../types';
import { BottomSheet, formatINR, ImageWithFallback, InfoBanner, SectionHeader, StatusText } from '../ui/Primitives';

type ProfileTab = 'personal' | 'statutory' | 'family' | 'job_docs';

export function ProfileView({
  lang,
  profile,
  userEmail = '',
  requests,
  onSubmitEditRequest,
}: {
  lang: Lang;
  profile: WorkerProfile;
  userEmail?: string;
  requests: WorkerRequest[];
  onSubmitEditRequest: (field: string, reason: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [tab, setTab] = useState<ProfileTab>('personal');
  const [ext, setExt] = useState<ExtendedEmployeeProfile>(() =>
    loadExtendedProfile(profile.ownerId, profile, userEmail)
  );
  const [showSensitive, setShowSensitive] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [savedToast, setSavedToast] = useState('');
  const [localPhoto, setLocalPhoto] = useState(() => loadLocalWorkerPhoto(profile.ownerId));
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoPick = async (file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 420);
      saveLocalWorkerPhoto(profile.ownerId, dataUrl);
      setLocalPhoto(dataUrl);
      flashSaved(
        lang === 'hi'
          ? 'प्रोफ़ाइल फोटो अपडेट हो गई!'
          : 'Profile photo updated!'
      );
    } catch {
      flashSaved(
        lang === 'hi'
          ? 'फोटो सेव नहीं हो सकी। दूसरी फोटो चुनें।'
          : 'Could not save photo. Try another image.'
      );
    }
    if (photoInputRef.current) photoInputRef.current.value = '';
  };

  // Locked HR edit request modal
  const [editField, setEditField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [busy, setBusy] = useState(false);

  // Extended section editor modal
  const [editingSection, setEditingSection] = useState<'personal' | 'statutory' | null>(null);
  const [draft, setDraft] = useState<ExtendedEmployeeProfile>(ext);

  // Add family member modal
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [newMember, setNewMember] = useState<Omit<FamilyMember, 'id'>>({
    name: '',
    relation: 'Spouse',
    ageOrDob: '',
    phone: '',
    isDependent: true,
    nomineeSharePct: 0,
  });

  useEffect(() => {
    const loaded = loadExtendedProfile(profile.ownerId, profile, userEmail);
    setExt(loaded);
    setDraft(loaded);
  }, [profile.ownerId, userEmail]);

  const completeness = calculateProfileCompleteness(profile, ext);
  const editRequests = requests.filter((r) => r.requestType === 'profile_edit');
  const totalNomineePct = ext.familyMembers.reduce((s, m) => s + (Number(m.nomineeSharePct) || 0), 0);

  const maskValue = (val: string, visibleCount = 4) => {
    if (!val || val === '—') return '—';
    if (showSensitive) return val;
    const clean = val.replace(/\s+/g, '');
    if (clean.length <= visibleCount) return val;
    return `${'•'.repeat(Math.max(4, clean.length - visibleCount))}${clean.slice(-visibleCount)}`;
  };

  const handleCopy = async (key: string, val: string) => {
    if (!val || val === '—') return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const flashSaved = (msg: string) => {
    setSavedToast(msg);
    window.setTimeout(() => setSavedToast(''), 2500);
  };

  const handleSaveExtendedSection = (e: React.FormEvent) => {
    e.preventDefault();
    saveExtendedProfile(profile.ownerId, draft);
    setExt(draft);
    setEditingSection(null);
    flashSaved(lang === 'hi' ? 'विवरण सेव हो गया! HR सत्यापन के लिए भेज सकते हैं।' : 'Details saved! You can now send to HR for verification.');
  };

  const handleAddFamilyMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (newMember.name.trim().length < 2) return;
    const entry: FamilyMember = {
      id: `fam_${Date.now().toString(36)}`,
      ...newMember,
      name: newMember.name.trim(),
      nomineeSharePct: Math.max(0, Math.min(100, Number(newMember.nomineeSharePct) || 0)),
    };
    const next = { ...ext, familyMembers: [...ext.familyMembers, entry] };
    saveExtendedProfile(profile.ownerId, next);
    setExt(next);
    setDraft(next);
    setNewMember({ name: '', relation: 'Son', ageOrDob: '', phone: '', isDependent: true, nomineeSharePct: 0 });
    setShowFamilyModal(false);
    flashSaved(lang === 'hi' ? 'परिवार का सदस्य जोड़ा गया।' : 'Family member added.');
  };

  const handleRemoveFamilyMember = (id: string) => {
    const next = { ...ext, familyMembers: ext.familyMembers.filter((m) => m.id !== id) };
    saveExtendedProfile(profile.ownerId, next);
    setExt(next);
    setDraft(next);
  };

  const handleToggleDocStatus = (key: ExtendedEmployeeProfile['documents'][number]['key']) => {
    const nextDocs = ext.documents.map((d) => {
      if (d.key !== key) return d;
      const nextStatus: typeof d.status = d.status === 'pending' ? 'submitted' : d.status === 'submitted' ? 'verified' : 'pending';
      return { ...d, status: nextStatus };
    });
    const next = { ...ext, documents: nextDocs };
    saveExtendedProfile(profile.ownerId, next);
    setExt(next);
    setDraft(next);
  };

  const handleSendVerificationToHr = async () => {
    setBusy(true);
    try {
      const summary = `PF/UAN: ${ext.uanNumber} | PF ID: ${ext.pfMemberId} | ESIC: ${ext.esicNumber} | Bank: ${profile.bankName} ${ext.bankAccountNumber} (${ext.bankIfsc}) | PAN: ${ext.panNumber} | Family: ${ext.familyMembers.length} members`.slice(0, 390);
      await onSubmitEditRequest('Complete KYC / PF / ESIC / Family Verification', summary);
      flashSaved(lang === 'hi' ? 'HR सत्यापन हेतु भेजा गया!' : 'Sent to HR for verification!');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitLockedEdit = async (e: React.FormEvent) => {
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

  const FieldRow = ({
    labelEn,
    labelHi,
    value,
    isNumeric = false,
    locked = false,
    copyKey,
    rawCopyValue,
    requestEditKey,
  }: {
    labelEn: string;
    labelHi: string;
    value: string;
    isNumeric?: boolean;
    locked?: boolean;
    copyKey?: string;
    rawCopyValue?: string;
    requestEditKey?: string;
  }) => (
    <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          {locked ? <Lock className="w-3 h-3 text-slate-400" /> : null}
          <span>{lang === 'hi' ? labelHi : labelEn}</span>
        </p>
        <p
          className={`text-sm font-semibold text-slate-900 mt-0.5 break-words ${
            isNumeric ? 'tabular-nums tracking-wide' : ''
          }`}
        >
          {value || '—'}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {copyKey && (rawCopyValue || value) && (rawCopyValue || value) !== '—' ? (
          <button
            type="button"
            onClick={() => handleCopy(copyKey, rawCopyValue || value)}
            className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            <span>{copiedKey === copyKey ? (lang === 'hi' ? 'कॉपी!' : 'Copied!') : lang === 'hi' ? 'कॉपी' : 'Copy'}</span>
          </button>
        ) : null}
        {requestEditKey ? (
          <button
            type="button"
            onClick={() => {
              setEditField(requestEditKey);
              setEditValue('');
            }}
            className="min-h-[32px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
          >
            <PencilLine className="w-3 h-3" />
            <span>{lang === 'hi' ? 'बदलाव' : 'Request'}</span>
          </button>
        ) : null}
      </div>
    </div>
  );

  const tabs: Array<{ id: ProfileTab; en: string; hi: string; icon: typeof UserIcon }> = [
    { id: 'personal', en: 'Personal & KYC', hi: 'व्यक्तिगत व KYC', icon: UserIcon },
    { id: 'statutory', en: 'PF, ESIC & Bank', hi: 'PF, ESIC व बैंक', icon: Landmark },
    { id: 'family', en: 'Family & Nominee', hi: 'परिवार व नॉमिनी', icon: Users },
    { id: 'job_docs', en: 'Job & Docs', hi: 'जॉब व दस्तावेज', icon: FileCheck2 },
  ];

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.profile}
        subtitle={
          lang === 'hi'
            ? 'नाम, PF, UAN, ESIC, बैंक खाता, आधार/PAN, परिवार, नॉमिनी व सभी कर्मचारी रिकॉर्ड'
            : 'Complete employee record: Personal KYC, PF/UAN, ESIC, Bank, Family, Nominees & Job details'
        }
        action={
          <button
            type="button"
            disabled={busy}
            onClick={handleSendVerificationToHr}
            className="min-h-[42px] px-4 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'hi' ? 'HR वेरिफिकेशन भेजें' : 'Verify with HR'}</span>
          </button>
        }
      />

      {/* Complete Worker Identity Hero Card */}
      <div className="bg-[#0F1B2D] text-white rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handlePhotoPick(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="relative group shrink-0 cursor-pointer"
              title={lang === 'hi' ? 'फोटो बदलें' : 'Change profile photo'}
            >
              <ImageWithFallback
                src={localPhoto || profile.photoUrl}
                alt={profile.fullName}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-amber-400/60 group-hover:border-amber-300 transition-colors"
              />
              <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-amber-500 text-[#0F1B2D] border-2 border-[#0F1B2D] flex items-center justify-center shadow">
                <Camera className="w-3.5 h-3.5" />
              </span>
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-amber-300 tabular-nums">
                  {profile.employeeCode}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  <ShieldCheck className="w-3 h-3" />
                  {profile.bankStatus === 'verified'
                    ? lang === 'hi' ? 'KYC सत्यापित' : 'KYC Verified'
                    : lang === 'hi' ? 'सत्यापन लंबित' : 'KYC Pending'}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight truncate mt-0.5">
                {profile.fullName}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 truncate mt-0.5">
                {profile.designation} · {profile.department}
              </p>
              <p className="text-xs text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-amber-400" />
                <span>{profile.siteName}</span>
                {profile.bloodGroup ? (
                  <span className="ml-1 inline-flex items-center gap-0.5 text-red-300 font-semibold">
                    <HeartPulse className="w-3 h-3" /> {profile.bloodGroup}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSensitive((v) => !v)}
            className="min-h-[38px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showSensitive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>
              {showSensitive
                ? lang === 'hi' ? 'नंबर छुपाएं' : 'Hide Numbers'
                : lang === 'hi' ? 'नंबर दिखाएं' : 'Show Full IDs'}
            </span>
          </button>
        </div>

        {/* Profile Completeness Meter */}
        <div className="pt-3 border-t border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">
              {lang === 'hi' ? 'प्रोफाइल पूर्णता (Completeness)' : 'Profile Completeness'}
            </span>
            <span className="font-bold text-amber-300 tabular-nums">{completeness}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-400 transition-all"
              style={{ width: `${completeness}%` }}
            />
          </div>
        </div>
      </div>

      {savedToast ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{savedToast}</span>
        </div>
      ) : null}

      {/* Section Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-amber-400' : 'text-slate-500'}`} />
              <span className="truncate">{lang === 'hi' ? tb.hi : tb.en}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Personal & KYC */}
      {tab === 'personal' ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {lang === 'hi' ? 'व्यक्तिगत व पहचान विवरण' : 'Personal & Identity Details'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setDraft(ext);
                  setEditingSection('personal');
                }}
                className="min-h-[34px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-[#0F1B2D] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PencilLine className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'एडिट करें' : 'Edit Details'}</span>
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              <FieldRow labelEn="Full Name" labelHi="पूरा नाम" value={profile.fullName} locked />
              <FieldRow labelEn="Father's Name" labelHi="पिता का नाम" value={profile.fatherName} locked />
              <FieldRow labelEn="Mother's Name" labelHi="माता का नाम" value={ext.motherName} />
              <FieldRow labelEn="Date of Birth" labelHi="जन्म तिथि" value={profile.dob} isNumeric locked />
              <FieldRow labelEn="Gender / Marital Status" labelHi="लिंग / वैवाहिक स्थिति" value={`${ext.gender} · ${ext.maritalStatus}`} />
              <FieldRow labelEn="Blood Group" labelHi="ब्लड ग्रुप" value={profile.bloodGroup} locked />
              <FieldRow labelEn="Mobile Number" labelHi="मोबाइल नंबर" value={profile.mobile} isNumeric requestEditKey="Mobile Number" copyKey="mob" rawCopyValue={profile.mobile} />
              <FieldRow labelEn="Alternate Phone" labelHi="वैकल्पिक मोबाइल" value={ext.alternatePhone} isNumeric />
              <FieldRow labelEn="Email Address" labelHi="ईमेल पता" value={ext.email || userEmail} />
              <FieldRow labelEn="Aadhaar Number" labelHi="आधार नंबर" value={maskValue(ext.aadhaarNumber, 4)} isNumeric copyKey="aadhaar" rawCopyValue={ext.aadhaarNumber} />
              <FieldRow labelEn="PAN Number" labelHi="पैन (PAN) नंबर" value={maskValue(ext.panNumber, 4)} isNumeric copyKey="pan" rawCopyValue={ext.panNumber} />
              <FieldRow labelEn="Education / Skill Category" labelHi="शिक्षा / कौशल श्रेणी" value={`${ext.education} · ${ext.skillCategory}`} />
              <FieldRow labelEn="Current Camp / Address" labelHi="वर्तमान पता" value={profile.address} requestEditKey="Address" />
              <FieldRow labelEn="Permanent Home Address" labelHi="स्थायी घर का पता" value={`${ext.permanentAddress}${ext.homeState ? `, ${ext.homeState}` : ''}${ext.pinCode ? ` - ${ext.pinCode}` : ''}`} />
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 2: PF, ESIC & Bank / Payroll */}
      {tab === 'statutory' ? (
        <div className="space-y-4">
          {/* Quick Statutory Highlight Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'UAN नंबर (PF)' : 'UAN Number (EPFO)'}</p>
              <p className="text-base font-bold text-[#0F1B2D] tabular-nums mt-1">
                {maskValue(ext.uanNumber, 4)}
              </p>
              <span className="inline-block mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                {ext.pfStatus.toUpperCase()}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'ESIC बीमा संख्या' : 'ESIC IP Number'}</p>
              <p className="text-base font-bold text-[#0F1B2D] tabular-nums mt-1">
                {maskValue(ext.esicNumber, 4)}
              </p>
              <span className="inline-block mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                {ext.esicStatus.toUpperCase()}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'दैनिक मजदूरी / OT दर' : 'Daily Wage / OT Rate'}</p>
              <p className="text-base font-bold text-emerald-700 tabular-nums mt-1">
                {formatINR(profile.dailyWage)}/d
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums mt-1">
                OT: {formatINR(profile.otRatePerHour)}/hr
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {lang === 'hi' ? 'PF, ESIC और बैंक खाता विवरण' : 'PF, ESIC & Bank Account Details'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setDraft(ext);
                  setEditingSection('statutory');
                }}
                className="min-h-[34px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-[#0F1B2D] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PencilLine className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'अपडेट करें' : 'Update Info'}</span>
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              <FieldRow labelEn="UAN Number (EPFO)" labelHi="UAN नंबर (EPFO)" value={maskValue(ext.uanNumber, 4)} isNumeric copyKey="uan" rawCopyValue={ext.uanNumber} />
              <FieldRow labelEn="PF Member ID / PF No." labelHi="PF नंबर / मेंबर आईडी" value={ext.pfMemberId} isNumeric copyKey="pfid" rawCopyValue={ext.pfMemberId} />
              <FieldRow labelEn="ESIC IP Number" labelHi="ESIC नंबर (IP No.)" value={maskValue(ext.esicNumber, 4)} isNumeric copyKey="esic" rawCopyValue={ext.esicNumber} />
              <FieldRow labelEn="ESIC Dispensary / Branch" labelHi="ESIC डिस्पेंसरी / शाखा" value={ext.esicDispensary} />
              <FieldRow labelEn="Bank Name" labelHi="बैंक का नाम" value={profile.bankName} requestEditKey="Bank Details" />
              <FieldRow labelEn="Account Holder Name" labelHi="खाताधारक का नाम" value={ext.accountHolderName || profile.fullName} />
              <FieldRow labelEn="Bank Account Number" labelHi="बैंक खाता संख्या (Account No.)" value={maskValue(ext.bankAccountNumber, 4)} isNumeric copyKey="acct" rawCopyValue={ext.bankAccountNumber} />
              <FieldRow labelEn="IFSC Code" labelHi="IFSC कोड" value={ext.bankIfsc} isNumeric copyKey="ifsc" rawCopyValue={ext.bankIfsc} />
              <FieldRow labelEn="Bank Branch" labelHi="बैंक शाखा" value={ext.bankBranch} />
              <FieldRow labelEn="Pay Cycle" labelHi="वेतन भुगतान चक्र" value={ext.payCycle} locked />
              <FieldRow labelEn="Daily Wage / OT Rate" labelHi="दैनिक मजदूरी / OT दर" value={`${formatINR(profile.dailyWage)} / day · ${formatINR(profile.otRatePerHour)} / hr OT`} isNumeric locked />
            </div>
          </div>

          <InfoBanner
            text={
              lang === 'hi'
                ? 'PF, ESIC और बैंक खाते में किसी भी बदलाव के बाद ऊपर "HR वेरिफिकेशन भेजें" दबाएं ताकि पेरोल टीम अपडेट सत्यापित कर सके।'
                : 'After updating PF, ESIC, or bank account numbers, tap "Verify with HR" above so payroll can confirm the changes.'
            }
            tone="amber"
          />
        </div>
      ) : null}

      {/* TAB 3: Family & Nominee */}
      {tab === 'family' ? (
        <div className="space-y-4">
          {/* Emergency Contact Card */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-red-700 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'आपातकालीन संपर्क (Emergency Contact)' : 'Emergency Contact'}</span>
              </p>
              <p className="text-base font-bold text-slate-900 mt-1">
                {profile.emergencyContactName}
              </p>
              <p className="text-sm text-slate-600 tabular-nums mt-0.5">
                {profile.emergencyContactPhone} · {ext.emergencyRelation}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditField('Emergency Contact');
                setEditValue('');
              }}
              className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PencilLine className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'बदलाव अनुरोध' : 'Request Edit'}</span>
            </button>
          </div>

          {/* Family Members & PF/ESIC Nominees */}
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {lang === 'hi' ? 'परिवार के सदस्य व PF/ESIC नॉमिनी' : 'Family Members & PF/ESIC Nominees'} ({ext.familyMembers.length})
                </h3>
                <p className={`text-xs mt-0.5 font-semibold tabular-nums ${totalNomineePct === 100 ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {lang === 'hi'
                    ? `कुल नॉमिनी शेयर: ${totalNomineePct}% ${totalNomineePct === 100 ? '✓' : '(100% होना चाहिए)'}`
                    : `Total Nominee Share: ${totalNomineePct}% ${totalNomineePct === 100 ? '✓' : '(Should total 100%)'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFamilyModal(true)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1B2D47] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                <span>{lang === 'hi' ? 'सदस्य जोड़ें' : 'Add Member'}</span>
              </button>
            </div>

            {ext.familyMembers.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                {lang === 'hi' ? 'अभी कोई परिवार का सदस्य नहीं जोड़ा गया है।' : 'No family members added yet.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {ext.familyMembers.map((m) => (
                  <li key={m.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-900">{m.name}</p>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {m.relation}
                        </span>
                        {m.isDependent ? (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                            {lang === 'hi' ? 'आश्रित' : 'Dependent'}
                          </span>
                        ) : null}
                        {m.nomineeSharePct > 0 ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 tabular-nums">
                            Nominee {m.nomineeSharePct}%
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-500 tabular-nums mt-1">
                        {m.ageOrDob ? `DOB/Age: ${m.ageOrDob}` : ''}
                        {m.ageOrDob && m.phone ? ' · ' : ''}
                        {m.phone ? m.phone : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFamilyMember(m.id)}
                      className="min-h-[34px] px-2.5 rounded-lg text-xs text-red-700 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{lang === 'hi' ? 'हटाएं' : 'Remove'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 4: Job Assignment & KYC Document Checklist */}
      {tab === 'job_docs' ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {lang === 'hi' ? 'जॉब और साइट असाइनमेंट' : 'Employment & Site Assignment'}
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              <FieldRow labelEn="Employee Code / Labour ID" labelHi="कर्मचारी कोड / लेबर आईडी" value={profile.employeeCode} isNumeric locked copyKey="emp" />
              <FieldRow labelEn="Joining Date" labelHi="जॉइनिंग तिथि" value={profile.joiningDate} isNumeric locked />
              <FieldRow labelEn="Designation" labelHi="पद (Designation)" value={profile.designation} locked />
              <FieldRow labelEn="Department" labelHi="विभाग" value={profile.department} locked />
              <FieldRow labelEn="Assigned Site" labelHi="साइट का नाम व ID" value={`${profile.siteName} (${profile.siteId})`} locked />
              <FieldRow labelEn="Supervisor Name & Phone" labelHi="सुपरवाइजर नाम व मोबाइल" value={`${profile.supervisorName} · ${profile.supervisorPhone}`} isNumeric locked />
              <FieldRow labelEn="Team ID / Team Size" labelHi="टीम ID / टीम संख्या" value={`${profile.teamId} · ${profile.teamSize} members`} isNumeric locked />
              <FieldRow labelEn="Camp / Room Number" labelHi="रूम / कैंप नंबर" value={profile.roomNumber} locked />
              <FieldRow labelEn="Shift Timing / Weekly Off" labelHi="शिफ्ट समय / साप्ताहिक अवकाश" value={`${ext.shiftTiming} · ${ext.weeklyOffDay}`} locked />
              <FieldRow labelEn="Leave Balance" labelHi="शेष छुट्टी बैलेंस" value={`${profile.leaveBalance} days`} isNumeric locked />
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {lang === 'hi' ? 'KYC व जॉइनिंग दस्तावेज स्थिति' : 'KYC & Onboarding Document Checklist'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'hi' ? 'स्थिति बदलने के लिए किसी भी बैज पर टैप करें' : 'Tap any document badge to update its status'}
              </p>
            </div>
            <ul className="divide-y divide-slate-100">
              {ext.documents.map((docItem) => (
                <li key={docItem.key} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {lang === 'hi' ? docItem.labelHi : docItem.labelEn}
                    </p>
                    {docItem.refNumber ? (
                      <p className="text-xs text-slate-500 tabular-nums">{docItem.refNumber}</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleDocStatus(docItem.key)}
                    className={`min-h-[30px] px-3 rounded-full text-xs font-semibold cursor-pointer ${
                      docItem.status === 'verified'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : docItem.status === 'submitted'
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {docItem.status === 'verified'
                      ? lang === 'hi' ? 'सत्यापित' : 'Verified'
                      : docItem.status === 'submitted'
                        ? lang === 'hi' ? 'जमा' : 'Submitted'
                        : lang === 'hi' ? 'लंबित' : 'Pending'}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {/* Edit Request History */}
      {editRequests.length > 0 ? (
        <section className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            {lang === 'hi' ? 'प्रोफाइल बदलाव व सत्यापन अनुरोध इतिहास' : 'Profile Edit & HR Verification History'}
          </h3>
          <ul className="divide-y divide-slate-100">
            {editRequests.map((req) => (
              <li key={req.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{req.category}</p>
                  <p className="text-xs text-slate-600 mt-0.5 tabular-nums">{req.reason}</p>
                </div>
                <StatusText status={req.status} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Modal: Edit Personal & KYC */}
      <BottomSheet
        open={editingSection === 'personal'}
        title={lang === 'hi' ? 'व्यक्तिगत व KYC विवरण अपडेट करें' : 'Edit Personal & KYC Details'}
        onClose={() => setEditingSection(null)}
      >
        <form onSubmit={handleSaveExtendedSection} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'माता का नाम' : "Mother's Name"}</label>
              <input value={draft.motherName} onChange={(e) => setDraft({ ...draft, motherName: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'वैकल्पिक फोन' : 'Alternate Phone'}</label>
              <input value={draft.alternatePhone} onChange={(e) => setDraft({ ...draft, alternatePhone: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'आधार नंबर' : 'Aadhaar Number'}</label>
              <input value={draft.aadhaarNumber} onChange={(e) => setDraft({ ...draft, aadhaarNumber: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'पैन (PAN) नंबर' : 'PAN Number'}</label>
              <input value={draft.panNumber} onChange={(e) => setDraft({ ...draft, panNumber: e.target.value.toUpperCase() })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums uppercase" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'शिक्षा' : 'Education'}</label>
              <input value={draft.education} onChange={(e) => setDraft({ ...draft, education: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'कौशल श्रेणी' : 'Skill Category'}</label>
              <select value={draft.skillCategory} onChange={(e) => setDraft({ ...draft, skillCategory: e.target.value as ExtendedEmployeeProfile['skillCategory'] })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm bg-white">
                <option value="Highly Skilled">Highly Skilled</option>
                <option value="Skilled">Skilled</option>
                <option value="Semi-Skilled">Semi-Skilled</option>
                <option value="Unskilled">Unskilled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'राज्य (Home State)' : 'Home State'}</label>
              <input value={draft.homeState} onChange={(e) => setDraft({ ...draft, homeState: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'पिन कोड' : 'PIN Code'}</label>
              <input value={draft.pinCode} onChange={(e) => setDraft({ ...draft, pinCode: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'स्थायी घर का पता' : 'Permanent Home Address'}</label>
            <textarea rows={2} value={draft.permanentAddress} onChange={(e) => setDraft({ ...draft, permanentAddress: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => setEditingSection(null)} className="flex-1 min-h-[42px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer">{t.cancel}</button>
            <button type="submit" className="flex-1 min-h-[42px] rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold cursor-pointer">{t.save}</button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal: Edit PF, ESIC & Bank */}
      <BottomSheet
        open={editingSection === 'statutory'}
        title={lang === 'hi' ? 'PF, ESIC व बैंक विवरण अपडेट करें' : 'Update PF, ESIC & Bank Details'}
        onClose={() => setEditingSection(null)}
      >
        <form onSubmit={handleSaveExtendedSection} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">UAN (EPFO)</label>
              <input value={draft.uanNumber} onChange={(e) => setDraft({ ...draft, uanNumber: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">PF Member ID / No.</label>
              <input value={draft.pfMemberId} onChange={(e) => setDraft({ ...draft, pfMemberId: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ESIC IP Number</label>
              <input value={draft.esicNumber} onChange={(e) => setDraft({ ...draft, esicNumber: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'ESIC डिस्पेंसरी' : 'ESIC Dispensary'}</label>
              <input value={draft.esicDispensary} onChange={(e) => setDraft({ ...draft, esicDispensary: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'खाता संख्या (Account No.)' : 'Bank Account Number'}</label>
              <input value={draft.bankAccountNumber} onChange={(e) => setDraft({ ...draft, bankAccountNumber: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC Code</label>
              <input value={draft.bankIfsc} onChange={(e) => setDraft({ ...draft, bankIfsc: e.target.value.toUpperCase() })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums uppercase" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'बैंक शाखा' : 'Bank Branch'}</label>
            <input value={draft.bankBranch} onChange={(e) => setDraft({ ...draft, bankBranch: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => setEditingSection(null)} className="flex-1 min-h-[42px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer">{t.cancel}</button>
            <button type="submit" className="flex-1 min-h-[42px] rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold cursor-pointer">{t.save}</button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal: Add Family Member */}
      <BottomSheet
        open={showFamilyModal}
        title={lang === 'hi' ? 'परिवार का सदस्य जोड़ें' : 'Add Family Member / Nominee'}
        onClose={() => setShowFamilyModal(false)}
      >
        <form onSubmit={handleAddFamilyMember} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'पूरा नाम *' : 'Full Name *'}</label>
            <input required value={newMember.name} onChange={(e) => setNewMember({ ...newMember, name: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'संबंध' : 'Relation'}</label>
              <select value={newMember.relation} onChange={(e) => setNewMember({ ...newMember, relation: e.target.value as FamilyMember['relation'] })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm bg-white">
                <option value="Spouse">Spouse</option>
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Son">Son</option>
                <option value="Daughter">Daughter</option>
                <option value="Brother">Brother</option>
                <option value="Sister">Sister</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'जन्म तिथि / उम्र' : 'DOB / Age'}</label>
              <input value={newMember.ageOrDob} onChange={(e) => setNewMember({ ...newMember, ageOrDob: e.target.value })} placeholder="YYYY-MM-DD / 25" className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'मोबाइल' : 'Phone'}</label>
              <input value={newMember.phone} onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'hi' ? 'नॉमिनी शेयर (%)' : 'Nominee Share (%)'}</label>
              <input type="number" min={0} max={100} value={newMember.nomineeSharePct} onChange={(e) => setNewMember({ ...newMember, nomineeSharePct: Number(e.target.value) || 0 })} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input type="checkbox" checked={newMember.isDependent} onChange={(e) => setNewMember({ ...newMember, isDependent: e.target.checked })} className="w-4 h-4 accent-[#0F1B2D]" />
            <span>{lang === 'hi' ? 'आश्रित परिवार सदस्य (ESIC/Dependent)' : 'Dependent family member (ESIC / medical)'}</span>
          </label>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => setShowFamilyModal(false)} className="flex-1 min-h-[42px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer">{t.cancel}</button>
            <button type="submit" className="flex-1 min-h-[42px] rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold cursor-pointer">{t.save}</button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal: Request HR Edit for Locked Fields */}
      <BottomSheet
        open={Boolean(editField)}
        title={lang === 'hi' ? `${editField} बदलाव अनुरोध` : `Request Edit: ${editField}`}
        onClose={() => setEditField(null)}
      >
        <form onSubmit={handleSubmitLockedEdit} className="space-y-4">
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
            <button type="button" onClick={() => setEditField(null)} className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">{t.cancel}</button>
            <button type="submit" disabled={busy || editValue.trim().length < 3} className="flex-1 min-h-[44px] rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold hover:bg-[#1B2D47] disabled:opacity-60 cursor-pointer">{busy ? '...' : t.submit}</button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
