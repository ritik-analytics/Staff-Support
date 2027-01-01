import {
  ArrowRight,
  Bell,
  CalendarDays,
  HardHat,
  MessageCircle,
  MessageSquareWarning,
  Wallet,
  Zap,
  Banknote,
  Sparkles,
} from 'lucide-react';
import { SITE_HERO_BANNER_URL } from '../../lib/firebase';
import { APP_TEXT } from '../../lib/i18n';
import { loadLocalWorkerPhoto } from '../../lib/payrollConfigStore';
import type {
  AttendanceRecord,
  Lang,
  ModuleId,
  SalarySlip,
  WorkerNotification,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { formatINR, ImageWithFallback, StatusText } from '../ui/Primitives';
import { NoticeBoardBanner } from '../ui/NoticeBoardBanner';

export function HomeView({
  lang,
  profile,
  attendance,
  salarySlips,
  requests,
  notifications,
  onNavigate,
  onSeedSample,
  seeding,
}: {
  lang: Lang;
  profile: WorkerProfile;
  attendance: AttendanceRecord[];
  salarySlips: SalarySlip[];
  requests: WorkerRequest[];
  notifications: WorkerNotification[];
  onNavigate: (id: ModuleId) => void;
  onSeedSample: () => Promise<void>;
  seeding: boolean;
}) {
  const t = APP_TEXT[lang];
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonthPrefix = todayIso.slice(0, 7);
  const localPhoto = loadLocalWorkerPhoto(profile.ownerId);

  const monthAtt = attendance.filter((a) => a.date.startsWith(currentMonthPrefix));
  const monthPresent = monthAtt.filter((a) => a.status === 'present').length;
  const monthHalf = monthAtt.filter((a) => a.status === 'half_day').length;
  const monthAbsent = monthAtt.filter((a) => a.status === 'absent').length;
  const monthTotalDays = monthPresent + monthHalf * 0.5;
  const monthOtHrs = monthAtt.reduce((s, a) => s + (a.otHours || 0), 0);

  const todayAtt = attendance.find((a) => a.date === todayIso);
  const latestAtt = todayAtt || attendance[0];

  const monthAdvanceTotal = requests
    .filter(
      (r) =>
        (r.requestType === 'advance' || r.requestType === 'urgent_money') &&
        ['approved', 'confirmed', 'resolved'].includes(r.status) &&
        (r.targetDate || '').startsWith(currentMonthPrefix)
    )
    .reduce((s, r) => s + Number(r.amount || 0), 0);
  const pendingCount = requests.filter((r) => ['pending', 'ready', 'escalated'].includes(r.status)).length;
  const approvedCount = requests.filter((r) => ['approved', 'confirmed', 'resolved'].includes(r.status)).length;
  const unreadNotifications = notifications.slice(0, 3);
  const _slipRef = salarySlips[0];
  void _slipRef;

  const quickActions: Array<{
    id: ModuleId;
    label: string;
    sub: string;
    icon: typeof Wallet;
    accent?: boolean;
  }> = [
    {
      id: 'advance',
      label: t.applyAdvance,
      sub: lang === 'hi' ? 'वेतन से पहले राशि' : 'Salary advance',
      icon: Banknote,
    },
    {
      id: 'urgent_money',
      label: t.urgentMoneyAction,
      sub: lang === 'hi' ? '₹1,000–₹2,000 · 1 घंटा' : '₹1,000–₹2,000 · 1 Hr',
      icon: Zap,
      accent: true,
    },
    {
      id: 'leave',
      label: t.applyLeave,
      sub: lang === 'hi' ? `${profile.leaveBalance} शेष छुट्टियां` : `${profile.leaveBalance} days left`,
      icon: CalendarDays,
    },
    {
      id: 'safety',
      label: t.safetyRequest,
      sub: lang === 'hi' ? '24 घंटे · OTP पुष्टि' : '24 Hr · OTP pickup',
      icon: HardHat,
    },
    {
      id: 'complaints',
      label: t.reportProblem,
      sub: lang === 'hi' ? 'गोपनीय विकल्प उपलब्ध' : 'Confidential option',
      icon: MessageSquareWarning,
    },
    {
      id: 'site_chat',
      label: lang === 'hi' ? 'लाइव साइट चैट' : 'Live Site Chat',
      sub: lang === 'hi' ? 'सुपरवाइजर / एडमिन से बात' : 'Supervisor & Admin chat',
      icon: MessageCircle,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Worker Hero Identity Card */}
      <section className="relative rounded-3xl overflow-hidden bg-[#0F1B2D] text-white">
        <ImageWithFallback
          src={SITE_HERO_BANNER_URL}
          alt={profile.siteName}
          className="w-full h-full object-cover absolute inset-0 opacity-30"
          fallbackTitle={profile.siteName}
        />
        <div className="relative p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex items-center gap-4 min-w-0 text-left cursor-pointer group"
          >
            <ImageWithFallback
              src={localPhoto || profile.photoUrl}
              alt={profile.fullName}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-white/25 group-hover:border-amber-400 transition-colors shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-300 tabular-nums">
                {profile.employeeCode}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate mt-0.5">
                {profile.fullName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 mt-1 truncate">
                {profile.designation} · {profile.siteName}
              </p>
            </div>
          </button>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#0F1B2D] text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>{t.profile}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>{lang === 'hi' ? 'डिजिटल ID कार्ड' : 'Digital ID Card'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Live Admin Broadcast Notices */}
      <NoticeBoardBanner lang={lang} role="worker" siteId={profile.siteId} />

      {/* Starter Seed Banner (only before first seed AND when account has no records yet) */}
      {!profile.sampleSeeded &&
      attendance.length === 0 &&
      salarySlips.length === 0 &&
      requests.length === 0 ? (
        <section className="rounded-2xl bg-amber-50 border border-amber-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-amber-950">{t.loadSampleTitle}</h3>
              <p className="text-xs sm:text-sm text-amber-900/90 mt-0.5 leading-relaxed">
                {t.loadSampleDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSeedSample}
            disabled={seeding}
            className="min-h-[44px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {seeding ? t.seeding : t.loadSampleBtn}
          </button>
        </section>
      ) : null}

      {/* Core Month + Today KPI Row (per user requirements) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="text-left bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">
            {lang === 'hi' ? 'इस माह की हाजिरी' : 'This Month Attendance'}
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1.5 font-mono tabular-nums">
            {monthTotalDays}
            <span className="text-sm font-semibold text-slate-500 ml-1">
              {lang === 'hi' ? 'दिन' : 'days'}
            </span>
          </p>
          <p className="text-xs text-slate-600 mt-2 font-mono tabular-nums">
            {monthPresent}P · {monthHalf}H · {monthAbsent}A
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="text-left bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">
            {t.dutyTime} · {t.overtime}
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 font-mono tabular-nums">
            {latestAtt ? `${latestAtt.dutyHours}h` : '0h'}
            <span className="text-sm font-medium text-amber-700 ml-1.5">
              +{monthOtHrs}h OT
            </span>
          </p>
          <p className="text-xs text-slate-600 mt-2">
            {lang === 'hi' ? 'इस माह कुल OT घंटे' : 'Monthly total OT hrs'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('salary')}
          className="text-left bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">{t.todayEstimate}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 font-mono tabular-nums">
            {todayAtt ? formatINR(todayAtt.grossEarning) : formatINR(0)}
          </p>
          <p className="text-xs text-slate-600 mt-2 font-mono tabular-nums">
            {todayAtt
              ? `${formatINR(todayAtt.normalEarning)} + ${formatINR(todayAtt.otEarning)} OT`
              : lang === 'hi'
                ? 'आज की हाजिरी प्रतीक्षित'
                : 'No attendance marked today'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('advance')}
          className="text-left bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">
            {lang === 'hi' ? 'इस माह का एडवांस' : 'This Month Advance'}
          </p>
          <p className="text-2xl font-bold text-amber-700 mt-1.5 font-mono tabular-nums">
            {formatINR(monthAdvanceTotal)}
          </p>
          <p className="text-xs text-slate-600 mt-2 font-mono tabular-nums">
            {lang === 'hi'
              ? `${pendingCount} लंबित · ${approvedCount} स्वीकृत`
              : `${pendingCount} pending · ${approvedCount} approved`}
          </p>
        </button>
      </section>

      {/* Quick Actions Grid */}
      <section>
        <h2 className="text-base font-semibold text-slate-900 mb-3">{t.quickActions}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => onNavigate(action.id)}
                className={`text-left rounded-2xl p-4 border min-h-[96px] flex flex-col justify-between transition-colors cursor-pointer ${
                  action.accent
                    ? 'bg-amber-50 border-amber-200 hover:border-amber-300'
                    : 'bg-white border-slate-200/90 hover:border-slate-300'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    action.accent
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-100 text-[#0F1B2D]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="mt-3">
                  <p className="text-sm font-semibold text-slate-900 leading-tight">
                    {action.label}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 truncate">{action.sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-Column Summary: Recent Notifications + Active Requests */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-slate-500" />
              <span>{t.recentUpdates}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-semibold text-[#0F1B2D] hover:underline whitespace-nowrap cursor-pointer"
            >
              {t.viewAll}
            </button>
          </div>
          {unreadNotifications.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">{t.noRecords}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {unreadNotifications.map((n) => (
                <li key={n.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-slate-900">
                    {lang === 'hi' ? n.titleHi : n.titleEn}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {lang === 'hi' ? n.messageHi : n.messageEn}
                  </p>
                  <p className="text-xs text-slate-400 mt-1 font-mono">{n.dateLabel}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              {lang === 'hi' ? 'सक्रिय अनुरोध स्थिति' : 'Recent Request Status'}
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {pendingCount} {t.pending} · {approvedCount} {t.approved}
            </span>
          </div>
          {requests.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">{t.noRecords}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {requests.slice(0, 4).map((req) => (
                <li
                  key={req.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{req.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {req.amount > 0 ? `${formatINR(req.amount)} · ` : ''}
                      {req.targetDate}
                    </p>
                  </div>
                  <StatusText status={req.status} lang={lang} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
