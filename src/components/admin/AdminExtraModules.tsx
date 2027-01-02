import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CalendarOff,
  CheckCircle2,
  Download,
  FileBarChart2,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquareWarning,
  Pin,
  Printer,
  Radio,
  Settings,
  ShieldAlert,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { sendLiveBroadcastToWorkers } from '../../lib/adminService';
import { loadEnterpriseV3State } from '../../lib/enterpriseV3Store';
import { loadEvidencePreview } from '../../lib/evidenceStore';
import {
  loadBroadcastNotices,
  saveBroadcastNotices,
  syncBroadcastNoticesFromCloud,
  type BroadcastNotice,
  type NoticeAudience,
  type NoticeCategory,
} from '../../lib/noticeBoardStore';
import { isWorkerActive } from '../../lib/onboardingApproval';
import { loadManagedSites, syncManagedSitesFromCloud, type ManagedSite } from '../../lib/siteManagementStore';
import { evaluateRequestSla, loadSlaConfig, saveSlaConfig, type SlaConfig } from '../../lib/slaEngine';
import { openWhatsAppMessage } from '../../lib/whatsappShare';
import type {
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
import { LanguageSwitcher, StatusText, formatINR } from '../ui/Primitives';
import { ThemeToggle } from '../ui/ThemeToggle';
import { SiteChatView } from '../views/SiteChatView';
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel';
import { AdminDocsVaultView } from './AdminDocsVaultView';
import { AdminConfidentialVaultView } from './AdminGovernanceViews';
import { AdminHrDashboardOverview, AdminHrLifecyclePanel } from './AdminHrControlCenter';
import { AdminRolesView } from './AdminRolesView';
import { AdminEnterpriseRulesPanel, AdminTenReportsCenter } from './AdminV3Enhancements';

/* ---------------------------------------------------------
 * 1. HR MANAGEMENT (Full HR Control Center per PDF §12)
 * --------------------------------------------------------- */
export function AdminHrManagementView({
  lang,
  primaryAdminEmail,
  availableSites,
  workers,
  roster = [],
  requests = [],
  complaints = [],
  onTransferWorker,
  onToggleWorkerActive,
}: {
  lang: Lang;
  primaryAdminEmail: string;
  availableSites: Array<{ id: string; name: string }>;
  workers: WorkerProfile[];
  roster?: SiteRosterEntry[];
  requests?: WorkerRequest[];
  complaints?: WorkerComplaint[];
  onTransferWorker?: (worker: WorkerProfile, targetSiteId: string, targetSiteName: string) => Promise<void>;
  onToggleWorkerActive?: (worker: WorkerProfile, nextActive: boolean, reason?: string) => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<'dashboard' | 'lifecycle' | 'roles' | 'docs'>('dashboard');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-xs w-fit">
        {[
          { id: 'dashboard' as const, label: lang === 'hi' ? 'HR डैशबोर्ड' : 'HR Dashboard' },
          { id: 'lifecycle' as const, label: lang === 'hi' ? 'ट्रांसफर / Exit / रीजॉइन' : 'Transfer / Exit / Rejoin' },
          { id: 'roles' as const, label: lang === 'hi' ? 'HR व सब-एडमिन रोल्स' : 'HR & Sub-Admin Roles' },
          { id: 'docs' as const, label: lang === 'hi' ? 'दस्तावेज़ वॉल्ट व एक्सपायरी' : 'Documents & Expiry Vault' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              subTab === t.id ? 'bg-[#0F1B2D] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'dashboard' ? (
        <AdminHrDashboardOverview
          lang={lang}
          workers={workers}
          roster={roster}
          requests={requests}
          complaints={complaints}
          onOpenTab={setSubTab}
        />
      ) : subTab === 'lifecycle' ? (
        <AdminHrLifecyclePanel
          lang={lang}
          workers={workers}
          availableSites={availableSites}
          onTransferWorker={onTransferWorker}
          onToggleWorkerActive={onToggleWorkerActive}
        />
      ) : subTab === 'roles' ? (
        <AdminRolesView
          lang={lang}
          primaryAdminEmail={primaryAdminEmail}
          availableSites={availableSites}
        />
      ) : (
        <AdminDocsVaultView lang={lang} workers={workers} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------
 * 2. ADVANCE & EMERGENCY MONEY
 * --------------------------------------------------------- */
function getMoneyStage(r: WorkerRequest): {
  key: 'new' | 'sup_pending' | 'hr_pending' | 'admin_pending' | 'approved' | 'rejected' | 'processing' | 'paid';
  label: string;
  tone: string;
} {
  const note = r.adminNote || '';
  if (r.status === 'rejected') return { key: 'rejected', label: 'Rejected', tone: 'bg-red-50 text-red-700 border-red-200' };
  if (/\[PAY:PAID\]/i.test(note) || (r.status === 'approved' && /UTR[:\s]/i.test(note))) {
    return { key: 'paid', label: 'Paid', tone: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
  }
  if (/\[PAY:PROCESSING\]/i.test(note)) {
    return { key: 'processing', label: 'Payment Processing', tone: 'bg-sky-100 text-sky-900 border-sky-300' };
  }
  if (r.status === 'approved') return { key: 'approved', label: 'Approved', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  if (r.status === 'escalated' || /\[FWD:ADMIN\]/i.test(note)) {
    return { key: 'admin_pending', label: 'Admin Pending', tone: 'bg-red-50 text-red-800 border-red-200' };
  }
  if (/\[FWD:HR\]/i.test(note)) {
    return { key: 'hr_pending', label: 'HR Pending', tone: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
  }
  if (r.requestType === 'urgent_money') {
    return { key: 'new', label: 'New (Urgent 1h)', tone: 'bg-amber-100 text-amber-900 border-amber-300' };
  }
  return { key: 'sup_pending', label: 'Supervisor Pending', tone: 'bg-amber-50 text-amber-800 border-amber-200' };
}

export function AdminAdvanceMoneyView({
  lang,
  workers,
  requests,
  onProcessRequest,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  requests: WorkerRequest[];
  onProcessRequest: (input: {
    worker?: WorkerProfile;
    request: WorkerRequest;
    nextStatus: 'pending' | 'escalated' | 'approved' | 'rejected';
    adminNote: string;
  }) => Promise<void>;
}) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'hr_pending' | 'admin_pending' | 'urgent' | 'processing' | 'paid'>('all');
  const [busyId, setBusyId] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const monthKey = new Date().toISOString().slice(0, 7);
  const v3Settings = useMemo(() => loadEnterpriseV3State().settings, []);
  const slaCfg = useMemo(() => loadSlaConfig(), []);

  const moneyReqs = useMemo(
    () => requests.filter((r) => r.requestType === 'advance' || r.requestType === 'urgent_money'),
    [requests]
  );

  const stats = useMemo(() => {
    const pending = moneyReqs.filter((r) => ['pending', 'escalated'].includes(r.status));
    const urgent = pending.filter((r) => r.requestType === 'urgent_money');
    const approvedMonth = moneyReqs
      .filter((r) => r.status === 'approved' && r.targetDate.startsWith(monthKey))
      .reduce((s, r) => s + r.amount, 0);
    const pendingAmt = pending.reduce((s, r) => s + r.amount, 0);
    return {
      total: moneyReqs.length,
      pendingCount: pending.length,
      urgentCount: urgent.length,
      approvedMonth,
      pendingAmt,
    };
  }, [moneyReqs, monthKey]);

  const filtered = useMemo(() => {
    return moneyReqs.filter((r) => {
      const stage = getMoneyStage(r).key;
      if (filter === 'pending') return ['pending', 'escalated'].includes(r.status);
      if (filter === 'hr_pending') return stage === 'hr_pending';
      if (filter === 'admin_pending') return stage === 'admin_pending';
      if (filter === 'urgent') return r.requestType === 'urgent_money';
      if (filter === 'processing') return stage === 'processing';
      if (filter === 'paid') return stage === 'paid';
      return true;
    });
  }, [moneyReqs, filter]);

  const handleAction = async (
    req: WorkerRequest,
    nextStatus: 'pending' | 'escalated' | 'approved' | 'rejected',
    noteTag?: string
  ) => {
    setBusyId(req.id);
    try {
      const worker = workers.find((w) => w.ownerId === req.ownerId);
      const rawNote = (notes[req.id] || '').trim();
      const finalNote = `${noteTag ? `${noteTag} ` : ''}${rawNote || `Updated to ${nextStatus} (${new Date().toLocaleTimeString('en-IN')}).`}`.trim();
      await onProcessRequest({
        worker,
        request: req,
        nextStatus,
        adminNote: finalNote,
      });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Banknote className="w-6 h-6 text-emerald-600" />
            <span>{lang === 'hi' ? 'एडवांस व इमरजेंसी मनी' : 'Advance & Emergency Money'}</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'hi'
              ? `आपातकालीन सीमा: ₹${v3Settings.emergencyMoneyMin}–₹${v3Settings.emergencyMoneyMax} · 1 घंटा SLA लक्ष्य · 8-स्टेज भुगतान ट्रैकिंग`
              : `Emergency limit: ₹${v3Settings.emergencyMoneyMin}–₹${v3Settings.emergencyMoneyMax} · 1h decision SLA · 8-stage pipeline tracking`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`text-left rounded-xl p-4 border cursor-pointer ${
            filter === 'all' ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]' : 'bg-white border-slate-200'
          }`}
        >
          <p className={`text-xs ${filter === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>Total Requests</p>
          <p className="text-2xl font-bold font-mono mt-1">{stats.total}</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter('pending')}
          className={`text-left rounded-xl p-4 border cursor-pointer ${
            filter === 'pending' ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]' : 'bg-white border-slate-200'
          }`}
        >
          <p className={`text-xs ${filter === 'pending' ? 'text-slate-300' : 'text-slate-500'}`}>Pending Amount</p>
          <p className={`text-2xl font-bold font-mono mt-1 ${filter === 'pending' ? 'text-amber-300' : 'text-amber-700'}`}>
            {formatINR(stats.pendingAmt)}
          </p>
          <p className="text-[11px] opacity-75">{stats.pendingCount} request(s)</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter('urgent')}
          className={`text-left rounded-xl p-4 border cursor-pointer ${
            filter === 'urgent' ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]' : 'bg-white border-slate-200'
          }`}
        >
          <p className={`text-xs ${filter === 'urgent' ? 'text-slate-300' : 'text-slate-500'}`}>Urgent Pending</p>
          <p className={`text-2xl font-bold font-mono mt-1 ${filter === 'urgent' ? 'text-red-300' : 'text-red-700'}`}>
            {stats.urgentCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setFilter('paid')}
          className={`text-left rounded-xl p-4 border cursor-pointer ${
            filter === 'paid' ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]' : 'bg-white border-slate-200'
          }`}
        >
          <p className={`text-xs ${filter === 'paid' ? 'text-slate-300' : 'text-slate-500'}`}>Approved ({monthKey})</p>
          <p className={`text-2xl font-bold font-mono mt-1 ${filter === 'paid' ? 'text-emerald-300' : 'text-emerald-700'}`}>
            {formatINR(stats.approvedMonth)}
          </p>
        </button>
      </div>

      {/* 8-Stage Pipeline Filter Pills (PDF §7) */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['all', 'All Stages'],
            ['pending', 'Pending'],
            ['hr_pending', 'HR Pending'],
            ['admin_pending', 'Admin Pending'],
            ['urgent', 'Urgent ₹'],
            ['processing', 'Payment Processing'],
            ['paid', 'Paid'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
              filter === k
                ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No advance or emergency money requests in this stage filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((req) => {
              const w = workers.find((x) => x.ownerId === req.ownerId);
              const isPending = ['pending', 'escalated'].includes(req.status);
              const isUrgent = req.requestType === 'urgent_money';
              const stage = getMoneyStage(req);
              const sla = evaluateRequestSla(req, slaCfg);
              const preview = req.attachmentName ? loadEvidencePreview(req.attachmentName) : '';
              return (
                <div key={`${req.ownerId}_${req.id}`} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-slate-50/70">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {isUrgent ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold uppercase">
                          <Zap className="w-3 h-3" /> Urgent
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                          Advance
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${stage.tone}`}>
                        {stage.label}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {w?.fullName || req.workerName || 'Worker'}
                      </span>
                      <span className="text-sm font-bold font-mono text-emerald-700">
                        {formatINR(req.amount)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">{req.reason}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      Date: {req.targetDate} · Site: {w?.siteName || req.siteId || '—'} · SLA: {sla.labelEn}
                    </p>
                    {req.adminNote ? (
                      <p className="text-[11px] text-indigo-800 bg-indigo-50/70 rounded px-2 py-1 font-mono">
                        History: {req.adminNote}
                      </p>
                    ) : null}
                    {preview ? (
                      <img src={preview} alt={req.attachmentName} className="w-16 h-16 rounded-lg object-cover border border-slate-200 mt-1" />
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={notes[req.id] || ''}
                      onChange={(e) => setNotes((p) => ({ ...p, [req.id]: e.target.value }))}
                      placeholder="Remark / UTR ref..."
                      className="h-9 w-36 rounded-lg border border-slate-300 px-2.5 text-xs"
                    />
                    {isPending ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleAction(req, 'pending', '[FWD:HR]')}
                          className="h-9 px-2.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-[11px] font-semibold cursor-pointer"
                        >
                          Fwd HR
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleAction(req, 'rejected')}
                          className="h-9 px-3 rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleAction(req, 'approved')}
                          className="h-9 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                      </>
                    ) : null}
                    {req.status === 'approved' && stage.key !== 'paid' ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleAction(req, 'approved', '[PAY:PROCESSING]')}
                          className="h-9 px-2.5 rounded-lg bg-sky-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Processing
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleAction(req, 'approved', '[PAY:PAID]')}
                          className="h-9 px-2.5 rounded-lg bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Mark Paid
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsAppMessage(
                          w?.mobile,
                          `Namaste ${w?.fullName || ''}, your ${isUrgent ? 'urgent money' : 'advance'} request of Rs. ${req.amount} is now ${stage.label.toUpperCase()}.`
                        )
                      }
                      className="h-9 w-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center cursor-pointer"
                      title="WhatsApp Worker"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
 * 3. LEAVE MANAGEMENT
 * --------------------------------------------------------- */
export function AdminLeaveManagementView({
  lang,
  workers,
  requests,
  teamLeaves,
  onProcessRequest,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  requests: WorkerRequest[];
  teamLeaves: TeamLeaveSlot[];
  onProcessRequest: (input: {
    worker?: WorkerProfile;
    request: WorkerRequest;
    nextStatus: 'approved' | 'rejected';
    adminNote: string;
  }) => Promise<void>;
}) {
  const [busyId, setBusyId] = useState('');
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const maxPerTen = useMemo(() => loadEnterpriseV3State().settings.leaveMaxPerTenWorkers || 1, []);

  const leaveReqs = useMemo(() => requests.filter((r) => r.requestType === 'leave'), [requests]);
  const pendingReqs = useMemo(
    () => leaveReqs.filter((r) => ['pending', 'escalated'].includes(r.status)),
    [leaveReqs]
  );
  const historyReqs = useMemo(
    () => leaveReqs.filter((r) => !['pending', 'escalated'].includes(r.status)),
    [leaveReqs]
  );

  // Site-wise leave counts (PDF §8)
  const siteLeaveCounts = useMemo(() => {
    const map = new Map<string, { siteName: string; crew: number; maxCap: number; pending: number; approved: number }>();
    workers.forEach((w) => {
      if (!map.has(w.siteId)) {
        map.set(w.siteId, { siteName: w.siteName || w.siteId, crew: 0, maxCap: 1, pending: 0, approved: 0 });
      }
      map.get(w.siteId)!.crew += 1;
    });
    map.forEach((val) => {
      val.maxCap = Math.max(1, Math.floor(val.crew / 10) * maxPerTen);
    });
    leaveReqs.forEach((r) => {
      const sId = r.siteId || workers.find((w) => w.ownerId === r.ownerId)?.siteId || '';
      if (!sId || !map.has(sId)) return;
      if (['pending', 'escalated'].includes(r.status)) map.get(sId)!.pending += 1;
      if (r.status === 'approved') map.get(sId)!.approved += 1;
    });
    return Array.from(map.values());
  }, [workers, leaveReqs, maxPerTen]);

  const handleAction = async (req: WorkerRequest, nextStatus: 'approved' | 'rejected') => {
    setBusyId(req.id);
    try {
      const worker = workers.find((w) => w.ownerId === req.ownerId);
      const reason = (rejectReasons[req.id] || '').trim();
      await onProcessRequest({
        worker,
        request: req,
        nextStatus,
        adminNote:
          nextStatus === 'rejected'
            ? reason || 'Leave rejected by Admin.'
            : reason || 'Leave approved by Admin.',
      });
    } finally {
      setBusyId('');
    }
  };

  const displayed = tab === 'pending' ? pendingReqs : historyReqs;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <CalendarOff className="w-6 h-6 text-amber-600" />
          <span>{lang === 'hi' ? 'छुट्टी प्रबंधन (Leave Management)' : 'Leave Management'}</span>
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          {lang === 'hi'
            ? `कॉन्फ़िगरेबल नियम: प्रति 10 वर्कर अधिकतम ${maxPerTen} छुट्टी · कैलेंडर, ओवरलैप चेतावनी व साइट-वार काउंट`
            : `Configurable rule: max ${maxPerTen} leave per 10 workers · calendar, overlap warning & site-wise availability`}
        </p>
      </div>

      {/* 14-Day Interactive Leave Calendar (PDF §8) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-900">
            {lang === 'hi' ? '14-दिन छुट्टी कैलेंडर व शिफ्ट उपलब्धता' : '14-Day Leave Calendar & Availability'}
          </h3>
          <span className="text-[11px] text-slate-500">
            Max capacity: <strong className="font-mono">{Math.max(1, Math.floor(workers.length / 10) * maxPerTen)}</strong> worker(s)/day across {workers.length} crew
          </span>
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
          {Array.from({ length: 14 }).map((_, i) => {
            const dt = new Date(Date.now() + i * 86400000);
            const iso = dt.toISOString().slice(0, 10);
            const approved =
              teamLeaves.filter((s) => s.date === iso).reduce((s, x) => s + (Number(x.approvedCount) || 0), 0) +
              leaveReqs.filter((r) => r.targetDate === iso && r.status === 'approved').length;
            const pending = pendingReqs.filter((r) => r.targetDate === iso).length;
            const cap = Math.max(1, Math.floor(workers.length / 10) * maxPerTen);
            const overCap = approved + pending > cap;
            return (
              <div
                key={iso}
                title={`${iso}: ${approved} approved, ${pending} pending (cap ${cap})`}
                className={`rounded-lg border p-1.5 text-center text-[10px] font-mono ${
                  approved >= cap
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : overCap
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                }`}
              >
                <p className="font-bold text-xs">{dt.getDate()}</p>
                <p>{approved}/{cap}</p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTab('pending')}
                className={`px-3 py-1 rounded cursor-pointer ${tab === 'pending' ? 'bg-[#0F1B2D] text-white' : 'text-slate-600'}`}
              >
                Pending ({pendingReqs.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`px-3 py-1 rounded cursor-pointer ${tab === 'history' ? 'bg-[#0F1B2D] text-white' : 'text-slate-600'}`}
              >
                Leave History ({historyReqs.length})
              </button>
            </div>
          </div>
          {displayed.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No leave requests in this tab.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {displayed.map((req) => {
                const w = workers.find((x) => x.ownerId === req.ownerId);
                const isPending = ['pending', 'escalated'].includes(req.status);
                const sameDayCount = leaveReqs.filter((r) => r.targetDate === req.targetDate && r.id !== req.id && r.status !== 'rejected').length;
                const cap = Math.max(1, Math.floor(workers.length / 10) * maxPerTen);
                const overlapWarn = isPending && sameDayCount >= cap && !req.isEmergency;
                return (
                  <div key={`${req.ownerId}_${req.id}`} className="p-4 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{w?.fullName || 'Worker'}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-700">
                            {req.targetDate} · {req.leaveDuration === 'half_day' ? 'Half Day' : 'Full Day'}
                          </span>
                          {req.isEmergency ? (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-bold">Emergency Leave</span>
                          ) : null}
                          {overlapWarn ? (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Overlap ({sameDayCount}/{cap})
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">{req.reason}</p>
                        {req.adminNote && !isPending ? (
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">Note: {req.adminNote}</p>
                        ) : null}
                      </div>
                      {!isPending ? <StatusText status={req.status} lang={lang} /> : null}
                    </div>
                    {isPending ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={rejectReasons[req.id] || ''}
                          onChange={(e) => setRejectReasons((p) => ({ ...p, [req.id]: e.target.value }))}
                          placeholder={lang === 'hi' ? 'अस्वीकृति/स्वीकृति कारण...' : 'Reason (required on reject)...'}
                          className="h-8 flex-1 min-w-[180px] rounded-lg border border-slate-300 px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleAction(req, 'rejected')}
                          className="h-8 px-3 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleAction(req, 'approved')}
                          className="h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Site-wise Leave Count & Balances */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Site-wise Leave Summary</h3>
            {siteLeaveCounts.length === 0 ? (
              <p className="text-xs text-slate-500">No sites found.</p>
            ) : (
              <div className="space-y-2">
                {siteLeaveCounts.map((s) => (
                  <div key={s.siteName} className="text-xs border-b border-slate-100 pb-2 last:border-0">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span className="truncate">{s.siteName}</span>
                      <span className="font-mono">Cap {s.maxCap}</span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500">
                      Crew: {s.crew} · {s.pending} pend · {s.approved} appr
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Worker Leave Balances</h3>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
              {workers.map((w) => (
                <div key={w.ownerId} className="py-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 truncate">{w.fullName}</span>
                  <span className="font-mono font-bold text-emerald-700">{w.leaveBalance} days</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
 * 4. COMPLAINTS HUB (General Complaints + Confidential Vault)
 * --------------------------------------------------------- */
export function AdminComplaintsHubView({
  lang,
  workers,
  complaints,
  confidentialComplaints,
  onResolveComplaint,
  onUpdateConfidential,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  complaints: WorkerComplaint[];
  confidentialComplaints: ConfidentialComplaint[];
  onResolveComplaint: (input: {
    complaint: WorkerComplaint;
    nextStatus: 'in_review' | 'resolved';
    resolutionNote: string;
  }) => Promise<void>;
  onUpdateConfidential: (
    id: string,
    status: ConfidentialComplaint['status'],
    officerNote: string
  ) => Promise<void>;
}) {
  const [tab, setTab] = useState<'general' | 'confidential'>('general');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');

  const handleResolve = async (c: WorkerComplaint, nextStatus: 'in_review' | 'resolved') => {
    setBusyId(c.id);
    try {
      await onResolveComplaint({
        complaint: c,
        nextStatus,
        resolutionNote: (notes[c.id] || '').trim() || `Marked ${nextStatus} by Admin.`,
      });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <MessageSquareWarning className="w-6 h-6 text-red-700" />
            <span>{lang === 'hi' ? 'शिकायतें व गोपनीय वॉल्ट' : 'Complaints & Confidential Vault'}</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'साइट शिकायतों का निपटारा करें और गोपनीय शिकायतें केवल एडमिन वॉल्ट में देखें'
              : 'Resolve site complaints and handle supervisor-hidden confidential reports securely'}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'general' ? 'bg-[#0F1B2D] text-white' : 'text-slate-600'
            }`}
          >
            Site Complaints ({complaints.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('confidential')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer inline-flex items-center gap-1 ${
              tab === 'confidential' ? 'bg-red-700 text-white' : 'text-red-700'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Confidential ({confidentialComplaints.length})
          </button>
        </div>
      </div>

      {tab === 'confidential' ? (
        <AdminConfidentialVaultView
          lang={lang}
          confidentialComplaints={confidentialComplaints}
          onUpdateConfidential={onUpdateConfidential}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          {complaints.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">No general complaints recorded.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {complaints.map((c) => {
                const w = workers.find((x) => x.ownerId === c.ownerId);
                return (
                  <div key={`${c.ownerId}_${c.id}`} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold bg-slate-100 px-2 py-0.5 rounded">
                          {c.trackingCode}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {w?.fullName || c.workerName || 'Worker'}
                        </span>
                        <span className="text-xs text-slate-500 capitalize">
                          {c.category.replaceAll('_', ' ')}
                        </span>
                        <StatusText status={c.status} lang={lang} />
                      </div>
                      <p className="text-xs text-slate-700">{c.description}</p>
                      {c.resolutionNote ? (
                        <p className="text-[11px] text-emerald-700 font-medium">Note: {c.resolutionNote}</p>
                      ) : null}
                    </div>
                    {c.status !== 'resolved' ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <input
                          type="text"
                          value={notes[c.id] || ''}
                          onChange={(e) => setNotes((p) => ({ ...p, [c.id]: e.target.value }))}
                          placeholder="Resolution note..."
                          className="h-9 w-48 rounded-lg border border-slate-300 px-3 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleResolve(c, 'in_review')}
                          className="h-9 px-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold cursor-pointer"
                        >
                          In Review
                        </button>
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleResolve(c, 'resolved')}
                          className="h-9 px-3.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Resolve
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
 * 5. NOTIFICATIONS (Dedicated Live Broadcast Center)
 * --------------------------------------------------------- */
export function AdminNotificationsView({
  lang,
  workers,
  availableSites,
  requests = [],
  complaints = [],
  confidentialComplaints = [],
  salarySlips = [],
  attendance = [],
}: {
  lang: Lang;
  workers: WorkerProfile[];
  availableSites: Array<{ id: string; name: string }>;
  requests?: WorkerRequest[];
  complaints?: WorkerComplaint[];
  confidentialComplaints?: ConfidentialComplaint[];
  salarySlips?: SalarySlip[];
  attendance?: AttendanceRecord[];
}) {
  const [notices, setNotices] = useState<BroadcastNotice[]>(() => loadBroadcastNotices());
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<NoticeCategory>('general');
  const [audience, setAudience] = useState<NoticeAudience>('all');
  const [siteId, setSiteId] = useState('all');
  const [pinned, setPinned] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('svr_notif_sound') !== 'off';
    } catch {
      return true;
    }
  });
  const [readAlertIds, setReadAlertIds] = useState<Set<string>>(() => {
    try {
      const raw = window.localStorage.getItem('svr_notif_read_ids');
      return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      return new Set();
    }
  });
  const slaCfg = useMemo(() => loadSlaConfig(), []);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    let active = true;
    void syncBroadcastNoticesFromCloud().then((list) => {
      if (active) setNotices(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // All 8 live system event alert types from PDF §13
  const systemAlerts = useMemo(() => {
    const list: Array<{ id: string; title: string; priority: 'critical' | 'high' | 'medium'; detail: string }> = [];
    const newWorkersReqs = requests.filter((r) => r.status === 'pending' && r.requestType !== 'advance' && r.requestType !== 'urgent_money');
    if (newWorkersReqs.length > 0) {
      list.push({ id: 'alt_new_req', title: 'New Worker Request Admin Alert', priority: 'medium', detail: `${newWorkersReqs.length} pending worker request(s)` });
    }
    const advReqs = requests.filter((r) => r.requestType === 'advance' && ['pending', 'escalated'].includes(r.status));
    if (advReqs.length > 0) {
      list.push({ id: 'alt_adv', title: 'New Advance Request Admin Alert', priority: 'high', detail: `${advReqs.length} salary advance request(s) awaiting decision` });
    }
    const emgReqs = requests.filter((r) => r.requestType === 'urgent_money' && ['pending', 'escalated'].includes(r.status));
    if (emgReqs.length > 0) {
      list.push({ id: 'alt_emg', title: 'Emergency Money Priority Alert', priority: 'critical', detail: `${emgReqs.length} urgent money request(s) (1h SLA)` });
    }
    const confOpen = confidentialComplaints.filter((c) => c.status !== 'resolved');
    if (confOpen.length > 0) {
      list.push({ id: 'alt_conf', title: 'Complaint Submitted Confidential Alert', priority: 'critical', detail: `${confOpen.length} confidential case(s) in isolated vault (details masked)` });
    }
    const ppeOver = requests.filter((r) => r.requestType === 'safety_ppe' && ['pending', 'escalated'].includes(r.status) && evaluateRequestSla(r, slaCfg).isOverdue);
    if (ppeOver.length > 0) {
      list.push({ id: 'alt_ppe', title: 'PPE Deadline Crossed Safety Alert', priority: 'critical', detail: `${ppeOver.length} PPE request(s) crossed 24h deadline` });
    }
    const escReqs = requests.filter((r) => r.status === 'escalated' || (['pending'].includes(r.status) && evaluateRequestSla(r, slaCfg).needsSupervisorEscalation));
    if (escReqs.length > 0) {
      list.push({ id: 'alt_esc', title: 'Supervisor Not Forwarding Escalation Alert', priority: 'high', detail: `${escReqs.length} request(s) escalated past 2h forwarding SLA` });
    }
    const pendingSal = salarySlips.filter((s) => s.paymentStatus !== 'paid');
    if (pendingSal.length > 0) {
      list.push({ id: 'alt_sal', title: 'Salary Pending Finance Alert', priority: 'high', detail: `${pendingSal.length} salary slip(s) pending UTR bank payout` });
    }
    const activeCrew = workers.filter((w) => isWorkerActive(w)).length;
    const presentToday = attendance.filter((a) => a.date === today && (a.status === 'present' || a.status === 'half_day')).length;
    if (activeCrew > 0 && presentToday / activeCrew < 0.7) {
      list.push({ id: 'alt_att', title: 'Site Attendance Low Attendance Alert', priority: 'high', detail: `Only ${presentToday}/${activeCrew} (${Math.round((presentToday / activeCrew) * 100)}%) present today` });
    }
    if (complaints.filter((c) => c.status !== 'resolved').length > 0) {
      list.push({ id: 'alt_cmp', title: 'Open Site Complaints Alert', priority: 'medium', detail: `${complaints.filter((c) => c.status !== 'resolved').length} general complaint(s) awaiting resolution` });
    }
    return list;
  }, [requests, complaints, confidentialComplaints, salarySlips, workers, attendance, slaCfg, today]);

  const unreadCount = systemAlerts.filter((a) => !readAlertIds.has(a.id)).length;

  const markRead = (id: string) => {
    const next = new Set(readAlertIds);
    next.add(id);
    setReadAlertIds(next);
    try {
      window.localStorage.setItem('svr_notif_read_ids', JSON.stringify(Array.from(next)));
    } catch {
      // ignore
    }
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      window.localStorage.setItem('svr_notif_sound', next ? 'on' : 'off');
    } catch {
      // ignore
    }
    if (next) {
      try {
        const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        const osc = ctx.createOscillator();
        osc.frequency.value = 660;
        osc.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } catch {
        // ignore audio errors
      }
    }
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setBusy(true);
    try {
      const item: BroadcastNotice = {
        id: `ntc_${Date.now()}`,
        title: title.trim(),
        message: message.trim(),
        category,
        audience,
        siteId,
        pinned,
        createdBy: 'Admin',
        createdAt: new Date().toISOString(),
      };
      const next = [item, ...notices];
      setNotices(next);
      await saveBroadcastNotices(next);

      let pushed = 0;
      if (audience === 'all' || audience === 'workers') {
        const notifCat: 'attendance' | 'general' | 'leave' | 'safety' | 'salary' =
          category === 'payroll'
            ? 'salary'
            : category === 'safety'
              ? 'safety'
              : category === 'shift'
                ? 'attendance'
                : 'general';
        pushed = await sendLiveBroadcastToWorkers(workers, {
          siteId,
          title: item.title,
          message: item.message,
          category: notifCat,
        });
      }
      setTitle('');
      setMessage('');
      setPinned(false);
      setFeedback(
        pushed > 0
          ? `Sent live to ${pushed} worker notification inbox(es)!`
          : 'Notice published and saved!'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-amber-600" />
            <span>{lang === 'hi' ? 'सूचनाएं व लाइव ब्रॉडकास्ट' : 'Notifications & Live Alert Center'}</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {unreadCount} unread system alert(s) · live broadcasts to SVR Labour & Supervisor apps
          </p>
        </div>
        <button
          type="button"
          onClick={toggleSound}
          className={`h-9 px-3.5 rounded-lg border text-xs font-semibold cursor-pointer ${
            soundEnabled ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-300 text-slate-600'
          }`}
        >
          Sound Alert: {soundEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Auto-Generated Priority Alert Feed (PDF §13) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-bold text-slate-800">
          <span>System Event Alerts ({systemAlerts.length}) · {unreadCount} Unread</span>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={() => {
                const all = new Set(systemAlerts.map((a) => a.id));
                setReadAlertIds(all);
                try {
                  window.localStorage.setItem('svr_notif_read_ids', JSON.stringify(Array.from(all)));
                } catch {
                  // ignore
                }
              }}
              className="text-sky-700 hover:underline cursor-pointer"
            >
              Mark all read
            </button>
          ) : null}
        </div>
        {systemAlerts.length === 0 ? (
          <p className="p-6 text-xs text-emerald-700 font-medium">All clear — no active system alerts right now.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {systemAlerts.map((a) => {
              const isRead = readAlertIds.has(a.id);
              return (
                <li
                  key={a.id}
                  className={`px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${isRead ? 'opacity-65 bg-white' : 'bg-amber-50/30'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        a.priority === 'critical'
                          ? 'bg-red-100 text-red-800'
                          : a.priority === 'high'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {a.priority}
                    </span>
                    <div>
                      <p className="font-bold text-slate-900">{a.title}</p>
                      <p className="text-slate-600">{a.detail}</p>
                    </div>
                  </div>
                  {!isRead ? (
                    <button
                      type="button"
                      onClick={() => markRead(a.id)}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold cursor-pointer"
                    >
                      Mark Read
                    </button>
                  ) : (
                    <span className="text-[10px] font-mono text-slate-400">Read</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <form onSubmit={handlePublish} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Send Broadcast Notice</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Notification title (e.g., Shift starts at 7:30 AM)"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <select value={category} onChange={(e) => setCategory(e.target.value as NoticeCategory)} className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs">
              <option value="general">General</option>
              <option value="urgent">Urgent</option>
              <option value="safety">Safety</option>
              <option value="shift">Shift</option>
              <option value="payroll">Payroll</option>
            </select>
            <select value={audience} onChange={(e) => setAudience(e.target.value as NoticeAudience)} className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs">
              <option value="all">Everyone</option>
              <option value="workers">Workers</option>
              <option value="supervisors">Supervisors</option>
            </select>
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs">
              <option value="all">All Sites</option>
              {availableSites.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>
        <textarea
          required
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Write full announcement message..."
          className="w-full rounded-lg border border-slate-300 p-3 text-sm"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="rounded border-slate-300" />
            <span>Pin at top</span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="h-10 px-5 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Megaphone className="w-3.5 h-3.5 text-amber-400" />
            <span>{busy ? 'Sending...' : 'Send Live Notification'}</span>
          </button>
        </div>
        {feedback ? <p className="text-xs font-semibold text-emerald-700">{feedback}</p> : null}
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
          Sent Notices History ({notices.length})
        </div>
        {notices.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No broadcasts sent yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {notices.map((n) => (
              <li key={n.id} className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold uppercase text-slate-700">
                      {n.category}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {n.audience} · {n.siteId}
                    </span>
                    <p className="text-sm font-bold text-slate-900">{n.title}</p>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const next = notices.map((x) => (x.id === n.id ? { ...x, pinned: !x.pinned } : x));
                      setNotices(next);
                      await saveBroadcastNotices(next);
                    }}
                    className={`p-2 rounded-lg border cursor-pointer ${
                      n.pinned ? 'bg-amber-50 border-amber-300 text-amber-700' : 'border-slate-200 text-slate-400'
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = notices.filter((x) => x.id !== n.id);
                      setNotices(next);
                      await saveBroadcastNotices(next);
                    }}
                    className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
 * 6. LIVE SITE MONITORING (Pulse + Map + Live Site Chat)
 * --------------------------------------------------------- */
export function AdminLiveMonitoringView({
  lang,
  workers,
  attendance,
  supervisors,
  requests = [],
  complaints = [],
  availableSites,
  selectedSiteId,
  onSelectSite,
  senderName,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  supervisors: SupervisorAssignment[];
  requests?: WorkerRequest[];
  complaints?: WorkerComplaint[];
  availableSites: Array<{ id: string; name: string }>;
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  senderName: string;
}) {
  const [sites, setSites] = useState<ManagedSite[]>(() => loadManagedSites());
  const [tab, setTab] = useState<'pulse' | 'chat'>('pulse');
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    let active = true;
    void syncManagedSitesFromCloud().then((list) => {
      if (active) setSites(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const cards = useMemo(() => {
    return availableSites.map((s) => {
      const crew = workers.filter((w) => w.siteId === s.id);
      const crewIds = new Set(crew.map((w) => w.ownerId));
      const activeCrew = crew.filter((w) => isWorkerActive(w)).length;
      const siteAttToday = attendance.filter(
        (a) => a.date === today && (a.siteId === s.id || crewIds.has(a.ownerId))
      );
      const presentToday = siteAttToday.filter(
        (a) => a.status === 'present' || a.status === 'half_day'
      ).length;
      const absentToday = siteAttToday.filter((a) => a.status === 'absent').length;
      const openComplaints = complaints.filter(
        (c) => c.status !== 'resolved' && (c.siteId === s.id || crewIds.has(c.ownerId))
      ).length;
      const pendingPpe = requests.filter(
        (r) => r.requestType === 'safety_ppe' && ['pending', 'escalated'].includes(r.status) && (r.siteId === s.id || crewIds.has(r.ownerId))
      ).length;
      const emergencyAlerts = requests.filter(
        (r) => (r.requestType === 'urgent_money' || r.isEmergency) && ['pending', 'escalated'].includes(r.status) && (r.siteId === s.id || crewIds.has(r.ownerId))
      ).length;
      const latestAtt = attendance
        .filter((a) => a.siteId === s.id || crewIds.has(a.ownerId))
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const sups = supervisors.filter((sup) => sup.assignedSiteId === s.id && sup.status === 'active');
      const geo = sites.find((m) => m.id === s.id);
      const pct = activeCrew > 0 ? Math.min(100, Math.round((presentToday / activeCrew) * 100)) : 0;
      return {
        ...s,
        activeCrew,
        presentToday,
        absentToday,
        openComplaints,
        pendingPpe,
        emergencyAlerts,
        lastSync: latestAtt?.date || 'No sync yet',
        pct,
        sups,
        geo,
      };
    });
  }, [availableSites, workers, attendance, supervisors, requests, complaints, sites, today]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Radio className="w-6 h-6 text-emerald-600" />
            <span>{lang === 'hi' ? 'लाइव साइट मॉनिटरिंग' : 'Live Site Monitoring'}</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time headcount, absent, complaints, PPE alerts, last attendance sync & live site chat
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('pulse')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'pulse' ? 'bg-[#0F1B2D] text-white' : 'text-slate-600'
            }`}
          >
            Live Pulse ({cards.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'chat' ? 'bg-[#0F1B2D] text-white' : 'text-slate-600'
            }`}
          >
            Site Chat
          </button>
        </div>
      </div>

      {tab === 'chat' ? (
        <SiteChatView
          lang={lang}
          siteId={selectedSiteId === 'all' ? (availableSites[0]?.id || 'site_sector18_plant') : selectedSiteId}
          siteName={availableSites.find((s) => s.id === selectedSiteId)?.name || availableSites[0]?.name || 'SVR Site'}
          senderName={senderName}
          senderRole="admin"
          availableSites={availableSites}
          onSelectSite={onSelectSite}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cards.map((c) => (
            <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{c.name}</span>
                  </h3>
                  <p className="text-xs font-mono text-slate-500 mt-0.5">{c.id}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  {c.emergencyAlerts > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">
                      {c.emergencyAlerts} EMERGENCY
                    </span>
                  ) : null}
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-mono font-bold">
                    {c.pct}% Live
                  </span>
                </div>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${c.pct}%` }} />
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                <div className="bg-emerald-50 rounded-lg p-1.5">
                  <p className="text-[10px] text-emerald-700">Present</p>
                  <p className="font-mono font-bold text-emerald-900">{c.presentToday}/{c.activeCrew}</p>
                </div>
                <div className="bg-red-50 rounded-lg p-1.5">
                  <p className="text-[10px] text-red-700">Absent</p>
                  <p className="font-mono font-bold text-red-900">{c.absentToday}</p>
                </div>
                <div className="bg-amber-50 rounded-lg p-1.5">
                  <p className="text-[10px] text-amber-800">Complaints</p>
                  <p className="font-mono font-bold text-amber-900">{c.openComplaints}</p>
                </div>
                <div className="bg-sky-50 rounded-lg p-1.5">
                  <p className="text-[10px] text-sky-700">Pending PPE</p>
                  <p className="font-mono font-bold text-sky-900">{c.pendingPpe}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-600 gap-2 pt-1">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-600" />
                  {c.geo ? `${c.geo.radiusMeters}m geofence` : 'Default geofence'}
                </span>
                <span className="font-mono text-slate-500">Last Sync: {c.lastSync}</span>
              </div>
              <p className="text-xs text-slate-500 border-t border-slate-100 pt-2">
                Supervisors:{' '}
                <span className="font-semibold text-slate-800">
                  {c.sups.map((s) => s.fullName).join(', ') || 'Unassigned'}
                </span>
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
 * 7. REPORTS & ANALYTICS
 * --------------------------------------------------------- */
export function AdminReportsView({
  lang,
  workers,
  supervisors = [],
  attendance,
  requests,
  complaints = [],
  confidentialComplaints = [],
  salarySlips,
  actor = 'Admin',
}: {
  lang: Lang;
  workers: WorkerProfile[];
  supervisors?: SupervisorAssignment[];
  attendance: AttendanceRecord[];
  requests: WorkerRequest[];
  complaints?: WorkerComplaint[];
  confidentialComplaints?: ConfidentialComplaint[];
  salarySlips: SalarySlip[];
  actor?: string;
  onExportCrewCsv?: () => void;
  onExportAttendanceCsv?: () => void;
  onExportPayrollCsv?: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileBarChart2 className="w-6 h-6 text-sky-600" />
            <span>{lang === 'hi' ? 'रिपोर्ट व एनालिटिक्स (12 रिपोर्ट्स)' : 'Reports & Analytics (All 12 Reports)'}</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Live charts + all 12 Enterprise v3.1 CSV/Excel/PDF reports with Date, Site & Worker filters
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" /> Print / PDF Report
        </button>
      </div>

      <AdminAnalyticsPanel
        lang={lang}
        workers={workers}
        attendance={attendance}
        requests={requests}
        salarySlips={salarySlips}
      />

      <AdminTenReportsCenter
        workers={workers}
        supervisors={supervisors}
        attendance={attendance}
        salarySlips={salarySlips}
        requests={requests}
        complaints={complaints}
        confidentialComplaints={confidentialComplaints}
        actor={actor}
      />
    </div>
  );
}

/* ---------------------------------------------------------
 * 8. SYSTEM SETTINGS
 * --------------------------------------------------------- */
export function AdminSystemSettingsView({
  lang,
  onSelectLang,
  workers,
  attendance,
  salarySlips,
}: {
  lang: Lang;
  onSelectLang: (next: Lang) => void;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  salarySlips: SalarySlip[];
}) {
  const [sla, setSla] = useState<SlaConfig>(() => loadSlaConfig());
  const [savedMsg, setSavedMsg] = useState('');

  const handleSaveSla = (e: FormEvent) => {
    e.preventDefault();
    saveSlaConfig(sla);
    setSavedMsg('SLA & system settings saved!');
    window.setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleBackupJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      portal: 'SVR Engineering Admin Web',
      workersCount: workers.length,
      attendanceCount: attendance.length,
      salarySlipsCount: salarySlips.length,
      workers,
      attendance,
      salarySlips,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `svr-admin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-slate-700" />
          <span>{lang === 'hi' ? 'सिस्टम सेटिंग्स' : 'System Settings'}</span>
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Appearance, language, SLA alert thresholds, and JSON data backup
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Appearance & Language</h3>
          <p className="text-xs text-slate-500">Switch between Dark/Light theme and English/Hindi</p>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <LanguageSwitcher lang={lang} onSelectLang={onSelectLang} />
        </div>
      </div>

      <form onSubmit={handleSaveSla} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">SLA Escalation Thresholds (Hours)</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Safety PPE SLA (h)</label>
            <input
              type="number"
              min={1}
              value={sla.ppeHours}
              onChange={(e) => setSla({ ...sla, ppeHours: Number(e.target.value) })}
              className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Normal Request SLA (h)</label>
            <input
              type="number"
              min={1}
              value={sla.normalRequestHours}
              onChange={(e) => setSla({ ...sla, normalRequestHours: Number(e.target.value) })}
              className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Emergency Money SLA (h)</label>
            <input
              type="number"
              min={1}
              value={sla.emergencyMoneyHours}
              onChange={(e) => setSla({ ...sla, emergencyMoneyHours: Number(e.target.value) })}
              className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Complaint SLA (h)</label>
            <input
              type="number"
              min={1}
              value={sla.complaintHours}
              onChange={(e) => setSla({ ...sla, complaintHours: Number(e.target.value) })}
              className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm"
            />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="h-9 px-5 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold cursor-pointer"
          >
            Save SLA Config
          </button>
          {savedMsg ? <span className="text-xs font-semibold text-emerald-700">{savedMsg}</span> : null}
        </div>
      </form>

      <AdminEnterpriseRulesPanel
        onSaved={(msg) => {
          setSavedMsg(msg);
          window.setTimeout(() => setSavedMsg(''), 3000);
        }}
      />

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Full Data Backup (JSON)</h3>
          <p className="text-xs text-slate-500">
            Download an instant snapshot of {workers.length} workers, {attendance.length} attendance logs & {salarySlips.length} slips.
          </p>
        </div>
        <button
          type="button"
          onClick={handleBackupJson}
          className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Download JSON Backup
        </button>
      </div>

      <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-950">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Firestore Cloud Sync Note:</strong> Run <code className="font-mono bg-amber-100 px-1 rounded">firebase deploy --only firestore:rules</code> once to enable live multi-device cloud sync for Sites, Document Vault, RBAC roles, and worker Pay Mode / photo profiles.
        </p>
      </div>
    </div>
  );
}
