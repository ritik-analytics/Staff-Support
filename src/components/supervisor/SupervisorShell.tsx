import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Building2,
  ClipboardCheck,
  Clock,
  Folder,
  Globe,
  HardHat,
  LayoutGrid,
  LogOut,
  Menu,
  MessageCircle,
  Receipt,
  ShieldAlert,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { APP_TEXT, getModuleLabel } from '../../lib/i18n';
import { formatFriendlyError } from '../../lib/firebase';
import {
  isAdminEmail,
  processWorkerRequest,
  publishSalarySlip,
  punchWorkerAttendance,
  removeSiteRosterEntry,
  resolveWorkerComplaint,
  saveSiteRosterWorker,
  saveSupervisorAssignment,
  subscribeAdminOverview,
  subscribeSiteWorkspace,
  subscribeSupervisorAssignment,
  updateConfidentialStatus,
  updateWorkerSiteDetails,
} from '../../lib/supervisorService';
import type {
  AttendanceRecord,
  ConfidentialComplaint,
  Lang,
  SalarySlip,
  SiteRosterEntry,
  SupervisorAssignment,
  SupervisorModuleId,
  TeamLeaveSlot,
  WorkerComplaint,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { LanguageSwitcher, ToastNotice } from '../ui/Primitives';
import { NetworkStatusBar } from '../ui/NetworkStatusBar';
import { NoticeBoardBanner } from '../ui/NoticeBoardBanner';
import { ThemeToggle } from '../ui/ThemeToggle';
import { SiteChatView } from '../views/SiteChatView';
import { SupervisorAttendanceView } from './SupervisorAttendanceView';
import { SupervisorCashbookView } from './SupervisorCashbookView';
import { SupervisorSitesView } from './SupervisorSitesView';
import { SupervisorApprovalsView } from './SupervisorApprovalsView';
import { SupervisorSafetyView } from './SupervisorSafetyView';
import { SupervisorCrewView } from './SupervisorCrewView';
import { SupervisorSalaryView } from './SupervisorSalaryView';
import { AdminConsoleView } from './AdminConsoleView';

export function SupervisorShell({
  user,
  lang,
  onToggleLang,
  onSelectLang,
  onLogout,
  onSwitchToAdminView,
  onSwitchToWorkerView,
}: {
  user: User;
  lang: Lang;
  onToggleLang: () => void;
  onSelectLang?: (next: Lang) => void;
  onLogout: () => Promise<void>;
  onSwitchToAdminView?: () => void;
  onSwitchToWorkerView?: () => void;
}) {
  const chooseLang = (next: Lang) => {
    if (onSelectLang) onSelectLang(next);
    else if (next !== lang) onToggleLang();
  };
  const isAdmin = isAdminEmail(user.email);
  const t = APP_TEXT[lang];

  const [assignment, setAssignment] = useState<SupervisorAssignment | null>(null);
  const [assignmentReady, setAssignmentReady] = useState(false);
  const [adminSiteId, setAdminSiteId] = useState('site_sector18_plant');
  const [activeModule, setActiveModule] = useState<SupervisorModuleId>(
    isAdmin ? 'sup_admin' : 'sup_attendance'
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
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
    if (!user.email) {
      setAssignment(null);
      setAssignmentReady(true);
      return;
    }
    const unsub = subscribeSupervisorAssignment(
      user.email,
      (next) => {
        setAssignment(next);
        setAssignmentReady(true);
      },
      (err) => {
        console.error(err);
        setAssignmentReady(true);
      }
    );
    return unsub;
  }, [user.email]);

  useEffect(() => {
    if (!isAdmin) return;
    return subscribeAdminOverview({
      onSupervisors: setSupervisors,
      onConfidential: setConfidentialComplaints,
      onError: (e) => {
        showNotice(
          `${t.errorPrefix} ${formatFriendlyError(e, lang)}`,
          'error'
        );
      },
    });
  }, [isAdmin, showNotice, t.errorPrefix]);

  const activeSiteId = useMemo(() => {
    if (isAdmin) return adminSiteId || 'site_sector18_plant';
    if (assignment && assignment.status === 'active') return assignment.assignedSiteId;
    return '';
  }, [isAdmin, adminSiteId, assignment]);

  const activeSiteName = useMemo(() => {
    if (assignment?.assignedSiteId === activeSiteId && assignment.assignedSiteName) {
      return assignment.assignedSiteName;
    }
    const match = supervisors.find((s) => s.assignedSiteId === activeSiteId);
    if (match?.assignedSiteName) return match.assignedSiteName;
    return 'SVR Sector 18 Industrial Plant';
  }, [assignment, supervisors, activeSiteId]);

  const supervisorDisplayName =
    assignment?.fullName || user.displayName || (isAdmin ? 'SVR Admin' : 'Site Supervisor');

  const availableSites = useMemo(() => {
    const map = new Map<string, string>();
    map.set('site_sector18_plant', 'SVR Sector 18 Industrial Plant');
    if (assignment?.assignedSiteId) {
      map.set(assignment.assignedSiteId, assignment.assignedSiteName || assignment.assignedSiteId);
    }
    supervisors.forEach((s) => {
      if (s.assignedSiteId) {
        map.set(s.assignedSiteId, s.assignedSiteName || s.assignedSiteId);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [assignment, supervisors]);

  useEffect(() => {
    if (!activeSiteId) {
      setWorkers([]);
      setRoster([]);
      setAttendance([]);
      setRequests([]);
      setComplaints([]);
      setSalarySlips([]);
      setTeamLeaves([]);
      return;
    }

    return subscribeSiteWorkspace(activeSiteId, {
      onWorkers: setWorkers,
      onRoster: setRoster,
      onAttendance: setAttendance,
      onRequests: setRequests,
      onComplaints: setComplaints,
      onSalarySlips: setSalarySlips,
      onTeamLeaves: setTeamLeaves,
      onError: (e) => {
        showNotice(
          `${t.errorPrefix} ${formatFriendlyError(e, lang)}`,
          'error'
        );
      },
    });
  }, [activeSiteId, showNotice, t.errorPrefix]);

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

  if (!assignmentReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-slate-600">{t.loading}</p>
      </div>
    );
  }

  const hasSupervisorAccess = isAdmin || (assignment !== null && assignment.status === 'active');

  if (!hasSupervisorAccess) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex flex-col pb-safe">
        <header className="w-full pt-safe bg-white border-b border-slate-200/90 sticky top-0 z-20">
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
            <span className="text-base font-bold text-[#0F1B2D]">{t.supervisorBrand}</span>
            <LanguageSwitcher lang={lang} onSelectLang={chooseLang} />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {assignment?.status === 'revoked'
                ? lang === 'hi'
                  ? 'सुपरवाइजर एक्सेस बंद है'
                  : 'Supervisor Access Revoked'
                : lang === 'hi'
                  ? 'एडमिन साइट असाइनमेंट लंबित है'
                  : 'Pending Admin Site Assignment'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {lang === 'hi'
                ? `आप ${user.email || ''} से लॉगिन हैं, लेकिन यह ईमेल अभी किसी साइट के सुपरवाइजर के रूप में सक्रिय नहीं है। कृपया Admin से अपना ईमेल व Site ID असाइन कराएं।`
                : `Signed in as ${user.email || ''}, but this email is not currently assigned as an active supervisor for any site. Ask your Admin to assign your email and Site ID.`}
            </p>
            <div className="pt-2 space-y-2.5">
              {onSwitchToWorkerView ? (
                <button
                  type="button"
                  onClick={onSwitchToWorkerView}
                  className="w-full min-h-[44px] rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold cursor-pointer"
                >
                  {lang === 'hi' ? 'SVR Labour व्यू पर जाएं' : 'Open SVR Labour View'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.logout}</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const pendingApprovalsCount =
    requests.filter((r) => r.requestType !== 'safety_ppe' && ['pending', 'escalated'].includes(r.status)).length +
    complaints.filter((c) => c.status !== 'resolved').length;
  const pendingSafetyCount = requests.filter(
    (r) => r.requestType === 'safety_ppe' && ['pending', 'escalated'].includes(r.status)
  ).length;

  const navItems: Array<{
    id: SupervisorModuleId;
    icon: typeof Clock;
    badge?: number;
  }> = [
    { id: 'sup_sites', icon: Folder },
    { id: 'sup_crew', icon: Users },
    { id: 'sup_attendance', icon: Clock },
    { id: 'sup_cashbook', icon: Wallet },
    { id: 'sup_approvals', icon: ClipboardCheck, badge: pendingApprovalsCount },
    { id: 'sup_safety', icon: HardHat, badge: pendingSafetyCount },
    { id: 'sup_salary', icon: Receipt },
    { id: 'sup_chat', icon: MessageCircle },
    ...(isAdmin ? [{ id: 'sup_admin' as const, icon: ShieldAlert }] : []),
  ];

  // Superlabor-style 4 primary tabs + More drawer trigger (5th tab)
  const bottomTabs: Array<{ id: SupervisorModuleId; icon: typeof Clock; badge?: number }> = [
    { id: 'sup_sites', icon: Folder },
    { id: 'sup_crew', icon: Users },
    { id: 'sup_attendance', icon: Clock },
    { id: 'sup_cashbook', icon: Wallet },
  ];

  const navigate = (id: SupervisorModuleId) => {
    setActiveModule(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderModule = () => {
    switch (activeModule) {
      case 'sup_sites':
        return (
          <SupervisorSitesView
            lang={lang}
            activeSiteId={activeSiteId}
            activeSiteName={activeSiteName}
            workers={workers}
            attendance={attendance}
            onOpenSiteAttendance={() => navigate('sup_attendance')}
          />
        );
      case 'sup_cashbook':
        return (
          <SupervisorCashbookView
            lang={lang}
            siteId={activeSiteId}
            siteName={activeSiteName}
          />
        );
      case 'sup_attendance':
        return (
          <SupervisorAttendanceView
            lang={lang}
            supervisorName={supervisorDisplayName}
            workers={workers}
            attendance={attendance}
            onPunchAttendance={(input) =>
              runAction(
                () => punchWorkerAttendance(input),
                lang === 'hi'
                  ? `${input.worker.fullName} की हाजिरी सेव हो गई।`
                  : `Saved attendance for ${input.worker.fullName}.`
              )
            }
          />
        );
      case 'sup_approvals':
        return (
          <SupervisorApprovalsView
            lang={lang}
            workers={workers}
            requests={requests}
            complaints={complaints}
            teamLeaves={teamLeaves}
            onProcessRequest={(input) =>
              runAction(
                () => processWorkerRequest(input),
                lang === 'hi'
                  ? 'आवेदन अपडेट हुआ और वर्कर को सूचना भेजी गई।'
                  : 'Request updated and synced live to worker app.'
              )
            }
            onResolveComplaint={(input) =>
              runAction(
                () =>
                  resolveWorkerComplaint({
                    ...input,
                    siteId: activeSiteId,
                  }),
                lang === 'hi'
                  ? 'शिकायत अपडेट हुई और वर्कर को सूचित किया गया।'
                  : 'Complaint updated and worker notified.'
              )
            }
          />
        );
      case 'sup_safety':
        return (
          <SupervisorSafetyView
            lang={lang}
            workers={workers}
            requests={requests}
            onProcessRequest={(input) =>
              runAction(
                () => processWorkerRequest(input),
                lang === 'hi'
                  ? '4-अंकीय OTP जारी कर वर्कर के ऐप में भेजा गया।'
                  : 'Safety PPE marked ready and 4-digit OTP dispatched to SVR Labour.'
              )
            }
          />
        );
      case 'sup_crew':
        return (
          <SupervisorCrewView
            lang={lang}
            siteId={activeSiteId}
            siteName={activeSiteName}
            supervisorName={supervisorDisplayName}
            supervisorEmail={user.email || ''}
            isAdmin={isAdmin}
            workers={workers}
            roster={roster}
            onAddRosterWorker={(input) =>
              runAction(
                () => saveSiteRosterWorker(input),
                lang === 'hi'
                  ? 'वर्कर साइट रोस्टर में जुड़ गया।'
                  : 'Worker added to site roster.'
              )
            }
            onRemoveRosterWorker={(email) =>
              runAction(
                () => removeSiteRosterEntry(email),
                lang === 'hi' ? 'रोस्टर एंट्री हटाई गई।' : 'Roster entry removed.'
              )
            }
            onUpdateWorkerDetails={(workerId, updates) =>
              runAction(
                () => updateWorkerSiteDetails(workerId, updates),
                lang === 'hi' ? 'वर्कर विवरण अपडेट हुआ।' : 'Worker details updated.'
              )
            }
          />
        );
      case 'sup_salary':
        return (
          <SupervisorSalaryView
            lang={lang}
            workers={workers}
            attendance={attendance}
            requests={requests}
            salarySlips={salarySlips}
            onPublishSlip={(input) =>
              runAction(
                () => publishSalarySlip(input),
                lang === 'hi'
                  ? 'सैलरी स्लिप जारी हो गई — वर्कर के ऐप में लाइव दिखेगी।'
                  : 'Salary slip published live to worker SVR Labour app.'
              )
            }
          />
        );
      case 'sup_chat':
        return (
          <SiteChatView
            lang={lang}
            siteId={activeSiteId}
            siteName={activeSiteName}
            senderName={supervisorDisplayName}
            senderRole="supervisor"
          />
        );
      case 'sup_admin':
        return (
          <AdminConsoleView
            lang={lang}
            adminEmail={user.email || ''}
            supervisors={supervisors}
            confidentialComplaints={confidentialComplaints}
            onSaveSupervisor={(input) =>
              runAction(
                () => saveSupervisorAssignment(input),
                lang === 'hi'
                  ? 'सुपरवाइजर असाइनमेंट सेव हो गया।'
                  : 'Supervisor assignment saved.'
              )
            }
            onUpdateConfidential={(id, status, officerNote) =>
              runAction(
                () => updateConfidentialStatus(id, status, officerNote),
                lang === 'hi'
                  ? 'गोपनीय शिकायत स्थिति अपडेट हुई।'
                  : 'Confidential complaint updated.'
              )
            }
          />
        );
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-100">
        <p className="text-lg font-bold tracking-tight text-[#0F1B2D]">{t.supervisorBrand}</p>
        <p className="text-xs text-slate-500 mt-0.5 truncate">{activeSiteName}</p>
        <p className="text-[11px] font-mono text-amber-700 mt-1 truncate">{activeSiteId}</p>
      </div>

      {isAdmin && availableSites.length > 0 ? (
        <div className="px-4 pt-3">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            {lang === 'hi' ? 'सक्रिय साइट चुनें (Admin)' : 'Active Site (Admin)'}
          </label>
          <select
            value={activeSiteId}
            onChange={(e) => setAdminSiteId(e.target.value)}
            className="w-full h-9 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-mono text-slate-800"
          >
            {availableSites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2.5 text-sm font-medium transition-colors cursor-pointer ${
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
      </nav>

      <div className="p-3 border-t border-slate-100 space-y-1.5">
        {onSwitchToAdminView ? (
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onSwitchToAdminView();
            }}
            className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-sm font-semibold text-white bg-[#0F1B2D] hover:bg-[#1B2D47] cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>{lang === 'hi' ? 'एडमिन कमांड सेंटर' : 'Admin Command Center'}</span>
          </button>
        ) : null}
        {onSwitchToWorkerView ? (
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onSwitchToWorkerView();
            }}
            className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-sm font-medium text-[#0F1B2D] bg-amber-50 hover:bg-amber-100 cursor-pointer"
          >
            <Building2 className="w-4 h-4 text-amber-700" />
            <span>{lang === 'hi' ? 'SVR Labour व्यू खोलें' : 'Switch to SVR Labour'}</span>
          </button>
        ) : null}
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <LanguageSwitcher lang={lang} onSelectLang={chooseLang} fullWidth />
          </div>
          <ThemeToggle compact />
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-sm font-medium text-red-700 hover:bg-red-50 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{t.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex">
      <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200/90 sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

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

      <div className="flex-1 min-w-0 flex flex-col">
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

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10 space-y-5">
          <NoticeBoardBanner lang={lang} role="supervisor" siteId={activeSiteId} />
          {renderModule()}
        </main>
      </div>

      <nav
        aria-label="Supervisor navigation"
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
