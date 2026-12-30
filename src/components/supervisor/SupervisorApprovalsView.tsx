import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  MessageSquareWarning,
  Paperclip,
  Receipt,
  XCircle,
} from 'lucide-react';
import { loadEvidencePreview } from '../../lib/evidenceStore';
import {
  appendAuditLog,
  evaluateComplaintSla,
  evaluateRequestSla,
  formatActionNote,
  loadSlaConfig,
  parsePaymentMeta,
} from '../../lib/slaEngine';
import type {
  Lang,
  RequestStatus,
  TeamLeaveSlot,
  WorkerComplaint,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { formatINR, SectionHeader, StatusText } from '../ui/Primitives';

type QueueFilter = 'pending' | 'escalated' | 'urgent' | 'leave' | 'advance' | 'attendance' | 'complaints' | 'history';

export function SupervisorApprovalsView({
  lang,
  workers,
  requests,
  complaints,
  teamLeaves,
  onProcessRequest,
  onResolveComplaint,
  actorLabel = 'Supervisor',
}: {
  lang: Lang;
  workers: WorkerProfile[];
  requests: WorkerRequest[];
  complaints: WorkerComplaint[];
  teamLeaves: TeamLeaveSlot[];
  onProcessRequest: (input: {
    worker: WorkerProfile | undefined;
    request: WorkerRequest;
    nextStatus: RequestStatus;
    adminNote: string;
    expectedDate?: string;
  }) => Promise<void>;
  onResolveComplaint: (input: {
    complaint: WorkerComplaint;
    nextStatus: 'in_review' | 'resolved';
    resolutionNote: string;
  }) => Promise<void>;
  actorLabel?: string;
}) {
  const [filter, setFilter] = useState<QueueFilter>('pending');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [approvedAmounts, setApprovedAmounts] = useState<Record<string, string>>({});
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const slaConfig = loadSlaConfig();

  const workerMap = useMemo(() => {
    const m = new Map<string, WorkerProfile>();
    workers.forEach((w) => m.set(w.ownerId, w));
    return m;
  }, [workers]);

  // Exclude safety_ppe (handled in dedicated Safety OTP tab)
  const queueRequests = useMemo(
    () => requests.filter((r) => r.requestType !== 'safety_ppe'),
    [requests]
  );

  const activeRequests = useMemo(
    () => queueRequests.filter((r) => ['pending', 'escalated'].includes(r.status)),
    [queueRequests]
  );

  const openComplaints = useMemo(
    () => complaints.filter((c) => c.status !== 'resolved'),
    [complaints]
  );

  const escalatedRequests = useMemo(
    () =>
      activeRequests.filter((r) => {
        const sla = evaluateRequestSla(r, slaConfig, nowMs);
        return r.status === 'escalated' || sla.isOverdue || sla.needsSupervisorEscalation;
      }),
    [activeRequests, slaConfig, nowMs]
  );

  const displayedRequests = useMemo(() => {
    if (filter === 'pending') return activeRequests;
    if (filter === 'escalated') return escalatedRequests;
    if (filter === 'urgent') return activeRequests.filter((r) => r.requestType === 'urgent_money');
    if (filter === 'leave') return activeRequests.filter((r) => r.requestType === 'leave');
    if (filter === 'advance') return activeRequests.filter((r) => r.requestType === 'advance');
    if (filter === 'attendance') {
      return activeRequests.filter((r) => r.requestType === 'attendance_correction');
    }
    if (filter === 'history') {
      return queueRequests.filter((r) => !['pending', 'escalated'].includes(r.status));
    }
    return [];
  }, [filter, activeRequests, escalatedRequests, queueRequests]);

  const getTeamLeaveUsage = (worker: WorkerProfile | undefined, req: WorkerRequest) => {
    const teamId = worker?.teamId || req.teamId || 'team_fab_alpha';
    const teamSize = worker?.teamSize || 10;
    const maxAllowed = Math.max(1, Math.floor(teamSize / 10));
    const slot = teamLeaves.find((s) => s.teamId === teamId && s.date === req.targetDate);
    return {
      teamId,
      approved: slot ? slot.approvedCount : 0,
      maxAllowed,
    };
  };

  const handleRequestAction = async (
    req: WorkerRequest,
    nextStatus: RequestStatus,
    stage?: 'SUPERVISOR' | 'HR' | 'ADMIN'
  ) => {
    setBusyId(req.id);
    const isMoney = req.requestType === 'advance' || req.requestType === 'urgent_money';
    const parsedAmt = isMoney ? Number(approvedAmounts[req.id] || req.amount || 0) : 0;
    const formattedNote = formatActionNote(notes[req.id] || '', {
      stage,
      approvedAmount: nextStatus === 'approved' && parsedAmt > 0 ? parsedAmt : undefined,
      utr: nextStatus === 'approved' ? utrInputs[req.id] : undefined,
    });
    try {
      await onProcessRequest({
        worker: workerMap.get(req.ownerId),
        request: req,
        nextStatus,
        adminNote: formattedNote,
        expectedDate: req.targetDate,
      });
      appendAuditLog({
        actor: actorLabel,
        role: actorLabel.toLowerCase().includes('admin') ? 'admin' : 'supervisor',
        action: stage ? `FORWARD_TO_${stage}` : nextStatus.toUpperCase(),
        entityType: 'request',
        entityId: req.id,
        details: `${req.title} (${req.workerName || 'Worker'})${parsedAmt > 0 ? ` · ₹${parsedAmt}` : ''}${utrInputs[req.id] ? ` · UTR ${utrInputs[req.id]}` : ''}`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleComplaintAction = async (
    cmp: WorkerComplaint,
    nextStatus: 'in_review' | 'resolved'
  ) => {
    setBusyId(cmp.id);
    try {
      await onResolveComplaint({
        complaint: cmp,
        nextStatus,
        resolutionNote: notes[cmp.id] || '',
      });
      appendAuditLog({
        actor: actorLabel,
        role: actorLabel.toLowerCase().includes('admin') ? 'admin' : 'supervisor',
        action: `COMPLAINT_${nextStatus.toUpperCase()}`,
        entityType: 'complaint',
        entityId: cmp.trackingCode,
        details: `${cmp.category} · ${notes[cmp.id] || ''}`.trim(),
      });
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ id: QueueFilter; label: string; count?: number }> = [
    { id: 'pending', label: lang === 'hi' ? 'लंबित' : 'Pending', count: activeRequests.length },
    { id: 'escalated', label: lang === 'hi' ? 'SLA / एस्केलेटेड' : 'Escalated / SLA', count: escalatedRequests.length },
    {
      id: 'urgent',
      label: lang === 'hi' ? 'तत्काल पैसे' : 'Urgent ₹',
      count: activeRequests.filter((r) => r.requestType === 'urgent_money').length,
    },
    {
      id: 'leave',
      label: lang === 'hi' ? 'छुट्टी' : 'Leave',
      count: activeRequests.filter((r) => r.requestType === 'leave').length,
    },
    {
      id: 'advance',
      label: lang === 'hi' ? 'एडवांस' : 'Advance',
      count: activeRequests.filter((r) => r.requestType === 'advance').length,
    },
    {
      id: 'attendance',
      label: lang === 'hi' ? 'GPS पंच' : 'GPS Punch',
      count: activeRequests.filter((r) => r.requestType === 'attendance_correction').length,
    },
    {
      id: 'complaints',
      label: lang === 'hi' ? 'शिकायतें' : 'Complaints',
      count: openComplaints.length,
    },
    { id: 'history', label: lang === 'hi' ? 'इतिहास' : 'History' },
  ];

  return (
    <div className="space-y-5">
      <SectionHeader
        title={lang === 'hi' ? 'अनुरोध व शिकायत स्वीकृति' : 'Requests & Complaints Queue'}
        subtitle={
          lang === 'hi'
            ? 'Worker → Supervisor → HR → Admin चेन · UTR भुगतान संदर्भ, GPS पंच सत्यापन व 2-घंटे SLA एस्केलेशन'
            : 'Worker → Supervisor → HR → Admin workflow · UTR tracking, GPS punch verification & 2h SLA escalation'
        }
      />

      <div className="flex flex-wrap gap-2">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setFilter(tb.id)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              filter === tb.id
                ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tb.label}
            {typeof tb.count === 'number' ? ` (${tb.count})` : ''}
          </button>
        ))}
      </div>

      {filter === 'leave' ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900">
              {lang === 'hi'
                ? '14-दिन टीम छुट्टी उपलब्धता कैलेंडर (अधिकतम 1 प्रति 10 वर्कर)'
                : '14-Day Team Leave Coverage Calendar (Max 1 per 10 Workers)'}
            </h3>
            <span className="text-[11px] text-slate-500">
              {lang === 'hi' ? 'हरा = स्लॉट खाली · लाल = भरा हुआ' : 'Green = Slot open · Red = Full'}
            </span>
          </div>
          <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
            {Array.from({ length: 14 }).map((_, idx) => {
              const dt = new Date(Date.now() + idx * 86400000);
              const iso = dt.toISOString().slice(0, 10);
              const dayNum = dt.getDate();
              const approved = teamLeaves
                .filter((s) => s.date === iso)
                .reduce((acc, s) => acc + (Number(s.approvedCount) || 0), 0);
              const pending = requests.filter(
                (r) => r.requestType === 'leave' && !r.isEmergency && r.targetDate === iso && r.status === 'pending'
              ).length;
              const maxAllowed = Math.max(
                1,
                teamLeaves.find((s) => s.date === iso)?.maxAllowed || Math.floor(Math.max(10, workers.length) / 10)
              );
              const full = approved >= maxAllowed;
              return (
                <div
                  key={iso}
                  title={`${iso}: ${approved}/${maxAllowed} approved, ${pending} pending`}
                  className={`rounded-xl border p-1.5 text-center tabular-nums ${
                    full
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : approved > 0 || pending > 0
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                  }`}
                >
                  <p className="text-xs font-bold">{dayNum}</p>
                  <p className="text-[10px] font-semibold">
                    {approved}/{maxAllowed}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {filter === 'complaints' ? (
        openComplaints.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-sm text-slate-500">
            {lang === 'hi' ? 'कोई खुली रूम या साइट शिकायत नहीं है।' : 'No open general complaints.'}
          </div>
        ) : (
          <div className="space-y-3">
            {openComplaints.map((cmp) => {
              const w = workerMap.get(cmp.ownerId);
              const sla = evaluateComplaintSla(cmp, slaConfig, nowMs);
              const preview = cmp.evidenceName ? loadEvidencePreview(cmp.evidenceName) : '';
              return (
                <div
                  key={cmp.id}
                  className={`bg-white border rounded-2xl p-5 space-y-3 ${
                    sla.isOverdue ? 'border-red-300 bg-red-50/20' : 'border-slate-200/90'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono text-slate-500">
                        {cmp.trackingCode} · {w?.fullName || cmp.workerName || 'Worker'} ·{' '}
                        {w?.roomNumber || ''}
                      </p>
                      <h3 className="text-base font-bold text-slate-900 mt-0.5 flex items-center gap-2">
                        <MessageSquareWarning className="w-4 h-4 text-amber-600" />
                        <span>{cmp.category.replaceAll('_', ' ')}</span>
                      </h3>
                      <p className="text-sm text-slate-700 mt-1">{cmp.description}</p>
                      <p
                        className={`text-xs mt-1.5 font-medium flex items-center gap-1.5 ${
                          sla.isOverdue ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {sla.isOverdue ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{lang === 'hi' ? sla.labelHi : sla.labelEn}</span>
                      </p>
                      {cmp.evidenceName ? (
                        <p className="text-xs text-slate-500 mt-1 font-mono flex items-center gap-1">
                          <Paperclip className="w-3 h-3" /> {cmp.evidenceType}: {cmp.evidenceName}
                        </p>
                      ) : null}
                    </div>
                    <StatusText status={cmp.status} lang={lang} />
                  </div>

                  {preview ? (
                    <img
                      src={preview}
                      alt={cmp.evidenceName}
                      className="w-20 h-20 rounded-xl object-cover border border-slate-200"
                    />
                  ) : null}

                  <input
                    type="text"
                    value={notes[cmp.id] ?? cmp.resolutionNote}
                    onChange={(e) => setNotes((p) => ({ ...p, [cmp.id]: e.target.value }))}
                    placeholder={
                      lang === 'hi' ? 'समाधान टिप्पणी लिखें...' : 'Enter action / resolution note...'
                    }
                    className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm bg-white"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === cmp.id}
                      onClick={() => handleComplaintAction(cmp, 'in_review')}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      {lang === 'hi' ? 'जांच शुरू करें' : 'Mark In Review'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === cmp.id}
                      onClick={() => handleComplaintAction(cmp, 'resolved')}
                      className="min-h-[42px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {lang === 'hi' ? 'हल चिह्नित करें' : 'Mark Resolved'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : displayedRequests.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-sm text-slate-500">
          {lang === 'hi' ? 'इस श्रेणी में कोई आवेदन नहीं है।' : 'No requests in this view.'}
        </div>
      ) : (
        <div className="space-y-3">
          {displayedRequests.map((req) => {
            const w = workerMap.get(req.ownerId);
            const sla = evaluateRequestSla(req, slaConfig, nowMs);
            const meta = parsePaymentMeta(req.adminNote);
            const isMoney = req.requestType === 'advance' || req.requestType === 'urgent_money';
            const leaveSlot =
              req.requestType === 'leave' && !req.isEmergency ? getTeamLeaveUsage(w, req) : null;
            const slotFull = leaveSlot ? leaveSlot.approved >= leaveSlot.maxAllowed : false;
            const isActive = ['pending', 'escalated'].includes(req.status);
            const preview = req.attachmentName ? loadEvidencePreview(req.attachmentName) : '';

            return (
              <div
                key={req.id}
                className={`bg-white border rounded-2xl p-5 space-y-3 ${
                  (req.requestType === 'urgent_money' || sla.isOverdue || sla.needsSupervisorEscalation) && isActive
                    ? 'border-amber-300 bg-amber-50/25'
                    : 'border-slate-200/90'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-slate-500">
                      {w?.fullName || req.workerName || 'Worker'} · {w?.employeeCode || ''} ·{' '}
                      {req.targetDate}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5">
                      <h3 className="text-base font-bold text-slate-900">
                        {req.title}
                        {req.amount > 0 ? (
                          <span className="font-mono text-amber-800 ml-2">
                            {formatINR(req.amount)}
                          </span>
                        ) : null}
                      </h3>
                      {meta.stage ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                          {meta.stage}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-slate-700 mt-1">{req.reason}</p>
                    {req.attachmentName ? (
                      <p className="text-xs text-slate-500 mt-1 font-mono flex items-center gap-1">
                        <Paperclip className="w-3 h-3" /> {req.attachmentName}
                      </p>
                    ) : null}
                    <p
                      className={`text-xs mt-1.5 font-medium flex items-center gap-1.5 ${
                        isActive && (sla.isOverdue || sla.needsSupervisorEscalation)
                          ? 'text-red-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {isActive && sla.isOverdue ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>
                        {lang === 'hi' ? sla.labelHi : sla.labelEn}
                        {req.isEmergency ? ' · EMERGENCY' : ''}
                      </span>
                    </p>
                  </div>
                  <StatusText status={req.status} lang={lang} />
                </div>

                {preview ? (
                  <img
                    src={preview}
                    alt={req.attachmentName}
                    className="w-20 h-20 rounded-xl object-cover border border-slate-200"
                  />
                ) : null}

                {sla.needsSupervisorEscalation && isActive ? (
                  <div className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-red-50 text-red-800 border border-red-200">
                    {lang === 'hi'
                      ? `ऑटो-एस्केलेशन अलर्ट: सुपरवाइजर द्वारा ${slaConfig.supervisorAutoEscalateHours} घंटे के भीतर फॉरवर्ड नहीं हुआ`
                      : `Auto-Escalation Alert: Not forwarded by supervisor within ${slaConfig.supervisorAutoEscalateHours}h target`}
                  </div>
                ) : null}

                {leaveSlot && isActive ? (
                  <div
                    className={`rounded-xl px-3.5 py-2 text-xs font-medium ${
                      slotFull
                        ? 'bg-red-50 text-red-800 border border-red-200'
                        : 'bg-slate-50 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {lang === 'hi'
                      ? `टीम (${leaveSlot.teamId}) में ${req.targetDate} के सामान्य छुट्टी स्लॉट: ${leaveSlot.approved}/${leaveSlot.maxAllowed} भरे हैं`
                      : `Team (${leaveSlot.teamId}) normal leave slots on ${req.targetDate}: ${leaveSlot.approved}/${leaveSlot.maxAllowed} used`}
                  </div>
                ) : null}

                {isActive ? (
                  <>
                    {isMoney ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            {lang === 'hi' ? 'स्वीकृत राशि (₹)' : 'Approved Amount (₹)'}
                          </label>
                          <input
                            type="number"
                            value={approvedAmounts[req.id] ?? String(req.amount || '')}
                            onChange={(e) =>
                              setApprovedAmounts((p) => ({ ...p, [req.id]: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                            <Receipt className="w-3 h-3" />
                            <span>{lang === 'hi' ? 'UTR / भुगतान संदर्भ' : 'UTR / Payment Ref'}</span>
                          </label>
                          <input
                            type="text"
                            value={utrInputs[req.id] ?? meta.utr ?? ''}
                            onChange={(e) =>
                              setUtrInputs((p) => ({ ...p, [req.id]: e.target.value }))
                            }
                            placeholder="UTR1234567890"
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-mono bg-white"
                          />
                        </div>
                      </div>
                    ) : null}

                    <input
                      type="text"
                      value={notes[req.id] ?? meta.cleanNote}
                      onChange={(e) => setNotes((p) => ({ ...p, [req.id]: e.target.value }))}
                      placeholder={
                        lang === 'hi' ? 'टिप्पणी लिखें (Supervisor / HR / Admin)...' : 'Add review / approval remark...'
                      }
                      className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm bg-white"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === req.id || (slotFull && req.requestType === 'leave' && !req.isEmergency)}
                        onClick={() =>
                          handleRequestAction(
                            req,
                            req.requestType === 'room_facility' || req.requestType === 'tech_support'
                              ? 'resolved'
                              : 'approved'
                          )
                        }
                        className="min-h-[42px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {req.requestType === 'room_facility'
                            ? lang === 'hi'
                              ? 'हल हुआ चिह्नित करें'
                              : 'Resolve'
                            : lang === 'hi'
                              ? 'मंजूर करें'
                              : 'Approve'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleRequestAction(req, 'pending', 'HR')}
                        className="min-h-[42px] px-4 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 hover:bg-indigo-100 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                        <span>{lang === 'hi' ? 'HR को फॉरवर्ड' : 'Forward to HR'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleRequestAction(req, 'escalated', 'ADMIN')}
                        className="min-h-[42px] px-4 rounded-xl bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                        <span>{lang === 'hi' ? 'Admin को भेजें' : 'Escalate Admin'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleRequestAction(req, 'rejected')}
                        className="min-h-[42px] px-4 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{lang === 'hi' ? 'अस्वीकार करें' : 'Reject'}</span>
                      </button>
                    </div>
                  </>
                ) : (meta.approvedAmount || meta.utr || meta.cleanNote) ? (
                  <div className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 space-y-0.5">
                    {(meta.approvedAmount || meta.utr) ? (
                      <p className="font-mono text-emerald-800 font-semibold">
                        {meta.approvedAmount ? `Approved: ${formatINR(meta.approvedAmount)}` : ''}
                        {meta.approvedAmount && meta.utr ? ' · ' : ''}
                        {meta.utr ? `UTR: ${meta.utr}` : ''}
                      </p>
                    ) : null}
                    {meta.cleanNote ? <p>{meta.cleanNote}</p> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
