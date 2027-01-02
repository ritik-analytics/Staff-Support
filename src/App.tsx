import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  Ambulance,
  Banknote,
  Bell,
  Building2,
  CalendarDays,
  ChevronRight,
  Clock,
  CreditCard,
  HardHat,
  HelpCircle,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquareWarning,
  ShieldAlert,
  User as UserIcon,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { auth, formatFriendlyError, googleProvider } from './lib/firebase';
import {
  cancelPendingRequest,
  confirmSafetyOtp,
  createConfidentialComplaint,
  createGeneralComplaint,
  createWorkerRequest,
  ensureWorkerProfile,
  OnboardingGateError,
  escalateGeneralComplaint,
  escalateWorkerRequest,
  markNotificationRead,
  seedStarterSiteData,
  subscribeWorkerWorkspace,
  updatePreferredLang,
} from './lib/dataService';
import { isAdminEmail } from './lib/supervisorService';
import { APP_TEXT, getModuleLabel } from './lib/i18n';
import { NetworkStatusBar } from './components/ui/NetworkStatusBar';
import type {
  AppFlavor,
  AttendanceRecord,
  ConfidentialComplaint,
  Lang,
  ModuleId,
  PortalMode,
  SalarySlip,
  TeamLeaveSlot,
  WorkerComplaint,
  WorkerNotification,
  WorkerProfile,
  WorkerRequest,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen, VerifyEmailScreen } from './components/LoginScreen';
import { AdminShell } from './components/admin/AdminShell';
import { SupervisorShell } from './components/supervisor/SupervisorShell';
import { LanguageSwitcher, ToastNotice } from './components/ui/Primitives';
import { ThemeToggle } from './components/ui/ThemeToggle';
import { SiteChatView } from './components/views/SiteChatView';
import { HomeView } from './components/views/HomeView';
import { ProfileView } from './components/views/ProfileView';
import { AttendanceView } from './components/views/AttendanceView';
import { SalaryView } from './components/views/SalaryView';
import { MoneyRequestsView } from './components/views/MoneyRequestsView';
import { LeaveView } from './components/views/LeaveView';
import { SafetyPpeView } from './components/views/SafetyPpeView';
import { ComplaintsView } from './components/views/ComplaintsView';
import {
  DocumentsView,
  HelpSupportView,
  MedicalView,
  NotificationsView,
  RoomView,
  SiteInfoView,
} from './components/views/MoreModulesViews';

const APP_FLAVOR: AppFlavor =
  import.meta.env.VITE_APP_FLAVOR === 'admin'
    ? 'admin'
    : import.meta.env.VITE_APP_FLAVOR === 'supervisor'
      ? 'supervisor'
      : 'labour';

const NAV_GROUPS: Array<{
  titleEn: string;
  titleHi: string;
  items: Array<{ id: ModuleId; icon: typeof Home }>;
}> = [
  {
    titleEn: 'Daily Work',
    titleHi: 'दैनिक कार्य',
    items: [
      { id: 'home', icon: Home },
      { id: 'attendance', icon: Clock },
      { id: 'salary', icon: Wallet },
      { id: 'profile', icon: UserIcon },
    ],
  },
  {
    titleEn: 'Money & Leave',
    titleHi: 'पैसा व छुट्टी',
    items: [
      { id: 'advance', icon: Banknote },
      { id: 'urgent_money', icon: Zap },
      { id: 'leave', icon: CalendarDays },
    ],
  },
  {
    titleEn: 'Safety & Support',
    titleHi: 'सुरक्षा व सहायता',
    items: [
      { id: 'safety', icon: HardHat },
      { id: 'complaints', icon: MessageSquareWarning },
      { id: 'medical', icon: Ambulance },
      { id: 'room', icon: Building2 },
    ],
  },
  {
    titleEn: 'Info & Account',
    titleHi: 'जानकारी व खाता',
    items: [
      { id: 'site', icon: LayoutGrid },
      { id: 'notifications', icon: Bell },
      { id: 'site_chat', icon: MessageCircle },
      { id: 'documents', icon: CreditCard },
      { id: 'help', icon: HelpCircle },
    ],
  },
];

