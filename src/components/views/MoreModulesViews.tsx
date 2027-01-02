import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Ambulance,
  Bell,
  Building2,
  Check,
  ChevronDown,
  Download,
  FileText,
  Globe,
  HelpCircle,
  Home,
  LogOut,
  Phone,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { SITE_HERO_BANNER_URL } from '../../lib/firebase';
import { APP_TEXT, FAQ_ITEMS, PERMISSION_MATRIX, ROOM_CATEGORIES } from '../../lib/i18n';
import { getPushState, requestPushPermission } from '../../lib/pushNotifications';
import type { Lang, WorkerNotification, WorkerProfile, WorkerRequest } from '../../types';
import { ImageWithFallback, InfoBanner, LanguageSwitcher, SectionHeader, StatusText } from '../ui/Primitives';

/* Module 10: Medical & Emergency Help */
export function MedicalView({
  lang,
  profile,
  requests,
  onCreateMedical,
}: {
  lang: Lang;
  profile: WorkerProfile;
  requests: WorkerRequest[];
  onCreateMedical: (type: string, reason: string, attachment: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [reqType, setReqType] = useState('Medical Help Request');
  const [reason, setReason] = useState('');
  const [attachment, setAttachment] = useState('');
  const [busy, setBusy] = useState(false);

  const list = requests.filter((r) => r.requestType === 'medical_emergency');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) return;
    setBusy(true);
    try {
      await onCreateMedical(reqType, reason.trim(), attachment);
      setReason('');
      setAttachment('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.medical}
        subtitle={
          lang === 'hi'
            ? 'दुर्घटना, फर्स्ट एड, एम्बुलेंस और अस्पताल सहायता'
            : 'Immediate medical support, accident reports, first aid, and emergency call lines'
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <a
          href="tel:108"
          className="min-h-[68px] rounded-2xl bg-red-700 hover:bg-red-800 text-white p-4 flex items-center gap-3.5 transition-colors"
        >
          <Ambulance className="w-6 h-6 shrink-0" />
          <div>
            <p className="text-sm font-bold">{lang === 'hi' ? 'एम्बुलेंस कॉल (108)' : 'Call Ambulance (108)'}</p>
            <p className="text-xs text-red-100">24×7 Emergency</p>
          </div>
        </a>
        <a
          href={`tel:${profile.supervisorPhone.replace(/\s+/g, '')}`}
          className="min-h-[68px] rounded-2xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white p-4 flex items-center gap-3.5 transition-colors"
        >
          <Phone className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{lang === 'hi' ? 'साइट सेफ्टी डेस्क' : 'Site Safety Desk'}</p>
            <p className="text-xs text-slate-300 font-mono truncate">{profile.supervisorPhone}</p>
          </div>
        </a>
        <a
          href={`tel:${profile.emergencyContactPhone.replace(/\s+/g, '')}`}
          className="min-h-[68px] rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-900 p-4 flex items-center gap-3.5 transition-colors"
        >
          <Phone className="w-5 h-5 text-slate-600 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{profile.emergencyContactName}</p>
            <p className="text-xs text-slate-500 font-mono truncate">{profile.emergencyContactPhone}</p>
          </div>
        </a>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">
          {lang === 'hi' ? 'मेडिकल सहायता / दुर्घटना रिपोर्ट' : 'Submit Medical / Accident Report'}
        </h3>
        <select
          value={reqType}
          onChange={(e) => setReqType(e.target.value)}
          className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm bg-white focus:outline-none focus:border-[#0F1B2D]"
        >
          <option value="Medical Help Request">{lang === 'hi' ? 'मेडिकल सहायता अनुरोध' : 'Medical Help Request'}</option>
          <option value="Accident Report">{lang === 'hi' ? 'दुर्घटना रिपोर्ट (Accident)' : 'Accident Report'}</option>
          <option value="First Aid Request">{lang === 'hi' ? 'फर्स्ट एड अनुरोध' : 'First Aid Request'}</option>
          <option value="Ambulance Assistance">{lang === 'hi' ? 'एम्बुलेंस सहायता' : 'Ambulance Assistance'}</option>
          <option value="Hospital Assistance">{lang === 'hi' ? 'अस्पताल सहायता' : 'Hospital Assistance'}</option>
        </select>
        <textarea
          required
          minLength={5}
          maxLength={500}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={
            lang === 'hi'
              ? 'चोट, बीमारी या साइट लोकेशन की जानकारी लिखें...'
              : 'Describe injury/illness and exact site location...'
          }
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
        />
        <label className="block text-xs text-slate-600">
          {lang === 'hi' ? 'चोट की फोटो संदर्भ (वैकल्पिक)' : 'Injury Photo Reference (optional)'}
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setAttachment(e.target.files?.[0]?.name.slice(0, 100) || '')}
            className="block mt-1.5 text-xs text-slate-700"
          />
        </label>
        <button
          type="submit"
          disabled={busy || reason.trim().length < 5}
          className="min-h-[44px] px-6 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {busy ? '...' : t.submit}
        </button>
      </form>

      {list.length > 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            {lang === 'hi' ? 'दर्ज मेडिकल रिपोर्ट' : 'Submitted Reports'}
          </h3>
          <ul className="divide-y divide-slate-100">
            {list.map((r) => (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">{r.category}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{r.reason}</p>
                </div>
                <StatusText status={r.status} lang={lang} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/* Module 11: Room & Facility Management */
export function RoomView({
  lang,
  profile,
  requests,
  onCreateRoomTicket,
}: {
  lang: Lang;
  profile: WorkerProfile;
  requests: WorkerRequest[];
  onCreateRoomTicket: (cat: string, reason: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [cat, setCat] = useState<string>(ROOM_CATEGORIES[0].key);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const list = requests.filter((r) => r.requestType === 'room_facility');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) return;
    setBusy(true);
    try {
      const label = ROOM_CATEGORIES.find((c) => c.key === cat)?.en || cat;
      await onCreateRoomTicket(label, reason.trim());
      setReason('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.room}
        subtitle={
          lang === 'hi'
            ? 'रूम नंबर, रूम साथी और बिजली/पानी/सफाई शिकायत'
            : 'Assigned room info and maintenance tickets (1-hr target SLA)'
        }
      />

      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-[#0F1B2D] flex items-center justify-center">
            <Home className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">{lang === 'hi' ? 'आपका रूम' : 'Assigned Room'}</p>
            <p className="text-base font-bold text-slate-900">{profile.roomNumber}</p>
          </div>
        </div>
        <div className="text-xs text-slate-600">
          {lang === 'hi' ? 'अनुमति प्राप्त रूम साथी: ' : 'Roommates (permitted): '}
          <span className="font-medium text-slate-900">Amit Verma · Deepak Yadav</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Wrench className="w-4 h-4 text-slate-600" />
          <span>{lang === 'hi' ? 'रूम समस्या दर्ज करें' : 'Raise Facility Request'}</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {ROOM_CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCat(c.key)}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium text-left transition-colors cursor-pointer ${
                cat === c.key
                  ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {lang === 'hi' ? c.hi : c.en}
            </button>
          ))}
        </div>
        <textarea
          required
          minLength={5}
          maxLength={400}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={lang === 'hi' ? 'समस्या बताएं...' : 'Describe the room or facility issue...'}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
        />
        <button
          type="submit"
          disabled={busy || reason.trim().length < 5}
          className="min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {busy ? '...' : t.submit}
        </button>
      </form>

      {list.length > 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            {lang === 'hi' ? 'रूम टिकट इतिहास' : 'Facility Tickets'}
          </h3>
          <ul className="divide-y divide-slate-100">
            {list.map((r) => (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">{r.category}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{r.reason}</p>
                </div>
                <StatusText status={r.status} lang={lang} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/* Module 12: Work & Site Information */
export function SiteInfoView({
  lang,
  profile,
  onTransferRequest,
}: {
  lang: Lang;
  profile: WorkerProfile;
  onTransferRequest: (reason: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) return;
    setBusy(true);
    try {
      await onTransferRequest(reason.trim());
      setReason('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.site}
        subtitle={
          lang === 'hi'
            ? 'वर्तमान साइट, सुपरवाइजर संपर्क, दैनिक निर्देश और ट्रांसफर अनुरोध'
            : 'Current assignment, supervisor details, work instructions, and transfer request'
        }
      />

      <div className="relative rounded-3xl overflow-hidden h-44 bg-[#0F1B2D]">
        <ImageWithFallback
          src={SITE_HERO_BANNER_URL}
          alt={profile.siteName}
          className="w-full h-full object-cover"
          fallbackTitle={profile.siteName}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A1320]/85 via-[#0A1320]/30 to-transparent" />
        <div className="absolute bottom-4 left-5 right-5 text-white">
          <p className="text-xs text-amber-300 font-medium">{profile.department}</p>
          <p className="text-lg font-bold mt-0.5">{profile.siteName}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-2.5 text-sm">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-500" />
            <span>{lang === 'hi' ? 'असाइनमेंट विवरण' : 'Assignment Details'}</span>
          </h3>
          <p className="text-slate-600">{lang === 'hi' ? 'पद' : 'Designation'}: <span className="text-slate-900 font-medium">{profile.designation}</span></p>
          <p className="text-slate-600">{lang === 'hi' ? 'सुपरवाइजर' : 'Supervisor'}: <span className="text-slate-900 font-medium">{profile.supervisorName}</span></p>
          <p className="text-slate-600">{lang === 'hi' ? 'संपर्क नंबर' : 'Site Contact'}: <a href={`tel:${profile.supervisorPhone.replace(/\s+/g, '')}`} className="text-[#0F1B2D] font-mono underline">{profile.supervisorPhone}</a></p>
          <p className="text-slate-600">{lang === 'hi' ? 'टीम आकार' : 'Team Size'}: <span className="text-slate-900 font-mono">{profile.teamSize}</span></p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-2.5 text-sm">
          <h3 className="font-semibold text-slate-900">
            {lang === 'hi' ? 'आज के कार्य निर्देश' : 'Daily Work Instructions'}
          </h3>
          <ul className="space-y-2 text-slate-700 list-disc pl-4 text-xs sm:text-sm">
            <li>{lang === 'hi' ? 'सुबह 08:00 बजे टूलबॉक्स सेफ्टी मीटिंग अनिवार्य।' : 'Mandatory toolbox safety briefing at 08:00 AM.'}</li>
            <li>{lang === 'hi' ? 'ऊंचाई पर कार्य करते समय सेफ्टी बेल्ट और हेलमेट पहनें।' : 'Safety belt and helmet required for elevated steel work.'}</li>
            <li>{lang === 'hi' ? 'ड्यूटी के दौरान मोबाइल फोन साइट लॉकर में जमा रखें।' : 'Keep mobile phones stored in the site locker during duty.'}</li>
          </ul>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          {lang === 'hi' ? 'साइट ट्रांसफर अनुरोध' : 'Site Transfer Request'}
        </h3>
        <textarea
          required
          minLength={5}
          maxLength={400}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={lang === 'hi' ? 'ट्रांसफर का कारण और पसंदीदा साइट लिखें...' : 'Preferred site and reason for transfer...'}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
        />
        <button
          type="submit"
          disabled={busy || reason.trim().length < 5}
          className="min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {busy ? '...' : t.submit}
        </button>
      </form>
    </div>
  );
}

/* Module 13: Notifications */
export function NotificationsView({
  lang,
  uid,
  notifications,
  onMarkRead,
}: {
  lang: Lang;
  uid?: string;
  notifications: WorkerNotification[];
  onMarkRead: (id: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [pushState, setPushState] = useState(() => getPushState());
  const [pushNote, setPushNote] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const unreadItems = notifications.filter((n) => !n.isRead);
  const shown = filter === 'unread' ? unreadItems : notifications;

  const handleEnablePush = async () => {
    const res = await requestPushPermission(uid);
    setPushState(res.state);
    if (res.state === 'granted') {
      setPushNote(
        lang === 'hi'
          ? 'अलर्ट चालू हो गए हैं!'
          : res.savedToCloud
            ? 'Push alerts enabled & synced!'
            : 'Device alerts enabled!'
      );
    } else if (res.state === 'denied') {
      setPushNote(
        lang === 'hi'
          ? 'ब्राउज़र/फोन सेटिंग में नोटिफिकेशन बंद हैं।'
          : 'Notifications are blocked in device/browser settings.'
      );
    } else if (res.state === 'unsupported') {
      setPushNote(
        lang === 'hi'
          ? 'यह डिवाइस अभी पुश नोटिफिकेशन सपोर्ट नहीं करता।'
          : 'Push notifications are not supported on this WebView.'
      );
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadItems.length === 0) return;
    setMarkingAll(true);
    try {
      for (const n of unreadItems) {
        await onMarkRead(n.id);
      }
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.notifications}
        subtitle={
          lang === 'hi'
            ? 'हाजिरी, सैलरी, OT, एडवांस, सेफ्टी और कंपनी सूचनाएं'
            : 'Attendance, salary, OT, advances, safety PPE, and site notices'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {unreadItems.length > 0 ? (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAllRead}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {markingAll ? '...' : lang === 'hi' ? 'सभी पढ़ें' : 'Mark All Read'}
              </button>
            ) : null}
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  filter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {lang === 'hi' ? 'सभी' : 'All'} ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  filter === 'unread' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {lang === 'hi' ? 'अपठित' : 'Unread'} ({unreadItems.length})
              </button>
            </div>
          </div>
        }
      />

      {/* Push Notifications Opt-In Card */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-amber-950">
            {pushState === 'granted'
              ? lang === 'hi'
                ? 'रियल-टाइम पुश अलर्ट सक्रिय हैं'
                : 'Push Alerts Active'
              : lang === 'hi'
                ? 'तुरंत अलर्ट चालू करें (Shift, Salary, Safety)'
                : 'Enable Instant Alerts (Shift, Salary, Safety)'}
          </p>
          <p className="text-xs text-amber-900/90 mt-0.5">
            {pushNote ||
              (lang === 'hi'
                ? 'हाजिरी, एडवांस स्वीकृति और ज़रूरी नोटिस के लिए फोन नोटिफिकेशन प्राप्त करें।'
                : 'Receive instant device alerts for punches, approvals, salary slips, and urgent notices.')}
          </p>
        </div>
        {pushState !== 'granted' ? (
          <button
            type="button"
            onClick={handleEnablePush}
            className="min-h-[40px] px-4 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold hover:bg-[#1B2D47] whitespace-nowrap cursor-pointer"
          >
            {lang === 'hi' ? 'अलर्ट चालू करें' : 'Enable Alerts'}
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
            <Check className="w-3.5 h-3.5" />
            {lang === 'hi' ? 'चालू' : 'On'}
          </span>
        )}
      </div>

      <div className="bg-white border border-slate-200/90 rounded-2xl divide-y divide-slate-100">
        {shown.length === 0 ? (
          <p className="text-sm text-slate-500 p-6">{t.noRecords}</p>
        ) : (
          shown.map((n) => (
            <div key={n.id} className="p-4 sm:p-5 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    n.isRead ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className={`text-sm ${n.isRead ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}`}>
                    {lang === 'hi' ? n.titleHi : n.titleEn}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                    {lang === 'hi' ? n.messageHi : n.messageEn}
                  </p>
                  <p className="text-xs text-slate-400 font-mono mt-1">{n.dateLabel}</p>
                </div>
              </div>
              {!n.isRead ? (
                <button
                  type="button"
                  onClick={() => onMarkRead(n.id)}
                  className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'पढ़ लिया' : 'Read'}</span>
                </button>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* Module 14: Documents & Digital Labour ID Card */
export function DocumentsView({
  lang,
  profile,
  onDocCorrection,
}: {
  lang: Lang;
  profile: WorkerProfile;
  onDocCorrection: (reason: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    const payload = JSON.stringify({
      org: 'SVR Engineering',
      id: profile.employeeCode,
      name: profile.fullName,
      site: profile.siteId,
      role: profile.designation,
      blood: profile.bloodGroup,
      joined: profile.joiningDate,
    });
    void QRCode.toDataURL(payload, { width: 220, margin: 1, color: { dark: '#0F1B2D', light: '#FFFFFF' } })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile.employeeCode, profile.fullName, profile.siteId, profile.designation, profile.bloodGroup, profile.joiningDate]);

  const handleDownloadId = () => {
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="760" height="440" viewBox="0 0 760 440">
  <rect width="760" height="440" rx="28" fill="#0F1B2D"/>
  <rect x="0" y="0" width="760" height="88" rx="0" fill="#1B2D47"/>
  <text x="40" y="54" fill="#FBBF24" font-family="Arial, sans-serif" font-size="24" font-weight="bold">SVR ENGINEERING</text>
  <text x="720" y="54" text-anchor="end" fill="#E2E8F0" font-family="Arial, sans-serif" font-size="16">DIGITAL LABOUR ID</text>
  <text x="40" y="150" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="34" font-weight="bold">${profile.fullName}</text>
  <text x="40" y="188" fill="#FBBF24" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="bold">${profile.employeeCode}</text>
  <text x="40" y="242" fill="#CBD5E1" font-family="Arial, sans-serif" font-size="18">Designation: ${profile.designation}</text>
  <text x="40" y="276" fill="#CBD5E1" font-family="Arial, sans-serif" font-size="18">Department : ${profile.department}</text>
  <text x="40" y="310" fill="#CBD5E1" font-family="Arial, sans-serif" font-size="18">Site       : ${profile.siteName}</text>
  <text x="40" y="344" fill="#CBD5E1" font-family="Arial, sans-serif" font-size="18">Joining    : ${profile.joiningDate}  |  Blood: ${profile.bloodGroup}</text>
  <text x="40" y="396" fill="#94A3B8" font-family="Arial, sans-serif" font-size="14">Emergency Contact: ${profile.emergencyContactPhone}</text>
  ${qrDataUrl ? `<rect x="560" y="128" width="164" height="164" rx="16" fill="#FFFFFF"/><image href="${qrDataUrl}" x="572" y="140" width="140" height="140"/>` : ''}
</svg>`.trim();
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SVR_ID_${profile.employeeCode}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) return;
    setBusy(true);
    try {
      await onDocCorrection(reason.trim());
      setReason('');
    } finally {
      setBusy(false);
    }
  };

  const docs = [
    { nameEn: 'Aadhaar Identity Proof', nameHi: 'आधार पहचान पत्र', status: 'verified' },
    { nameEn: 'Bank Account Verification', nameHi: 'बैंक खाता सत्यापन', status: profile.bankStatus },
    { nameEn: 'Site Safety Induction Form', nameHi: 'साइट सेफ्टी इंडक्शन फॉर्म', status: 'verified' },
  ];

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.documents}
        subtitle={
          lang === 'hi'
            ? 'डिजिटल लेबर आईडी कार्ड (स्कैन योग्य QR कोड सहित), दस्तावेज स्थिति और सुधार अनुरोध'
            : 'Digital Labour ID Card with scannable gate QR code, verification status & corrections'
        }
        action={
          <button
            type="button"
            onClick={handleDownloadId}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold hover:bg-[#1B2D47] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 text-amber-400" />
            <span>{lang === 'hi' ? 'ID डाउनलोड' : 'Download ID'}</span>
          </button>
        }
      />

      {/* Digital Labour ID Card with Real Scannable QR Code */}
      <div className="max-w-xl rounded-3xl overflow-hidden bg-[#0F1B2D] text-white border border-slate-800 shadow-lg">
        <div className="px-6 py-4 bg-[#1B2D47] flex items-center justify-between">
          <span className="text-sm font-bold tracking-wide text-amber-400">SVR ENGINEERING</span>
          <span className="text-xs font-semibold tracking-wider text-slate-300">DIGITAL LABOUR ID</span>
        </div>
        <div className="p-6 flex flex-col sm:flex-row gap-5 items-start sm:items-center">
          <ImageWithFallback
            src={profile.photoUrl}
            alt={profile.fullName}
            className="w-24 h-24 rounded-2xl object-cover border-2 border-amber-400/50 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-xl font-bold truncate">{profile.fullName}</h3>
            <p className="text-sm font-bold text-amber-300 tabular-nums">{profile.employeeCode}</p>
            <p className="text-xs text-slate-300">{profile.designation} · {profile.department}</p>
            <p className="text-xs text-slate-300">{profile.siteName}</p>
            <p className="text-xs text-slate-400 tabular-nums pt-1">
              Joined {profile.joiningDate} · Blood {profile.bloodGroup}
            </p>
          </div>
          {qrDataUrl ? (
            <div className="bg-white rounded-2xl p-2 shrink-0 text-center shadow-sm">
              <img src={qrDataUrl} alt="Scannable Gate QR Code" className="w-20 h-20 block" />
              <span className="block text-[9px] font-bold text-[#0F1B2D] mt-0.5 tracking-wide">
                GATE VERIFY
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="bg-white border border-slate-200/90 rounded-2xl divide-y divide-slate-100">
        {docs.map((d) => (
          <div key={d.nameEn} className="px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <FileText className="w-4 h-4 text-slate-500" />
              <span className="text-sm font-medium text-slate-900">
                {lang === 'hi' ? d.nameHi : d.nameEn}
              </span>
            </div>
            <StatusText status={d.status} lang={lang} />
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          {lang === 'hi' ? 'दस्तावेज सुधार अनुरोध' : 'Document Correction Request'}
        </h3>
        <textarea
          required
          minLength={5}
          maxLength={400}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={lang === 'hi' ? 'बैंक या दस्तावेज में सुधार की जानकारी लिखें...' : 'Specify which document needs correction...'}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
        />
        <button
          type="submit"
          disabled={busy || reason.trim().length < 5}
          className="min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {busy ? '...' : t.submit}
        </button>
      </form>
    </div>
  );
}

/* Module 15: Help, Support & Permission Matrix */
export function HelpSupportView({
  lang,
  onToggleLang,
  onSelectLang,
  onSubmitTechIssue,
  onLogout,
}: {
  lang: Lang;
  onToggleLang: () => void;
  onSelectLang?: (next: Lang) => void;
  onSubmitTechIssue: (reason: string) => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const chooseLang = (next: Lang) => {
    if (onSelectLang) onSelectLang(next);
    else if (next !== lang) onToggleLang();
  };
  const t = APP_TEXT[lang];
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [issue, setIssue] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (issue.trim().length < 5) return;
    setBusy(true);
    try {
      await onSubmitTechIssue(issue.trim());
      setIssue('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.help}
        subtitle={
          lang === 'hi'
            ? 'ऐप उपयोग गाइड, अनुमति नियम (Permissions), भाषा और तकनीकी सहायता'
            : 'App guide, FAQs, worker permission matrix, language switch, and support'
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <LanguageSwitcher lang={lang} onSelectLang={chooseLang} />
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-red-50 border border-red-200 text-sm font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{t.logout}</span>
        </button>
      </div>

      <InfoBanner
        text={
          lang === 'hi'
            ? 'SVR Engineering सहायता डेस्क: सोमवार–शनिवार, सुबह 8:00 से शाम 7:00 बजे तक · इमरजेंसी 24×7।'
            : 'SVR Engineering Support Desk: Monday–Saturday, 08:00 AM to 07:00 PM · Emergency helpline 24×7.'
        }
      />

      {/* Permission Matrix from the plan */}
      <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-[#0F1B2D]" />
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'hi' ? 'लेबर ऐप अनुमति सिस्टम (Permissions)' : 'Labour App Permission Matrix'}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <tbody className="divide-y divide-slate-100">
              {PERMISSION_MATRIX.map((p) => {
                const text =
                  p.access === 'allowed'
                    ? lang === 'hi'
                      ? 'अनुमत (Allowed)'
                      : 'Allowed'
                    : p.access === 'request_only'
                      ? lang === 'hi'
                        ? 'केवल अनुरोध (Request Only)'
                        : 'Request Only'
                      : lang === 'hi'
                        ? 'अनुमति नहीं (Not Allowed)'
                        : 'Not Allowed';
                const cls =
                  p.access === 'allowed'
                    ? 'text-emerald-700'
                    : p.access === 'request_only'
                      ? 'text-amber-700'
                      : 'text-red-700';
                return (
                  <tr key={p.taskEn}>
                    <td className="py-3 px-5 font-medium text-slate-800">
                      {lang === 'hi' ? p.taskHi : p.taskEn}
                    </td>
                    <td className={`py-3 px-5 text-xs font-semibold text-right whitespace-nowrap ${cls}`}>
                      {text}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* FAQs */}
      <div className="bg-white border border-slate-200/90 rounded-2xl divide-y divide-slate-100">
        <div className="px-5 py-4 flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'hi' ? 'अक्सर पूछे जाने वाले सवाल (FAQ)' : 'Frequently Asked Questions'}
          </h3>
        </div>
        {FAQ_ITEMS.map((item, idx) => {
          const open = openFaq === idx;
          return (
            <div key={item.qEn}>
              <button
                type="button"
                onClick={() => setOpenFaq(open ? null : idx)}
                className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer"
              >
                <span className="text-sm font-medium text-slate-900">
                  {lang === 'hi' ? item.qHi : item.qEn}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                />
              </button>
              {open ? (
                <p className="px-5 pb-4 text-sm text-slate-600 leading-relaxed">
                  {lang === 'hi' ? item.aHi : item.aEn}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-slate-600" />
          <span>{lang === 'hi' ? 'तकनीकी समस्या बताएं' : 'Raise Technical Issue'}</span>
        </h3>
        <textarea
          required
          minLength={5}
          maxLength={400}
          rows={3}
          value={issue}
          onChange={(e) => setIssue(e.target.value)}
          placeholder={lang === 'hi' ? 'ऐप में आ रही समस्या लिखें...' : 'Describe any app or login issue...'}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
        />
        <button
          type="submit"
          disabled={busy || issue.trim().length < 5}
          className="min-h-[44px] px-6 rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {busy ? '...' : t.submit}
        </button>
      </form>
    </div>
  );
}
