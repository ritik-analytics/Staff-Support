import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, MessageSquareWarning, XCircle } from 'lucide-react';
import { getMillis } from '../../types';
import type {
  Lang,
  RequestStatus,
  TeamLeaveSlot,
  WorkerComplaint,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { formatINR, SectionHeader, StatusText } from '../ui/Primitives';

type QueueFilter = 'pending' | 'escalated' | 'urgent' | 'leave' | 'advance' | 'complaints' | 'history';

export function SupervisorApprovalsView({
  lang,
  workers,
  requests,
  complaints,
  teamLeaves,
  onProcessRequest,
  onResolveComplaint,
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
}) {
  const [filter, setFilter] = useState<QueueFilter>('pending');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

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
        const hrs = (Date.now() - getMillis(r.createdAt)) / 3600000;
        return r.status === 'escalated' || (r.slaHours > 0 && hrs >= r.slaHours);
      }),
    [activeRequests]
  );

  const displayedRequests = useMemo(() => {
    if (filter === 'pending') return activeRequests;
    if (filter === 'escalated') return escalatedRequests;
    if (filter === 'urgent') return activeRequests.filter((r) => r.requestType === 'urgent_money');
    if (filter === 'leave') return activeRequests.filter((r) => r.requestType === 'leave');
    if (filter === 'advance') return activeRequests.filter((r) => r.requestType === 'advance');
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

  const handleRequestAction = async (req: WorkerRequest, nextStatus: RequestStatus) => {
    setBusyId(req.id);
    try {
      await onProcessRequest({
        worker: workerMap.get(req.ownerId),
        request: req,
        nextStatus,
        adminNote: notes[req.id] || '',
        expectedDate: req.targetDate,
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
            ? 'एडवांस, तत्काल पैसे, छुट्टी (1-of-10 नियम) व रूम शिकायतें यहीं से मंजूर करें'
            : 'Approve advance, urgent money, leave (1-of-10 rule), room tickets, and corrections'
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

      {filter === 'complaints' ? (
        openComplaints.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-sm text-slate-500">
            {lang === 'hi' ? 'कोई खुली रूम या साइट शिकायत नहीं है।' : 'No open general complaints.'}
          </div>
        ) : (
          <div className="space-y-3">
            {openComplaints.map((cmp) => {
              const w = workerMap.get(cmp.ownerId);
              const hoursElapsed = Math.max(
                0,
                Math.round((Date.now() - getMillis(cmp.createdAt)) / 3600000)
              );
              return (
                <div
                  key={cmp.id}
                  className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-3"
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
                      <p className="text-xs text-slate-500 mt-1 font-mono">
                        SLA: {cmp.slaHours}h · Elapsed: {hoursElapsed}h
                      </p>
                    </div>
                    <StatusText status={cmp.status} lang={lang} />
                  </div>

                  <input
                    type="text"
                    value={notes[cmp.id] ?? cmp.resolutionNote}
                    onChange={(e) => setNotes((p) => ({ ...p, [cmp.id]: e.target.value }))}
                    placeholder={
                      lang === 'hi' ? 'समाधान टिप्पणी लिखें...' : 'Enter action / resolution note...'
                    }
                    className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm"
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
            const leaveSlot =
              req.requestType === 'leave' && !req.isEmergency ? getTeamLeaveUsage(w, req) : null;
            const slotFull = leaveSlot ? leaveSlot.approved >= leaveSlot.maxAllowed : false;
            const isActive = ['pending', 'escalated'].includes(req.status);

            return (
              <div
                key={req.id}
                className={`bg-white border rounded-2xl p-5 space-y-3 ${
                  req.requestType === 'urgent_money' && isActive
                    ? 'border-amber-300 bg-amber-50/30'
                    : 'border-slate-200/90'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-slate-500">
                      {w?.fullName || req.workerName || 'Worker'} · {w?.employeeCode || ''} ·{' '}
                      {req.targetDate}
                    </p>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">
                      {req.title}
                      {req.amount > 0 ? (
                        <span className="font-mono text-amber-800 ml-2">
                          {formatINR(req.amount)}
                        </span>
                      ) : null}
                    </h3>
                    <p className="text-sm text-slate-700 mt-1">{req.reason}</p>
                    <p className="text-xs text-slate-500 mt-1 font-mono flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {req.requestType.replaceAll('_', ' ')} · SLA {req.slaHours}h
                        {req.isEmergency ? ' · EMERGENCY' : ''}
                      </span>
                    </p>
                  </div>
                  <StatusText status={req.status} lang={lang} />
                </div>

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
                    <input
                      type="text"
                      value={notes[req.id] ?? req.adminNote}
                      onChange={(e) => setNotes((p) => ({ ...p, [req.id]: e.target.value }))}
                      placeholder={
                        lang === 'hi' ? 'सुपरवाइजर टिप्पणी लिखें...' : 'Add supervisor note...'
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
                        onClick={() => handleRequestAction(req, 'rejected')}
                        className="min-h-[42px] px-4 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{lang === 'hi' ? 'अस्वीकार करें' : 'Reject'}</span>
                      </button>
                    </div>
                  </>
                ) : req.adminNote ? (
                  <p className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2">
                    {req.adminNote}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
