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
