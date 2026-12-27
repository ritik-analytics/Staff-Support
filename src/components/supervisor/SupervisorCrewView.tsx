import { useState } from 'react';
import { Edit3, Plus, Trash2, Users } from 'lucide-react';
import type { Lang, SiteRosterEntry, WorkerProfile } from '../../types';
import { formatINR, SectionHeader } from '../ui/Primitives';

export function SupervisorCrewView({
  lang,
  siteId,
  siteName,
  supervisorName,
  supervisorEmail,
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
      await onAddRosterWorker({
        email,
        employeeCode: employeeCode || `SVR-${Date.now().toString().slice(-4)}`,
        fullName,
        fatherName: fatherName || 'Mahesh Kumar',
        mobile,
        designation,
        department: 'Civil & Mechanical Fabrication',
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

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'साइट लेबर टीम व नया जोड़ें' : 'Site Crew & Onboarding'}
        subtitle={
          lang === 'hi'
            ? 'यहाँ ईमेल से जोड़ा गया वर्कर SVR Labour ऐप में लॉगिन करते ही स्वतः इसी साइट से जुड़ जाएगा'
            : 'Pre-registered workers auto-link to this site on their first SVR Labour login'
        }
        action={
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="min-h-[44px] px-4 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            <span>{lang === 'hi' ? 'नया वर्कर जोड़ें' : 'Add Worker'}</span>
          </button>
        }
      />

      {showAdd ? (
        <form
          onSubmit={handleAdd}
          className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900">
            {lang === 'hi' ? 'नया वर्कर रजिस्टर करें' : 'Pre-Register Site Worker'}
          </h3>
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
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold cursor-pointer"
            >
              {busy ? '...' : lang === 'hi' ? 'वर्कर सेव करें' : 'Save Worker'}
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
            {roster.map((entry) => (
              <li
                key={entry.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {entry.fullName} · <span className="font-mono text-xs">{entry.email}</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    {entry.employeeCode} · {entry.designation} · {formatINR(entry.dailyWage)}/day ·{' '}
                    {entry.claimedByUid
                      ? lang === 'hi'
                        ? 'ऐप से जुड़ चुका'
                        : 'Claimed'
                      : lang === 'hi'
                        ? 'लॉगिन प्रतीक्षित'
                        : 'Awaiting Sign-in'}
                  </p>
                </div>
                {!entry.claimedByUid ? (
                  <button
                    type="button"
                    onClick={() => onRemoveRosterWorker(entry.email)}
                    className="min-h-[38px] px-3 rounded-xl border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'हटाएं' : 'Remove'}</span>
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
