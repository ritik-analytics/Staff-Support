import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCheck2, Plus, Trash2, X } from 'lucide-react';
import {
  DOC_TYPE_LABELS,
  getDocExpiryState,
  loadWorkerDocs,
  saveWorkerDocs,
  syncWorkerDocsFromCloud,
  type WorkerDocType,
  type WorkerDocumentRecord,
} from '../../lib/workerDocsStore';
import type { Lang, WorkerProfile } from '../../types';

export function AdminDocsVaultView({
  lang,
  workers,
}: {
  lang: Lang;
  workers: WorkerProfile[];
}) {
  const [docs, setDocs] = useState<WorkerDocumentRecord[]>(() => loadWorkerDocs());
  const [filter, setFilter] = useState<'all' | 'expiring' | 'expired' | 'pending'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [workerId, setWorkerId] = useState(workers[0]?.ownerId || '');
  const [docType, setDocType] = useState<WorkerDocType>('gate_pass');
  const [docNumber, setDocNumber] = useState('');
  const [issuedDate, setIssuedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [status, setStatus] = useState<'verified' | 'pending' | 'rejected'>('verified');
  const [note, setNote] = useState('');

  useEffect(() => {
    let active = true;
    void syncWorkerDocsFromCloud().then((list) => {
      if (active) setDocs(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    let expiring = 0;
    let expired = 0;
    let pending = 0;
    docs.forEach((d) => {
      const exp = getDocExpiryState(d.expiryDate);
      if (exp.state === 'expired') expired += 1;
      else if (exp.state === 'expiring') expiring += 1;
      if (d.status === 'pending') pending += 1;
    });
    return { total: docs.length, expiring, expired, pending };
  }, [docs]);

  const filtered = useMemo(() => {
    return docs.filter((d) => {
      const exp = getDocExpiryState(d.expiryDate);
      if (filter === 'expiring') return exp.state === 'expiring';
      if (filter === 'expired') return exp.state === 'expired';
      if (filter === 'pending') return d.status === 'pending';
      return true;
    });
  }, [docs, filter]);

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerId) return;
    const rec: WorkerDocumentRecord = {
      id: `doc_${Date.now().toString(36)}`,
      workerId,
      docType,
      docNumber: docNumber.trim(),
      issuedDate,
      expiryDate,
      status,
      note: note.trim(),
      updatedAt: new Date().toISOString(),
    };
    const next = [rec, ...docs];
    setDocs(next);
    await saveWorkerDocs(next);
    setDocNumber('');
    setExpiryDate('');
    setNote('');
    setShowAdd(false);
  };

  const handleToggleVerify = async (id: string) => {
    const next = docs.map((d) =>
      d.id === id
        ? {
            ...d,
            status: (d.status === 'verified' ? 'pending' : 'verified') as 'verified' | 'pending',
            updatedAt: new Date().toISOString(),
          }
        : d
    );
    setDocs(next);
    await saveWorkerDocs(next);
  };

  const handleDelete = async (id: string) => {
    const next = docs.filter((d) => d.id !== id);
    setDocs(next);
    await saveWorkerDocs(next);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileCheck2 className="w-6 h-6 text-amber-600" />
            <span>{lang === 'hi' ? 'दस्तावेज़ वॉल्ट व एक्सपायरी अलर्ट' : 'Documents Vault & Expiry Alerts'}</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'आधार, पैन, मेडिकल, सेफ्टी इंडक्शन व गेट पास ट्रैक करें (15 दिन पहले अलर्ट)'
              : 'Track Aadhaar, PAN, Safety Induction, Medical Fitness & Gate Passes with automatic 15-day expiry alerts'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!workerId && workers[0]?.ownerId) setWorkerId(workers[0].ownerId);
            setShowAdd(true);
          }}
          className="h-9 px-4 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-amber-400" />
          <span>{lang === 'hi' ? 'दस्तावेज़ जोड़ें' : 'Add Document'}</span>
        </button>
      </div>

      {(stats.expired > 0 || stats.expiring > 0) ? (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center gap-3 text-xs text-red-900 font-semibold">
          <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
          <span>
            {stats.expired} expired document(s) and {stats.expiring} expiring within 15 days! Review below.
          </span>
        </div>
      ) : null}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { key: 'all' as const, label: 'All Documents', value: stats.total, tone: 'text-slate-900' },
          { key: 'expiring' as const, label: 'Expiring ≤ 15 Days', value: stats.expiring, tone: 'text-amber-700' },
          { key: 'expired' as const, label: 'Expired', value: stats.expired, tone: 'text-red-700' },
          { key: 'pending' as const, label: 'Pending Verify', value: stats.pending, tone: 'text-sky-700' },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setFilter(card.key)}
            className={`text-left rounded-xl p-4 border cursor-pointer transition-all ${
              filter === card.key
                ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <p className={`text-xs ${filter === card.key ? 'text-slate-300' : 'text-slate-500'}`}>
              {card.label}
            </p>
            <p className={`text-2xl font-bold font-mono mt-1 ${filter === card.key ? 'text-white' : card.tone}`}>
              {card.value}
            </p>
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No documents in this filter yet. Click "Add Document" to start tracking Gate Passes, Safety Certs & KYC.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Worker</th>
                  <th className="py-3 px-3">Document Type</th>
                  <th className="py-3 px-3">Ref / Number</th>
                  <th className="py-3 px-3">Expiry</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((d) => {
                  const w = workers.find((x) => x.ownerId === d.workerId);
                  const exp = getDocExpiryState(d.expiryDate);
                  return (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{w?.fullName || 'Worker'}</p>
                        <p className="font-mono text-[10px] text-slate-500">{w?.employeeCode || ''}</p>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-800">
                        {lang === 'hi' ? DOC_TYPE_LABELS[d.docType].hi : DOC_TYPE_LABELS[d.docType].en}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700">{d.docNumber || '—'}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {d.expiryDate ? (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                              exp.state === 'expired'
                                ? 'bg-red-100 text-red-800'
                                : exp.state === 'expiring'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {d.expiryDate}{' '}
                            {exp.daysLeft !== null
                              ? exp.daysLeft < 0
                                ? `(${Math.abs(exp.daysLeft)}d ago)`
                                : `(${exp.daysLeft}d left)`
                              : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400">No expiry</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            d.status === 'verified'
                              ? 'bg-emerald-50 text-emerald-700'
                              : d.status === 'rejected'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {d.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleVerify(d.id)}
                          className="h-7 px-2.5 rounded-lg border border-slate-200 hover:bg-emerald-50 hover:text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{d.status === 'verified' ? 'Unverify' : 'Verify'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(d.id)}
                          className="h-7 w-7 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]">
          <form
            onSubmit={handleAddDoc}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-modal-pop"
          >
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Add Worker Document</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="h-8 w-8 rounded-lg hover:bg-slate-200 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Worker *</label>
                <select
                  required
                  value={workerId}
                  onChange={(e) => setWorkerId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs"
                >
                  {workers.map((w) => (
                    <option key={w.ownerId} value={w.ownerId}>
                      {w.fullName} ({w.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Document Type</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as WorkerDocType)}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs"
                >
                  {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {lang === 'hi' ? v.hi : v.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Document Number / Ref</label>
                <input
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="GP-2027-102"
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Issued Date</label>
                  <input type="date" value={issuedDate} onChange={(e) => setIssuedDate(e.target.value)} className="w-full h-10 rounded-lg border border-slate-300 px-3 text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expiry Date</label>
                  <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full h-10 rounded-lg border border-slate-300 px-3 text-xs font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Verification Status</label>
                <select value={status} onChange={(e) => setStatus(e.target.value as 'verified' | 'pending' | 'rejected')} className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs">
                  <option value="verified">Verified</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="h-9 px-5 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold cursor-pointer">
                Save Document
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