function WorkforceAppInner() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [portalMode, setPortalMode] = useState<PortalMode>(APP_FLAVOR);
  const [profile, setProfile] = useState<WorkerProfile | null>(null);
  const [onboardingGate, setOnboardingGate] = useState<OnboardingGateError | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [salarySlips, setSalarySlips] = useState<SalarySlip[]>([]);
  const [requests, setRequests] = useState<WorkerRequest[]>([]);
  const [complaints, setComplaints] = useState<WorkerComplaint[]>([]);
  const [confidentialComplaints, setConfidentialComplaints] = useState<ConfidentialComplaint[]>([]);
  const [notifications, setNotifications] = useState<WorkerNotification[]>([]);
  const [teamLeaves, setTeamLeaves] = useState<TeamLeaveSlot[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [activeModule, setActiveModule] = useState<ModuleId>('home');
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = window.localStorage.getItem('svr_preferred_lang');
      return saved === 'en' || saved === 'hi' ? saved : 'hi';
    } catch {
      return 'hi';
    }
  });
  const langLockedByUserRef = useRef<boolean>((() => {
    try {
      const saved = window.localStorage.getItem('svr_preferred_lang');
      return saved === 'en' || saved === 'hi';
    } catch {
      return false;
    }
  })());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (APP_FLAVOR === 'supervisor' || portalMode === 'supervisor') {
      document.title = 'SVR Supervisor – Site Sync Portal';
    } else if (portalMode === 'admin') {
      document.title = 'SVR Admin Command Center';
    } else {
      document.title = 'SVR Engineering – Labour Support Portal';
    }
  }, [portalMode]);

  const showNotice = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  const bootstrapWorkerProfile = useCallback(async (activeUser: User) => {
    setLoadingData(true);
    try {
      const p = await ensureWorkerProfile(activeUser);
      setOnboardingGate(null);
      setProfile(p);
      if (!langLockedByUserRef.current && (p.preferredLang === 'en' || p.preferredLang === 'hi')) {
        setLang(p.preferredLang);
      }
    } catch (e) {
      if (e instanceof OnboardingGateError) {
        setProfile(null);
        setOnboardingGate(e);
      } else {
        throw e;
      }
    } finally {
      setLoadingData(false);
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setOnboardingGate(null);
        setAttendance([]);
        setSalarySlips([]);
        setRequests([]);
        setComplaints([]);
        setConfidentialComplaints([]);
        setNotifications([]);
        setTeamLeaves([]);
        setPortalMode(APP_FLAVOR);
        setAuthReady(true);
        return;
      }
      if (!nextUser.emailVerified) {
        setProfile(null);
        setLoadingData(false);
        setAuthReady(true);
        return;
      }
      if (APP_FLAVOR === 'admin') {
        setPortalMode('admin');
        setLoadingData(false);
        setAuthReady(true);
        return;
      }
      if (APP_FLAVOR === 'supervisor') {
        setPortalMode('supervisor');
        setLoadingData(false);
        setAuthReady(true);
        return;
      }
      if (isAdminEmail(nextUser.email)) {
        setPortalMode('admin');
        setLoadingData(false);
        setAuthReady(true);
        return;
      }
      setPortalMode('labour');
      await bootstrapWorkerProfile(nextUser);
    });
    return unsub;
  }, [bootstrapWorkerProfile]);

  useEffect(() => {
    if (
      portalMode === 'labour' &&
      user?.emailVerified &&
      !profile &&
      !onboardingGate &&
      !loadingData
    ) {
      void bootstrapWorkerProfile(user);
    }
  }, [portalMode, user, profile, onboardingGate, loadingData, bootstrapWorkerProfile]);

  const activeWorkerUid =
    portalMode === 'labour' &&
    user?.emailVerified &&
    profile?.ownerId
      ? user.uid
      : '';
  const activeWorkerTeamId = profile?.teamId || '';

  useEffect(() => {
    if (!activeWorkerUid) return;
    return subscribeWorkerWorkspace(activeWorkerUid, activeWorkerTeamId, {
      onProfile: (nextProfile) => {
        setProfile(nextProfile);
        if (
          !langLockedByUserRef.current &&
          (nextProfile.preferredLang === 'en' || nextProfile.preferredLang === 'hi')
        ) {
          setLang(nextProfile.preferredLang);
        }
      },
      onAttendance: setAttendance,
      onSalarySlips: setSalarySlips,
      onRequests: setRequests,
      onComplaints: setComplaints,
      onConfidentialComplaints: setConfidentialComplaints,
      onNotifications: setNotifications,
      onTeamLeaves: setTeamLeaves,
    });
  }, [activeWorkerUid, activeWorkerTeamId]);

  const handleSelectLang = async (next: Lang) => {
    langLockedByUserRef.current = true;
    setLang(next);
    try {
      window.localStorage.setItem('svr_preferred_lang', next);
    } catch {
      // Ignore storage quota errors
    }
    if (user && profile && portalMode === 'labour') {
      setProfile((prev) => (prev ? { ...prev, preferredLang: next } : prev));
      try {
        await updatePreferredLang(user.uid, next);
      } catch (err) {
        console.warn('Could not sync preferredLang to Firestore (local preference preserved):', err);
      }
    }
  };

  const handleToggleLang = () => {
    void handleSelectLang(lang === 'hi' ? 'en' : 'hi');
  };

  const handleGoogleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const handleEmailSignUp = async (fullName: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (fullName.trim()) {
      await updateProfile(cred.user, { displayName: fullName.trim() });
    }
    await sendEmailVerification(cred.user);
    setUser(cred.user);
  };

  const handlePasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const handleCheckVerified = async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    const refreshed = auth.currentUser;
    if (refreshed && refreshed.emailVerified) {
      await refreshed.getIdToken(true);
      setUser(refreshed);
      if (APP_FLAVOR === 'admin') {
        setPortalMode('admin');
        setAuthReady(true);
      } else if (APP_FLAVOR === 'supervisor') {
        setPortalMode('supervisor');
        setAuthReady(true);
      } else if (isAdminEmail(refreshed.email)) {
        setPortalMode('admin');
        setAuthReady(true);
      } else {
        setPortalMode('labour');
        await bootstrapWorkerProfile(refreshed);
      }
      return true;
    }
    return false;
  };

  const handleResendVerification = async () => {
    const current = auth.currentUser;
    if (!current) return;
    await sendEmailVerification(current);
  };

  const handleLogout = async () => {
    setDrawerOpen(false);
    await signOut(auth);
  };

  const handleSeedSample = async () => {
    if (!profile || profile.sampleSeeded) return;
    setSeeding(true);
    try {
      await seedStarterSiteData(profile);
      setProfile({ ...profile, sampleSeeded: true });
      showNotice(APP_TEXT[lang].sampleLoaded, 'success');
    } catch (e) {
      showNotice(`${APP_TEXT[lang].errorPrefix} ${formatFriendlyError(e, lang)}`, 'error');
    } finally {
      setSeeding(false);
    }
  };

  const navigate = (id: ModuleId) => {
    setActiveModule(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const t = APP_TEXT[lang];
  const isAdmin = isAdminEmail(user?.email);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-slate-600">{t.loading}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        lang={lang}
        flavor={APP_FLAVOR}
        onToggleLang={handleToggleLang}
        onSelectLang={handleSelectLang}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onPasswordReset={handlePasswordReset}
      />
    );
  }

  if (!user.emailVerified) {
    return (
      <VerifyEmailScreen
        lang={lang}
        flavor={APP_FLAVOR}
        email={user.email || ''}
        onToggleLang={handleToggleLang}
        onSelectLang={handleSelectLang}
        onCheckVerified={handleCheckVerified}
        onResend={handleResendVerification}
        onLogout={handleLogout}
      />
    );
  }

  if ((APP_FLAVOR === 'admin' || isAdmin) && portalMode === 'admin') {
    return (
      <AdminShell
        user={user}
        lang={lang}
        onToggleLang={handleToggleLang}
        onSelectLang={handleSelectLang}
        onLogout={handleLogout}
        onSwitchToSupervisorView={() => setPortalMode('supervisor')}
        onSwitchToWorkerView={() => setPortalMode('labour')}
      />
    );
  }

  if (APP_FLAVOR === 'supervisor' || (isAdmin && portalMode === 'supervisor')) {
    return (
      <SupervisorShell
        user={user}
        lang={lang}
        onToggleLang={handleToggleLang}
        onSelectLang={handleSelectLang}
        onLogout={handleLogout}
        onSwitchToAdminView={
          isAdmin ? () => setPortalMode('admin') : undefined
        }
        onSwitchToWorkerView={
          APP_FLAVOR !== 'supervisor' ? () => setPortalMode('labour') : undefined
        }
      />
    );
  }

  if (!loadingData && onboardingGate) {
    const isRejected = onboardingGate.status === 'rejected';
    const entry = onboardingGate.entry;
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4 text-center shadow-sm">
          <div
            className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
              isRejected ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            {isRejected ? <ShieldAlert className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {isRejected
                ? lang === 'hi'
                  ? 'प्रोफ़ाइल स्वीकृत नहीं हुआ'
                  : 'Profile Not Approved'
                : lang === 'hi'
                  ? 'एडमिन स्वीकृति प्रतीक्षित है'
                  : 'Pending Admin Approval'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
              {isRejected
                ? lang === 'hi'
                  ? 'आपके सुपरवाइजर द्वारा भेजा गया प्रोफ़ाइल अभी एडमिन द्वारा अस्वीकृत किया गया है। कृपया अपने सुपरवाइजर या एडमिन से संपर्क करें।'
                  : 'Your new worker profile submitted by the site supervisor was rejected by Admin. Please contact your supervisor or Admin.'
                : lang === 'hi'
                  ? 'सुपरवाइजर ने आपका प्रोफ़ाइल बना दिया है। जैसे ही एडमिन इसे स्वीकृत (Approve) करेंगे, आपका SVR Labour ऐप चालू हो जाएगा।'
                  : 'Your site supervisor has submitted your profile. Your SVR Labour account will activate as soon as Admin approves it.'}
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-left text-xs space-y-1">
            <p><span className="text-slate-500">{lang === 'hi' ? 'नाम:' : 'Name:'}</span> <strong>{entry.fullName}</strong></p>
            <p><span className="text-slate-500">{lang === 'hi' ? 'आईडी:' : 'Code:'}</span> <strong className="font-mono">{entry.employeeCode}</strong></p>
            <p><span className="text-slate-500">{lang === 'hi' ? 'साइट:' : 'Site:'}</span> <strong>{entry.siteName}</strong></p>
            <p><span className="text-slate-500">{lang === 'hi' ? 'पद:' : 'Role:'}</span> <strong>{entry.designation}</strong></p>
            <p><span className="text-slate-500">{lang === 'hi' ? 'सुपरवाइजर:' : 'Supervisor:'}</span> <strong>{entry.supervisorName}</strong></p>
            {isRejected && onboardingGate.reason ? (
              <p className="text-red-700 font-semibold pt-1">
                {lang === 'hi' ? 'कारण:' : 'Reason:'} {onboardingGate.reason}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => user && void bootstrapWorkerProfile(user)}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-sm font-semibold cursor-pointer"
            >
              {lang === 'hi' ? 'स्थिति दोबारा जांचें' : 'Check Approval Status'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-slate-800 text-sm font-medium cursor-pointer"
            >
              {t.logout}
            </button>
          </div>
          <div className="pt-1 flex justify-center">
            <LanguageSwitcher lang={lang} onSelectLang={handleSelectLang} />
          </div>
        </div>
      </div>
    );
  }

  if (loadingData || !profile) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-slate-600">{t.loading}</p>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<unknown>, successMsg?: string) => {
    try {
      await fn();
      showNotice(successMsg || t.requestSent, 'success');
    } catch (e) {
      showNotice(
        `${t.errorPrefix} ${formatFriendlyError(e, lang)}`,
        'error'
      );
      throw e;
    }
  };

  const renderModule = () => {
    switch (activeModule) {
      case 'home':
        return (
          <HomeView
            lang={lang}
            profile={profile}
            attendance={attendance}
            salarySlips={salarySlips}
            requests={requests}
            notifications={notifications}
            onNavigate={navigate}
            onSeedSample={handleSeedSample}
            seeding={seeding}
          />
        );
      case 'profile':
        return (
          <ProfileView
            lang={lang}
            profile={profile}
            userEmail={user.email || ''}
            requests={requests}
            onSubmitEditRequest={(field, reason) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'profile_edit',
                  title: `Profile Edit: ${field}`,
                  category: field,
                  reason,
                  slaHours: 48,
                })
              )
            }
          />
        );
      case 'attendance':
        return (
          <AttendanceView
            lang={lang}
            profile={profile}
            attendance={attendance}
            requests={requests}
            onSubmitCorrection={(date, reason, attachmentName) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'attendance_correction',
                  title: `Attendance Correction (${date})`,
                  category: 'attendance_correction',
                  targetDate: date,
                  reason,
                  attachmentName: attachmentName || '',
                  slaHours: 24,
                })
              )
            }
            onSubmitSelfPunch={({ action, date, timeLabel, gps, attachmentName }) =>
              runAction(
                () =>
                  createWorkerRequest({
                    ownerId: user.uid,
                    siteId: profile.siteId,
                    workerName: profile.fullName,
                    teamId: profile.teamId,
                    requestType: 'attendance_correction',
                    title: `${action === 'punch_in' ? 'GPS Selfie Punch-In' : 'GPS Selfie Punch-Out'} (${timeLabel})`,
                    category: action === 'punch_in' ? 'self_punch_in' : 'self_punch_out',
                    targetDate: date,
                    reason: `${action === 'punch_in' ? 'PUNCH-IN' : 'PUNCH-OUT'} @ ${timeLabel} | Site: ${profile.siteName} | GPS: ${gps.latitude}, ${gps.longitude} (±${gps.accuracyMeters}m)`,
                    attachmentName,
                    slaHours: 4,
                  }),
                lang === 'hi'
                  ? 'GPS + सेल्फी पंच सुपरवाइजर वेरिफिकेशन हेतु भेजा गया!'
                  : 'GPS + Selfie punch submitted for supervisor verification!'
              )
            }
          />
        );
      case 'salary':
        return (
          <SalaryView
            lang={lang}
            profile={profile}
            attendance={attendance}
            salarySlips={salarySlips}
            requests={requests}
            onSubmitDispute={(monthLabel, reason) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'salary_dispute',
                  title: `Salary Dispute: ${monthLabel}`,
                  category: monthLabel,
                  reason,
                  slaHours: 48,
                })
              )
            }
          />
        );
      case 'advance':
        return (
          <MoneyRequestsView
            mode="advance"
            lang={lang}
            requests={requests}
            onCreateAdvance={(amount, reason, attachmentName) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'advance',
                  title: `Salary Advance`,
                  category: 'advance',
                  amount,
                  reason,
                  attachmentName: attachmentName || '',
                  slaHours: 4,
                })
              )
            }
            onCreateUrgent={async () => {}}
            onCancel={(id) =>
              runAction(
                () => cancelPendingRequest(user.uid, id),
                lang === 'hi' ? 'आवेदन रद्द हुआ।' : 'Request cancelled.'
              )
            }
            onEscalate={(id, note) =>
              runAction(
                () => escalateWorkerRequest(user.uid, id, note),
                lang === 'hi' ? 'एडमिन को भेजा गया।' : 'Escalated to Admin.'
              )
            }
          />
        );
      case 'urgent_money':
        return (
          <MoneyRequestsView
            mode="urgent_money"
            lang={lang}
            requests={requests}
            onCreateAdvance={async () => {}}
            onCreateUrgent={(amount, category, reason, attachmentName) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'urgent_money',
                  title: `Urgent Money (${category.replaceAll('_', ' ')})`,
                  category,
                  amount,
                  reason,
                  attachmentName: attachmentName || '',
                  isEmergency: true,
                  slaHours: 1,
                })
              )
            }
            onCancel={(id) =>
              runAction(
                () => cancelPendingRequest(user.uid, id),
                lang === 'hi' ? 'आवेदन रद्द हुआ।' : 'Request cancelled.'
              )
            }
            onEscalate={(id, note) =>
              runAction(
                () => escalateWorkerRequest(user.uid, id, note),
                lang === 'hi' ? 'एडमिन को एस्केलेट किया गया।' : 'Escalated to Admin.'
              )
            }
          />
        );
      case 'leave':
        return (
          <LeaveView
            lang={lang}
            profile={profile}
            requests={requests}
            teamLeaves={teamLeaves}
            onSubmitLeave={(date, duration, isEmergency, reason) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'leave',
                  title: isEmergency ? 'Emergency Leave' : 'Leave Request',
                  category: isEmergency ? 'emergency_leave' : 'normal_leave',
                  targetDate: date,
                  leaveDuration: duration,
                  isEmergency,
                  reason,
                  slaHours: isEmergency ? 2 : 24,
                })
              )
            }
            onCancel={(id) =>
              runAction(
                () => cancelPendingRequest(user.uid, id),
                lang === 'hi' ? 'छुट्टी आवेदन रद्द हुआ।' : 'Leave request cancelled.'
              )
            }
          />
        );
      case 'safety':
        return (
          <SafetyPpeView
            lang={lang}
            requests={requests}
            onCreateSafetyRequest={(itemKey, itemLabel, qty, reason) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'safety_ppe',
                  title: itemLabel,
                  category: itemKey,
                  quantity: qty,
                  reason,
                  slaHours: 24,
                  otpCode: String(Math.floor(1000 + Math.random() * 9000)),
                })
              )
            }
            onConfirmOtp={(id) =>
              runAction(
                () => confirmSafetyOtp(user.uid, id),
                lang === 'hi' ? 'OTP से प्राप्ति पुष्टि हो गई!' : 'Equipment receipt confirmed via OTP!'
              )
            }
            onReportNotReceived={(id) =>
              runAction(
                () =>
                  escalateWorkerRequest(
                    user.uid,
                    id,
                    'Worker reported PPE equipment not received within SLA.'
                  ),
                lang === 'hi' ? 'एडमिन को अलर्ट भेजा गया।' : 'Alert sent to Admin.'
              )
            }
          />
        );
      case 'complaints':
        return (
          <ComplaintsView
            lang={lang}
            complaints={complaints}
            confidentialComplaints={confidentialComplaints}
            onCreateGeneral={(payload) =>
              runAction(
                () =>
                  createGeneralComplaint({
                    ownerId: user.uid,
                    siteId: profile.siteId,
                    workerName: profile.fullName,
                    ...payload,
                  }),
                lang === 'hi' ? 'शिकायत दर्ज हुई।' : 'Complaint submitted.'
              )
            }
            onCreateConfidential={(payload) =>
              runAction(
                () => createConfidentialComplaint({ ownerId: user.uid, ...payload }),
                lang === 'hi'
                  ? 'गोपनीय शिकायत सीधे अधिकृत कंपनी अधिकारी को भेजी गई।'
                  : 'Confidential complaint routed directly to Authorized Officer.'
              )
            }
            onEscalateGeneral={(complaintId) =>
              runAction(
                () => escalateGeneralComplaint(user.uid, complaintId),
                lang === 'hi' ? 'शिकायत एडमिन को एस्केलेट की गई।' : 'Complaint escalated to Admin.'
              )
            }
          />
        );
      case 'medical':
        return (
          <MedicalView
            lang={lang}
            profile={profile}
            requests={requests}
            onCreateMedical={(type, reason, attachment) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'medical_emergency',
                  title: type,
                  category: type,
                  reason,
                  isEmergency: true,
                  slaHours: 1,
                  attachmentName: attachment,
                })
              )
            }
          />
        );
      case 'room':
        return (
          <RoomView
            lang={lang}
            profile={profile}
            requests={requests}
            onCreateRoomTicket={(cat, reason) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'room_facility',
                  title: cat,
                  category: cat,
                  reason,
                  slaHours: 1,
                })
              )
            }
          />
        );
      case 'site':
        return (
          <SiteInfoView
            lang={lang}
            profile={profile}
            onTransferRequest={(reason) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'site_transfer',
                  title: 'Site Transfer Request',
                  category: profile.siteId,
                  reason,
                  slaHours: 72,
                })
              )
            }
          />
        );
      case 'notifications':
        return (
          <NotificationsView
            lang={lang}
            uid={user.uid}
            notifications={notifications}
            onMarkRead={(id) =>
              runAction(
                () => markNotificationRead(user.uid, id),
                lang === 'hi' ? 'पठित चिह्नित।' : 'Marked as read.'
              )
            }
          />
        );
      case 'site_chat':
        return (
          <SiteChatView
            lang={lang}
            siteId={profile.siteId}
            siteName={profile.siteName}
            senderName={profile.fullName}
            senderRole="worker"
          />
        );
      case 'documents':
        return (
          <DocumentsView
            lang={lang}
            profile={profile}
            onDocCorrection={(reason) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'document_correction',
                  title: 'Document Correction Request',
                  category: 'documents',
                  reason,
                  slaHours: 48,
                })
              )
            }
          />
        );
      case 'help':
        return (
          <HelpSupportView
            lang={lang}
            onToggleLang={handleToggleLang}
            onSelectLang={handleSelectLang}
            onSubmitTechIssue={(reason) =>
              runAction(() =>
                createWorkerRequest({
                  ownerId: user.uid,
                  siteId: profile.siteId,
                  workerName: profile.fullName,
                  teamId: profile.teamId,
                  requestType: 'tech_support',
                  title: 'App Technical Issue',
                  category: 'tech_support',
                  reason,
                  slaHours: 24,
                })
              )
            }
            onLogout={handleLogout}
          />
        );
    }
  };

  const bottomTabs: Array<{ id: ModuleId; icon: typeof Home; label: string }> = [
    { id: 'home', icon: Home, label: t.home },
    { id: 'attendance', icon: Clock, label: t.attendance },
    { id: 'salary', icon: Wallet, label: t.salary },
    { id: 'safety', icon: HardHat, label: t.safety },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-100">
        <p className="text-lg font-bold tracking-tight text-[#0F1B2D]">{t.brand}</p>
        <p className="text-xs text-slate-500 mt-0.5">{t.appTitle}</p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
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
                        active
                          ? 'bg-[#0F1B2D] text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-400' : 'text-slate-500'}`} />
                        <span className="truncate">{getModuleLabel(item.id, lang)}</span>
                      </span>
                      {item.id === 'notifications' && unreadCount > 0 ? (
                        <span className={`text-xs font-mono tabular-nums ${active ? 'text-amber-300' : 'text-amber-700 font-semibold'}`}>
                          {unreadCount}
                        </span>
                      ) : active ? (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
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
        {isAdmin ? (
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              setPortalMode('admin');
            }}
            className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-sm font-semibold text-white bg-[#0F1B2D] hover:bg-[#1B2D47] cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>{lang === 'hi' ? 'एडमिन कमांड सेंटर' : 'Admin Command Center'}</span>
          </button>
        ) : null}
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <LanguageSwitcher lang={lang} onSelectLang={handleSelectLang} fullWidth />
          </div>
          <ThemeToggle compact />
        </div>
        <button
          type="button"
          onClick={handleLogout}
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
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200/90 sticky top-0 h-screen no-print">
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

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Bar (respects Android status bar safe area) */}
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
              {activeModule === 'home' ? t.brand : getModuleLabel(activeModule, lang)}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <ThemeToggle compact />
              <LanguageSwitcher lang={lang} onSelectLang={handleSelectLang} />
            </div>
          </div>
        </header>

        <NetworkStatusBar lang={lang} />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {renderModule()}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (5 tabs, respects gesture bar safe area) */}
      <nav
        aria-label="Primary navigation"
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
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#0F1B2D]' : 'text-slate-500'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-amber-600' : 'text-slate-500'}`} />
              <span className="truncate max-w-[68px]">{tab.label}</span>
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

export default function App() {
  return (
    <ErrorBoundary>
      <WorkforceAppInner />
    </ErrorBoundary>
  );
}
