import { useMemo, useState } from 'react';
import { Download, ShieldAlert, ShieldCheck, UserPlus } from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import type {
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
  onSaveSupervisor,
}: {
  lang: Lang;
  adminEmail: string;
  supervisors: SupervisorAssignment[];
  workers: WorkerProfile[];
  requests: WorkerRequest[];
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
  const [siteId, setSiteId] = useState('site_sector18_plant');
  const [siteName, setSiteName] = useState('SVR Sector 18 Industrial Plant');
  const [busy, setBusy] = useState(false);

  const siteStats = useMemo(() => {
    const crewCount = new Map<string, number>();
    const pendingCount = new Map<string, number>();
    workers.forEach((w) => crewCount.set(w.siteId, (crewCount.get(w.siteId) || 0) + 1));
    requests.forEach((r) => {
      if (['pending', 'escalated'].includes(r.status)) {
        const sId = r.siteId || workers.find((w) => w.ownerId === r.ownerId)?.siteId || '';
        if (sId) pendingCount.set(sId, (pendingCount.get(sId) || 0) + 1);
      }
    });
    return { crewCount, pendingCount };
  }, [workers, requests]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSaveSupervisor({
        email,
        fullName,
        phone,
        assignedSiteId: siteId,
        assignedSiteName: siteName,
        status: 'active',
        assignedBy: adminEmail,
      });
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
        title={lang === 'hi' ? 'सुपरवाइजर असाइनमेंट व एक्सेस कंट्रोल' : 'Supervisor Assignments & Access Control'}
        subtitle={
          lang === 'hi'
            ? 'केवल एडमिन सुपरवाइजर का ईमेल व Site ID असाइन या बंद कर सकता है — SVR Supervisor APK में तुरंत लागू होता है'
            : 'Assign or revoke supervisor emails and Site IDs synced live to SVR Supervisor APK'
        }
      />

      <form onSubmit={handleAssign} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-amber-600" />
          <span>{lang === 'hi' ? 'सुपरवाइजर जोड़ें / साइट बदलें' : 'Assign Supervisor Email to Site'}</span>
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
              {lang === 'hi' ? 'Site ID *' : 'Assigned Site ID *'}
            </label>
            <input
              type="text"
              required
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'hi' ? 'साइट का नाम *' : 'Site Name *'}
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
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'नियुक्त सुपरवाइजर' : 'Assigned Supervisors'} ({supervisors.length})
          </h3>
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
                  <th className="py-3 px-4">{lang === 'hi' ? 'नाम व ईमेल' : 'Supervisor'}</th>
                  <th className="py-3 px-4">{lang === 'hi' ? 'साइट' : 'Assigned Site'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'लेबर / लंबित' : 'Crew / Pending'}</th>
                  <th className="py-3 px-4">{lang === 'hi' ? 'स्थिति' : 'Status'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'नियंत्रण' : 'Access'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {supervisors.map((sup) => {
                  const crew = siteStats.crewCount.get(sup.assignedSiteId) || 0;
                  const pend = siteStats.pendingCount.get(sup.assignedSiteId) || 0;
                  return (
                    <tr key={sup.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{sup.fullName}</p>
                        <p className="text-xs font-mono text-slate-500">
                          {sup.email} {sup.phone ? `· ${sup.phone}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs font-mono text-slate-900">{sup.assignedSiteId}</p>
                        <p className="text-xs text-slate-500">{sup.assignedSiteName}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-800">
                        {crew} · {pend} pending
                      </td>
                      <td className="py-3 px-4">
                        <StatusText
                          status={sup.status === 'active' ? 'approved' : 'rejected'}
                          lang={lang}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onSaveSupervisor({
                              email: sup.email,
                              fullName: sup.fullName,
                              phone: sup.phone,
                              assignedSiteId: sup.assignedSiteId,
                              assignedSiteName: sup.assignedSiteName,
                              status: sup.status === 'active' ? 'revoked' : 'active',
                              assignedBy: adminEmail,
                            })
                          }
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          {sup.status === 'active'
                            ? lang === 'hi'
                              ? 'एक्सेस रोकें'
                              : 'Revoke'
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

  const filtered = useMemo(() => {
    if (filter === 'open') return confidentialComplaints.filter((c) => c.status !== 'resolved');
    if (filter === 'resolved') return confidentialComplaints.filter((c) => c.status === 'resolved');
    return confidentialComplaints;
  }, [confidentialComplaints, filter]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'अधिकृत अधिकारी गोपनीय वॉल्ट (HR / Admin)' : 'Authorized Officer Confidential Vault (HR / Admin)'}
        subtitle={
          lang === 'hi'
            ? 'ये शिकायतें सभी सुपरवाइजरों से 100% गुप्त रखी जाती हैं — केवल अधिकृत HR / Admin देख व हल कर सकते हैं'
            : 'Strictly isolated from all Supervisors — visible and actionable only by Authorized HR / Admin'
        }
        action={
          <button
            type="button"
            onClick={() =>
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
              )
            }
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
          {filtered.map((c) => (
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
                  <p className="text-sm text-slate-800 mt-1.5 leading-relaxed">{c.description}</p>
                  {c.evidenceName ? (
                    <p className="text-xs text-slate-500 font-mono mt-1">
                      Evidence: {c.evidenceType} ({c.evidenceName})
                    </p>
                  ) : null}
                </div>
                <StatusText status={c.status} lang={lang} />
              </div>

              <input
                type="text"
                value={notes[c.id] ?? c.officerNote}
                onChange={(e) => setNotes((p) => ({ ...p, [c.id]: e.target.value }))}
                placeholder={lang === 'hi' ? 'अधिकारी जांच नोट लिखें...' : 'Enter officer review / action note...'}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfidential(
                      c.id,
                      'under_independent_review',
                      notes[c.id] || 'Independent officer review initiated.'
                    )
                  }
                  className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  {lang === 'hi' ? 'स्वतंत्र जांच शुरू करें' : 'Mark Under Review'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfidential(
                      c.id,
                      'resolved',
                      notes[c.id] || 'Resolved by Authorized Company Officer.'
                    )
                  }
                  className="min-h-[38px] px-4 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold hover:bg-[#1B2D47] cursor-pointer"
                >
                  {lang === 'hi' ? 'हल चिह्नित करें' : 'Mark Resolved'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
