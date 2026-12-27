import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardCheck,
  Clock,
  HardHat,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  getMillis,
  type AdminModuleId,
  type AttendanceRecord,
  type ConfidentialComplaint,
  type Lang,
  type SiteRosterEntry,
  type SupervisorAssignment,
  type WorkerComplaint,
  type WorkerProfile,
  type WorkerRequest,
} from '../../types';
import { formatINR, SectionHeader, StatusText } from '../ui/Primitives';

interface SiteSummaryRow {
  siteId: string;
  siteName: string;
  supervisorNames: string[];
  crewCount: number;
  rosterPendingCount: number;
  presentToday: number;
  pendingRequests: number;
  openComplaints: number;
}

export function AdminOverviewView({
  lang,
  selectedSiteId,
  onSelectSite,
  onNavigate,
  workers,
  roster,
  attendance,
  requests,
  complaints,
  supervisors,
  confidentialComplaints,
}: {
  lang: Lang;
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  onNavigate: (module: AdminModuleId) => void;
  workers: WorkerProfile[];
  roster: SiteRosterEntry[];
  attendance: AttendanceRecord[];
  requests: WorkerRequest[];
  complaints: WorkerComplaint[];
  supervisors: SupervisorAssignment[];
  confidentialComplaints: ConfidentialComplaint[];
}) {
  const today = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    const todayAtt = attendance.filter((a) => a.date === today);
    const presentToday = todayAtt.filter((a) => a.status === 'present').length;
    const halfToday = todayAtt.filter((a) => a.status === 'half_day').length;
    const pendingRequests = requests.filter((r) => ['pending', 'escalated'].includes(r.status));
    const urgentPending = pendingRequests.filter((r) => r.requestType === 'urgent_money');
    const slaBreached = pendingRequests.filter((r) => {
      const hrs = (Date.now() - getMillis(r.createdAt)) / 3600000;
      return r.status === 'escalated' || (r.slaHours > 0 && hrs >= r.slaHours);
    });
    const openComplaints = complaints.filter((c) => c.status !== 'resolved');
    const activeSupervisors = supervisors.filter((s) => s.status === 'active').length;
    const openConfidential = confidentialComplaints.filter((c) => c.status !== 'resolved');
    const rosterAwaiting = roster.filter((r) => !r.claimedByUid).length;

    return {
      todayAtt,
      presentToday,
      halfToday,
      pendingRequests,
      urgentPending,
      slaBreached,
      openComplaints,
      activeSupervisors,
      openConfidential,
      rosterAwaiting,
    };
  }, [attendance, today, requests, complaints, supervisors, confidentialComplaints, roster]);

  const siteRows = useMemo(() => {
    const map = new Map<string, SiteSummaryRow>();
    const ensure = (siteId: string, siteName: string) => {
      const existing = map.get(siteId);
      if (existing) {
        if (siteName && !existing.siteName) existing.siteName = siteName;
        return existing;
      }
      const created: SiteSummaryRow = {
        siteId,
        siteName: siteName || siteId,
        supervisorNames: [],
        crewCount: 0,
        rosterPendingCount: 0,
        presentToday: 0,
        pendingRequests: 0,
        openComplaints: 0,
      };
      map.set(siteId, created);
      return created;
    };

    supervisors.forEach((sup) => {
      const row = ensure(sup.assignedSiteId, sup.assignedSiteName);
      if (sup.status === 'active') {
        row.supervisorNames.push(sup.fullName);
      }
    });

    workers.forEach((w) => {
      const row = ensure(w.siteId, w.siteName);
      row.crewCount += 1;
    });

    roster.forEach((r) => {
      if (!r.claimedByUid) {
        const row = ensure(r.siteId, r.siteName);
        row.rosterPendingCount += 1;
      }
    });

    attendance.forEach((a) => {
      if (a.date === today && (a.status === 'present' || a.status === 'half_day')) {
        const w = workers.find((x) => x.ownerId === a.ownerId);
        const sId = a.siteId || w?.siteId || 'site_sector18_plant';
        const row = ensure(sId, a.siteName || w?.siteName || sId);
        row.presentToday += 1;
      }
    });

    requests.forEach((r) => {
      if (['pending', 'escalated'].includes(r.status)) {
        const w = workers.find((x) => x.ownerId === r.ownerId);
        const sId = r.siteId || w?.siteId || 'site_sector18_plant';
        const row = ensure(sId, w?.siteName || sId);
        row.pendingRequests += 1;
      }
    });

    complaints.forEach((c) => {
      if (c.status !== 'resolved') {
        const w = workers.find((x) => x.ownerId === c.ownerId);
        const sId = c.siteId || w?.siteId || 'site_sector18_plant';
        const row = ensure(sId, w?.siteName || sId);
        row.openComplaints += 1;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.crewCount - a.crewCount);
  }, [supervisors, workers, roster, attendance, today, requests, complaints]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title={
          lang === 'hi'
            ? 'एडमिन कंट्रोल ओवरव्यू (दोनों ऐप लाइव सिंक)'
            : 'Unified Admin Control Overview'
        }
        subtitle={
          selectedSiteId === 'all'
            ? lang === 'hi'
              ? 'SVR Labour और SVR Supervisor ऐप्स का सभी साइट्स का रियल-टाइम डेटा एक स्थान पर'
              : 'Real-time data across all sites from SVR Labour and SVR Supervisor apps'
            : `${lang === 'hi' ? 'चयनित साइट फ़िल्टर:' : 'Filtered Site:'} ${selectedSiteId}`
        }
        action={
          selectedSiteId !== 'all' ? (
            <button
              type="button"
              onClick={() => onSelectSite('all')}
              className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'hi' ? 'सभी साइट्स दिखाएं' : 'Show All Sites'}
            </button>
          ) : undefined
        }
      />

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigate('admin_crew')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{lang === 'hi' ? 'कुल सक्रिय वर्कर' : 'Active Crew'}</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-[#0F1B2D] font-mono tabular-nums mt-2">
            {workers.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            +{metrics.rosterAwaiting} {lang === 'hi' ? 'रोस्टर प्रतीक्षित' : 'roster awaiting'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin_attendance')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{lang === 'hi' ? 'आज की हाजिरी' : 'Punched Today'}</span>
            <Clock className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-2">
            {metrics.presentToday + metrics.halfToday}
            <span className="text-sm font-normal text-slate-400">/{workers.length}</span>
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {metrics.presentToday}P · {metrics.halfToday}H ({today})
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin_approvals')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{lang === 'hi' ? 'लंबित व SLA अलर्ट' : 'Pending & SLA Alerts'}</span>
            <ClipboardCheck className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-2">
            {metrics.pendingRequests.length + metrics.openComplaints.length}
          </p>
          <p className="text-xs text-red-700 mt-1 font-mono tabular-nums">
            {metrics.slaBreached.length} {lang === 'hi' ? 'एस्केलेटेड / ओवरड्यू' : 'escalated / overdue'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin_confidential')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{lang === 'hi' ? 'गोपनीय व सुपरवाइजर' : 'Confidential & Supervisors'}</span>
            <ShieldAlert className="w-4 h-4 text-red-700" />
          </div>
          <p className="text-2xl font-bold text-red-700 font-mono tabular-nums mt-2">
            {metrics.openConfidential.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {metrics.activeSupervisors} {lang === 'hi' ? 'सक्रिय सुपरवाइजर' : 'active supervisors'}
          </p>
        </button>
      </div>

      {/* Site-by-Site Operations Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-500" />
              <span>{lang === 'hi' ? 'साइट-वार लाइव स्थिति' : 'Site-by-Site Live Operations'}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'hi'
                ? 'किसी भी साइट पर क्लिक करके पूरा डैशबोर्ड उस साइट पर फ़िल्टर करें'
                : 'Select any site row to filter all Admin modules to that site'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('admin_supervisors')}
            className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            {lang === 'hi' ? 'सुपरवाइजर प्रबंधित करें' : 'Manage Supervisors'}
          </button>
        </div>

        {siteRows.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            {lang === 'hi'
              ? 'अभी कोई साइट रिकॉर्ड उपलब्ध नहीं है।'
              : 'No site records loaded yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">{lang === 'hi' ? 'साइट ID व नाम' : 'Site ID & Name'}</th>
                  <th className="py-3 px-4">{lang === 'hi' ? 'नियुक्त सुपरवाइजर' : 'Assigned Supervisors'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'लेबर' : 'Crew'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'आज उपस्थित' : 'Present'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'लंबित' : 'Pending'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'शिकायत' : 'Complaints'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'hi' ? 'कार्रवाई' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {siteRows.map((row) => {
                  const active = selectedSiteId === row.siteId;
                  return (
                    <tr
                      key={row.siteId}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        active ? 'bg-amber-50/50' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{row.siteName}</p>
                        <p className="text-xs font-mono text-slate-500">{row.siteId}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {row.supervisorNames.length > 0 ? (
                          row.supervisorNames.join(', ')
                        ) : (
                          <span className="text-amber-700 font-medium">
                            {lang === 'hi' ? 'कोई सक्रिय सुपरवाइजर नहीं' : 'Unassigned'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {row.crewCount}
                        {row.rosterPendingCount > 0 ? (
                          <span className="text-xs text-slate-400"> (+{row.rosterPendingCount})</span>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        {row.presentToday}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 font-semibold">
                        {row.pendingRequests}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700 font-semibold">
                        {row.openComplaints}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectSite(active ? 'all' : row.siteId)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#0F1B2D] text-white'
                              : 'border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {active
                            ? lang === 'hi'
                              ? 'चयनित'
                              : 'Selected'
                            : lang === 'hi'
                              ? 'फ़िल्टर करें'
                              : 'Focus Site'}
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

      {/* Priority Escalations & SLA Feed + Urgent Safety Desk Shortcut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-700" />
              <span>
                {lang === 'hi' ? 'SLA व एस्केलेटेड प्राथमिकता सूची' : 'Priority SLA & Escalated Items'}
              </span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('admin_approvals')}
              className="text-xs font-semibold text-[#0F1B2D] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{lang === 'hi' ? 'सभी खोलें' : 'Open Queue'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {metrics.slaBreached.length === 0 && metrics.urgentPending.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">
              {lang === 'hi'
                ? 'कोई SLA ओवरड्यू या एस्केलेटेड अनुरोध नहीं है।'
                : 'No SLA breaches or escalated requests right now.'}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {(metrics.slaBreached.length > 0 ? metrics.slaBreached : metrics.urgentPending)
                .slice(0, 6)
                .map((req) => {
                  const w = workers.find((x) => x.ownerId === req.ownerId);
                  return (
                    <li
                      key={`${req.ownerId}_${req.id}`}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {req.title}
                          {req.amount > 0 ? ` · ${formatINR(req.amount)}` : ''}
                        </p>
                        <p className="text-xs text-slate-500 font-mono truncate">
                          {w?.fullName || req.workerName || 'Worker'} · {req.siteId || w?.siteId || ''} · SLA{' '}
                          {req.slaHours}h
                        </p>
                      </div>
                      <StatusText status={req.status} lang={lang} />
                    </li>
                  );
                })}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <HardHat className="w-4 h-4 text-amber-600" />
              <span>{lang === 'hi' ? 'गोपनीय शिकायतें व सेफ्टी OTP' : 'Confidential Vault & PPE Status'}</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('admin_confidential')}
              className="text-xs font-semibold text-red-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{lang === 'hi' ? 'वॉल्ट खोलें' : 'Open Vault'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            {lang === 'hi'
              ? 'गोपनीय शिकायतें (सुपरवाइजर दुर्व्यवहार, धमकी, उत्पीड़न) केवल आपको दिखती हैं — किसी भी सुपरवाइजर ऐप में नहीं दिखतीं।'
              : 'Confidential complaints hide worker identity from all site supervisors and route exclusively to your Admin Vault.'}
          </p>

          {metrics.openConfidential.length === 0 ? (
            <p className="text-sm text-slate-500 py-1">
              {lang === 'hi' ? 'कोई खुली गोपनीय शिकायत नहीं।' : 'No open confidential complaints.'}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {metrics.openConfidential.slice(0, 4).map((c) => (
                <li
                  key={c.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {c.trackingCode} · {c.category.replaceAll('_', ' ')}
                    </p>
                    <p className="text-xs text-slate-600 truncate">{c.description}</p>
                  </div>
                  <StatusText status={c.status} lang={lang} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
