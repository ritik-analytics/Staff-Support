import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  RefreshCw,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  loadEnterpriseV3State,
  logWorkerTransfer,
  saveEnterpriseV3State,
  updateWorkerLifecycle,
  type ShiftType,
} from '../../lib/enterpriseV3Store';
import { isPendingOnboarding, isWorkerActive } from '../../lib/onboardingApproval';
import { getDocExpiryState, loadWorkerDocs } from '../../lib/workerDocsStore';
import type {
  Lang,
  SiteRosterEntry,
  WorkerComplaint,
  WorkerProfile,
  WorkerRequest,
} from '../../types';

const SHIFTS: ShiftType[] = [
  'General (08:00-17:00)',
  'Day (06:00-14:00)',
  'Evening (14:00-22:00)',
  'Night (22:00-06:00)',
];

export function AdminHrDashboardOverview({
  lang,
  workers,
  roster = [],
  requests = [],
  complaints = [],
  onOpenTab,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  roster?: SiteRosterEntry[];
  requests?: WorkerRequest[];
  complaints?: WorkerComplaint[];
  onOpenTab: (tab: 'dashboard' | 'lifecycle' | 'roles' | 'docs') => void;
}) {
  const docs = useMemo(() => loadWorkerDocs(), []);
  const pendingOnboarding = roster.filter((r) => isPendingOnboarding(r)).length;
  const expiringDocs = docs.filter((d) => {
    const s = getDocExpiryState(d.expiryDate).state;
    return s === 'expiring' || s === 'expired';
  }).length;
  const pendingLeaves = requests.filter((r) => r.requestType === 'leave' && ['pending', 'escalated'].includes(r.status)).length;
  const pendingAdvances = requests.filter(
    (r) => (r.requestType === 'advance' || r.requestType === 'urgent_money') && ['pending', 'escalated'].includes(r.status)
  ).length;
  const salaryDisputes = complaints.filter((c) => c.category === 'salary_problem' && c.status !== 'resolved').length;
  const openComplaints = complaints.filter((c) => c.status !== 'resolved').length;

  const cards = [
    { label: lang === 'hi' ? 'सक्रिय वर्कर' : 'Active Workers', val: workers.filter((w) => isWorkerActive(w)).length, icon: Users, tone: 'text-emerald-700', target: 'lifecycle' as const },
    { label: lang === 'hi' ? 'जॉइनिंग अनुमोदन' : 'Joining Approvals', val: pendingOnboarding, icon: UserCheck, tone: 'text-sky-700', target: 'lifecycle' as const },
    { label: lang === 'hi' ? 'दस्तावेज़ एक्सपायरिंग' : 'Expiring / Expired Docs', val: expiringDocs, icon: FileWarning, tone: expiringDocs > 0 ? 'text-red-700' : 'text-slate-700', target: 'docs' as const },
    { label: lang === 'hi' ? 'लंबित छुट्टियां' : 'Leave Reviews', val: pendingLeaves, icon: ClipboardCheck, tone: 'text-amber-700', target: 'dashboard' as const },
    { label: lang === 'hi' ? 'एडवांस समीक्षा' : 'Advance Reviews', val: pendingAdvances, icon: CheckCircle2, tone: 'text-amber-700', target: 'dashboard' as const },
    { label: lang === 'hi' ? 'सैलरी विवाद' : 'Salary Disputes', val: salaryDisputes, icon: FileWarning, tone: salaryDisputes > 0 ? 'text-red-700' : 'text-slate-700', target: 'dashboard' as const },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => onOpenTab(c.target)}
              className="text-left bg-white border border-slate-200 hover:border-slate-400 rounded-xl p-4 cursor-pointer transition-all"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span className="truncate">{c.label}</span>
                <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </div>
              <p className={`text-2xl font-bold font-mono mt-1.5 ${c.tone}`}>{c.val}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'HR शिकायत जांच कतार' : 'Complaint Investigation Queue'} ({openComplaints})
          </h3>
          {openComplaints === 0 ? (
            <p className="text-xs text-slate-500">No open complaints awaiting HR review.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs max-h-48 overflow-y-auto">
              {complaints
                .filter((c) => c.status !== 'resolved')
                .slice(0, 6)
                .map((c) => (
                  <li key={c.id} className="py-2 flex justify-between gap-2">
                    <span className="truncate font-medium text-slate-800">
                      <span className="font-mono text-slate-500 mr-1.5">{c.trackingCode}</span>
                      {c.category.replaceAll('_', ' ')} — {c.workerName || 'Worker'}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-amber-700 shrink-0">{c.status}</span>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'HR फॉरवर्ड किए गए आवेदन' : 'Requests Forwarded to HR'}
          </h3>
          {(() => {
            const hrReqs = requests.filter(
              (r) => r.status === 'pending' && /\[FWD:HR\]/i.test(r.adminNote || '')
            );
            if (hrReqs.length === 0) {
              return <p className="text-xs text-slate-500">No requests currently sitting at HR Review stage.</p>;
            }
            return (
              <ul className="divide-y divide-slate-100 text-xs max-h-48 overflow-y-auto">
                {hrReqs.map((r) => (
                  <li key={r.id} className="py-2 flex justify-between gap-2">
                    <span className="truncate font-semibold text-slate-800">
                      {r.title} · {r.workerName || 'Worker'}
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-bold shrink-0">
                      HR REVIEW
                    </span>
                  </li>
                ))}
              </ul>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

export function AdminHrLifecyclePanel({
  lang,
  workers,
  availableSites,
  onTransferWorker,
  onToggleWorkerActive,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  availableSites: Array<{ id: string; name: string }>;
  onTransferWorker?: (worker: WorkerProfile, targetSiteId: string, targetSiteName: string) => Promise<void>;
  onToggleWorkerActive?: (worker: WorkerProfile, nextActive: boolean, reason?: string) => Promise<void>;
}) {
  const [tick, setTick] = useState(0);
  const [exitReason, setExitReason] = useState<Record<string, string>>({});
  const [targetSites, setTargetSites] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');

  const v3 = useMemo(() => {
    void tick;
    return loadEnterpriseV3State();
  }, [tick]);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const handleShiftChange = async (w: WorkerProfile, shift: ShiftType) => {
    updateWorkerLifecycle(w.ownerId, { shift });
    setTick((n) => n + 1);
    flash(`Shift updated to ${shift} for ${w.fullName}.`);
  };

  const handleExit = async (w: WorkerProfile) => {
    const reason = (exitReason[w.ownerId] || '').trim() || 'Resigned / Completed contract';
    updateWorkerLifecycle(w.ownerId, {
      employmentStatus: 'exited',
      exitDate: new Date().toISOString().slice(0, 10),
      exitReason: reason,
    });
    if (onToggleWorkerActive) await onToggleWorkerActive(w, false, reason);
    setTick((n) => n + 1);
    flash(`${w.fullName} marked Exited / Resigned.`);
  };

  const handleRejoin = async (w: WorkerProfile) => {
    updateWorkerLifecycle(w.ownerId, {
      employmentStatus: 'rejoined',
      rejoinDate: new Date().toISOString().slice(0, 10),
    });
    if (onToggleWorkerActive) await onToggleWorkerActive(w, true, 'Rejoined approved by HR');
    setTick((n) => n + 1);
    flash(`Rejoining approved for ${w.fullName}!`);
  };

  const handleTransfer = async (w: WorkerProfile) => {
    const tId = targetSites[w.ownerId];
    const target = availableSites.find((s) => s.id === tId);
    if (!target || target.id === w.siteId) return;
    if (onTransferWorker) await onTransferWorker(w, target.id, target.name);
    logWorkerTransfer({
      workerId: w.ownerId,
      workerName: w.fullName,
      employeeCode: w.employeeCode,
      fromSite: w.siteName,
      toSite: target.name,
      fromSupervisor: w.supervisorName || '—',
      toSupervisor: w.supervisorName || '—',
      reason: 'HR Employee Transfer',
      actor: 'HR Manager',
    });
    const st = loadEnterpriseV3State();
    await saveEnterpriseV3State(st);
    setTick((n) => n + 1);
    flash(`Transferred ${w.fullName} → ${target.name}.`);
  };

  return (
    <div className="space-y-4">
      {feedback ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      ) : null}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'hi'
              ? 'कर्मचारी ट्रांसफर, शिफ्ट, इस्तीफा / Exit व रीजॉइनिंग स्वीकृति'
              : 'Employee Transfer, Shift, Exit / Resignation & Rejoining Control'}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <th className="py-3 px-4">Worker</th>
                <th className="py-3 px-3">Lifecycle</th>
                <th className="py-3 px-3">Shift</th>
                <th className="py-3 px-3">Transfer Site</th>
                <th className="py-3 px-4 text-right">Exit / Rejoin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {workers.map((w) => {
                const lc = v3.lifecycle[w.ownerId];
                const active = isWorkerActive(w) && lc?.employmentStatus !== 'exited';
                return (
                  <tr key={w.ownerId} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{w.fullName}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {w.employeeCode} · {w.siteName}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {lc?.employmentStatus || (active ? 'active' : 'inactive')}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={lc?.shift || 'General (08:00-17:00)'}
                        onChange={(e) => void handleShiftChange(w, e.target.value as ShiftType)}
                        className="h-8 rounded border border-slate-300 bg-white px-2 text-[11px]"
                      >
                        {SHIFTS.map((sh) => (
                          <option key={sh} value={sh}>
                            {sh.split(' ')[0]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={targetSites[w.ownerId] || ''}
                          onChange={(e) => setTargetSites((p) => ({ ...p, [w.ownerId]: e.target.value }))}
                          className="h-8 rounded border border-slate-300 bg-white px-2 text-[11px] max-w-[140px]"
                        >
                          <option value="">Select site...</option>
                          {availableSites
                            .filter((s) => s.id !== w.siteId)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          disabled={!targetSites[w.ownerId]}
                          onClick={() => void handleTransfer(w)}
                          className="h-8 px-2 rounded bg-sky-700 text-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {active ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder="Exit reason..."
                            value={exitReason[w.ownerId] || ''}
                            onChange={(e) => setExitReason((p) => ({ ...p, [w.ownerId]: e.target.value }))}
                            className="h-8 w-28 rounded border border-slate-300 px-2 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleExit(w)}
                            className="h-8 px-2.5 rounded bg-red-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <UserMinus className="w-3 h-3" /> Exit
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleRejoin(w)}
                          className="h-8 px-3 rounded bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> Approve Rejoin
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {v3.transfers.length > 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-bold text-slate-800">Transfer History ({v3.transfers.length})</h4>
          <ul className="divide-y divide-slate-100 text-[11px] max-h-40 overflow-y-auto">
            {v3.transfers.slice(0, 12).map((tr) => (
              <li key={tr.id} className="py-1.5 flex justify-between gap-2">
                <span>
                  <strong>{tr.workerName}</strong>: {tr.fromSite} → <strong className="text-sky-700">{tr.toSite}</strong> ({tr.actor})
                </span>
                <span className="font-mono text-slate-400">{new Date(tr.timestamp).toLocaleDateString('en-IN')}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
