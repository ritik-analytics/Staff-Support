import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Banknote,
  Bell,
  Building2,
  CalendarCheck,
  CalendarOff,
  ChevronRight,
  Download,
  FileBarChart2,
  FileText,
  GitPullRequest,
  HardHat,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  MessageSquareWarning,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { APP_TEXT, getModuleLabel } from '../../lib/i18n';
import { formatFriendlyError } from '../../lib/firebase';
import { isPendingOnboarding } from '../../lib/onboardingApproval';
import {
  adminSetWorkerActiveStatus,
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
import { AdminAttendanceMatrixView } from './AdminAttendanceMatrixView';
import { AdminBulkPayrollView } from './AdminBulkPayrollView';
import { AdminSitesView } from './AdminSitesView';
import { AdminDocsVaultView } from './AdminDocsVaultView';
import { AdminRolesView } from './AdminRolesView';
import {
  AdminAdvanceMoneyView,
  AdminComplaintsHubView,
  AdminHrManagementView,
  AdminLeaveManagementView,
  AdminLiveMonitoringView,
  AdminNotificationsView,
  AdminReportsView,
  AdminSystemSettingsView,
} from './AdminExtraModules';
import { AdminConfidentialVaultView, AdminSupervisorsView } from './AdminGovernanceViews';
import { AdminSlaAndAuditView } from './AdminSlaAndAuditView';
import { AdminPpeInventoryPanel } from './AdminV3Enhancements';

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
  const [globalSearch, setGlobalSearch] = useState('');
  const [addLabourTick, setAddLabourTick] = useState(0);
  const [attendanceSubTab, setAttendanceSubTab] = useState<'matrix' | 'daily'>('matrix');
  const [payrollSubTab, setPayrollSubTab] = useState<'bulk' | 'single'>('bulk');
  const [safetySubTab, setSafetySubTab] = useState<'requests' | 'inventory'>('requests');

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

  const pendingAdvanceCount = scopedRequests.filter(
    (r) =>
      (r.requestType === 'advance' || r.requestType === 'urgent_money') &&
      ['pending', 'escalated'].includes(r.status)
  ).length;
  const pendingLeaveCount = scopedRequests.filter(
    (r) => r.requestType === 'leave' && ['pending', 'escalated'].includes(r.status)
  ).length;
  const openComplaintsTotal =
    scopedComplaints.filter((c) => c.status !== 'resolved').length + openConfidentialCount;

  const navGroups: Array<{
    titleEn: string;
    titleHi: string;
    items: Array<{ id: AdminModuleId; icon: typeof LayoutGrid; badge?: number }>;
  }> = [
    {
      titleEn: 'Overview',
      titleHi: 'ओवरव्यू',
      items: [{ id: 'admin_overview', icon: LayoutGrid }],
    },
    {
      titleEn: 'People',
      titleHi: 'लोग व स्टाफ',
      items: [
        { id: 'admin_crew', icon: Users, badge: roster.filter(isPendingOnboarding).length },
        { id: 'admin_supervisors', icon: HardHat },
        { id: 'admin_hr', icon: UserCog },
      ],
    },
    {
      titleEn: 'Operations',
      titleHi: 'संचालन',
      items: [
        { id: 'admin_sites', icon: Building2 },
        { id: 'admin_attendance_matrix', icon: CalendarCheck },
        { id: 'admin_leaves', icon: CalendarOff, badge: pendingLeaveCount },
      ],
    },
    {
      titleEn: 'Finance',
      titleHi: 'वित्त व पेरोल',
      items: [
        { id: 'admin_bulk_payroll', icon: Wallet },
        { id: 'admin_advance_money', icon: Banknote, badge: pendingAdvanceCount },
      ],
    },
    {
      titleEn: 'Safety',
      titleHi: 'सुरक्षा व शिकायतें',
      items: [
        { id: 'admin_safety', icon: ShieldCheck, badge: pendingSafetyCount },
        { id: 'admin_complaints', icon: MessageSquareWarning, badge: openComplaintsTotal },
      ],
    },
    {
      titleEn: 'Workflow',
      titleHi: 'स्वीकृति व सूचनाएं',
      items: [
        { id: 'admin_approvals', icon: GitPullRequest, badge: pendingApprovalsCount },
        { id: 'admin_notifications', icon: Bell },
      ],
    },
    {
      titleEn: 'Monitoring',
      titleHi: 'मॉनिटरिंग',
      items: [{ id: 'admin_live_monitoring', icon: MapPin }],
    },
    {
      titleEn: 'Insights',
      titleHi: 'रिपोर्ट्स',
      items: [{ id: 'admin_reports', icon: FileBarChart2 }],
    },
    {
      titleEn: 'Governance',
      titleHi: 'गवर्नेंस व सेटिंग्स',
      items: [
        { id: 'admin_sla_audit', icon: FileText },
        { id: 'admin_settings', icon: Settings },
      ],
    },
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
            onOpenAddLabour={() => {
              navigate('admin_crew');
              setAddLabourTick((n) => n + 1);
            }}
            workers={scopedWorkers}
            roster={scopedRoster}
            attendance={scopedAttendance}
            requests={scopedRequests}
            complaints={scopedComplaints}
            supervisors={supervisors}
            confidentialComplaints={confidentialComplaints}
            salarySlips={scopedSalarySlips}
          />
        );
      case 'admin_attendance_matrix':
      case 'admin_attendance':
        return (
          <div className="space-y-4">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs no-print">
              <button
                type="button"
                onClick={() => setAttendanceSubTab('matrix')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  attendanceSubTab === 'matrix'
                    ? 'bg-[#0F1B2D] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'hi' ? 'मासिक हाजिरी शीट' : 'Monthly Sheet'}
              </button>
              <button
                type="button"
                onClick={() => setAttendanceSubTab('daily')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  attendanceSubTab === 'daily'
                    ? 'bg-[#0F1B2D] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'hi' ? 'दैनिक हाजिरी व पंच' : 'Daily Attendance'}
              </button>
            </div>
            {attendanceSubTab === 'matrix' ? (
              <AdminAttendanceMatrixView
                lang={lang}
                workers={scopedWorkers}
                attendance={scopedAttendance}
                supervisorName={user.displayName || 'SVR Admin'}
                onPunchAttendance={(input) =>
                  runAction(
                    () =>
                      punchWorkerAttendance({
                        worker: input.worker,
                        date: input.date,
                        status: input.status,
                        punchIn: input.punchIn,
                        punchOut: input.punchOut,
                        dutyHours: input.dutyHours,
                        otHours: input.otHours,
                        supervisorName: input.punchedBy,
                      }),
                    lang === 'hi'
                      ? `${input.worker.fullName} की हाजिरी अपडेट हो गई।`
                      : `Saved ${input.status.toUpperCase()} for ${input.worker.fullName}.`
                  )
                }
              />
            ) : (
              <SupervisorAttendanceView
                lang={lang}
                supervisorName={user.displayName || 'SVR Admin'}
                workers={scopedWorkers}
                attendance={scopedAttendance}
                onPunchAttendance={(input) =>
                  runAction(
                    () => punchWorkerAttendance(input),
                    lang === 'hi'
                      ? `${input.worker.fullName} की हाजिरी अपडेट हो गई।`
                      : `Saved punch for ${input.worker.fullName}.`
                  )
                }
              />
            )}
          </div>
        );
      case 'admin_hr':
        return (
          <AdminHrManagementView
            lang={lang}
            primaryAdminEmail={user.email || 'rk9407910@gmail.com'}
            availableSites={availableSites}
            workers={scopedWorkers}
            roster={scopedRoster}
            requests={scopedRequests}
            complaints={scopedComplaints}
            onTransferWorker={(worker, targetSiteId, targetSiteName) =>
              runAction(
                () =>
                  adminUpdateWorkerAssignment(worker.ownerId, {
                    siteId: targetSiteId,
                    siteName: targetSiteName,
                    supervisorName: worker.supervisorName,
                    supervisorPhone: worker.supervisorPhone,
                    designation: worker.designation,
                    dailyWage: worker.dailyWage,
                    otRatePerHour: worker.otRatePerHour,
                    roomNumber: worker.roomNumber,
                    teamId: worker.teamId,
                    leaveBalance: worker.leaveBalance,
                  }),
                lang === 'hi'
                  ? `${worker.fullName} को ${targetSiteName} पर ट्रांसफर किया गया।`
                  : `${worker.fullName} transferred live to ${targetSiteName}.`
              )
            }
            onToggleWorkerActive={(worker, nextActive, reason) =>
              runAction(
                () => adminSetWorkerActiveStatus(worker, nextActive, reason),
                nextActive
                  ? `${worker.fullName} marked Active.`
                  : `${worker.fullName} marked Inactive / Exited.`
              )
            }
          />
        );
      case 'admin_advance_money':
        return (
          <AdminAdvanceMoneyView
            lang={lang}
            workers={scopedWorkers}
            requests={scopedRequests}
            onProcessRequest={(input) =>
              runAction(
                () =>
                  processWorkerRequest({
                    worker: input.worker,
                    request: input.request,
                    nextStatus: input.nextStatus,
                    adminNote: input.adminNote,
                  }),
                lang === 'hi'
                  ? 'एडवांस/इमरजेंसी अनुरोध अपडेट हुआ।'
                  : `Request marked ${input.nextStatus}.`
              )
            }
          />
        );
      case 'admin_leaves':
        return (
          <AdminLeaveManagementView
            lang={lang}
            workers={scopedWorkers}
            requests={scopedRequests}
            teamLeaves={scopedTeamLeaves}
            onProcessRequest={(input) =>
              runAction(
                () =>
                  processWorkerRequest({
                    worker: input.worker,
                    request: input.request,
                    nextStatus: input.nextStatus,
                    adminNote: input.adminNote,
                  }),
                lang === 'hi'
                  ? 'छुट्टी अनुरोध अपडेट हुआ।'
                  : `Leave marked ${input.nextStatus}.`
              )
            }
          />
        );
      case 'admin_complaints':
        return (
          <AdminComplaintsHubView
            lang={lang}
            workers={scopedWorkers}
            complaints={scopedComplaints}
            confidentialComplaints={confidentialComplaints}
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
            onUpdateConfidential={(id, status, officerNote) =>
              runAction(
                () => updateConfidentialStatus(id, status, officerNote),
                lang === 'hi' ? 'गोपनीय शिकायत अपडेट हुई।' : 'Confidential report updated.'
              )
            }
          />
        );
      case 'admin_notifications':
        return (
          <AdminNotificationsView
            lang={lang}
            workers={workers}
            availableSites={availableSites}
            requests={requests}
            complaints={complaints}
            confidentialComplaints={confidentialComplaints}
            salarySlips={salarySlips}
            attendance={attendance}
          />
        );
      case 'admin_live_monitoring':
        return (
          <AdminLiveMonitoringView
            lang={lang}
            workers={workers}
            attendance={attendance}
            supervisors={supervisors}
            requests={requests}
            complaints={complaints}
            availableSites={availableSites}
            selectedSiteId={selectedSiteId}
            onSelectSite={setSelectedSiteId}
            senderName={user.displayName || 'SVR Admin'}
          />
        );
      case 'admin_reports':
        return (
          <AdminReportsView
            lang={lang}
            workers={scopedWorkers}
            supervisors={supervisors}
            attendance={scopedAttendance}
            requests={scopedRequests}
            complaints={scopedComplaints}
            confidentialComplaints={confidentialComplaints}
            salarySlips={scopedSalarySlips}
            actor={user.email || 'Admin'}
          />
        );
      case 'admin_settings':
        return (
          <AdminSystemSettingsView
            lang={lang}
            onSelectLang={chooseLang}
            workers={workers}
            attendance={attendance}
            salarySlips={salarySlips}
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
          <div className="space-y-4">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs no-print">
              <button
                type="button"
                onClick={() => setSafetySubTab('requests')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  safetySubTab === 'requests' ? 'bg-[#0F1B2D] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'hi' ? 'PPE अनुरोध व OTP' : 'PPE Requests & OTP'}
              </button>
              <button
                type="button"
                onClick={() => setSafetySubTab('inventory')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  safetySubTab === 'inventory' ? 'bg-[#0F1B2D] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'hi' ? 'स्टॉक रजिस्टर व घटनाएं' : 'Stock & Incidents'}
              </button>
            </div>
            {safetySubTab === 'requests' ? (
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
            ) : (
              <AdminPpeInventoryPanel lang={lang} availableSites={availableSites} requests={scopedRequests} />
            )}
          </div>
        );
      case 'admin_crew':
        return (
          <AdminCrewView
            lang={lang}
            defaultSiteId={selectedSiteId === 'all' ? 'site_sector18_plant' : selectedSiteId}
            defaultSiteName={activeSiteName}
            availableSites={availableSites}
            externalSearch={globalSearch}
            onExternalSearchChange={setGlobalSearch}
            openAddTick={addLabourTick}
            workers={scopedWorkers}
            roster={scopedRoster}
            attendance={scopedAttendance}
            requests={scopedRequests}
            complaints={scopedComplaints}
            onOpenDocs={() => navigate('admin_docs')}
            onAddRosterWorker={(input) =>
              runAction(
                () => saveSiteRosterWorker(input),
                lang === 'hi' ? 'लेबर रोस्टर लाइव अपडेट हो गया।' : 'Labour roster saved live to Firestore.'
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
                lang === 'hi' ? 'वर्कर विवरण व साइट अपडेट हो गई।' : 'Worker profile updated live.'
              )
            }
            onToggleWorkerActive={(worker, nextActive, reason) =>
              runAction(
                () => adminSetWorkerActiveStatus(worker, nextActive, reason),
                nextActive
                  ? lang === 'hi'
                    ? `${worker.fullName} को सक्रिय (Active) किया गया।`
                    : `${worker.fullName} marked Active.`
                  : lang === 'hi'
                    ? `${worker.fullName} को निष्क्रिय (Inactive) किया गया।`
                    : `${worker.fullName} marked Inactive.`
              )
            }
            onExportCrewCsv={handleExportCrewCsv}
          />
        );
      case 'admin_sites':
        return (
          <AdminSitesView
            lang={lang}
            workers={workers}
            attendance={attendance}
            supervisors={supervisors}
            onTransferWorker={(worker, targetSiteId, targetSiteName) =>
              runAction(
                () =>
                  adminUpdateWorkerAssignment(worker.ownerId, {
                    siteId: targetSiteId,
                    siteName: targetSiteName,
                    supervisorName: worker.supervisorName,
                    supervisorPhone: worker.supervisorPhone,
                    designation: worker.designation,
                    dailyWage: worker.dailyWage,
                    otRatePerHour: worker.otRatePerHour,
                    roomNumber: worker.roomNumber,
                    teamId: worker.teamId,
                    leaveBalance: worker.leaveBalance,
                  }),
                lang === 'hi'
                  ? `${worker.fullName} को ${targetSiteName} पर ट्रांसफर किया गया।`
                  : `${worker.fullName} transferred live to ${targetSiteName}.`
              )
            }
          />
        );
      case 'admin_docs':
        return <AdminDocsVaultView lang={lang} workers={scopedWorkers} />;
      case 'admin_bulk_payroll':
      case 'admin_salary':
        return (
          <div className="space-y-4">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs no-print">
              <button
                type="button"
                onClick={() => setPayrollSubTab('bulk')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  payrollSubTab === 'bulk'
                    ? 'bg-[#0F1B2D] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'hi' ? 'बल्क पेरोल, NEFT व UTR' : 'Bulk Payroll & UTR'}
              </button>
              <button
                type="button"
                onClick={() => setPayrollSubTab('single')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  payrollSubTab === 'single'
                    ? 'bg-[#0F1B2D] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'hi' ? 'एकल सैलरी स्लिप' : 'Single Worker Slip'}
              </button>
            </div>
            {payrollSubTab === 'bulk' ? (
              <AdminBulkPayrollView
                lang={lang}
                workers={scopedWorkers}
                attendance={scopedAttendance}
                requests={scopedRequests}
                complaints={scopedComplaints}
                salarySlips={scopedSalarySlips}
                onPublishSlip={(input) =>
                  runAction(
                    () => publishSalarySlip(input),
                    lang === 'hi'
                      ? 'सैलरी स्लिप जारी हो गई।'
                      : `Salary slip saved for ${input.worker.fullName}.`
                  )
                }
              />
            ) : (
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
            )}
          </div>
        );
      case 'admin_roles':
        return (
          <AdminRolesView
            lang={lang}
            primaryAdminEmail={user.email || 'rk9407910@gmail.com'}
            availableSites={availableSites}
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
            attendance={attendance}
            availableSites={availableSites}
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
    <div className="flex flex-col h-full bg-white border-r border-slate-200 text-slate-800 select-none">
      {/* Brand Header matching screenshot */}
      <div className="px-5 h-16 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-5 h-5 text-slate-900 shrink-0" />
          <span className="text-[13px] font-extrabold tracking-wide text-slate-900 uppercase truncate">
            SVR ENGINEERING
          </span>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-200/60 shrink-0">
          Admin
        </span>
      </div>

      {/* Site Scope Selector */}
      <div className="px-4 pt-3 pb-2 border-b border-slate-100">
        <select
          value={selectedSiteId}
          onChange={(e) => setSelectedSiteId(e.target.value)}
          className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-400"
        >
          <option value="all">
            {lang === 'hi' ? 'सभी साइट्स' : 'All Sites'} ({workers.length})
          </option>
          {availableSites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Exact §19 9-Group Navigation matching Enterprise v3.0 PDF */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-3">
        {navGroups.map((group) => (
          <div key={group.titleEn}>
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              {lang === 'hi' ? group.titleHi : group.titleEn}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  activeModule === item.id ||
                  (item.id === 'admin_attendance_matrix' && activeModule === 'admin_attendance') ||
                  (item.id === 'admin_bulk_payroll' && activeModule === 'admin_salary') ||
                  (item.id === 'admin_complaints' && activeModule === 'admin_confidential') ||
                  (item.id === 'admin_hr' && (activeModule === 'admin_roles' || activeModule === 'admin_docs'));
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full min-h-[38px] px-3 rounded-xl flex items-center justify-between gap-2 text-[13px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-100 text-slate-900 font-semibold'
                          : 'text-slate-700 font-medium hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={`w-[17px] h-[17px] shrink-0 ${
                            active ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        />
                        <span className="truncate">{getModuleLabel(item.id, lang)}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {item.badge && item.badge > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-mono font-bold tabular-nums">
                            {item.badge}
                          </span>
                        ) : null}
                        <ChevronRight
                          className={`w-3.5 h-3.5 ${active ? 'text-slate-700' : 'text-slate-400'}`}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Portal Switchers & Account Footer */}
      <div className="p-3 border-t border-slate-100 space-y-2 shrink-0 bg-slate-50/70">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onSwitchToSupervisorView();
            }}
            className="h-8 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-700 flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <UserCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="truncate">{lang === 'hi' ? 'सुपरवाइजर' : 'Supervisor'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onSwitchToWorkerView();
            }}
            className="h-8 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-700 flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="truncate">{lang === 'hi' ? 'वर्कर' : 'Worker'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white border border-slate-200/80">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0">
              {(user.displayName || user.email || 'A').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'SVR Admin'}
              </p>
              <p className="text-[10px] text-slate-500 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label={t.logout}
            title={t.logout}
            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F3F5F8] flex">
      {/* Persistent Desktop/Tablet Brand Sidebar (visible at 768px+, including Android Chrome Desktop Mode) */}
      <aside className="hidden md:block w-[232px] lg:w-[260px] shrink-0 sticky top-0 h-screen no-print shadow-sm z-30">
        {renderSidebarContent()}
      </aside>

      {/* Responsive Mobile Web Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 md:hidden flex no-print">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl flex flex-col">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-3.5 z-10 h-9 w-9 flex items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      ) : null}

      {/* Main Web Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Enterprise Web Topbar */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 bg-white border-b border-slate-200 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="md:hidden h-9 w-9 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-medium text-slate-400 whitespace-nowrap">
                {lang === 'hi' ? 'डैशबोर्ड' : 'Console'}
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="font-bold text-slate-900 truncate text-sm sm:text-base">
                {getModuleLabel(activeModule, lang)}
              </h1>
              <span className="hidden xl:inline-flex items-center gap-1.5 ml-2 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[10px] font-semibold text-emerald-700 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {lang === 'hi' ? 'लाइव सिंक' : 'Live Sync'}
              </span>
            </div>
          </div>

          {/* Center Global Search Bar (Desktop) */}
          <div className="hidden md:flex flex-1 max-w-md mx-2">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  if (activeModule !== 'admin_crew' && e.target.value.trim().length > 0) {
                    setActiveModule('admin_crew');
                  }
                }}
                placeholder={
                  lang === 'hi'
                    ? 'लेबर नाम, कोड या मोबाइल खोजें...'
                    : 'Search worker name, code, mobile or site...'
                }
                className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F1B2D] focus:ring-2 focus:ring-[#0F1B2D]/10 transition-colors"
              />
            </div>
          </div>

          {/* Right Quick Actions */}
          <div className="shrink-0 flex items-center gap-2">
            <ThemeToggle compact />
            <LanguageSwitcher lang={lang} onSelectLang={chooseLang} />
            <button
              type="button"
              onClick={
                activeModule === 'admin_salary' || activeModule === 'admin_bulk_payroll'
                  ? handleExportPayrollCsv
                  : activeModule === 'admin_crew'
                    ? handleExportCrewCsv
                    : handleExportAttendanceCsv
              }
              className="hidden sm:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Export CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                navigate('admin_crew');
                setAddLabourTick((n) => n + 1);
              }}
              className="h-9 px-3.5 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              <span>{lang === 'hi' ? 'नया लेबर' : 'Add Labour'}</span>
            </button>
          </div>
        </header>

        <NetworkStatusBar lang={lang} />

        {/* Fluid Wide Web Content Canvas */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-12">
          {renderModule()}
        </main>

        {/* Subtle Web Footer */}
        <footer className="mt-auto px-4 sm:px-6 lg:px-8 py-4 border-t border-slate-200/80 bg-white/60 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>
            © {new Date().getFullYear()} SVR Engineering ·{' '}
            {lang === 'hi' ? 'एडमिन वेब कंट्रोल पोर्टल' : 'Workforce Admin Web Portal'}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            v3.1 ERP · Firebase Live Sync
          </span>
        </footer>
      </div>

      <ToastNotice notice={notice} onClose={() => setNotice(null)} />
    </div>
  );
}
