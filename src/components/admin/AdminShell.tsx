import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Building2,
  ClipboardCheck,
  Clock,
  Download,
  Globe,
  HardHat,
  History,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  MessageCircle,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { APP_TEXT, getModuleLabel } from '../../lib/i18n';
import { formatFriendlyError } from '../../lib/firebase';
import { isPendingOnboarding } from '../../lib/onboardingApproval';
import {
  adminUpdateWorkerAssignment,
  downloadCsv,
  subscribeAllSitesWorkspace,
} from '../../lib/adminService';
import {
  isAdminEmail,
  processWorkerRequest,
  publishSalarySlip,
  punchWorkerAttendance,
  removeSiteRosterEntry,
  resolveWorkerComplaint,
  saveSiteRosterWorker,
  saveSupervisorAssignment,
  updateConfidentialStatus,
} from '../../lib/supervisorService';
import type {
  AdminModuleId,
  AttendanceRecord,
  ConfidentialComplaint,
  Lang,
  SalarySlip,
  SiteRosterEntry,
  SupervisorAssignment,
  TeamLeaveSlot,
  WorkerComplaint,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { LanguageSwitcher, ToastNotice } from '../ui/Primitives';
import { NetworkStatusBar } from '../ui/NetworkStatusBar';
import { ThemeToggle } from '../ui/ThemeToggle';
import { SiteChatView } from '../views/SiteChatView';
import { SupervisorAttendanceView } from '../supervisor/SupervisorAttendanceView';
import { SupervisorApprovalsView } from '../supervisor/SupervisorApprovalsView';
import { SupervisorSafetyView } from '../supervisor/SupervisorSafetyView';
import { SupervisorSalaryView } from '../supervisor/SupervisorSalaryView';
import { AdminOverviewView } from './AdminOverviewView';
import { AdminCrewView } from './AdminCrewView';
import { AdminConfidentialVaultView, AdminSupervisorsView } from './AdminGovernanceViews';
import { AdminSlaAndAuditView } from './AdminSlaAndAuditView';

export function AdminShell({
  user,
  lang,
  onToggleLang,
  onSelectLang,
  onLogout,
  onSwitchToSupervisorView,
  onSwitchToWorkerView,
}: {
  user: User;
  lang: Lang;
  onToggleLang: () => void;
  onSelectLang?: (next: Lang) => void;
  onLogout: () => Promise<void>;
  onSwitchToSupervisorView: () => void;
  onSwitchToWorkerView: () => void;
}) {
  const chooseLang = (next: Lang) => {
    if (onSelectLang) onSelectLang(next);
    else if (next !== lang) onToggleLang();
  };
  const isAdmin = isAdminEmail(user.email);
  const t = APP_TEXT[lang];

  const [activeModule, setActiveModule] = useState<AdminModuleId>('admin_overview');
  const [selectedSiteId, setSelectedSiteId] = useState<string>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const [workers, setWorkers] = useState<WorkerProfile[]>([]);
  const [roster, setRoster] = useState<SiteRosterEntry[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [requests, setRequests] = useState<WorkerRequest[]>([]);
  const [complaints, setComplaints] = useState<WorkerComplaint[]>([]);
  const [salarySlips, setSalarySlips] = useState<SalarySlip[]>([]);
  const [teamLeaves, setTeamLeaves] = useState<TeamLeaveSlot[]>([]);
  const [supervisors, setSupervisors] = useState<SupervisorAssignment[]>([]);
  const [confidentialComplaints, setConfidentialComplaints] = useState<ConfidentialComplaint[]>([]);

  const showNotice = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    const unsub = subscribeAllSitesWorkspace({
      onWorkers: (items) => {
        setWorkers(items);
        setLoading(false);
      },
      onRoster: setRoster,
      onAttendance: setAttendance,
      onRequests: setRequests,
      onComplaints: setComplaints,
      onSalarySlips: setSalarySlips,
      onTeamLeaves: setTeamLeaves,
      onSupervisors: setSupervisors,
      onConfidential: setConfidentialComplaints,
      onError: (e) => {
        setLoading(false);
        showNotice(
          `${t.errorPrefix} ${formatFriendlyError(e, lang)}`,
          'error'
        );
      },
    });
    return unsub;
  }, [isAdmin, showNotice, t.errorPrefix]);

  const availableSites = useMemo(() => {
    const map = new Map<string, string>();
    map.set('site_sector18_plant', 'SVR Sector 18 Industrial Plant');
    supervisors.forEach((s) => {
      if (s.assignedSiteId) map.set(s.assignedSiteId, s.assignedSiteName || s.assignedSiteId);
    });
    workers.forEach((w) => {
      if (w.siteId) map.set(w.siteId, w.siteName || w.siteId);
    });
    roster.forEach((r) => {
      if (r.siteId) map.set(r.siteId, r.siteName || r.siteId);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [supervisors, workers, roster]);

  const workerSiteMap = useMemo(() => {
    const m = new Map<string, string>();
    workers.forEach((w) => m.set(w.ownerId, w.siteId));
    return m;
  }, [workers]);

  const scopedWorkers = useMemo(
    () => (selectedSiteId === 'all' ? workers : workers.filter((w) => w.siteId === selectedSiteId)),
    [workers, selectedSiteId]
  );

  const scopedRoster = useMemo(
    () => (selectedSiteId === 'all' ? roster : roster.filter((r) => r.siteId === selectedSiteId)),
    [roster, selectedSiteId]
  );

  const scopedAttendance = useMemo(() => {
    if (selectedSiteId === 'all') return attendance;
    return attendance.filter(
      (a) => (a.siteId || workerSiteMap.get(a.ownerId)) === selectedSiteId
    );
  }, [attendance, selectedSiteId, workerSiteMap]);

  const scopedRequests = useMemo(() => {
    if (selectedSiteId === 'all') return requests;
    return requests.filter(
      (r) => (r.siteId || workerSiteMap.get(r.ownerId)) === selectedSiteId
    );
  }, [requests, selectedSiteId, workerSiteMap]);

  const scopedComplaints = useMemo(() => {
    if (selectedSiteId === 'all') return complaints;
    return complaints.filter(
      (c) => (c.siteId || workerSiteMap.get(c.ownerId)) === selectedSiteId
    );
  }, [complaints, selectedSiteId, workerSiteMap]);

  const scopedSalarySlips = useMemo(() => {
    if (selectedSiteId === 'all') return salarySlips;
    return salarySlips.filter(
      (s) => (s.siteId || workerSiteMap.get(s.ownerId)) === selectedSiteId
    );
  }, [salarySlips, selectedSiteId, workerSiteMap]);

  const scopedTeamLeaves = useMemo(
    () =>
      selectedSiteId === 'all'
        ? teamLeaves
        : teamLeaves.filter((l) => l.siteId === selectedSiteId),
    [teamLeaves, selectedSiteId]
  );

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
          <ShieldAlert className="w-8 h-8 text-red-700 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">
            {lang === 'hi' ? 'केवल अधिकृत एडमिन के लिए' : 'Authorized Admin Only'}
          </h1>
          <p className="text-sm text-slate-600">
            {lang === 'hi'
              ? 'यह पोर्टल केवल rk9407910@gmail.com के लिए लॉक है।'
              : 'This Admin portal is locked exclusively to rk9407910@gmail.com.'}
          </p>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[42px] px-5 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold cursor-pointer"
          >
            {t.logout}
          </button>
        </div>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<unknown>, successMsg: string) => {
    try {
      await fn();
      showNotice(successMsg, 'success');
    } catch (e) {
      showNotice(
        `${t.errorPrefix} ${formatFriendlyError(e, lang)}`,
        'error'
      );
      throw e;
    }
  };

  const handleExportAttendanceCsv = () => {
    downloadCsv(
      `svr-attendance-${selectedSiteId}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Date',
        'Employee Code',
        'Worker Name',
        'Site ID',
        'Status',
        'Punch In',
        'Punch Out',
        'Duty Hours',
        'OT Hours',
        'Gross Earning (INR)',
        'Punched By',
      ],
      scopedAttendance.map((a) => {
        const w = workers.find((x) => x.ownerId === a.ownerId);
        return [
          a.date,
          w?.employeeCode || '',
          w?.fullName || '',
          a.siteId || w?.siteId || '',
          a.status,
          a.punchIn,
          a.punchOut,
          a.dutyHours,
          a.otHours,
          a.grossEarning,
          a.punchedBy,
        ];
      })
    );
    showNotice(lang === 'hi' ? 'हाजिरी CSV डाउनलोड हो गई।' : 'Attendance CSV downloaded.');
  };

  const handleExportPayrollCsv = () => {
    downloadCsv(
      `svr-payroll-${selectedSiteId}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Month',
        'Employee Code',
        'Worker Name',
        'Site ID',
        'Present Days',
        'Half Days',
        'Total Hours',
        'OT Hours',
        'Base Salary',
        'OT Amount',
        'Advance Deduction',
        'Other Deductions',
        'Net Payable (INR)',
        'Status',
        'Reference',
      ],
      scopedSalarySlips.map((s) => {
        const w = workers.find((x) => x.ownerId === s.ownerId);
        return [
          s.monthLabel,
          w?.employeeCode || '',
          w?.fullName || '',
          s.siteId || w?.siteId || '',
          s.presentDays,
          s.halfDays,
          s.totalWorkingHours,
          s.totalOtHours,
          s.baseSalary,
          s.otAmount,
          s.advanceDeduction,
          s.otherDeductions,
          s.netPayable,
          s.paymentStatus,
          s.paymentReference,
        ];
      })
    );
    showNotice(lang === 'hi' ? 'पेरोल CSV डाउनलोड हो गई।' : 'Payroll CSV downloaded.');
  };

  const handleExportCrewCsv = () => {
    downloadCsv(
      `svr-crew-${selectedSiteId}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Employee Code',
        'Full Name',
        'Mobile',
        'Designation',
        'Site ID',
        'Site Name',
        'Team ID',
        'Supervisor',
        'Daily Wage',
        'OT Rate/Hr',
        'Room',
        'Leave Balance',
      ],
      scopedWorkers.map((w) => [
        w.employeeCode,
        w.fullName,
        w.mobile,
        w.designation,
        w.siteId,
        w.siteName,
        w.teamId,
        w.supervisorName,
        w.dailyWage,
        w.otRatePerHour,
        w.roomNumber,
        w.leaveBalance,
      ])
    );
    showNotice(lang === 'hi' ? 'वर्कर सूची CSV डाउनलोड हो गई।' : 'Crew directory CSV downloaded.');
  };

  const pendingApprovalsCount =
    scopedRequests.filter(
      (r) => r.requestType !== 'safety_ppe' && ['pending', 'escalated'].includes(r.status)
    ).length + scopedComplaints.filter((c) => c.status !== 'resolved').length;
  const pendingSafetyCount = scopedRequests.filter(
    (r) => r.requestType === 'safety_ppe' && ['pending', 'escalated'].includes(r.status)
  ).length;
  const openConfidentialCount = confidentialComplaints.filter(
    (c) => c.status !== 'resolved'
  ).length;

  const navGroups: Array<{
    titleEn: string;
    titleHi: string;
    items: Array<{ id: AdminModuleId; icon: typeof LayoutDashboard; badge?: number }>;
  }> = [
    {
      titleEn: 'Command & Operations',
      titleHi: 'कमांड व संचालन',
      items: [
        { id: 'admin_overview', icon: LayoutDashboard },
        { id: 'admin_attendance', icon: Clock },
        { id: 'admin_approvals', icon: ClipboardCheck, badge: pendingApprovalsCount },
        { id: 'admin_safety', icon: HardHat, badge: pendingSafetyCount },
      ],
    },
    {
      titleEn: 'Workforce & Payroll',
      titleHi: 'लेबर व सैलरी',
      items: [
        { id: 'admin_crew', icon: Users, badge: roster.filter(isPendingOnboarding).length },
        { id: 'admin_salary', icon: Receipt },
        { id: 'admin_chat', icon: MessageCircle },
      ],
    },
    {
      titleEn: 'Governance & Officer Vault',
      titleHi: 'सुपरवाइजर व गोपनीय',
      items: [
        { id: 'admin_supervisors', icon: ShieldCheck },
        { id: 'admin_confidential', icon: ShieldAlert, badge: openConfidentialCount },
        { id: 'admin_sla_audit', icon: History },
      ],
    },
  ];

  const bottomTabs: Array<{ id: AdminModuleId; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'admin_overview', icon: LayoutDashboard },
    { id: 'admin_attendance', icon: Clock },
    { id: 'admin_approvals', icon: ClipboardCheck, badge: pendingApprovalsCount },
    { id: 'admin_safety', icon: HardHat, badge: pendingSafetyCount },
  ];

  const navigate = (id: AdminModuleId) => {
    setActiveModule(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderModule = () => {
    if (loading) {
      return (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-slate-600">{t.loading}</p>
        </div>
      );
    }

    const activeSiteName =
      availableSites.find((s) => s.id === selectedSiteId)?.name || 'SVR Sector 18 Industrial Plant';

    switch (activeModule) {
      case 'admin_overview':
        return (
          <AdminOverviewView
            lang={lang}
            selectedSiteId={selectedSiteId}
            onSelectSite={setSelectedSiteId}
            onNavigate={navigate}
            workers={scopedWorkers}
            roster={scopedRoster}
            attendance={scopedAttendance}
            requests={scopedRequests}
            complaints={scopedComplaints}
            supervisors={supervisors}
            confidentialComplaints={confidentialComplaints}
          />
        );
      case 'admin_attendance':
        return (
          <SupervisorAttendanceView
            lang={lang}
            supervisorName={user.displayName || 'SVR Admin'}
            workers={scopedWorkers}
            attendance={scopedAttendance}
            onPunchAttendance={(input) =>
              runAction(
                () => punchWorkerAttendance(input),
                lang === 'hi'
                  ? `${input.worker.fullName} की हाजिरी अपडेट हो गई — Labour ऐप में लाइव दिखेगी।`
                  : `Saved punch for ${input.worker.fullName} — synced live to SVR Labour.`
              )
            }
          />
        );
      case 'admin_approvals':
        return (
          <SupervisorApprovalsView
            lang={lang}
            workers={scopedWorkers}
            requests={scopedRequests}
            complaints={scopedComplaints}
            teamLeaves={scopedTeamLeaves}
            onProcessRequest={(input) =>
              runAction(
                () => processWorkerRequest(input),
                lang === 'hi'
                  ? 'आवेदन अपडेट हुआ और वर्कर को सूचना भेजी गई।'
                  : 'Request updated and synced live.'
              )
            }
            actorLabel={user.email || 'Admin'}
            onResolveComplaint={(input) =>
              runAction(
                () =>
                  resolveWorkerComplaint({
                    ...input,
                    siteId:
                      input.complaint.siteId ||
                      workerSiteMap.get(input.complaint.ownerId) ||
                      'site_sector18_plant',
                  }),
                lang === 'hi' ? 'शिकायत अपडेट हो गई।' : 'Complaint updated.'
              )
            }
          />
        );
      case 'admin_safety':
        return (
          <SupervisorSafetyView
            lang={lang}
            workers={scopedWorkers}
            requests={scopedRequests}
            onProcessRequest={(input) =>
              runAction(
                () => processWorkerRequest(input),
                lang === 'hi'
                  ? '4-अंकीय OTP जारी कर वर्कर के ऐप में भेजा गया।'
                  : 'Safety PPE marked ready and 4-digit OTP dispatched.'
              )
            }
          />
        );
      case 'admin_crew':
        return (
          <AdminCrewView
            lang={lang}
            defaultSiteId={selectedSiteId === 'all' ? 'site_sector18_plant' : selectedSiteId}
            defaultSiteName={activeSiteName}
            workers={scopedWorkers}
            roster={scopedRoster}
            onAddRosterWorker={(input) =>
              runAction(
                () => saveSiteRosterWorker(input),
                lang === 'hi' ? 'वर्कर साइट रोस्टर में जुड़ गया।' : 'Worker pre-registered on site roster.'
              )
            }
            onRemoveRosterWorker={(email) =>
              runAction(
                () => removeSiteRosterEntry(email),
                lang === 'hi' ? 'रोस्टर एंट्री हटाई गई।' : 'Roster entry removed.'
              )
            }
            onUpdateWorkerFull={(workerId, updates) =>
              runAction(
                () => adminUpdateWorkerAssignment(workerId, updates),
                lang === 'hi' ? 'वर्कर विवरण व साइट अपडेट हो गई।' : 'Worker assignment updated live.'
              )
            }
            onExportCrewCsv={handleExportCrewCsv}
          />
        );
      case 'admin_salary':
        return (
          <SupervisorSalaryView
            lang={lang}
            workers={scopedWorkers}
            attendance={scopedAttendance}
            requests={scopedRequests}
            salarySlips={scopedSalarySlips}
            onExportCsv={handleExportPayrollCsv}
            onPublishSlip={(input) =>
              runAction(
                () => publishSalarySlip(input),
                lang === 'hi'
                  ? 'सैलरी स्लिप जारी हो गई — वर्कर के ऐप में लाइव दिखेगी।'
                  : 'Salary slip published live to SVR Labour.'
              )
            }
          />
        );
      case 'admin_chat':
        return (
          <SiteChatView
            lang={lang}
            siteId={selectedSiteId === 'all' ? (availableSites[0]?.id || 'site_sector18_plant') : selectedSiteId}
            siteName={
              availableSites.find((s) => s.id === selectedSiteId)?.name ||
              availableSites[0]?.name ||
              'SVR Sector 18 Industrial Plant'
            }
            senderName={user.displayName || 'SVR Admin'}
            senderRole="admin"
            availableSites={availableSites}
            onSelectSite={(nextId) => setSelectedSiteId(nextId)}
          />
        );
      case 'admin_supervisors':
        return (
          <AdminSupervisorsView
            lang={lang}
            adminEmail={user.email || ''}
            supervisors={supervisors}
            workers={workers}
            requests={requests}
            onSaveSupervisor={(input) =>
              runAction(
                () => saveSupervisorAssignment(input),
                lang === 'hi' ? 'सुपरवाइजर असाइनमेंट सेव हो गया।' : 'Supervisor assignment saved.'
              )
            }
          />
        );
      case 'admin_confidential':
        return (
          <AdminConfidentialVaultView
            lang={lang}
            confidentialComplaints={confidentialComplaints}
            onUpdateConfidential={(id, status, officerNote) =>
              runAction(
                () => updateConfidentialStatus(id, status, officerNote),
                lang === 'hi' ? 'गोपनीय शिकायत स्थिति अपडेट हुई।' : 'Confidential complaint updated.'
              )
            }
          />
        );
      case 'admin_sla_audit':
        return (
          <AdminSlaAndAuditView
            lang={lang}
            adminEmail={user.email || 'admin'}
            workers={scopedWorkers}
            attendance={scopedAttendance}
            requests={scopedRequests}
            complaints={scopedComplaints}
            confidentialComplaints={confidentialComplaints}
            onProcessRequest={(input) =>
              runAction(
                () => processWorkerRequest(input),
                lang === 'hi'
                  ? 'एडमिन टेकओवर के साथ अनुरोध अपडेट हुआ।'
                  : 'Request updated via Admin takeover.'
              )
            }
            onEscalateRequest={(req) =>
              runAction(
                () =>
                  processWorkerRequest({
                    worker: workers.find((w) => w.ownerId === req.ownerId),
                    request: req,
                    nextStatus: 'escalated',
                    adminNote: `[FWD:ADMIN] Auto-escalated by SLA engine (unforwarded past deadline).`,
                  }),
                lang === 'hi'
                  ? 'ओवरड्यू अनुरोध एडमिन को एस्केलेट हुआ।'
                  : 'Overdue request escalated to Admin.'
              )
            }
          />
        );
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-100">
        <p className="text-lg font-bold tracking-tight text-[#0F1B2D]">{t.adminBrand}</p>
        <p className="text-xs text-slate-500 mt-0.5">{user.email}</p>
      </div>

      <div className="px-4 pt-3">
        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
          {lang === 'hi' ? 'साइट फ़िल्टर' : 'Site Scope'}
        </label>
        <select
          value={selectedSiteId}
          onChange={(e) => setSelectedSiteId(e.target.value)}
          className="w-full h-9 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-mono text-slate-800"
        >
          <option value="all">
            {lang === 'hi' ? 'सभी साइट्स (All Sites)' : 'All Sites'} ({workers.length})
          </option>
          {availableSites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id}
            </option>
          ))}
        </select>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.titleEn}>
            <p className="px-3 text-xs font-semibold text-slate-400 mb-1.5">
              {lang === 'hi' ? group.titleHi : group.titleEn}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between gap-2.5 text-sm font-medium transition-colors cursor-pointer ${
                        active ? 'bg-[#0F1B2D] text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${active ? 'text-amber-400' : 'text-slate-500'}`}
                        />
                        <span className="truncate">{getModuleLabel(item.id, lang)}</span>
                      </span>
                      {item.badge && item.badge > 0 ? (
                        <span
                          className={`text-xs font-mono font-bold tabular-nums ${
                            active ? 'text-amber-300' : 'text-amber-700'
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-100 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            onSwitchToSupervisorView();
          }}
          className="w-full min-h-[38px] px-3 rounded-xl flex items-center gap-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          <UserCheck className="w-3.5 h-3.5 text-amber-700" />
          <span>{lang === 'hi' ? 'SVR Supervisor व्यू' : 'Open Supervisor View'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            onSwitchToWorkerView();
          }}
          className="w-full min-h-[38px] px-3 rounded-xl flex items-center gap-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          <Building2 className="w-3.5 h-3.5 text-slate-500" />
          <span>{lang === 'hi' ? 'SVR Labour व्यू' : 'Open Worker View'}</span>
        </button>
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <LanguageSwitcher lang={lang} onSelectLang={chooseLang} fullWidth />
          </div>
          <ThemeToggle compact />
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-[38px] px-3 rounded-xl flex items-center gap-2 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{t.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex">
      {/* Desktop 260px Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 bg-white border-r border-slate-200/90 sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col pt-safe pb-safe">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-[calc(max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px))+0.75rem)] min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Breadcrumb Header (single-row top bar contract) */}
        <header className="hidden lg:flex h-16 px-8 bg-white border-b border-slate-200/90 items-center justify-between gap-8 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-semibold text-slate-500 whitespace-nowrap">
              {t.adminBrand}
            </span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-[#0F1B2D] truncate">
              {getModuleLabel(activeModule, lang)}
            </span>
          </div>
          <div className="shrink-0 flex items-center gap-2.5">
            <ThemeToggle compact />
            <LanguageSwitcher lang={lang} onSelectLang={chooseLang} />
            <button
              type="button"
              onClick={
                activeModule === 'admin_salary'
                  ? handleExportPayrollCsv
                  : activeModule === 'admin_crew'
                    ? handleExportCrewCsv
                    : handleExportAttendanceCsv
              }
              className="min-h-[38px] px-4 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {activeModule === 'admin_salary'
                  ? lang === 'hi'
                    ? 'पेरोल CSV'
                    : 'Export Payroll CSV'
                  : activeModule === 'admin_crew'
                    ? lang === 'hi'
                      ? 'क्रू CSV'
                      : 'Export Crew CSV'
                    : lang === 'hi'
                      ? 'हाजिरी CSV'
                      : 'Export Attendance CSV'}
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 pt-safe bg-white/95 backdrop-blur-md border-b border-slate-200/90 no-print">
          <div className="h-14 px-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-800 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-base font-semibold text-[#0F1B2D] truncate">
              {getModuleLabel(activeModule, lang)}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <ThemeToggle compact />
              <LanguageSwitcher lang={lang} onSelectLang={chooseLang} />
            </div>
          </div>
        </header>

        <NetworkStatusBar lang={lang} />

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {renderModule()}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Admin navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 grid grid-cols-5 items-center min-h-16 pt-1 pb-safe no-print"
      >
        {bottomTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeModule === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.id)}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#0F1B2D]' : 'text-slate-500'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-amber-600' : 'text-slate-500'}`} />
              <span className="truncate max-w-[68px]">{getModuleLabel(tab.id, lang)}</span>
              {tab.badge && tab.badge > 0 ? (
                <span className="absolute top-1 right-3 text-[10px] font-mono font-bold text-amber-700">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            !bottomTabs.some((b) => b.id === activeModule) ? 'text-[#0F1B2D]' : 'text-slate-500'
          }`}
        >
          <LayoutGrid
            className={`w-5 h-5 ${
              !bottomTabs.some((b) => b.id === activeModule) ? 'text-amber-600' : 'text-slate-500'
            }`}
          />
          <span>{t.more}</span>
        </button>
      </nav>

      <ToastNotice notice={notice} onClose={() => setNotice(null)} />
    </div>
  );
}
