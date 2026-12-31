import { useRef, useState } from 'react';
import { CheckCircle2, Clock, Edit3, Plus, RefreshCw, Trash2, Upload, Users, XCircle } from 'lucide-react';
import {
  encodeOnboardingDepartment,
  parseOnboardingMeta,
} from '../../lib/onboardingApproval';
import { appendAuditLog } from '../../lib/slaEngine';
import { setWorkerPaymentMeta, type WageUnit } from '../../lib/superlaborStore';
import type { Lang, SiteRosterEntry, WorkerProfile } from '../../types';
import { formatINR, SectionHeader } from '../ui/Primitives';

export function SupervisorCrewView({
  lang,
  siteId,
  siteName,
  supervisorName,
  supervisorEmail,
  isAdmin = false,
  workers,
  roster,
  onAddRosterWorker,
  onRemoveRosterWorker,
  onUpdateWorkerDetails,
}: {
  lang: Lang;
  siteId: string;
  siteName: string;
  supervisorName: string;
  supervisorEmail: string;
  isAdmin?: boolean;
  workers: WorkerProfile[];
  roster: SiteRosterEntry[];
  onAddRosterWorker: (input: {
    email: string;
    employeeCode: string;
    fullName: string;
    fatherName: string;
    mobile: string;
    designation: string;
    department: string;
    siteId: string;
    siteName: string;
    supervisorName: string;
    supervisorPhone: string;
    dailyWage: number;
    otRatePerHour: number;
    roomNumber: string;
    teamId: string;
    teamSize: number;
    leaveBalance: number;
    createdBy: string;
  }) => Promise<void>;
  onRemoveRosterWorker: (email: string) => Promise<void>;
  onUpdateWorkerDetails: (
    workerId: string,
    updates: {
      designation: string;
      dailyWage: number;
      otRatePerHour: number;
      roomNumber: string;
      teamId: string;
      leaveBalance: number;
    }
  ) => Promise<void>;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [mobile, setMobile] = useState('');
  const [designation, setDesignation] = useState('Pipe Fitter');
  const [dailyWage, setDailyWage] = useState('600');
  const [otRate, setOtRate] = useState('100');
  const [roomNumber, setRoomNumber] = useState('Camp B · Room 204');
  const [teamId, setTeamId] = useState('team_fab_alpha');
  const [leaveBalance, setLeaveBalance] = useState('8');
  const [wageUnit, setWageUnit] = useState<WageUnit>('daily');
  const [upiId, setUpiId] = useState('');
  const [csvMsg, setCsvMsg] = useState('');
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [editingWorker, setEditingWorker] = useState<WorkerProfile | null>(null);
  const [editWage, setEditWage] = useState('');
  const [editOt, setEditOt] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editDesig, setEditDesig] = useState('');
  const [editTeam, setEditTeam] = useState('');
  const [editLeave, setEditLeave] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const targetStatus = isAdmin ? 'approved' : 'pending';
      const code = employeeCode || `SVR-${Date.now().toString().slice(-4)}`;
      await onAddRosterWorker({
        email,
        employeeCode: code,
        fullName,
        fatherName: fatherName || 'Mahesh Kumar',
        mobile,
        designation,
        department: encodeOnboardingDepartment(targetStatus, 'Civil & Mechanical Fabrication'),
        siteId,
        siteName,
        supervisorName,
        supervisorPhone: '',
        dailyWage: Number(dailyWage || 600),
        otRatePerHour: Number(otRate || 100),
        roomNumber,
        teamId,
        teamSize: 10,
        leaveBalance: Number(leaveBalance || 8),
        createdBy: supervisorEmail,
      });
      if (upiId.trim() || wageUnit !== 'daily') {
        setWorkerPaymentMeta(email.trim().toLowerCase(), {
          upiId: upiId.trim(),
          wageUnit,
        });
      }
      appendAuditLog({
        actor: supervisorName || supervisorEmail,
        role: isAdmin ? 'admin' : 'supervisor',
        action: isAdmin ? 'ONBOARD_APPROVED_DIRECT' : 'ONBOARD_SUBMITTED_FOR_APPROVAL',
        entityType: 'request',
        entityId: code,
        details: `${fullName} · ${siteId} · ${designation} · ₹${dailyWage}/${wageUnit === 'hourly' ? 'hr' : 'd'}`,
      });
      setEmail('');
      setEmployeeCode('');
      setFullName('');
      setFatherName('');
      setMobile('');
      setUpiId('');
      setShowAdd(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCsvImport = async (file: File | null) => {
    if (!file) return;
    setCsvMsg('');
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) return;
      const startIdx = lines[0].toLowerCase().includes('name') ? 1 : 0;
      const targetStatus = isAdmin ? 'approved' : 'pending';
      let imported = 0;
      for (let i = startIdx; i < lines.length && imported < 50; i++) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        const [nameCol, emailCol, phoneCol, desigCol, wageCol, otCol, upiCol] = cols;
        if (!nameCol || !emailCol || !emailCol.includes('@')) continue;
        try {
          await onAddRosterWorker({
            email: emailCol,
            employeeCode: `SVR-${Date.now().toString().slice(-4)}${i}`,
            fullName: nameCol,
            fatherName: 'Not Provided',
            mobile: phoneCol || '',
            designation: desigCol || 'Worker',
            department: encodeOnboardingDepartment(targetStatus, 'Civil & Mechanical Fabrication'),
            siteId,
            siteName,
            supervisorName,
            supervisorPhone: '',
            dailyWage: Number(wageCol || 600),
            otRatePerHour: Number(otCol || 100),
            roomNumber: roomNumber || 'Camp B',
            teamId: teamId || 'team_fab_alpha',
            teamSize: 10,
            leaveBalance: 8,
            createdBy: supervisorEmail,
          });
          if (upiCol) {
            setWorkerPaymentMeta(emailCol.toLowerCase(), { upiId: upiCol });
          }
          imported += 1;
        } catch {
          // continue importing remaining rows
        }
      }
      setCsvMsg(
        lang === 'hi'
          ? `${imported} वर्कर CSV से जोड़े गए (${isAdmin ? 'स्वीकृत' : 'एडमिन स्वीकृति प्रतीक्षित'})`
          : `Imported ${imported} worker(s) from CSV (${isAdmin ? 'approved' : 'pending Admin approval'})`
      );
    } catch {
      setCsvMsg(lang === 'hi' ? 'CSV फाइल पढ़ने में त्रुटि' : 'Could not read CSV file');
    }
    if (csvInputRef.current) csvInputRef.current.value = '';
  };

  const openResubmit = (entry: SiteRosterEntry) => {
    setEmail(entry.email);
    setEmployeeCode(entry.employeeCode);
    setFullName(entry.fullName);
    setFatherName(entry.fatherName);
    setMobile(entry.mobile);
    setDesignation(entry.designation);
    setDailyWage(String(entry.dailyWage));
    setOtRate(String(entry.otRatePerHour));
    setRoomNumber(entry.roomNumber);
    setTeamId(entry.teamId);
    setLeaveBalance(String(entry.leaveBalance));
    setShowAdd(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEdit = (w: WorkerProfile) => {
    setEditingWorker(w);
    setEditWage(String(w.dailyWage));
    setEditOt(String(w.otRatePerHour));
    setEditRoom(w.roomNumber);
    setEditDesig(w.designation);
    setEditTeam(w.teamId);
    setEditLeave(String(w.leaveBalance));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWorker) return;
    setBusy(true);
    try {
      await onUpdateWorkerDetails(editingWorker.ownerId, {
        designation: editDesig,
        dailyWage: Number(editWage || 0),
        otRatePerHour: Number(editOt || 0),
        roomNumber: editRoom,
        teamId: editTeam,
        leaveBalance: Number(editLeave || 0),
      });
      setEditingWorker(null);
    } finally {
      setBusy(false);
    }
  };

  const pendingCount = roster.filter(
    (r) => !r.claimedByUid && parseOnboardingMeta(r.department).status === 'pending'
  ).length;

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'साइट लेबर टीम व नया जोड़ें' : 'Site Crew & Onboarding'}
        subtitle={
          lang === 'hi'
            ? 'सुपरवाइजर द्वारा बनाया गया नया प्रोफ़ाइल पहले एडमिन स्वीकृति के लिए जाएगा — स्वीकृति मिलते ही वर्कर लॉगिन कर सकेगा'
            : 'New worker profiles created here go to Admin for approval before activation'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => void handleCsvImport(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{lang === 'hi' ? 'CSV से जोड़ें' : 'Import CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="min-h-[44px] px-4 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-amber-400" />
              <span>
                {lang === 'hi' ? 'नया प्रोफ़ाइल बनाएं' : 'Add Labor'}
              </span>
            </button>
          </div>
        }
      />

      {csvMsg ? (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800">
          {csvMsg}
        </div>
      ) : null}

      {pendingCount > 0 ? (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-950 flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            {lang === 'hi'
              ? `${pendingCount} नए वर्कर प्रोफ़ाइल एडमिन की स्वीकृति (Approval) की प्रतीक्षा में हैं।`
              : `${pendingCount} new worker profile(s) are waiting for Admin approval.`}
          </span>
        </div>
      ) : null}

      {showAdd ? (
        <form
          onSubmit={handleAdd}
          className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4"
        >
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isAdmin
                ? lang === 'hi'
                  ? 'नया वर्कर रजिस्टर करें (सीधे स्वीकृत)'
                  : 'Register Site Worker (Auto-Approved)'
                : lang === 'hi'
                  ? 'नया वर्कर प्रोफ़ाइल बनाएं (एडमिन स्वीकृति के लिए)'
                  : 'Submit New Worker Profile for Admin Approval'}
            </h3>
            {!isAdmin ? (
              <p className="text-xs text-amber-700 mt-0.5">
                {lang === 'hi'
                  ? 'सेव करने पर यह प्रोफ़ाइल SVR Admin ऐप में "Pending Approval" सूची में दिखाई देगा।'
                  : 'Upon saving, this profile appears in the SVR Admin app under Pending Approval.'}
              </p>
            ) : null}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'वर्कर का ईमेल *' : 'Worker Email *'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="worker@example.com"
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'पूरा नाम *' : 'Full Name *'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Rajesh Kumar"
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'कर्मचारी कोड' : 'Employee Code'}
              </label>
              <input
                type="text"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                placeholder="SVR-2026-0102"
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'पिता का नाम' : "Father's Name"}
              </label>
              <input
                type="text"
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
                placeholder="Mahesh Kumar"
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'मोबाइल नंबर' : 'Mobile'}
              </label>
              <input
                type="text"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 98..."
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'काम / पद' : 'Trade / Designation'}
              </label>
              <input
                type="text"
                required
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'दैनिक मजदूरी (₹)' : 'Daily Wage (₹)'}
              </label>
              <input
                type="number"
                required
                min={0}
                max={50000}
                value={dailyWage}
                onChange={(e) => setDailyWage(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'OT दर प्रति घंटा (₹)' : 'OT Rate / Hr (₹)'}
              </label>
              <input
                type="number"
                required
                min={0}
                max={5000}
                value={otRate}
                onChange={(e) => setOtRate(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'रूम नंबर / टीम ID' : 'Room Number'}
              </label>
              <input
                type="text"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'टीम ID' : 'Team ID'}
              </label>
              <input
                type="text"
                required
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'छुट्टी बैलेंस' : 'Leave Balance'}
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={leaveBalance}
                onChange={(e) => setLeaveBalance(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'वेतन इकाई (Wage Unit)' : 'Wage Unit'}
              </label>
              <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl">
                {(['daily', 'hourly'] as WageUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setWageUnit(u)}
                    className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer ${
                      wageUnit === u ? 'bg-[#080D1A] text-white' : 'text-slate-600'
                    }`}
                  >
                    {u === 'daily' ? (lang === 'hi' ? 'दैनिक (Daily)' : 'Daily') : lang === 'hi' ? 'घंटे (Hourly)' : 'Hourly'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'UPI ID (वैकल्पिक)' : 'UPI ID (Optional)'}
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g. name@upi"
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold cursor-pointer"
            >
              {busy
                ? '...'
                : isAdmin
                  ? lang === 'hi'
                    ? 'वर्कर सेव करें'
                    : 'Save & Approve Worker'
                  : lang === 'hi'
                    ? 'स्वीकृति के लिए एडमिन को भेजें'
                    : 'Submit for Admin Approval'}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
            >
              {lang === 'hi' ? 'बंद करें' : 'Cancel'}
            </button>
          </div>
        </form>
      ) : null}

      {editingWorker ? (
        <form
          onSubmit={handleSaveEdit}
          className="bg-amber-50/60 border border-amber-200 rounded-2xl p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900">
            {lang === 'hi'
              ? `संपादन: ${editingWorker.fullName}`
              : `Edit Site Terms: ${editingWorker.fullName}`}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'पद' : 'Designation'}
              </label>
              <input
                type="text"
                required
                value={editDesig}
                onChange={(e) => setEditDesig(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'दैनिक मजदूरी (₹)' : 'Daily Wage (₹)'}
              </label>
              <input
                type="number"
                required
                value={editWage}
                onChange={(e) => setEditWage(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'OT दर (₹)' : 'OT Rate (₹)'}
              </label>
              <input
                type="number"
                required
                value={editOt}
                onChange={(e) => setEditOt(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'रूम' : 'Room'}
              </label>
              <input
                type="text"
                value={editRoom}
                onChange={(e) => setEditRoom(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'टीम ID' : 'Team ID'}
              </label>
              <input
                type="text"
                required
                value={editTeam}
                onChange={(e) => setEditTeam(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'छुट्टी शेष' : 'Leave Balance'}
              </label>
              <input
                type="number"
                required
                value={editLeave}
                onChange={(e) => setEditLeave(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-5 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold cursor-pointer"
            >
              {busy ? '...' : lang === 'hi' ? 'बदलाव सेव करें' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => setEditingWorker(null)}
              className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-medium cursor-pointer"
            >
              {lang === 'hi' ? 'रद्द' : 'Cancel'}
            </button>
          </div>
        </form>
      ) : null}

      {/* Active App Workers */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
          <Users className="w-4 h-4 text-slate-500" />
          <span>
            {lang === 'hi' ? 'सक्रिय साइट वर्कर' : 'Active Linked Workers'} ({workers.length})
          </span>
        </h3>
        {workers.length === 0 ? (
          <p className="text-sm text-slate-500">
            {lang === 'hi' ? 'कोई सक्रिय वर्कर नहीं मिला।' : 'No active workers on this site yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {workers.map((w) => (
              <li
                key={w.ownerId}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">{w.fullName}</p>
                  <p className="text-xs text-slate-600 mt-0.5 font-mono">
                    {w.employeeCode} · {w.designation} · {w.teamId} · {w.roomNumber}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    {formatINR(w.dailyWage)}/day · {formatINR(w.otRatePerHour)}/hr OT · Leave{' '}
                    {w.leaveBalance}d
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(w)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'बदलें' : 'Edit'}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Pre-registered Site Roster */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          {lang === 'hi' ? 'प्री-रजिस्टर्ड वर्कर रोस्टर' : 'Pre-Registered Roster'} ({roster.length})
        </h3>
        {roster.length === 0 ? (
          <p className="text-sm text-slate-500">
            {lang === 'hi' ? 'कोई प्री-रजिस्टर्ड एंट्री नहीं है।' : 'No pre-registered invites yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {roster.map((entry) => {
              const meta = parseOnboardingMeta(entry.department);
              return (
                <li
                  key={entry.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {entry.fullName} · <span className="font-mono text-xs">{entry.email}</span>
                      </p>
                      {entry.claimedByUid ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          {lang === 'hi' ? 'सक्रिय' : 'Active'}
                        </span>
                      ) : meta.status === 'pending' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          <Clock className="w-3 h-3" />
                          {lang === 'hi' ? 'एडमिन स्वीकृति प्रतीक्षित' : 'Pending Admin Approval'}
                        </span>
                      ) : meta.status === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                          <XCircle className="w-3 h-3" />
                          {lang === 'hi' ? 'अस्वीकृत' : 'Rejected'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          {lang === 'hi' ? 'स्वीकृत · लॉगिन हेतु तैयार' : 'Approved · Ready to Login'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">
                      {entry.employeeCode} · {entry.designation} · {formatINR(entry.dailyWage)}/day ·{' '}
                      {meta.cleanDepartment}
                    </p>
                    {meta.status === 'rejected' && meta.reason ? (
                      <p className="text-xs text-red-700 mt-0.5 font-medium">
                        {lang === 'hi' ? 'कारण:' : 'Reason:'} {meta.reason}
                      </p>
                    ) : null}
                  </div>
                  {!entry.claimedByUid ? (
                    <div className="flex items-center gap-2 shrink-0">
                      {meta.status === 'rejected' ? (
                        <button
                          type="button"
                          onClick={() => openResubmit(entry)}
                          className="min-h-[38px] px-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{lang === 'hi' ? 'सुधार कर दोबारा भेजें' : 'Edit & Resubmit'}</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onRemoveRosterWorker(entry.email)}
                        className="min-h-[38px] px-3 rounded-xl border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'हटाएं' : 'Remove'}</span>
                      </button>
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
