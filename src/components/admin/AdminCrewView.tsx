import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  encodeOnboardingDepartment,
  isPendingOnboarding,
  parseOnboardingMeta,
} from '../../lib/onboardingApproval';
import { appendAuditLog } from '../../lib/slaEngine';
import type { Lang, SiteRosterEntry, WorkerProfile } from '../../types';
import { BottomSheet, formatINR, SectionHeader } from '../ui/Primitives';

export function AdminCrewView({
  lang,
  defaultSiteId,
  defaultSiteName,
  workers,
  roster,
  onAddRosterWorker,
  onRemoveRosterWorker,
  onUpdateWorkerFull,
  onExportCrewCsv,
}: {
  lang: Lang;
  defaultSiteId: string;
  defaultSiteName: string;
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
  onUpdateWorkerFull: (
    workerId: string,
    updates: {
      siteId: string;
      siteName: string;
      supervisorName: string;
      supervisorPhone: string;
      designation: string;
      dailyWage: number;
      otRatePerHour: number;
      roomNumber: string;
      teamId: string;
      leaveBalance: number;
    }
  ) => Promise<void>;
  onExportCrewCsv: () => void;
}) {
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [approvalBusyEmail, setApprovalBusyEmail] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [mobile, setMobile] = useState('');
  const [siteId, setSiteId] = useState(defaultSiteId || 'site_sector18_plant');
  const [siteName, setSiteName] = useState(defaultSiteName || 'SVR Sector 18 Industrial Plant');
  const [supervisorName, setSupervisorName] = useState('Vikram Singh');
  const [designation, setDesignation] = useState('Pipe Fitter');
  const [dailyWage, setDailyWage] = useState('600');
  const [otRate, setOtRate] = useState('100');
  const [roomNumber, setRoomNumber] = useState('Camp B · Room 204');
  const [teamId, setTeamId] = useState('team_fab_alpha');
  const [leaveBalance, setLeaveBalance] = useState('8');

  const [editing, setEditing] = useState<WorkerProfile | null>(null);
  const [editSiteId, setEditSiteId] = useState('');
  const [editSiteName, setEditSiteName] = useState('');
  const [editSupName, setEditSupName] = useState('');
  const [editSupPhone, setEditSupPhone] = useState('');
  const [editDesig, setEditDesig] = useState('');
  const [editWage, setEditWage] = useState('');
  const [editOt, setEditOt] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editTeam, setEditTeam] = useState('');
  const [editLeave, setEditLeave] = useState('');

  const [kycWorker, setKycWorker] = useState<WorkerProfile | null>(null);
  const [kycExt, setKycExt] = useState<Record<string, unknown> | null>(null);

  const openKycView = async (w: WorkerProfile) => {
    setKycWorker(w);
    setKycExt(null);
    try {
      const { doc, getDoc } = await import('firebase/firestore');
      const { db } = await import('../../lib/firebase');
      const snap = await getDoc(doc(db, 'workers', w.ownerId, 'privateProfile', 'kyc'));
      if (snap.exists()) {
        setKycExt(snap.data() as Record<string, unknown>);
        return;
      }
    } catch {
      // Fallback to local extended profile if cloud rules pending deploy
    }
    const { loadExtendedProfile } = await import('../../lib/employeeProfileStore');
    setKycExt(loadExtendedProfile(w.ownerId, w) as unknown as Record<string, unknown>);
  };

  const pendingApprovals = useMemo(
    () => roster.filter((entry) => isPendingOnboarding(entry)),
    [roster]
  );

  const handleApproveRoster = async (entry: SiteRosterEntry) => {
    setApprovalBusyEmail(entry.email);
    try {
      await onAddRosterWorker({
        email: entry.email,
        employeeCode: entry.employeeCode,
        fullName: entry.fullName,
        fatherName: entry.fatherName,
        mobile: entry.mobile,
        designation: entry.designation,
        department: encodeOnboardingDepartment('approved', entry.department),
        siteId: entry.siteId,
        siteName: entry.siteName,
        supervisorName: entry.supervisorName,
        supervisorPhone: entry.supervisorPhone,
        dailyWage: entry.dailyWage,
        otRatePerHour: entry.otRatePerHour,
        roomNumber: entry.roomNumber,
        teamId: entry.teamId,
        teamSize: entry.teamSize,
        leaveBalance: entry.leaveBalance,
        createdBy: entry.createdBy,
      });
      appendAuditLog({
        actor: 'Admin',
        role: 'admin',
        action: 'ONBOARD_APPROVED',
        entityType: 'request',
        entityId: entry.employeeCode,
        details: `${entry.fullName} · ${entry.siteId} · submitted by ${entry.createdBy}`,
      });
    } finally {
      setApprovalBusyEmail(null);
    }
  };

  const handleRejectRoster = async (entry: SiteRosterEntry) => {
    const reason = (rejectReasons[entry.email] || '').trim() || 'Review wage/details';
    setApprovalBusyEmail(entry.email);
    try {
      await onAddRosterWorker({
        email: entry.email,
        employeeCode: entry.employeeCode,
        fullName: entry.fullName,
        fatherName: entry.fatherName,
        mobile: entry.mobile,
        designation: entry.designation,
        department: encodeOnboardingDepartment('rejected', entry.department, reason),
        siteId: entry.siteId,
        siteName: entry.siteName,
        supervisorName: entry.supervisorName,
        supervisorPhone: entry.supervisorPhone,
        dailyWage: entry.dailyWage,
        otRatePerHour: entry.otRatePerHour,
        roomNumber: entry.roomNumber,
        teamId: entry.teamId,
        teamSize: entry.teamSize,
        leaveBalance: entry.leaveBalance,
        createdBy: entry.createdBy,
      });
      appendAuditLog({
        actor: 'Admin',
        role: 'admin',
        action: 'ONBOARD_REJECTED',
        entityType: 'request',
        entityId: entry.employeeCode,
        details: `${entry.fullName} · ${reason} · submitted by ${entry.createdBy}`,
      });
      setRejectReasons((prev) => ({ ...prev, [entry.email]: '' }));
    } finally {
      setApprovalBusyEmail(null);
    }
  };

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workers;
    return workers.filter(
      (w) =>
        w.fullName.toLowerCase().includes(q) ||
        w.employeeCode.toLowerCase().includes(q) ||
        w.siteId.toLowerCase().includes(q) ||
        w.designation.toLowerCase().includes(q) ||
        w.teamId.toLowerCase().includes(q)
    );
  }, [workers, search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onAddRosterWorker({
        email,
        employeeCode: employeeCode || `SVR-${Date.now().toString().slice(-4)}`,
        fullName,
        fatherName: fatherName || 'Not Provided',
        mobile,
        designation,
        department: encodeOnboardingDepartment('approved', 'Civil & Mechanical Fabrication'),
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
        createdBy: 'rk9407910@gmail.com',
      });
      setEmail('');
      setEmployeeCode('');
      setFullName('');
      setFatherName('');
      setMobile('');
      setShowAdd(false);
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (w: WorkerProfile) => {
    setEditing(w);
    setEditSiteId(w.siteId);
    setEditSiteName(w.siteName);
    setEditSupName(w.supervisorName);
    setEditSupPhone(w.supervisorPhone);
    setEditDesig(w.designation);
    setEditWage(String(w.dailyWage));
    setEditOt(String(w.otRatePerHour));
    setEditRoom(w.roomNumber);
    setEditTeam(w.teamId);
    setEditLeave(String(w.leaveBalance));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      await onUpdateWorkerFull(editing.ownerId, {
        siteId: editSiteId,
        siteName: editSiteName,
        supervisorName: editSupName,
        supervisorPhone: editSupPhone,
        designation: editDesig,
        dailyWage: Number(editWage || 0),
        otRatePerHour: Number(editOt || 0),
        roomNumber: editRoom,
        teamId: editTeam,
        leaveBalance: Number(editLeave || 0),
      });
      setEditing(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'सभी साइट लेबर, ट्रांसफर व रोस्टर' : 'All-Sites Crew, Transfers & Roster'}
        subtitle={
          lang === 'hi'
            ? 'किसी भी वर्कर की साइट बदलें, मजदूरी अपडेट करें, नया वर्कर जोड़ें या CSV रिपोर्ट डाउनलोड करें'
            : 'Transfer workers between sites, adjust pay terms, pre-register crew, or export CSV'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportCrewCsv}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'CSV निर्यात' : 'Export CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="min-h-[40px] px-4 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-amber-400" />
              <span>{lang === 'hi' ? 'नया वर्कर जोड़ें' : 'Add Worker'}</span>
            </button>
          </div>
        }
      />

      {showAdd ? (
        <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">
            {lang === 'hi' ? 'प्री-रजिस्टर वर्कर (ऑटो-लिंक)' : 'Pre-Register Site Worker'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'वर्कर ईमेल *' : 'Worker Email *'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="worker@example.com"
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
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
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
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
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono"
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
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'मोबाइल' : 'Mobile'}
              </label>
              <input
                type="text"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'Site ID *' : 'Site ID *'}
              </label>
              <input
                type="text"
                required
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'साइट नाम *' : 'Site Name *'}
              </label>
              <input
                type="text"
                required
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'सुपरवाइजर नाम' : 'Supervisor Name'}
              </label>
              <input
                type="text"
                required
                value={supervisorName}
                onChange={(e) => setSupervisorName(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'पद / काम' : 'Designation'}
              </label>
              <input
                type="text"
                required
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'दैनिक मजदूरी (₹)' : 'Daily Wage (₹)'}
              </label>
              <input
                type="number"
                required
                value={dailyWage}
                onChange={(e) => setDailyWage(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'OT दर / घंटा (₹)' : 'OT Rate / Hr (₹)'}
              </label>
              <input
                type="number"
                required
                value={otRate}
                onChange={(e) => setOtRate(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'रूम / टीम ID' : 'Room & Team ID'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 px-2.5 text-xs"
                />
                <input
                  type="text"
                  required
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 px-2.5 text-xs font-mono"
                />
              </div>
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
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] px-5 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold cursor-pointer"
            >
              {busy ? '...' : lang === 'hi' ? 'सेव करें' : 'Save Worker'}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-xs font-medium cursor-pointer"
            >
              {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
            </button>
          </div>
        </form>
      ) : null}

      {editing ? (
        <form onSubmit={handleSaveEdit} className="bg-amber-50/70 border border-amber-200 rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">
            {lang === 'hi'
              ? `वर्कर संपादन व साइट ट्रांसफर: ${editing.fullName}`
              : `Edit & Transfer Worker: ${editing.fullName}`}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Site ID</label>
              <input
                type="text"
                required
                value={editSiteId}
                onChange={(e) => setEditSiteId(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'साइट का नाम' : 'Site Name'}
              </label>
              <input
                type="text"
                required
                value={editSiteName}
                onChange={(e) => setEditSiteName(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'सुपरवाइजर' : 'Supervisor'}
              </label>
              <input
                type="text"
                required
                value={editSupName}
                onChange={(e) => setEditSupName(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'सुपरवाइजर फोन' : 'Supervisor Phone'}
              </label>
              <input
                type="text"
                value={editSupPhone}
                onChange={(e) => setEditSupPhone(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono"
              />
            </div>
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
                {lang === 'hi' ? 'मजदूरी (₹)' : 'Daily Wage (₹)'}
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
                {lang === 'hi' ? 'टीम ID / रूम / छुट्टी' : 'Team ID / Room'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  required
                  value={editTeam}
                  onChange={(e) => setEditTeam(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2 text-xs font-mono"
                />
                <input
                  type="text"
                  value={editRoom}
                  onChange={(e) => setEditRoom(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'छुट्टी बैलेंस' : 'Leave Balance'}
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
              {busy ? '...' : lang === 'hi' ? 'अपडेट सेव करें' : 'Save & Sync Live'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-medium cursor-pointer"
            >
              {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
            </button>
          </div>
        </form>
      ) : null}

      {/* Pending New Worker Approvals (Created by Site Supervisors) */}
      {pendingApprovals.length > 0 ? (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-amber-950 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-700" />
              <span>
                {lang === 'hi'
                  ? `नए वर्कर स्वीकृति प्रतीक्षित (${pendingApprovals.length})`
                  : `Pending New Worker Approvals (${pendingApprovals.length})`}
              </span>
            </h3>
            <span className="text-[11px] font-medium text-amber-900">
              {lang === 'hi'
                ? 'सुपरवाइजर द्वारा भेजे गए प्रोफ़ाइल — स्वीकृति के बाद ही वर्कर लॉगिन कर सकेगा'
                : 'Submitted by supervisors — workers can activate only after approval'}
            </span>
          </div>
          <ul className="space-y-3">
            {pendingApprovals.map((entry) => {
              const meta = parseOnboardingMeta(entry.department);
              const isBusy = approvalBusyEmail === entry.email;
              return (
                <li
                  key={entry.id}
                  className="bg-white border border-amber-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">
                        {entry.fullName}{' '}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          · {entry.employeeCode}
                        </span>
                      </p>
                      <p className="text-xs font-mono text-slate-600 mt-0.5 break-all">
                        {entry.email} · {entry.mobile || '—'}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">
                        <strong>{entry.designation}</strong> · {meta.cleanDepartment} ·{' '}
                        {entry.siteName} ({entry.siteId})
                      </p>
                      <p className="text-xs font-mono text-slate-600 mt-0.5 tabular-nums">
                        Father: {entry.fatherName} · {formatINR(entry.dailyWage)}/day ·{' '}
                        {formatINR(entry.otRatePerHour)}/hr OT · {entry.teamId} · {entry.roomNumber} ·
                        Leave {entry.leaveBalance}d
                      </p>
                      <p className="text-[11px] text-amber-800 mt-1 font-medium">
                        {lang === 'hi' ? 'भेजा गया:' : 'Submitted by:'} {entry.supervisorName} ({entry.createdBy})
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={rejectReasons[entry.email] || ''}
                      onChange={(e) =>
                        setRejectReasons((prev) => ({ ...prev, [entry.email]: e.target.value }))
                      }
                      placeholder={
                        lang === 'hi'
                          ? 'अस्वीकृति कारण (केवल Reject के लिए)...'
                          : 'Rejection reason (optional, for Reject only)...'
                      }
                      className="flex-1 h-10 rounded-xl border border-slate-200 px-3 text-xs"
                    />
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApproveRoster(entry)}
                        className="min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isBusy ? '...' : lang === 'hi' ? 'स्वीकृत करें' : 'Approve & Activate'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRejectRoster(entry)}
                        className="min-h-[40px] px-3.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{lang === 'hi' ? 'अस्वीकृत करें' : 'Reject'}</span>
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {/* Search & Crew Directory Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-500" />
            <span>
              {lang === 'hi' ? 'सक्रिय वर्कर निर्देशिका' : 'Active Linked Crew'} ({filteredWorkers.length})
            </span>
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'hi' ? 'नाम, कोड, साइट या टीम खोजें...' : 'Search name, code, site...'}
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm outline-none"
            />
          </div>
        </div>

        {filteredWorkers.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            {lang === 'hi' ? 'कोई वर्कर नहीं मिला।' : 'No matching workers found.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">{lang === 'hi' ? 'वर्कर' : 'Worker'}</th>
                  <th className="py-3 px-4">{lang === 'hi' ? 'साइट व टीम' : 'Site & Team'}</th>
                  <th className="py-3 px-4">{lang === 'hi' ? 'सुपरवाइजर' : 'Supervisor'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'मजदूरी / OT' : 'Wage / OT'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'छुट्टी' : 'Leave'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'कार्रवाई' : 'Edit'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredWorkers.map((w) => (
                  <tr key={w.ownerId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{w.fullName}</p>
                      <p className="text-xs font-mono text-slate-500">
                        {w.employeeCode} · {w.designation}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-xs font-mono text-slate-900">{w.siteId}</p>
                      <p className="text-xs text-slate-500">
                        {w.teamId} · {w.roomNumber}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{w.supervisorName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-800">
                      {formatINR(w.dailyWage)}/d · {formatINR(w.otRatePerHour)}/hr
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {w.leaveBalance}d
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openKycView(w)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>KYC</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(w)}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{lang === 'hi' ? 'बदलें' : 'Edit'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pre-registered Site Roster */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5">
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
                  className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {entry.fullName} · <span className="font-mono text-xs">{entry.email}</span>
                      </p>
                      {entry.claimedByUid ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {lang === 'hi' ? 'सक्रिय' : 'Active'}
                        </span>
                      ) : meta.status === 'pending' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          {lang === 'hi' ? 'स्वीकृति प्रतीक्षित' : 'Pending Approval'}
                        </span>
                      ) : meta.status === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                          {lang === 'hi' ? 'अस्वीकृत' : 'Rejected'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {lang === 'hi' ? 'स्वीकृत' : 'Approved'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">
                      {entry.siteId} · {entry.employeeCode} · {entry.designation} ·{' '}
                      {formatINR(entry.dailyWage)}/day · {meta.cleanDepartment}
                    </p>
                    {meta.status === 'rejected' && meta.reason ? (
                      <p className="text-xs text-red-700 mt-0.5 font-medium">
                        {lang === 'hi' ? 'कारण:' : 'Reason:'} {meta.reason}
                      </p>
                    ) : null}
                  </div>
                  {!entry.claimedByUid ? (
                    <div className="flex items-center gap-2 shrink-0">
                      {meta.status !== 'approved' ? (
                        <button
                          type="button"
                          disabled={approvalBusyEmail === entry.email}
                          onClick={() => void handleApproveRoster(entry)}
                          className="min-h-[38px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{lang === 'hi' ? 'स्वीकृत' : 'Approve'}</span>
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

      {/* Admin Full Worker Profile / KYC / PF / ESIC Viewer */}
      <BottomSheet
        open={Boolean(kycWorker)}
        title={
          kycWorker
            ? `${kycWorker.fullName} · ${lang === 'hi' ? 'पूर्ण कर्मचारी KYC' : 'Full Employee KYC'}`
            : ''
        }
        onClose={() => setKycWorker(null)}
      >
        {kycWorker ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5 bg-slate-50 rounded-xl p-3 border border-slate-200">
              <div><span className="text-slate-500 block">Labour ID</span><strong className="tabular-nums">{kycWorker.employeeCode}</strong></div>
              <div><span className="text-slate-500 block">Site</span><strong>{kycWorker.siteName}</strong></div>
              <div><span className="text-slate-500 block">Mobile</span><strong className="tabular-nums">{kycWorker.mobile}</strong></div>
              <div><span className="text-slate-500 block">Father</span><strong>{kycWorker.fatherName}</strong></div>
              <div><span className="text-slate-500 block">Wage / OT</span><strong className="tabular-nums">{formatINR(kycWorker.dailyWage)}/d · {formatINR(kycWorker.otRatePerHour)}/h</strong></div>
              <div><span className="text-slate-500 block">Blood / Room</span><strong>{kycWorker.bloodGroup} · {kycWorker.roomNumber}</strong></div>
              <div><span className="text-slate-500 block">Emergency</span><strong className="tabular-nums">{kycWorker.emergencyContactName} ({kycWorker.emergencyContactPhone})</strong></div>
              <div><span className="text-slate-500 block">Bank</span><strong>{kycWorker.bankName} · {kycWorker.bankAccountMasked}</strong></div>
            </div>
            {kycExt ? (
              <div className="grid grid-cols-2 gap-2.5 bg-amber-50/60 rounded-xl p-3 border border-amber-200">
                <div><span className="text-slate-500 block">UAN (EPFO)</span><strong className="tabular-nums">{String(kycExt.uanNumber || '—')}</strong></div>
                <div><span className="text-slate-500 block">PF Member ID</span><strong className="tabular-nums">{String(kycExt.pfMemberId || '—')}</strong></div>
                <div><span className="text-slate-500 block">ESIC IP No.</span><strong className="tabular-nums">{String(kycExt.esicNumber || '—')}</strong></div>
                <div><span className="text-slate-500 block">IFSC Code</span><strong className="tabular-nums">{String(kycExt.bankIfsc || '—')}</strong></div>
                <div><span className="text-slate-500 block">Aadhaar</span><strong className="tabular-nums">{String(kycExt.aadhaarNumber || '—')}</strong></div>
                <div><span className="text-slate-500 block">PAN</span><strong className="tabular-nums">{String(kycExt.panNumber || '—')}</strong></div>
                <div className="col-span-2"><span className="text-slate-500 block">Permanent Address</span><strong>{String(kycExt.permanentAddress || '—')}</strong></div>
                <div className="col-span-2"><span className="text-slate-500 block">Family / Nominees</span><strong>{Array.isArray(kycExt.familyMembers) ? `${kycExt.familyMembers.length} member(s)` : '—'}</strong></div>
              </div>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}
