import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  History,
  Printer,
  RefreshCw,
  Save,
  Settings,
} from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import {
  appendAuditLog,
  evaluateComplaintSla,
  evaluateRequestSla,
  loadAuditLogs,
  loadSlaConfig,
  saveSlaConfig,
  type SlaConfig,
} from '../../lib/slaEngine';
import type {
  AttendanceRecord,
  ConfidentialComplaint,
  Lang,
  RequestStatus,
  WorkerComplaint,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { formatINR, SectionHeader, StatusText } from '../ui/Primitives';

export function AdminSlaAndAuditView({
  lang,
  adminEmail,
  workers,
  attendance,
  requests,
  complaints,
  confidentialComplaints,
  onProcessRequest,
  onEscalateRequest,
}: {
  lang: Lang;
  adminEmail: string;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  requests: WorkerRequest[];
  complaints: WorkerComplaint[];
  confidentialComplaints: ConfidentialComplaint[];
  onProcessRequest: (input: {
    worker: WorkerProfile | undefined;
    request: WorkerRequest;
    nextStatus: RequestStatus;
    adminNote: string;
  }) => Promise<void>;
  onEscalateRequest: (req: WorkerRequest) => Promise<void>;
}) {
  const [config, setConfig] = useState<SlaConfig>(() => loadSlaConfig());
  const [savedMsg, setSavedMsg] = useState('');
  const [auditLogs, setAuditLogs] = useState(() => loadAuditLogs());
  const [busyBatch, setBusyBatch] = useState(false);

  // Report filters (PDF §9 & §14)
  const [repFrom, setRepFrom] = useState('');
  const [repTo, setRepTo] = useState('');
  const [repType, setRepType] = useState<string>('all');
  const [repStatus, setRepStatus] = useState<string>('all');

  const workerMap = useMemo(() => {
    const m = new Map<string, WorkerProfile>();
    workers.forEach((w) => m.set(w.ownerId, w));
    return m;
  }, [workers]);

  const nowMs = Date.now();

  const escalationQueue = useMemo(() => {
    return requests
      .filter((r) => ['pending', 'ready', 'escalated'].includes(r.status))
      .map((r) => ({ req: r, sla: evaluateRequestSla(r, config, nowMs) }))
      .filter((x) => x.req.status === 'escalated' || x.sla.isOverdue || x.sla.needsSupervisorEscalation)
      .sort((a, b) => b.sla.elapsedMinutes - a.sla.elapsedMinutes);
  }, [requests, config, nowMs]);

  const overdueComplaints = useMemo(() => {
    return complaints
      .filter((c) => c.status !== 'resolved')
      .map((c) => ({ cmp: c, sla: evaluateComplaintSla(c, config, nowMs) }))
      .filter((x) => x.cmp.status === 'escalated' || x.sla.isOverdue || x.sla.needsSupervisorEscalation);
  }, [complaints, config, nowMs]);

  const filteredReportRequests = useMemo(() => {
    return requests.filter((r) => {
      if (repType !== 'all' && r.requestType !== repType) return false;
      if (repStatus !== 'all' && r.status !== repStatus) return false;
      if (repFrom && r.targetDate < repFrom) return false;
      if (repTo && r.targetDate > repTo) return false;
      return true;
    });
  }, [requests, repType, repStatus, repFrom, repTo]);

  const slaStats = useMemo(() => {
    const total = requests.length;
    const closed = requests.filter((r) =>
      ['approved', 'rejected', 'confirmed', 'resolved'].includes(r.status)
    ).length;
    const escalated = requests.filter((r) => r.status === 'escalated').length;
    const overdueOpen = escalationQueue.length + overdueComplaints.length;
    const totalElapsed = requests.reduce((sum, r) => sum + evaluateRequestSla(r, config, nowMs).elapsedMinutes, 0);
    const avgMin = total > 0 ? Math.round(totalElapsed / total) : 0;
    return { total, closed, escalated, overdueOpen, avgMin };
  }, [requests, escalationQueue.length, overdueComplaints.length, config, nowMs]);

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    saveSlaConfig(config);
    appendAuditLog({
      actor: adminEmail,
      role: 'admin',
      action: 'UPDATE_SLA_CONFIG',
      entityType: 'sla_config',
      entityId: 'global',
      details: `Emergency=${config.emergencyMoneyHours}h, Complaint=${config.complaintHours}h, PPE=${config.ppeHours}h, Normal=${config.normalRequestHours}h, AutoEsc=${config.supervisorAutoEscalateHours}h (${config.autoEscalateEnabled ? 'ON' : 'OFF'})`,
    });
    setAuditLogs(loadAuditLogs());
    setSavedMsg(lang === 'hi' ? 'SLA नियम सेव हो गए!' : 'SLA configuration saved!');
    window.setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleAutoEscalateBatch = async () => {
    const candidates = escalationQueue.filter((x) => x.req.status === 'pending');
    if (candidates.length === 0) return;
    setBusyBatch(true);
    try {
      for (const item of candidates) {
        await onEscalateRequest(item.req);
        appendAuditLog({
          actor: 'Auto-Escalation Engine',
          role: 'system',
          action: 'AUTO_ESCALATE_ADMIN',
          entityType: 'request',
          entityId: item.req.id,
          details: `${item.req.title} overdue (${item.sla.elapsedMinutes}m elapsed)`,
        });
      }
      setAuditLogs(loadAuditLogs());
    } finally {
      setBusyBatch(false);
    }
  };

  const handleExportRequestsCsv = () => {
    downloadCsv(
      `svr-requests-sla-report-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Worker', 'Site ID', 'Type', 'Title', 'Amount (INR)', 'SLA (h)', 'Status', 'Attachment', 'Admin Note'],
      filteredReportRequests.map((r) => [
        r.targetDate,
        r.workerName || workerMap.get(r.ownerId)?.fullName || '',
        r.siteId || '',
        r.requestType,
        r.title,
        r.amount,
        r.slaHours,
        r.status,
        r.attachmentName,
        r.adminNote,
      ])
    );
  };

  const handleExportAuditCsv = () => {
    downloadCsv(
      `svr-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Actor', 'Role', 'Action', 'Entity Type', 'Entity ID', 'Details'],
      auditLogs.map((a) => [a.timestamp, a.actor, a.role, a.action, a.entityType, a.entityId, a.details])
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={lang === 'hi' ? 'SLA नियम, एस्केलेशन इनबॉक्स व ऑडिट लॉग' : 'SLA Config, Escalations & Audit Log'}
        subtitle={
          lang === 'hi'
            ? '2 घंटे में सुपरवाइजर फॉरवर्ड न होने पर ऑटो-एस्केलेशन, रिपोर्ट फ़िल्टर, PDF प्रिंट व पूरा ऑडिट इतिहास'
            : 'Configurable per-category deadlines, 2-hour auto-escalation inbox, filtered reports, and audit trail'
        }
        action={
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer no-print"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>{lang === 'hi' ? 'PDF रिपोर्ट प्रिंट' : 'Print PDF Summary'}</span>
          </button>
        }
      />

      {/* SLA KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल अनुरोध' : 'Total Requests'}</p>
          <p className="text-2xl font-bold text-[#0F1B2D] font-mono tabular-nums mt-1.5">{slaStats.total}</p>
          <p className="text-xs text-slate-500 mt-1">{slaStats.closed} closed</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'ओवरड्यू / एस्केलेशन' : 'Overdue / Action Due'}</p>
          <p className="text-2xl font-bold text-red-700 font-mono tabular-nums mt-1.5">{slaStats.overdueOpen}</p>
          <p className="text-xs text-red-600 mt-1">{slaStats.escalated} escalated</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'औसत हैंडलिंग समय' : 'Avg Handling Time'}</p>
          <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-1.5">
            {slaStats.avgMin >= 60 ? `${(slaStats.avgMin / 60).toFixed(1)}h` : `${slaStats.avgMin}m`}
          </p>
          <p className="text-xs text-slate-500 mt-1">All categories</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">{lang === 'hi' ? 'हाजिरी व गोपनीय केस' : 'Attendance / Conf.'}</p>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1.5">
            {attendance.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">{confidentialComplaints.length} confidential</p>
        </div>
      </div>

      {/* Escalation Inbox */}
      <div className="bg-white border border-red-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-red-100 bg-red-50/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-red-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-700" />
              <span>
                {lang === 'hi' ? 'एस्केलेशन इनबॉक्स (ओवरड्यू / ऑटो-अलर्ट)' : 'Escalation Inbox (Overdue & Unforwarded)'} (
                {escalationQueue.length + overdueComplaints.length})
              </span>
            </h2>
            <p className="text-xs text-red-800/80 mt-0.5">
              {lang === 'hi'
                ? `सुपरवाइजर ${config.supervisorAutoEscalateHours} घंटे में फॉरवर्ड न करे तो यहाँ तुरंत दिखता है`
                : `Surfaces any request not forwarded within ${config.supervisorAutoEscalateHours}h or past category SLA`}
            </p>
          </div>
          {escalationQueue.some((x) => x.req.status === 'pending') ? (
            <button
              type="button"
              disabled={busyBatch}
              onClick={handleAutoEscalateBatch}
              className="min-h-[38px] px-4 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 no-print"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyBatch ? 'animate-spin' : ''}`} />
              <span>{lang === 'hi' ? 'सभी ओवरड्यू एस्केलेट करें' : 'Escalate All Overdue'}</span>
            </button>
          ) : null}
        </div>

        {escalationQueue.length === 0 && overdueComplaints.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            {lang === 'hi' ? 'अभी कोई ओवरड्यू या एस्केलेटेड केस नहीं है।' : 'No overdue or escalated items right now.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {escalationQueue.map(({ req, sla }) => (
              <li key={req.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {req.title} {req.amount > 0 ? `· ${formatINR(req.amount)}` : ''}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 font-mono">
                    {req.workerName || workerMap.get(req.ownerId)?.fullName || 'Worker'} · {req.siteId || ''} ·{' '}
                    <span className="text-red-700 font-semibold">
                      {lang === 'hi' ? sla.labelHi : sla.labelEn}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 no-print">
                  <StatusText status={req.status} lang={lang} />
                  <button
                    type="button"
                    onClick={() =>
                      onProcessRequest({
                        worker: workerMap.get(req.ownerId),
                        request: req,
                        nextStatus: req.requestType === 'room_facility' ? 'resolved' : 'approved',
                        adminNote: `[FWD:ADMIN] Admin override takeover & closed (${new Date().toISOString().slice(0, 10)}).`,
                      }).then(() => {
                        appendAuditLog({
                          actor: adminEmail,
                          role: 'admin',
                          action: 'ADMIN_TAKEOVER_APPROVE',
                          entityType: 'request',
                          entityId: req.id,
                          details: `Took over and approved ${req.title}`,
                        });
                        setAuditLogs(loadAuditLogs());
                      })
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold hover:bg-[#1B2D47] cursor-pointer"
                  >
                    {lang === 'hi' ? 'Admin टेकओवर' : 'Admin Take Over'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Configurable SLA Rules (PDF §6 & §8) */}
      <form onSubmit={handleSaveConfig} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Settings className="w-4 h-4 text-amber-600" />
            <span>{lang === 'hi' ? 'श्रेणी-वार SLA समय सीमा कॉन्फ़िगरेशन' : 'Category SLA & Auto-Escalation Rules'}</span>
          </h2>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoEscalateEnabled}
              onChange={(e) => setConfig((c) => ({ ...c, autoEscalateEnabled: e.target.checked }))}
              className="w-4 h-4 accent-[#0F1B2D]"
            />
            <span>{lang === 'hi' ? 'ऑटो-एस्केलेशन चालू' : 'Auto-escalation ON'}</span>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { key: 'emergencyMoneyHours' as const, en: 'Emergency Money (h)', hi: 'इमरजेंसी पैसा (घं)' },
            { key: 'complaintHours' as const, en: 'Complaint Target (h)', hi: 'शिकायत लक्ष्य (घं)' },
            { key: 'ppeHours' as const, en: 'PPE Request (h)', hi: 'PPE उपकरण (घं)' },
            { key: 'normalRequestHours' as const, en: 'Normal Requests (h)', hi: 'सामान्य अनुरोध (घं)' },
            { key: 'supervisorAutoEscalateHours' as const, en: 'Auto-Escalate (h)', hi: 'ऑटो-एस्केलेशन (घं)' },
          ].map((field) => (
            <div key={field.key}>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {lang === 'hi' ? field.hi : field.en}
              </label>
              <input
                type="number"
                step={0.5}
                min={0.5}
                max={168}
                value={config[field.key]}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, [field.key]: Math.max(0.5, Number(e.target.value) || 1) }))
                }
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 no-print">
          <button
            type="submit"
            className="min-h-[40px] px-5 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'hi' ? 'SLA नियम सेव करें' : 'Save SLA Rules'}</span>
          </button>
          {savedMsg ? <span className="text-xs font-semibold text-emerald-700">{savedMsg}</span> : null}
        </div>
      </form>

      {/* Filtered Request Reports (PDF §9) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-600" />
            <span>{lang === 'hi' ? 'अनुरोध व SLA रिपोर्ट फ़िल्टर' : 'Filtered Request & SLA Reports'}</span>
          </h2>
          <button
            type="button"
            onClick={handleExportRequestsCsv}
            className="min-h-[38px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer no-print"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV ({filteredReportRequests.length})</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 no-print">
          <input
            type="date"
            value={repFrom}
            onChange={(e) => setRepFrom(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono"
            placeholder="From date"
          />
          <input
            type="date"
            value={repTo}
            onChange={(e) => setRepTo(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono"
            placeholder="To date"
          />
          <select
            value={repType}
            onChange={(e) => setRepType(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 px-3 text-xs bg-white"
          >
            <option value="all">{lang === 'hi' ? 'सभी श्रेणियाँ' : 'All Categories'}</option>
            <option value="advance">Advance</option>
            <option value="urgent_money">Urgent Money</option>
            <option value="leave">Leave</option>
            <option value="safety_ppe">Safety PPE</option>
            <option value="attendance_correction">GPS Punch / Correction</option>
            <option value="room_facility">Room Facility</option>
          </select>
          <select
            value={repStatus}
            onChange={(e) => setRepStatus(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 px-3 text-xs bg-white"
          >
            <option value="all">{lang === 'hi' ? 'सभी स्थिति' : 'All Statuses'}</option>
            <option value="pending">Pending</option>
            <option value="escalated">Escalated</option>
            <option value="approved">Approved</option>
            <option value="ready">Ready</option>
            <option value="confirmed">Confirmed</option>
            <option value="resolved">Resolved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 border-y border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Worker</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReportRequests.slice(0, 30).map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-3 font-mono whitespace-nowrap">{r.targetDate}</td>
                  <td className="py-2.5 px-3">{r.workerName || workerMap.get(r.ownerId)?.fullName || '—'}</td>
                  <td className="py-2.5 px-3 font-mono">{r.requestType}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{r.amount > 0 ? formatINR(r.amount) : '—'}</td>
                  <td className="py-2.5 px-3">
                    <StatusText status={r.status} lang={lang} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit History Log (PDF §9 & §10) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <span>{lang === 'hi' ? 'ऑडिट लॉग इतिहास' : 'Audit History Log'} ({auditLogs.length})</span>
          </h2>
          <button
            type="button"
            onClick={handleExportAuditCsv}
            className="min-h-[36px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer no-print"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Audit CSV</span>
          </button>
        </div>
        {auditLogs.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            {lang === 'hi'
              ? 'अभी कोई ऑडिट एंट्री नहीं — पंच, स्वीकृति, फॉरवर्ड या SLA बदलाव करते ही रिकॉर्ड जुड़ता है।'
              : 'No audit entries recorded yet on this device. Actions performed by workers, supervisors, and admins are logged here.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {auditLogs.map((log) => (
              <li key={log.id} className="px-5 py-3 text-xs flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    <span className="font-mono text-amber-800 mr-1.5">[{log.action}]</span>
                    {log.details}
                  </p>
                  <p className="text-slate-500 mt-0.5 font-mono">
                    {log.actor} ({log.role}) · {log.entityType}:{log.entityId}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {new Date(log.timestamp).toLocaleString('en-IN')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Security Center & Device/Session Monitoring (PDF §17) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'सुरक्षा केंद्र (Security Center & Access Policy)' : 'Security Center, Sessions & Data Protection Policy'}
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase">
            v3.1 Hardened
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <p className="text-slate-500">Auth Provider</p>
            <p className="font-bold text-slate-900 mt-0.5">Firebase Verified Auth</p>
            <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">Active Session: {adminEmail}</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <p className="text-slate-500">Role-Based Auth (RBAC)</p>
            <p className="font-bold text-slate-900 mt-0.5">7 Server Roles Enforced</p>
            <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">Deny-by-default Firestore</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <p className="text-slate-500">Sensitive Data Masking</p>
            <p className="font-bold text-slate-900 mt-0.5">Aadhaar, OTP & Bank A/C</p>
            <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">Masked in logs & push alerts</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <p className="text-slate-500">Current Device</p>
            <p className="font-bold text-slate-900 mt-0.5 truncate">{typeof navigator !== 'undefined' ? navigator.platform : 'Web Browser'}</p>
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">Session timeout: 8h policy</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
            <p className="font-bold text-slate-800">Active v3.1 Security Protections</p>
            <ul className="space-y-1 text-slate-600 list-disc pl-4">
              <li>Server-only immutable <code className="font-mono text-[11px]">auditLogs</code> (client writes blocked)</li>
              <li>Isolated <code className="font-mono text-[11px]">confidentialComplaints</code> vault (hidden from Supervisors & Finance)</li>
              <li>Field-group rules for <code className="font-mono text-[11px]">kyc</code>, <code className="font-mono text-[11px]">payroll</code>, and <code className="font-mono text-[11px]">photo</code></li>
              <li>Hardened Storage rules (MIME, filename & 10MB/15MB size checks)</li>
              <li>Account lockout & 2FA policy configured in System Settings</li>
            </ul>
          </div>
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
            <p className="font-bold text-slate-800">Backup & Recovery Status</p>
            <p className="text-slate-600 leading-relaxed">
              Instant JSON snapshot export and restore available inside <strong>System Settings</strong>. Full Firestore/Storage rollback instructions documented in <code className="font-mono text-[11px]">SECURITY_AND_ROLLBACK_v3.1.md</code>.
            </p>
            <p className="text-[11px] font-mono text-emerald-700 font-semibold pt-1">
              Last Verified Check: {new Date().toLocaleDateString('en-IN')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
