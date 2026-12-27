import { useState } from 'react';
import { ShieldAlert, ShieldCheck, UserPlus } from 'lucide-react';
import type { ConfidentialComplaint, Lang, SupervisorAssignment } from '../../types';
import { SectionHeader, StatusText } from '../ui/Primitives';

export function AdminConsoleView({
  lang,
  adminEmail,
  supervisors,
  confidentialComplaints,
  onSaveSupervisor,
  onUpdateConfidential,
}: {
  lang: Lang;
  adminEmail: string;
  supervisors: SupervisorAssignment[];
  confidentialComplaints: ConfidentialComplaint[];
  onSaveSupervisor: (input: {
    email: string;
    fullName: string;
    phone: string;
    assignedSiteId: string;
    assignedSiteName: string;
    status: 'active' | 'revoked';
    assignedBy: string;
  }) => Promise<void>;
  onUpdateConfidential: (
    id: string,
    status: ConfidentialComplaint['status'],
    officerNote: string
  ) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [siteId, setSiteId] = useState('site_sector18_plant');
  const [siteName, setSiteName] = useState('SVR Sector 18 Industrial Plant');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});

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
        title={lang === 'hi' ? 'एडमिन कंसोल · सुपरवाइजर असाइनमेंट' : 'Admin Console · Supervisors & Confidential Desk'}
        subtitle={
          lang === 'hi'
            ? 'सिर्फ एडमिन सुपरवाइजर का ईमेल व Site ID असाइन कर सकता है और गोपनीय शिकायतें देख सकता है'
            : 'Admin-only panel to assign supervisor emails to Site IDs and review confidential complaints'
        }
      />

      {/* Assign Supervisor Form */}
      <form
        onSubmit={handleAssign}
        className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4"
      >
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-amber-600" />
          <span>
            {lang === 'hi' ? 'नया सुपरवाइजर ईमेल जोड़ें / बदलें' : 'Assign Supervisor Email to Site'}
          </span>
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
              placeholder="Vikram Singh"
              className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'hi' ? 'मोबाइल नंबर' : 'Phone'}
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98111..."
              className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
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
              placeholder="site_sector18_plant"
              className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-mono"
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
              placeholder="SVR Sector 18 Industrial Plant"
              className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-sm font-semibold cursor-pointer"
        >
          {busy ? '...' : lang === 'hi' ? 'सुपरवाइजर सक्रिय करें' : 'Save & Activate Supervisor'}
        </button>
      </form>

      {/* Assigned Supervisors List */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>
            {lang === 'hi' ? 'नियुक्त सुपरवाइजर सूची' : 'Assigned Supervisors'} ({supervisors.length})
          </span>
        </h3>
        {supervisors.length === 0 ? (
          <p className="text-sm text-slate-500">
            {lang === 'hi' ? 'अभी कोई सुपरवाइजर असाइन नहीं है।' : 'No supervisors assigned yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {supervisors.map((sup) => (
              <li
                key={sup.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {sup.fullName} · <span className="font-mono text-xs">{sup.email}</span>
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 font-mono">
                    {sup.assignedSiteId} · {sup.assignedSiteName}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusText
                    status={sup.status === 'active' ? 'approved' : 'rejected'}
                    lang={lang}
                  />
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
                    className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    {sup.status === 'active'
                      ? lang === 'hi'
                        ? 'हटाएं / रोकें'
                        : 'Revoke'
                      : lang === 'hi'
                        ? 'सक्रिय करें'
                        : 'Activate'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Confidential Complaints (Admin / Officer ONLY) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-700" />
          <span>
            {lang === 'hi'
              ? 'गोपनीय शिकायतें (सुपरवाइजर से पूर्णतः गुप्त)'
              : 'Confidential Complaints (Hidden from All Supervisors)'}{' '}
            ({confidentialComplaints.length})
          </span>
        </h3>
        {confidentialComplaints.length === 0 ? (
          <p className="text-sm text-slate-500">
            {lang === 'hi' ? 'कोई गोपनीय शिकायत दर्ज नहीं है।' : 'No confidential complaints filed.'}
          </p>
        ) : (
          <div className="space-y-3">
            {confidentialComplaints.map((c) => (
              <div key={c.id} className="border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono text-red-700 font-semibold">
                      {c.trackingCode} · {c.category.replaceAll('_', ' ')}
                    </p>
                    <p className="text-sm text-slate-800 mt-1">{c.description}</p>
                  </div>
                  <StatusText status={c.status} lang={lang} />
                </div>
                <input
                  type="text"
                  value={notes[c.id] ?? c.officerNote}
                  onChange={(e) => setNotes((p) => ({ ...p, [c.id]: e.target.value }))}
                  placeholder={lang === 'hi' ? 'अधिकारी कार्रवाई नोट...' : 'Officer review note...'}
                  className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfidential(
                        c.id,
                        'under_independent_review',
                        notes[c.id] || 'Independent officer review started.'
                      )
                    }
                    className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'hi' ? 'जांच में लें' : 'Under Review'}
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
                    className="min-h-[38px] px-4 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'hi' ? 'हल चिह्नित करें' : 'Mark Resolved'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
