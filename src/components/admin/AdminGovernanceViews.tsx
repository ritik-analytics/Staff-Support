import { useMemo, useState } from 'react';
import { Download, Eye, History, Lock, ShieldAlert, ShieldCheck, UserPlus } from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import { loadEnterpriseV3State, logSupervisorHistory } from '../../lib/enterpriseV3Store';
import { loadEvidencePreview } from '../../lib/evidenceStore';
import { appendAuditLog, evaluateRequestSla, loadSlaConfig } from '../../lib/slaEngine';
import type {
  AttendanceRecord,
  ConfidentialComplaint,
  Lang,
  SupervisorAssignment,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { SectionHeader, StatusText } from '../ui/Primitives';

export function AdminSupervisorsView({
  lang,
  adminEmail,
  supervisors,
  workers,
  requests,
  attendance = [],
  availableSites = [],
  onSaveSupervisor,
}: {
  lang: Lang;
  adminEmail: string;
  supervisors: SupervisorAssignment[];
  workers: WorkerProfile[];
  requests: WorkerRequest[];
  attendance?: AttendanceRecord[];
  availableSites?: Array<{ id: string; name: string }>;
  onSaveSupervisor: (input: {
    email: string;
    fullName: string;
    phone: string;
    assignedSiteId: string;
    assignedSiteName: string;
    status: 'active' | 'revoked';
    assignedBy: string;
  }) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [siteId, setSiteId] = useState(availableSites[0]?.id || 'site_sector18_plant');
  const [siteName, setSiteName] = useState(availableSites[0]?.name || 'SVR Sector 18 Industrial Plant');
  const [busy, setBusy] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);
  const today = new Date().toISOString().slice(0, 10);
  const slaConfig = loadSlaConfig();

  const supHistory = useMemo(() => {
    void historyTick;
    return loadEnterpriseV3State().supervisorHistory;
  }, [historyTick]);

  const siteStats = useMemo(() => {
    const crewCount = new Map<string, number>();
    const presentCount = new Map<string, number>();
    const pendingCount = new Map<string, number>();
    const overdueCount = new Map<string, number>();
    const forwardedCount = new Map<string, number>();

    workers.forEach((w) => crewCount.set(w.siteId, (crewCount.get(w.siteId) || 0) + 1));
    attendance.forEach((a) => {
      if (a.date === today && (a.status === 'present' || a.status === 'half_day')) {
        const sId = a.siteId || workers.find((w) => w.ownerId === a.ownerId)?.siteId || '';
        if (sId) presentCount.set(sId, (presentCount.get(sId) || 0) + 1);
      }
    });
    requests.forEach((r) => {
      const sId = r.siteId || workers.find((w) => w.ownerId === r.ownerId)?.siteId || '';
      if (!sId) return;
      if (/\[FWD:(HR|ADMIN)\]/i.test(r.adminNote || '') || ['approved', 'resolved', 'confirmed'].includes(r.status)) {
        forwardedCount.set(sId, (forwardedCount.get(sId) || 0) + 1);
      }
      if (['pending', 'escalated'].includes(r.status)) {
        pendingCount.set(sId, (pendingCount.get(sId) || 0) + 1);
        if (r.status === 'escalated' || evaluateRequestSla(r, slaConfig).isOverdue) {
          overdueCount.set(sId, (overdueCount.get(sId) || 0) + 1);
        }
      }
    });
    return { crewCount, presentCount, pendingCount, overdueCount, forwardedCount };
  }, [workers, attendance, requests, today, slaConfig]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const existing = supervisors.find((s) => s.email.toLowerCase() === email.trim().toLowerCase());
      await onSaveSupervisor({
        email,
        fullName,
        phone,
        assignedSiteId: siteId,
        assignedSiteName: siteName,
        status: 'active',
        assignedBy: adminEmail,
      });
      logSupervisorHistory({
        supervisorEmail: email.trim().toLowerCase(),
        supervisorName: fullName.trim(),
        action: existing ? 'reassigned' : 'assigned',
        fromSite: existing?.assignedSiteName,
        toSite: siteName,
        note: `Assigned to ${siteId}`,
        actor: adminEmail,
      });
      setHistoryTick((n) => n + 1);
      setEmail('');
      setFullName('');
      setPhone('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={lang === 'hi' ? 'सुपरवाइजर प्रबंधन व प्रदर्शन रिपोर्ट' : 'Supervisor Management & Performance'}
        subtitle={
          lang === 'hi'
            ? 'हर सुपरवाइजर का अलग लॉगिन, असाइन की गई साइट, हाजिरी मॉनिटरिंग, फॉरवर्डिंग इतिहास और सख्त डेटा आइसोलेशन'
            : 'Dedicated supervisor logins, site assignments, live attendance monitoring, SLA performance & strict data isolation'
        }
      />

      <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 flex items-center gap-2.5 text-xs text-sky-900">
        <Lock className="w-4 h-4 text-sky-700 shrink-0" />
        <span>
          <strong>{lang === 'hi' ? 'सख्त डेटा आइसोलेशन:' : 'Strict Data Isolation Enforced:'}</strong>{' '}
          {lang === 'hi'
            ? 'एक सुपरवाइजर दूसरे सुपरवाइजर की साइट या वर्कर का निजी डेटा नहीं देख सकता (Firestore RBAC नियम लागू)।'
            : 'Each supervisor can ONLY view and act on their own assigned site and workers — cross-site reads are blocked by server Firestore rules.'}
        </span>
      </div>

      <form onSubmit={handleAssign} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-amber-600" />
          <span>{lang === 'hi' ? 'सुपरवाइजर जोड़ें / साइट बदलें' : 'Register / Assign Supervisor to Site'}</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'hi' ? 'सुपरवाइजर ईमेल *' : 'Supervisor Email *'}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="supervisor@svrengineering.com"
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
              placeholder="Vikram Singh"
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'hi' ? 'मोबाइल' : 'Phone'}
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98111..."
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'hi' ? 'साइट चुनें *' : 'Select Assigned Site *'}
            </label>
            <select
              value={siteId}
              onChange={(e) => {
                const id = e.target.value;
                setSiteId(id);
                const found = availableSites.find((s) => s.id === id);
                if (found) setSiteName(found.name);
              }}
              className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold"
            >
              {availableSites.length > 0 ? (
                availableSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))
              ) : (
                <option value="site_sector18_plant">SVR Sector 18 Industrial Plant</option>
              )}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'hi' ? 'साइट का नाम *' : 'Site Display Name *'}
            </label>
            <input
              type="text"
              required
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="min-h-[42px] px-6 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-sm font-semibold cursor-pointer"
        >
          {busy ? '...' : lang === 'hi' ? 'सुपरवाइजर सक्रिय करें' : 'Save & Activate Supervisor'}
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">
              {lang === 'hi' ? 'नियुक्त सुपरवाइजर व प्रदर्शन' : 'Assigned Supervisors & Performance'} ({supervisors.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `svr-supervisor-performance-${today}.csv`,
                ['Sup ID', 'Name', 'Email', 'Phone', 'Site', 'Crew', 'Present Today', 'Forwarded/Handled', 'Pending', 'Overdue', 'Status'],
                supervisors.map((sup, idx) => [
                  `SUP-${String(idx + 1).padStart(3, '0')}`,
                  sup.fullName,
                  sup.email,
                  sup.phone || '',
                  sup.assignedSiteName,
                  siteStats.crewCount.get(sup.assignedSiteId) || 0,
                  siteStats.presentCount.get(sup.assignedSiteId) || 0,
                  siteStats.forwardedCount.get(sup.assignedSiteId) || 0,
                  siteStats.pendingCount.get(sup.assignedSiteId) || 0,
                  siteStats.overdueCount.get(sup.assignedSiteId) || 0,
                  sup.status,
                ])
              )
            }
            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV Report
          </button>
        </div>
        {supervisors.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            {lang === 'hi' ? 'अभी कोई सुपरवाइजर असाइन नहीं है।' : 'No supervisors assigned yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">ID / {lang === 'hi' ? 'नाम' : 'Supervisor'}</th>
                  <th className="py-3 px-4">{lang === 'hi' ? 'साइट' : 'Assigned Site'}</th>
                  <th className="py-3 px-3 text-right">{lang === 'hi' ? 'हाजिरी' : 'Present / Crew'}</th>
                  <th className="py-3 px-3 text-right">{lang === 'hi' ? 'फॉरवर्ड / लंबित / SLA' : 'Fwd / Pend / Overdue'}</th>
                  <th className="py-3 px-3 text-right">{lang === 'hi' ? 'स्कोर' : 'Score'}</th>
                  <th className="py-3 px-3">{lang === 'hi' ? 'स्थिति' : 'Status'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'नियंत्रण' : 'Access'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {supervisors.map((sup, idx) => {
                  const supCode = `SUP-${String(idx + 1).padStart(3, '0')}`;
                  const crew = siteStats.crewCount.get(sup.assignedSiteId) || 0;
                  const present = siteStats.presentCount.get(sup.assignedSiteId) || 0;
                  const fwd = siteStats.forwardedCount.get(sup.assignedSiteId) || 0;
                  const pend = siteStats.pendingCount.get(sup.assignedSiteId) || 0;
                  const overdue = siteStats.overdueCount.get(sup.assignedSiteId) || 0;
                  const totalReqs = fwd + pend;
                  const score = totalReqs > 0 ? Math.max(0, Math.round(((totalReqs - overdue) / totalReqs) * 100)) : 100;
                  return (
                    <tr key={sup.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mr-1.5">
                            {supCode}
                          </span>
                          {sup.fullName}
                        </p>
                        <p className="text-xs font-mono text-slate-500">
                          {sup.email} {sup.phone ? `· ${sup.phone}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs font-semibold text-slate-900">{sup.assignedSiteName}</p>
                        <p className="text-[11px] font-mono text-slate-500">{sup.assignedSiteId}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-800">
                        <span className="text-emerald-700 font-bold">{present}</span> / {crew}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                        <span className="text-emerald-700">{fwd}</span> /{' '}
                        <span className="text-amber-700">{pend}</span> /{' '}
                        <span className={overdue > 0 ? 'text-red-700 font-bold' : 'text-slate-400'}>{overdue}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs font-bold">
                        <span className={score >= 85 ? 'text-emerald-700' : score >= 60 ? 'text-amber-700' : 'text-red-700'}>
                          {score}%
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <StatusText
                          status={sup.status === 'active' ? 'approved' : 'rejected'}
                          lang={lang}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = sup.status === 'active' ? 'revoked' : 'active';
                            await onSaveSupervisor({
                              email: sup.email,
                              fullName: sup.fullName,
                              phone: sup.phone,
                              assignedSiteId: sup.assignedSiteId,
                              assignedSiteName: sup.assignedSiteName,
                              status: nextStatus,
                              assignedBy: adminEmail,
                            });
                            logSupervisorHistory({
                              supervisorEmail: sup.email,
                              supervisorName: sup.fullName,
                              action: nextStatus === 'active' ? 'activated' : 'deactivated',
                              toSite: sup.assignedSiteName,
                              note: `Account ${nextStatus}`,
                              actor: adminEmail,
                            });
                            setHistoryTick((n) => n + 1);
                          }}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          {sup.status === 'active'
                            ? lang === 'hi'
                              ? 'एक्सेस रोकें'
                              : 'Deactivate'
                            : lang === 'hi'
                              ? 'सक्रिय करें'
                              : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {supHistory.length > 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <span>{lang === 'hi' ? 'सुपरवाइजर बदलाव व फॉरवर्डिंग इतिहास' : 'Supervisor Assignment History'}</span>
          </h3>
          <ul className="divide-y divide-slate-100 text-xs max-h-48 overflow-y-auto">
            {supHistory.slice(0, 15).map((h) => (
              <li key={h.id} className="py-2 flex flex-wrap justify-between gap-2">
                <span>
                  <strong className="uppercase font-mono text-amber-800 mr-1.5">[{h.action}]</strong>
                  {h.supervisorName} ({h.supervisorEmail}) → {h.toSite || '—'} · by {h.actor}
                </span>
                <span className="font-mono text-slate-400">{new Date(h.timestamp).toLocaleString('en-IN')}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <AdminHrAndGeofenceSection lang={lang} />
    </div>
  );
}

interface HrAccountRecord {
  email: string;
  fullName: string;
  status: 'active' | 'revoked';
}

function AdminHrAndGeofenceSection({ lang }: { lang: Lang }) {
  const [hrList, setHrList] = useState<HrAccountRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem('svr_hr_users_v1');
      return raw ? (JSON.parse(raw) as HrAccountRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [hrEmail, setHrEmail] = useState('');
  const [hrName, setHrName] = useState('');

  const [geoSiteId, setGeoSiteId] = useState('site_sector18_plant');
  const [geoSiteName, setGeoSiteName] = useState('SVR Sector 18 Industrial Plant');
  const [geoLat, setGeoLat] = useState('28.4946');
  const [geoLng, setGeoLng] = useState('77.0895');
  const [geoRadius, setGeoRadius] = useState('500');
  const [geoMsg, setGeoMsg] = useState('');

  const saveHrUsers = (next: HrAccountRecord[]) => {
    setHrList(next);
    try {
      window.localStorage.setItem('svr_hr_users_v1', JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const handleAddHr = async (e: React.FormEvent) => {
    e.preventDefault();
    const norm = hrEmail.trim().toLowerCase();
    if (!norm) return;
    const entry: HrAccountRecord = {
      email: norm,
      fullName: hrName.trim() || 'HR Officer',
      status: 'active',
    };
    const next = [...hrList.filter((h) => h.email !== norm), entry];
    saveHrUsers(next);
    setHrEmail('');
    setHrName('');
    try {
      const { doc, serverTimestamp, setDoc } = await import('firebase/firestore');
      const { db } = await import('../../lib/firebase');
      await setDoc(doc(db, 'hrUsers', norm), { ...entry, updatedAt: serverTimestamp() }, { merge: true });
    } catch {
      // Gracefully stays saved locally until upgraded firestore.rules deploy
    }
  };

  const handleToggleHr = async (entry: HrAccountRecord) => {
    const updated: HrAccountRecord = {
      ...entry,
      status: entry.status === 'active' ? 'revoked' : 'active',
    };
    saveHrUsers(hrList.map((h) => (h.email === entry.email ? updated : h)));
    try {
      const { doc, serverTimestamp, setDoc } = await import('firebase/firestore');
      const { db } = await import('../../lib/firebase');
      await setDoc(doc(db, 'hrUsers', entry.email), { ...updated, updatedAt: serverTimestamp() }, { merge: true });
    } catch {
      // Fallback saved locally
    }
  };

  const handleSaveGeofence = async (e: React.FormEvent) => {
    e.preventDefault();
    const fence = {
      siteId: geoSiteId.trim() || 'site_sector18_plant',
      siteName: geoSiteName.trim() || geoSiteId.trim(),
      latitude: Number(geoLat) || 28.4946,
      longitude: Number(geoLng) || 77.0895,
      radiusMeters: Math.max(50, Number(geoRadius) || 500),
    };
    const { saveSiteGeofence } = await import('../../lib/geofence');
    saveSiteGeofence(fence);
    try {
      const { doc, serverTimestamp, setDoc } = await import('firebase/firestore');
      const { db } = await import('../../lib/firebase');
      await setDoc(doc(db, 'siteGeofences', fence.siteId), { ...fence, updatedAt: serverTimestamp() }, { merge: true });
    } catch {
      // Local fallback active immediately
    }
    setGeoMsg(lang === 'hi' ? 'साइट GPS जिओफेंस सेव हो गया!' : 'Site GPS geofence saved!');
    window.setTimeout(() => setGeoMsg(''), 2500);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Dedicated HR Officer Access */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900">
          {lang === 'hi' ? 'HR अधिकारी एक्सेस कंट्रोल (HR Accounts)' : 'Dedicated HR Officer Accounts'}
        </h3>
        <form onSubmit={handleAddHr} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="email"
            required
            value={hrEmail}
            onChange={(e) => setHrEmail(e.target.value)}
            placeholder="hr@svrengineering.com"
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <input
            type="text"
            required
            value={hrName}
            onChange={(e) => setHrName(e.target.value)}
            placeholder={lang === 'hi' ? 'HR नाम' : 'HR Officer Name'}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <button
            type="submit"
            className="sm:col-span-2 min-h-[40px] rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold hover:bg-[#1B2D47] cursor-pointer"
          >
            {lang === 'hi' ? 'HR अधिकारी जोड़ें / सक्रिय करें' : 'Add / Activate HR Officer'}
          </button>
        </form>
        {hrList.length === 0 ? (
          <p className="text-xs text-slate-500">
            {lang === 'hi' ? 'अभी कोई अतिरिक्त HR खाता नहीं जुड़ा है।' : 'No dedicated HR accounts added yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {hrList.map((h) => (
              <li key={h.email} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{h.fullName}</p>
                  <p className="text-slate-500">{h.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleHr(h)}
                  className={`min-h-[30px] px-2.5 rounded-lg font-semibold cursor-pointer border ${
                    h.status === 'active'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-red-50 text-red-700 border-red-200'
                  }`}
                >
                  {h.status === 'active' ? (lang === 'hi' ? 'सक्रिय' : 'Active') : lang === 'hi' ? 'बंद' : 'Revoked'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Site GPS Geofence Control */}
      <form onSubmit={handleSaveGeofence} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5">
        <h3 className="text-base font-bold text-slate-900">
          {lang === 'hi' ? 'साइट GPS जिओफेंस नियंत्रण' : 'Site GPS Geofence Settings'}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            required
            value={geoSiteId}
            onChange={(e) => setGeoSiteId(e.target.value)}
            placeholder="site_sector18_plant"
            className="h-10 rounded-xl border border-slate-200 px-3 text-xs tabular-nums"
          />
          <input
            type="text"
            required
            value={geoSiteName}
            onChange={(e) => setGeoSiteName(e.target.value)}
            placeholder="Site Name"
            className="h-10 rounded-xl border border-slate-200 px-3 text-xs"
          />
          <input
            type="text"
            required
            value={geoLat}
            onChange={(e) => setGeoLat(e.target.value)}
            placeholder="Latitude"
            className="h-10 rounded-xl border border-slate-200 px-3 text-xs tabular-nums"
          />
          <input
            type="text"
            required
            value={geoLng}
            onChange={(e) => setGeoLng(e.target.value)}
            placeholder="Longitude"
            className="h-10 rounded-xl border border-slate-200 px-3 text-xs tabular-nums"
          />
          <input
            type="number"
            min={50}
            max={5000}
            value={geoRadius}
            onChange={(e) => setGeoRadius(e.target.value)}
            placeholder="Radius (m)"
            className="sm:col-span-2 h-10 rounded-xl border border-slate-200 px-3 text-xs tabular-nums"
          />
        </div>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="min-h-[40px] px-4 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold hover:bg-[#1B2D47] cursor-pointer"
          >
            {lang === 'hi' ? 'जिओफेंस सेव करें' : 'Save Geofence'}
          </button>
          {geoMsg ? <span className="text-xs font-semibold text-emerald-700">{geoMsg}</span> : null}
        </div>
      </form>
    </div>
  );
}

export function AdminConfidentialVaultView({
  lang,
  confidentialComplaints,
  onUpdateConfidential,
}: {
  lang: Lang;
  confidentialComplaints: ConfidentialComplaint[];
  onUpdateConfidential: (
    id: string,
    status: ConfidentialComplaint['status'],
    officerNote: string
  ) => Promise<void>;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    if (filter === 'open') return confidentialComplaints.filter((c) => c.status !== 'resolved');
    if (filter === 'resolved') return confidentialComplaints.filter((c) => c.status === 'resolved');
    return confidentialComplaints;
  }, [confidentialComplaints, filter]);

  const toggleRevealEvidence = (c: ConfidentialComplaint) => {
    const next = !revealedIds[c.id];
    setRevealedIds((p) => ({ ...p, [c.id]: next }));
    if (next) {
      appendAuditLog({
        actor: 'Authorized Officer',
        role: 'admin',
        action: 'CONFIDENTIAL_VAULT_ACCESS',
        entityType: 'complaint',
        entityId: c.trackingCode,
        details: `Opened confidential case details & evidence (${c.category})`,
      });
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'अधिकृत अधिकारी गोपनीय वॉल्ट (HR / Admin)' : 'Authorized Officer Confidential Vault (HR / Admin)'}
        subtitle={
          lang === 'hi'
            ? 'ये शिकायतें सभी सुपरवाइजरों से 100% गुप्त रखी जाती हैं — हर एक्सेस का ऑडिट लॉग दर्ज होता है'
            : 'Strictly isolated from all Supervisors — every access and update is audit logged'
        }
        action={
          <button
            type="button"
            onClick={() => {
              appendAuditLog({
                actor: 'Authorized Officer',
                role: 'admin',
                action: 'CONFIDENTIAL_REGISTER_EXPORT',
                entityType: 'complaint',
                entityId: 'register',
                details: `Exported ${confidentialComplaints.length} confidential case metadata rows`,
              });
              downloadCsv(
                `svr-confidential-register-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Tracking Code', 'Category', 'Status', 'Retaliation Protection', 'Evidence Type', 'Evidence Name', 'Officer Note', 'Description'],
                confidentialComplaints.map((c) => [
                  c.trackingCode,
                  c.category,
                  c.status,
                  c.retaliationProtectionRequested ? 'YES' : 'NO',
                  c.evidenceType,
                  c.evidenceName,
                  c.officerNote,
                  c.description,
                ])
              );
            }}
            className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'रजिस्टर CSV' : 'Export Register CSV'}</span>
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            {
              k: 'open',
              en: 'Open / Under Review',
              hi: 'खुली / जांच में',
              cnt: confidentialComplaints.filter((c) => c.status !== 'resolved').length,
            },
            {
              k: 'resolved',
              en: 'Resolved',
              hi: 'हल हुई',
              cnt: confidentialComplaints.filter((c) => c.status === 'resolved').length,
            },
            { k: 'all', en: 'All', hi: 'सभी', cnt: confidentialComplaints.length },
          ] as const
        ).map((tb) => (
          <button
            key={tb.k}
            type="button"
            onClick={() => setFilter(tb.k)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border cursor-pointer ${
              filter === tb.k
                ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {lang === 'hi' ? tb.hi : tb.en} ({tb.cnt})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-500">
          {lang === 'hi' ? 'इस श्रेणी में कोई गोपनीय शिकायत नहीं है।' : 'No confidential complaints in this filter.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const revealed = Boolean(revealedIds[c.id]);
            const preview = revealed && c.evidenceName ? loadEvidencePreview(c.evidenceName) : '';
            return (
              <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-red-700 font-semibold flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>
                        {c.trackingCode} · {c.category.replaceAll('_', ' ')}
                        {c.retaliationProtectionRequested ? ' · RETALIATION PROTECTION' : ''}
                      </span>
                    </p>
                    {revealed ? (
                      <>
                        <p className="text-sm text-slate-800 mt-1.5 leading-relaxed">{c.description}</p>
                        {c.evidenceName ? (
                          <p className="text-xs text-slate-500 font-mono mt-1">
                            Evidence: {c.evidenceType} ({c.evidenceName})
                          </p>
                        ) : null}
                        {preview ? (
                          <img
                            src={preview}
                            alt={c.evidenceName}
                            className="mt-2 w-28 h-28 object-cover rounded-xl border border-slate-200"
                          />
                        ) : null}
                      </>
                    ) : (
                      <p className="text-xs text-slate-500 mt-1.5 italic">
                        {lang === 'hi'
                          ? 'विवरण सुरक्षित रूप से छिपा है — देखने पर ऑडिट लॉग दर्ज होगा।'
                          : 'Case details masked for privacy — viewing logs an entry in the Audit Trail.'}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusText status={c.status} lang={lang} />
                    <button
                      type="button"
                      onClick={() => toggleRevealEvidence(c)}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{revealed ? (lang === 'hi' ? 'छिपाएं' : 'Mask') : lang === 'hi' ? 'विवरण देखें (Logged)' : 'Reveal (Audit Logged)'}</span>
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={notes[c.id] ?? c.officerNote}
                  onChange={(e) => setNotes((p) => ({ ...p, [c.id]: e.target.value }))}
                  placeholder={lang === 'hi' ? 'अधिकारी जांच नोट लिखें...' : 'Enter officer review / resolution note...'}
                  className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const note = notes[c.id] || 'Independent officer review initiated.';
                      appendAuditLog({
                        actor: 'Authorized Officer',
                        role: 'admin',
                        action: 'CONFIDENTIAL_UNDER_REVIEW',
                        entityType: 'complaint',
                        entityId: c.trackingCode,
                        details: note,
                      });
                      void onUpdateConfidential(c.id, 'under_independent_review', note);
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    {lang === 'hi' ? 'स्वतंत्र जांच शुरू करें' : 'Mark Under Review'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        !window.confirm(
                          lang === 'hi'
                            ? 'क्या आप इस गोपनीय केस को हल (Closed) चिह्नित करना चाहते हैं?'
                            : `Confirm closing confidential case ${c.trackingCode}?`
                        )
                      ) {
                        return;
                      }
                      const note = notes[c.id] || 'Resolved & closed by Authorized Company Officer.';
                      appendAuditLog({
                        actor: 'Authorized Officer',
                        role: 'admin',
                        action: 'CONFIDENTIAL_CASE_CLOSED',
                        entityType: 'complaint',
                        entityId: c.trackingCode,
                        details: note,
                      });
                      void onUpdateConfidential(c.id, 'resolved', note);
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold hover:bg-[#1B2D47] cursor-pointer"
                  >
                    {lang === 'hi' ? 'केस बंद करें (Confirm)' : 'Confirm Close Case'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
