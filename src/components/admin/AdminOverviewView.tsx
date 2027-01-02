import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  ClipboardCheck,
  Clock,
  Download,
  HardHat,
  MessageSquareWarning,
  Plus,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
  UserX,
  Wallet,
  Zap,
} from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import {
  getWorkerShift,
  loadEnterpriseV3State,
  logReportExport,
  syncEnterpriseV3FromCloud,
} from '../../lib/enterpriseV3Store';
import { isPendingOnboarding, isWorkerActive, stripOnboardingTag } from '../../lib/onboardingApproval';
import { loadManagedSites, syncManagedSitesFromCloud, type ManagedSite } from '../../lib/siteManagementStore';
import { evaluateRequestSla, loadSlaConfig } from '../../lib/slaEngine';
import {
  getMillis,
  type AdminModuleId,
  type AttendanceRecord,
  type ConfidentialComplaint,
  type Lang,
  type SalarySlip,
  type SiteRosterEntry,
  type SupervisorAssignment,
  type WorkerComplaint,
  type WorkerProfile,
  type WorkerRequest,
} from '../../types';
import { formatINR, StatusText } from '../ui/Primitives';

export function AdminOverviewView({
  lang,
  selectedSiteId,
  onSelectSite,
  onNavigate,
  onOpenAddLabour,
  workers,
  roster,
  attendance,
  requests,
  complaints,
  supervisors,
  confidentialComplaints,
  salarySlips = [],
}: {
  lang: Lang;
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  onNavigate: (module: AdminModuleId) => void;
  onOpenAddLabour?: () => void;
  workers: WorkerProfile[];
  roster: SiteRosterEntry[];
  attendance: AttendanceRecord[];
  requests: WorkerRequest[];
  complaints: WorkerComplaint[];
  supervisors: SupervisorAssignment[];
  confidentialComplaints: ConfidentialComplaint[];
  salarySlips?: SalarySlip[];
}) {
  const [dateFilter, setDateFilter] = useState(() => new Date().toISOString().slice(0, 10));
  const [deptFilter, setDeptFilter] = useState('all');
  const [shiftFilter, setShiftFilter] = useState('all');
  const [graphMode, setGraphMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [managedSites, setManagedSites] = useState<ManagedSite[]>(() => loadManagedSites());
  const [v3State, setV3State] = useState(() => loadEnterpriseV3State());

  useEffect(() => {
    let active = true;
    void syncManagedSitesFromCloud().then((list) => {
      if (active) setManagedSites(list);
    });
    void syncEnterpriseV3FromCloud().then((st) => {
      if (active) setV3State(st);
    });
    return () => {
      active = false;
    };
  }, []);

  const slaConfig = loadSlaConfig();
  const monthKey = dateFilter.slice(0, 7);

  const departments = useMemo(() => {
    const s = new Set<string>();
    workers.forEach((w) => s.add(stripOnboardingTag(w.department)));
    return Array.from(s).sort();
  }, [workers]);

  // Apply Dashboard-level filters (Site is already scoped by shell, apply Dept & Shift here)
  const filteredWorkers = useMemo(() => {
    return workers.filter((w) => {
      if (deptFilter !== 'all' && stripOnboardingTag(w.department) !== deptFilter) return false;
      if (shiftFilter !== 'all' && !getWorkerShift(w.ownerId).toLowerCase().includes(shiftFilter.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [workers, deptFilter, shiftFilter]);

  const filteredWorkerIds = useMemo(() => new Set(filteredWorkers.map((w) => w.ownerId)), [filteredWorkers]);

  const kpis = useMemo(() => {
    const activeWorkers = filteredWorkers.filter((w) => isWorkerActive(w)).length;
    const totalSupervisors = supervisors.length;
    const activeSupervisors = supervisors.filter((s) => s.status === 'active').length;

    const allSiteIds = new Set<string>();
    managedSites.forEach((s) => allSiteIds.add(s.id));
    workers.forEach((w) => w.siteId && allSiteIds.add(w.siteId));
    const activeSites = managedSites.filter((s) => s.status === 'active').length || allSiteIds.size;
    const inactiveSites = Math.max(0, allSiteIds.size - activeSites);

    const dateAtt = attendance.filter((a) => a.date === dateFilter && filteredWorkerIds.has(a.ownerId));
    const presentToday = dateAtt.filter((a) => a.status === 'present' || a.status === 'half_day').length;
    const absentToday = dateAtt.filter((a) => a.status === 'absent').length;

    const relevantReqs = requests.filter((r) => filteredWorkerIds.has(r.ownerId));
    const pendingRequests = relevantReqs.filter((r) => ['pending', 'escalated'].includes(r.status));
    const overdueRequests = pendingRequests.filter((r) => {
      const sla = evaluateRequestSla(r, slaConfig);
      return sla.isOverdue || r.status === 'escalated';
    });
    const emergencyRequests = pendingRequests.filter(
      (r) => r.requestType === 'urgent_money' || r.isEmergency
    );
    const openComplaints =
      complaints.filter((c) => c.status !== 'resolved' && filteredWorkerIds.has(c.ownerId)).length +
      confidentialComplaints.filter((c) => c.status !== 'resolved').length;

    const ppePending = pendingRequests.filter((r) => r.requestType === 'safety_ppe');
    const ppeOverdue = ppePending.filter((r) => evaluateRequestSla(r, slaConfig).isOverdue);
    const pendingOnboarding = roster.filter((r) => isPendingOnboarding(r)).length;

    return {
      totalWorkers: filteredWorkers.length,
      activeWorkers,
      totalSupervisors,
      activeSupervisors,
      totalSites: allSiteIds.size,
      activeSites,
      inactiveSites,
      presentToday,
      absentToday,
      pendingRequestsCount: pendingRequests.length,
      overdueRequestsCount: overdueRequests.length,
      emergencyRequestsCount: emergencyRequests.length,
      openComplaints,
      ppePendingCount: ppePending.length,
      ppeOverdueCount: ppeOverdue.length,
      pendingOnboarding,
      emergencyList: emergencyRequests.slice(0, 4),
      overdueList: overdueRequests.slice(0, 5),
      pendingRequests,
    };
  }, [filteredWorkers, filteredWorkerIds, supervisors, managedSites, workers, attendance, dateFilter, requests, complaints, confidentialComplaints, roster, slaConfig]);

  // Daily / Weekly / Monthly Attendance Chart Data
  const chartBars = useMemo(() => {
    const denom = Math.max(1, kpis.activeWorkers);
    if (graphMode === 'daily') {
      const arr: Array<{ label: string; count: number; pct: number }> = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(`${dateFilter}T00:00:00`);
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const hits = attendance.filter(
          (a) => a.date === key && filteredWorkerIds.has(a.ownerId) && (a.status === 'present' || a.status === 'half_day')
        ).length;
        arr.push({ label: key.slice(8), count: hits, pct: Math.min(100, Math.round((hits / denom) * 100)) });
      }
      return arr;
    }
    if (graphMode === 'weekly') {
      return [3, 2, 1, 0].map((wk) => {
        const end = new Date(`${dateFilter}T00:00:00`);
        end.setDate(end.getDate() - wk * 7);
        const start = new Date(end);
        start.setDate(end.getDate() - 6);
        const hits = attendance.filter((a) => {
          const dt = new Date(`${a.date}T00:00:00`);
          return (
            dt >= start &&
            dt <= end &&
            filteredWorkerIds.has(a.ownerId) &&
            (a.status === 'present' || a.status === 'half_day')
          );
        }).length;
        const pct = Math.min(100, Math.round((hits / (denom * 7)) * 100));
        return { label: `W-${wk === 0 ? 'Now' : wk}`, count: hits, pct };
      });
    }
    // Monthly (last 4 months)
    return [3, 2, 1, 0].map((mOff) => {
      const d = new Date(`${dateFilter}T00:00:00`);
      d.setMonth(d.getMonth() - mOff);
      const mk = d.toISOString().slice(0, 7);
      const hits = attendance.filter(
        (a) => a.date.startsWith(mk) && filteredWorkerIds.has(a.ownerId) && (a.status === 'present' || a.status === 'half_day')
      ).length;
      const pct = Math.min(100, Math.round((hits / (denom * 26)) * 100));
      return { label: mk.slice(2), count: hits, pct };
    });
  }, [graphMode, dateFilter, attendance, filteredWorkerIds, kpis.activeWorkers]);

  // Salary, Advance & Payment Overview
  const financeOverview = useMemo(() => {
    const monthSlips = salarySlips.filter((s) => s.monthKey === monthKey);
    const totalPayroll = monthSlips.reduce((s, x) => s + x.netPayable, 0);
    const paidAmount = monthSlips
      .filter((s) => s.paymentStatus === 'paid')
      .reduce((s, x) => s + x.netPayable, 0);
    const pendingAmount = Math.max(0, totalPayroll - paidAmount);
    const monthAdvance = requests
      .filter(
        (r) =>
          (r.requestType === 'advance' || r.requestType === 'urgent_money') &&
          r.status === 'approved' &&
          r.targetDate.startsWith(monthKey)
      )
      .reduce((s, r) => s + r.amount, 0);
    return { totalPayroll, paidAmount, pendingAmount, monthAdvance };
  }, [salarySlips, requests, monthKey]);

  // Site-wise distribution
  const siteDistribution = useMemo(() => {
    const map = new Map<string, { siteId: string; siteName: string; crew: number; present: number; pending: number }>();
    filteredWorkers.forEach((w) => {
      if (!map.has(w.siteId)) {
        map.set(w.siteId, { siteId: w.siteId, siteName: w.siteName || w.siteId, crew: 0, present: 0, pending: 0 });
      }
      map.get(w.siteId)!.crew += 1;
    });
    attendance
      .filter((a) => a.date === dateFilter && (a.status === 'present' || a.status === 'half_day') && filteredWorkerIds.has(a.ownerId))
      .forEach((a) => {
        const w = filteredWorkers.find((x) => x.ownerId === a.ownerId);
        const sId = a.siteId || w?.siteId || 'site_sector18_plant';
        if (map.has(sId)) map.get(sId)!.present += 1;
      });
    requests
      .filter((r) => ['pending', 'escalated'].includes(r.status) && filteredWorkerIds.has(r.ownerId))
      .forEach((r) => {
        const w = filteredWorkers.find((x) => x.ownerId === r.ownerId);
        const sId = r.siteId || w?.siteId || 'site_sector18_plant';
        if (map.has(sId)) map.get(sId)!.pending += 1;
      });
    return Array.from(map.values()).sort((a, b) => b.crew - a.crew);
  }, [filteredWorkers, attendance, dateFilter, filteredWorkerIds, requests]);

  // Supervisor performance indicators
  const supervisorStats = useMemo(() => {
    return supervisors.map((sup) => {
      const siteReqs = requests.filter((r) => r.siteId === sup.assignedSiteId);
      const resolved = siteReqs.filter((r) => ['approved', 'rejected', 'resolved', 'confirmed'].includes(r.status)).length;
      const pending = siteReqs.filter((r) => ['pending', 'escalated'].includes(r.status)).length;
      const overdue = siteReqs.filter(
        (r) => ['pending', 'escalated'].includes(r.status) && evaluateRequestSla(r, slaConfig).isOverdue
      ).length;
      const assignedCrew = workers.filter((w) => w.siteId === sup.assignedSiteId).length;
      return { sup, assignedCrew, resolved, pending, overdue };
    });
  }, [supervisors, requests, workers, slaConfig]);

  // Recent Activity Feed
  const recentActivity = useMemo(() => {
    const items: Array<{ id: string; title: string; sub: string; ts: number; tone: string }> = [];
    requests.slice(0, 8).forEach((r) => {
      const w = workers.find((x) => x.ownerId === r.ownerId);
      items.push({
        id: `req_${r.id}`,
        title: `${r.title} (${r.status.toUpperCase()})`,
        sub: `${w?.fullName || r.workerName || 'Worker'} · ${r.targetDate}`,
        ts: getMillis(r.updatedAt || r.createdAt),
        tone: r.isEmergency || r.requestType === 'urgent_money' ? 'bg-red-500' : 'bg-amber-500',
      });
    });
    v3State.transfers.slice(0, 4).forEach((t) => {
      items.push({
        id: `tr_${t.id}`,
        title: `Transferred ${t.workerName} → ${t.toSite}`,
        sub: `${t.fromSite} · by ${t.actor}`,
        ts: new Date(t.timestamp).getTime(),
        tone: 'bg-sky-500',
      });
    });
    items.sort((a, b) => b.ts - a.ts);
    return items.slice(0, 7);
  }, [requests, workers, v3State.transfers]);

  const handleExportDashboardCsv = () => {
    downloadCsv(
      `svr-dashboard-summary-${dateFilter}.csv`,
      ['Metric', 'Value'],
      [
        ['Total Workers', kpis.totalWorkers],
        ['Active Workers', kpis.activeWorkers],
        ['Total Supervisors', kpis.totalSupervisors],
        ['Active Sites', kpis.activeSites],
        ['Inactive Sites', kpis.inactiveSites],
        ['Present Today', kpis.presentToday],
        ['Absent Today', kpis.absentToday],
        ['Pending Requests', kpis.pendingRequestsCount],
        ['Overdue Requests', kpis.overdueRequestsCount],
        ['Emergency Requests', kpis.emergencyRequestsCount],
        ['Open Complaints', kpis.openComplaints],
        ['Month Net Payroll (INR)', financeOverview.totalPayroll],
        ['Month Paid Amount (INR)', financeOverview.paidAmount],
        ['Month Advance Issued (INR)', financeOverview.monthAdvance],
      ]
    );
    logReportExport('Dashboard KPI Summary', 'Admin', `${dateFilter} / ${deptFilter} / ${shiftFilter}`);
  };

  // Exact 10 Clickable KPI Cards from Enterprise v3.0 PDF §1
  const kpiCards: Array<{
    label: string;
    value: string | number;
    sub: string;
    icon: typeof Users;
    tone: string;
    target: AdminModuleId;
  }> = [
    { label: lang === 'hi' ? 'कुल वर्कर' : 'Total Workers', value: kpis.totalWorkers, sub: `+${kpis.pendingOnboarding} pending onboarding`, icon: Users, tone: 'text-slate-900', target: 'admin_crew' },
    { label: lang === 'hi' ? 'सक्रिय वर्कर' : 'Active Workers', value: kpis.activeWorkers, sub: `${Math.max(0, kpis.totalWorkers - kpis.activeWorkers)} inactive`, icon: UserCheck, tone: 'text-emerald-700', target: 'admin_crew' },
    { label: lang === 'hi' ? 'कुल सुपरवाइजर' : 'Total Supervisors', value: kpis.totalSupervisors, sub: `${kpis.activeSupervisors} active`, icon: HardHat, tone: 'text-slate-900', target: 'admin_supervisors' },
    { label: lang === 'hi' ? 'कुल साइट्स' : 'Total Sites', value: kpis.totalSites, sub: `${kpis.activeSites} active · ${kpis.inactiveSites} inactive`, icon: Building2, tone: 'text-slate-900', target: 'admin_sites' },
    { label: lang === 'hi' ? 'आज उपस्थित' : 'Present Today', value: kpis.presentToday, sub: `${kpis.activeWorkers > 0 ? Math.round((kpis.presentToday / kpis.activeWorkers) * 100) : 0}% attendance`, icon: Clock, tone: 'text-emerald-700', target: 'admin_attendance_matrix' },
    { label: lang === 'hi' ? 'आज अनुपस्थित' : 'Absent Today', value: kpis.absentToday, sub: dateFilter, icon: UserX, tone: 'text-red-700', target: 'admin_attendance_matrix' },
    { label: lang === 'hi' ? 'लंबित अनुरोध' : 'Pending Requests', value: kpis.pendingRequestsCount, sub: 'All approval stages', icon: ClipboardCheck, tone: 'text-amber-700', target: 'admin_approvals' },
    { label: lang === 'hi' ? 'ओवरड्यू अनुरोध' : 'Overdue Requests', value: kpis.overdueRequestsCount, sub: 'Missed SLA deadline', icon: AlertTriangle, tone: 'text-red-700', target: 'admin_approvals' },
    { label: lang === 'hi' ? 'इमरजेंसी अनुरोध' : 'Emergency Requests', value: kpis.emergencyRequestsCount, sub: 'High priority (1h SLA)', icon: Zap, tone: 'text-red-700', target: 'admin_advance_money' },
    { label: lang === 'hi' ? 'खुली शिकायतें' : 'Open Complaints', value: kpis.openComplaints, sub: 'General + confidential', icon: MessageSquareWarning, tone: 'text-amber-700', target: 'admin_complaints' },
  ];

  const maxPpeOverdue = v3State.ppeStock.filter((i) => i.stockQty <= i.minAlertQty).length;

  return (
    <div className="space-y-6">
      {/* Header + Filters (Date, Site, Department, Shift) */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Enterprise v3.0 · Main Control Center
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
            {lang === 'hi' ? 'कंपनी डैशबोर्ड ओवरव्यू' : 'Dashboard – Main Control Center'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono"
          />
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="all">{lang === 'hi' ? 'सभी विभाग' : 'All Depts'}</option>
            {departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="all">{lang === 'hi' ? 'सभी शिफ्ट' : 'All Shifts'}</option>
            <option value="general">General</option>
            <option value="day">Day</option>
            <option value="evening">Evening</option>
            <option value="night">Night</option>
          </select>
          <button
            type="button"
            onClick={handleExportDashboardCsv}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          {onOpenAddLabour ? (
            <button
              type="button"
              onClick={onOpenAddLabour}
              className="h-9 px-3.5 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              <span>{lang === 'hi' ? 'नया लेबर' : 'Add Worker'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Emergency Alert Banner */}
      {(kpis.emergencyRequestsCount > 0 || kpis.overdueRequestsCount > 0) ? (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-red-900">
            <ShieldAlert className="w-5 h-5 text-red-700 shrink-0" />
            <span>
              {kpis.emergencyRequestsCount} Emergency Alert(s) · {kpis.overdueRequestsCount} Overdue SLA Escalation(s) require immediate attention!
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('admin_approvals')}
            className="h-8 px-3 rounded-lg bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open Escalations</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}

      {/* EXACT 10 Clickable KPI Cards (§1) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => onNavigate(c.target)}
              className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-400 hover:shadow-xs transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span className="truncate">{c.label}</span>
                <Icon className="w-4 h-4 text-slate-400 group-hover:text-slate-700 shrink-0" />
              </div>
              <p className={`text-2xl font-bold font-mono tabular-nums mt-2 ${c.tone}`}>
                {c.value}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 truncate">{c.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Widgets Row 1: Attendance Graph (Daily/Weekly/Monthly) + Finance Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <span>Attendance Trend</span>
              </h3>
              <p className="text-xs text-slate-500">Switch between Daily (14d), Weekly (4w), and Monthly (4m)</p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
              {(['daily', 'weekly', 'monthly'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setGraphMode(m)}
                  className={`px-3 py-1 rounded-md capitalize cursor-pointer ${
                    graphMode === m ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="h-44 flex items-end justify-between gap-2 pt-4">
            {chartBars.map((b) => (
              <div key={b.label} className="flex-1 flex flex-col items-center gap-1 group h-full justify-end">
                <span className="text-[10px] font-mono font-semibold text-slate-500 opacity-0 group-hover:opacity-100">
                  {b.pct}%
                </span>
                <div className="w-full max-w-[36px] bg-slate-100 rounded-t-md h-32 flex items-end overflow-hidden">
                  <div
                    title={`${b.label}: ${b.count} present logs (${b.pct}%)`}
                    className={`w-full rounded-t-md transition-all ${
                      b.pct >= 75 ? 'bg-emerald-500' : b.pct >= 40 ? 'bg-amber-500' : 'bg-slate-300'
                    }`}
                    style={{ height: `${Math.max(5, b.pct)}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-slate-500">{b.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Salary, Advance & Payment Overview + PPE Summary */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-sky-600" />
              <span>Payroll & Advance ({monthKey})</span>
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50">
                <p className="text-slate-500">Total Net</p>
                <p className="text-base font-bold font-mono text-slate-900">{formatINR(financeOverview.totalPayroll)}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50">
                <p className="text-emerald-700">Paid (UTR)</p>
                <p className="text-base font-bold font-mono text-emerald-800">{formatINR(financeOverview.paidAmount)}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50">
                <p className="text-amber-800">Pending Pay</p>
                <p className="text-base font-bold font-mono text-amber-900">{formatINR(financeOverview.pendingAmount)}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-red-50">
                <p className="text-red-700">Advances</p>
                <p className="text-base font-bold font-mono text-red-800">{formatINR(financeOverview.monthAdvance)}</p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('admin_safety')}
            className="w-full text-left bg-white border border-slate-200 hover:border-amber-300 rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer"
          >
            <div>
              <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <HardHat className="w-4 h-4 text-amber-600" />
                <span>PPE Pending / Overdue</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {kpis.ppePendingCount} pending · {kpis.ppeOverdueCount} overdue · {maxPpeOverdue} low-stock item(s)
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </button>
        </div>
      </div>

      {/* Widgets Row 2: Site Distribution + Supervisor Performance + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Site-wise worker distribution */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-600" />
              <span>Site-wise Distribution</span>
            </h3>
            {selectedSiteId !== 'all' ? (
              <button type="button" onClick={() => onSelectSite('all')} className="text-[11px] font-semibold text-sky-700 cursor-pointer">
                Clear Filter
              </button>
            ) : null}
          </div>
          {siteDistribution.length === 0 ? (
            <p className="text-xs text-slate-500">No sites found.</p>
          ) : (
            <div className="space-y-3">
              {siteDistribution.slice(0, 6).map((s) => {
                const pct = s.crew > 0 ? Math.round((s.present / s.crew) * 100) : 0;
                return (
                  <button
                    key={s.siteId}
                    type="button"
                    onClick={() => onSelectSite(selectedSiteId === s.siteId ? 'all' : s.siteId)}
                    className="w-full text-left space-y-1 cursor-pointer hover:opacity-85"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 truncate">{s.siteName}</span>
                      <span className="font-mono text-slate-600">{s.present}/{s.crew} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Supervisor Performance Indicators */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <HardHat className="w-4 h-4 text-amber-600" />
              <span>Supervisor Performance</span>
            </h3>
            <button type="button" onClick={() => onNavigate('admin_supervisors')} className="text-[11px] font-semibold text-slate-600 hover:underline cursor-pointer">
              View All
            </button>
          </div>
          {supervisorStats.length === 0 ? (
            <p className="text-xs text-slate-500">No supervisors registered.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {supervisorStats.slice(0, 5).map(({ sup, assignedCrew, resolved, pending, overdue }) => (
                <div key={sup.email} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{sup.fullName}</p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {sup.assignedSiteName} · {assignedCrew} workers
                    </p>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <span className="text-emerald-700 font-bold">{resolved} OK</span>
                    <span className="mx-1 text-slate-300">|</span>
                    <span className={overdue > 0 ? 'text-red-700 font-bold' : 'text-slate-500'}>
                      {overdue > 0 ? `${overdue} SLA!` : `${pending} pend`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity Feed */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600" />
              <span>Recent Activity Feed</span>
            </h3>
            <button type="button" onClick={() => onNavigate('admin_sla_audit')} className="text-[11px] font-semibold text-slate-600 hover:underline cursor-pointer">
              Audit Logs
            </button>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-xs text-slate-500">No recent activity logged yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {recentActivity.map((item) => (
                <li key={item.id} className="flex items-start gap-2.5 text-xs">
                  <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${item.tone}`} />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{item.sub}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Widgets Row 3: Pending Approval Chart + Today's Important Events (PDF §1) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pending Approval Stage Breakdown Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-indigo-600" />
              <span>{lang === 'hi' ? 'लंबित स्वीकृति चार्ट (Approval Stages)' : 'Pending Approval Chart'}</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('admin_approvals')}
              className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
            >
              {lang === 'hi' ? 'कतार खोलें →' : 'Open Queue →'}
            </button>
          </div>
          {(() => {
            const supPend = requests.filter((r) => r.status === 'pending' && !/\[FWD:(HR|ADMIN)\]/i.test(r.adminNote || '')).length;
            const hrPend = requests.filter((r) => r.status === 'pending' && /\[FWD:HR\]/i.test(r.adminNote || '')).length;
            const adminEsc = requests.filter((r) => r.status === 'escalated' || (r.status === 'pending' && /\[FWD:ADMIN\]/i.test(r.adminNote || ''))).length;
            const approved = requests.filter((r) => ['approved', 'confirmed', 'resolved'].includes(r.status)).length;
            const rejected = requests.filter((r) => r.status === 'rejected').length;
            const maxVal = Math.max(1, supPend, hrPend, adminEsc, approved, rejected);
            const bars = [
              { label: lang === 'hi' ? 'सुपरवाइजर लंबित' : 'Supervisor Pending', count: supPend, color: 'bg-amber-500' },
              { label: lang === 'hi' ? 'HR समीक्षा' : 'HR Review', count: hrPend, color: 'bg-indigo-500' },
              { label: lang === 'hi' ? 'एडमिन एस्केलेशन' : 'Admin Escalation', count: adminEsc, color: 'bg-red-600' },
              { label: lang === 'hi' ? 'स्वीकृत / पूर्ण' : 'Approved / Closed', count: approved, color: 'bg-emerald-600' },
              { label: lang === 'hi' ? 'अस्वीकृत' : 'Rejected', count: rejected, color: 'bg-slate-400' },
            ];
            return (
              <div className="space-y-2.5 pt-1">
                {bars.map((b) => (
                  <div key={b.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{b.label}</span>
                      <span className="font-mono font-bold text-slate-900">{b.count}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${b.color}`}
                        style={{ width: `${b.count === 0 ? 0 : Math.max(6, Math.round((b.count / maxVal) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Today's Important Events (आज की महत्वपूर्ण घटनाओं की सूची) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-600" />
              <span>{lang === 'hi' ? 'आज की महत्वपूर्ण घटनाएं' : "Today's Important Events"}</span>
            </h3>
            <span className="text-[11px] font-mono text-slate-500">{dateFilter}</span>
          </div>
          {(() => {
            const events: Array<{ id: string; text: string; tag: string; tone: string; target: AdminModuleId }> = [];
            if (kpis.pendingOnboarding > 0) {
              events.push({
                id: 'evt_onb',
                text: `${kpis.pendingOnboarding} ${lang === 'hi' ? 'नए वर्कर एडमिन स्वीकृति के लिए लंबित' : 'new worker(s) awaiting onboarding approval'}`,
                tag: 'ONBOARDING',
                tone: 'bg-sky-50 text-sky-800 border-sky-200',
                target: 'admin_crew',
              });
            }
            if (kpis.emergencyRequestsCount > 0) {
              events.push({
                id: 'evt_emg',
                text: `${kpis.emergencyRequestsCount} ${lang === 'hi' ? 'आपातकालीन पैसे अनुरोध (1 घंटा SLA)' : 'emergency money request(s) (1h SLA)'}`,
                tag: 'EMERGENCY',
                tone: 'bg-red-50 text-red-800 border-red-200',
                target: 'admin_advance_money',
              });
            }
            if (kpis.overdueRequestsCount > 0) {
              events.push({
                id: 'evt_sla',
                text: `${kpis.overdueRequestsCount} ${lang === 'hi' ? 'आवेदन SLA समय सीमा पार कर चुके हैं' : 'request(s) escalated past SLA deadline'}`,
                tag: 'SLA BREACH',
                tone: 'bg-red-50 text-red-800 border-red-200',
                target: 'admin_sla_audit',
              });
            }
            if (kpis.ppePendingCount > 0) {
              events.push({
                id: 'evt_ppe',
                text: `${kpis.ppePendingCount} ${lang === 'hi' ? 'PPE सुरक्षा उपकरण वितरण लंबित' : 'safety PPE request(s) pending OTP handover'}`,
                tag: 'SAFETY',
                tone: 'bg-amber-50 text-amber-900 border-amber-200',
                target: 'admin_safety',
              });
            }
            if (kpis.openComplaints > 0) {
              events.push({
                id: 'evt_cmp',
                text: `${kpis.openComplaints} ${lang === 'hi' ? 'खुली शिकायतें (सामान्य व गोपनीय)' : 'open complaint(s) (general + confidential)'}`,
                tag: 'COMPLAINT',
                tone: 'bg-amber-50 text-amber-900 border-amber-200',
                target: 'admin_complaints',
              });
            }
            if (maxPpeOverdue > 0) {
              events.push({
                id: 'evt_stk',
                text: `${maxPpeOverdue} ${lang === 'hi' ? 'PPE आइटम का स्टॉक कम है' : 'PPE item(s) below minimum stock threshold'}`,
                tag: 'LOW STOCK',
                tone: 'bg-amber-50 text-amber-900 border-amber-200',
                target: 'admin_safety',
              });
            }
            if (events.length === 0) {
              return (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-3 font-medium">
                  {lang === 'hi' ? 'आज सभी साइट्स सामान्य हैं — कोई तत्काल अलर्ट नहीं।' : 'All sites operating smoothly today — no critical alerts.'}
                </p>
              );
            }
            return (
              <div className="space-y-2">
                {events.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onNavigate(ev.target)}
                    className={`w-full text-left rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs hover:opacity-90 cursor-pointer ${ev.tone}`}
                  >
                    <span className="font-semibold">{ev.text}</span>
                    <span className="font-mono text-[10px] font-bold shrink-0">{ev.tag}</span>
                  </button>
                ))}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Emergency / Overdue Quick Action Queue */}
      {kpis.overdueList.length > 0 ? (
        <div className="bg-white border border-red-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-red-800">Overdue Escalation Queue</h3>
            <button type="button" onClick={() => onNavigate('admin_approvals')} className="text-xs font-semibold text-red-700 hover:underline cursor-pointer">
              Take Over →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {kpis.overdueList.map((r) => (
              <div key={`${r.ownerId}_${r.id}`} className="py-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 truncate">{r.title} · {r.workerName || 'Worker'}</span>
                <StatusText status={r.status} lang={lang} />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
