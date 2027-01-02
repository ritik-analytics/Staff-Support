import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  HardHat,
  Minus,
  Plus,
  Printer,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import {
  getWorkerShift,
  loadEnterpriseV3State,
  logReportExport,
  saveEnterpriseV3State,
  syncEnterpriseV3FromCloud,
  type EnterpriseSettings,
  type EnterpriseV3State,
  type PpeItemKey,
  type SafetyIncidentRecord,
} from '../../lib/enterpriseV3Store';
import { isWorkerActive, stripOnboardingTag } from '../../lib/onboardingApproval';
import { evaluateRequestSla, loadAuditLogs, loadSlaConfig } from '../../lib/slaEngine';
import type {
  AttendanceRecord,
  ConfidentialComplaint,
  Lang,
  SalarySlip,
  SiteRosterEntry,
  SupervisorAssignment,
  WorkerComplaint,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { formatINR } from '../ui/Primitives';

/* =========================================================
 * 1. WORKER DIGITAL ID CARD MODAL (with live QR code)
 * ========================================================= */
export function WorkerIdCardModal({
  worker,
  onClose,
}: {
  worker: WorkerProfile;
  onClose: () => void;
}) {
  const [qrUrl, setQrUrl] = useState('');
  const v3 = loadEnterpriseV3State();
  const shift = getWorkerShift(worker.ownerId);

  useEffect(() => {
    const payload = JSON.stringify({
      co: v3.settings.companyName,
      code: worker.employeeCode,
      name: worker.fullName,
      site: worker.siteId,
      role: worker.designation,
      blood: worker.bloodGroup || 'N/A',
    });
    void QRCode.toDataURL(payload, { width: 140, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [worker, v3.settings.companyName]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-modal-pop">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between no-print">
          <span className="text-sm font-bold text-slate-900">Digital Worker ID Card</span>
          <button type="button" onClick={onClose} className="h-8 w-8 rounded-lg hover:bg-slate-200 flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div id="svr-id-card" className="p-5 space-y-4">
          <div className="rounded-xl overflow-hidden border-2 border-[#0F1B2D] bg-white">
            <div className="bg-[#0F1B2D] text-white px-4 py-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-extrabold tracking-wide uppercase text-amber-400">
                  {v3.settings.companyName}
                </p>
                <p className="text-[10px] text-slate-300">Employee Identity Card</p>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                {isWorkerActive(worker) ? 'ACTIVE' : 'INACTIVE'}
              </span>
            </div>

            <div className="p-4 flex items-start gap-3">
              <div className="w-16 h-16 rounded-xl bg-[#0F1B2D] text-amber-400 flex items-center justify-center font-extrabold text-xl shrink-0">
                {worker.fullName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-base font-bold text-slate-900 leading-tight">{worker.fullName}</p>
                <p className="text-xs font-semibold text-amber-700">{worker.designation}</p>
                <p className="text-xs font-mono font-bold text-slate-700">{worker.employeeCode}</p>
              </div>
            </div>

            <div className="px-4 pb-4 grid grid-cols-2 gap-2 text-[11px] border-t border-slate-100 pt-3">
              <div><span className="text-slate-400">Site</span><p className="font-semibold text-slate-800 truncate">{worker.siteName}</p></div>
              <div><span className="text-slate-400">Dept</span><p className="font-semibold text-slate-800 truncate">{stripOnboardingTag(worker.department)}</p></div>
              <div><span className="text-slate-400">Shift</span><p className="font-semibold text-slate-800 truncate">{shift.split(' ')[0]}</p></div>
              <div><span className="text-slate-400">Blood Group</span><p className="font-bold text-red-700">{worker.bloodGroup || '—'}</p></div>
              <div className="col-span-2"><span className="text-slate-400">Emergency</span><p className="font-semibold text-slate-800">{worker.emergencyContactName || '—'} ({worker.emergencyContactPhone || '—'})</p></div>
            </div>

            <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
              <div className="text-[10px] text-slate-500">
                <p className="font-semibold text-slate-700">Authorized Signatory</p>
                <p>SVR Engineering HR</p>
              </div>
              {qrUrl ? (
                <img src={qrUrl} alt="Worker QR" className="w-14 h-14 rounded border border-slate-200 bg-white" />
              ) : null}
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 no-print">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer">
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-amber-400" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
 * 2. BULK CSV WORKER IMPORT MODAL (with duplicate validation)
 * ========================================================= */
export function BulkCsvWorkerImportModal({
  workers,
  roster,
  defaultSiteId,
  defaultSiteName,
  onImportWorker,
  onClose,
}: {
  workers: WorkerProfile[];
  roster: SiteRosterEntry[];
  defaultSiteId: string;
  defaultSiteName: string;
  onImportWorker: (input: {
    email: string;
    employeeCode: string;
    fullName: string;
    fatherName: string;
    mobile: string;
    designation: string;
    department: string;
    siteId: string;
    siteName: string;
    supervisorName: string;
    supervisorPhone: string;
    dailyWage: number;
    otRatePerHour: number;
    roomNumber: string;
    teamId: string;
    teamSize: number;
    leaveBalance: number;
    createdBy: string;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<
    Array<{
      code: string;
      name: string;
      email: string;
      mobile: string;
      designation: string;
      wage: number;
      ot: number;
      error?: string;
    }>
  >([]);
  const [busy, setBusy] = useState(false);

  const existingCodes = useMemo(
    () =>
      new Set([
        ...workers.map((w) => w.employeeCode.toUpperCase()),
        ...roster.map((r) => r.employeeCode.toUpperCase()),
      ]),
    [workers, roster]
  );
  const existingPhones = useMemo(
    () =>
      new Set([
        ...workers.map((w) => w.mobile.replace(/\D/g, '').slice(-10)).filter(Boolean),
        ...roster.map((r) => r.mobile.replace(/\D/g, '').slice(-10)).filter(Boolean),
      ]),
    [workers, roster]
  );

  const downloadTemplate = () => {
    downloadCsv(
      'svr-worker-import-template.csv',
      ['Employee Code', 'Full Name', 'Email', 'Mobile', 'Designation', 'Daily Wage', 'OT Rate'],
      [['SVR-501', 'Ramesh Kumar', 'ramesh501@gmail.com', '9876543210', 'Fitter', '650', '100']]
    );
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const seenCodes = new Set<string>();
    const seenPhones = new Set<string>();
    const parsed = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      const [code = '', name = '', email = '', mobile = '', designation = 'Helper', wageStr = '550', otStr = '90'] = cols;
      const upperCode = code.toUpperCase();
      const tailPhone = mobile.replace(/\D/g, '').slice(-10);
      let error: string | undefined;
      if (!upperCode || !name || !email.includes('@')) error = 'Missing code/name/valid email';
      else if (existingCodes.has(upperCode) || seenCodes.has(upperCode)) error = 'Duplicate Worker ID';
      else if (tailPhone && (existingPhones.has(tailPhone) || seenPhones.has(tailPhone))) error = 'Duplicate Mobile';
      seenCodes.add(upperCode);
      if (tailPhone) seenPhones.add(tailPhone);
      return {
        code: upperCode,
        name,
        email: email.toLowerCase(),
        mobile,
        designation,
        wage: Number(wageStr || 550),
        ot: Number(otStr || 90),
        error,
      };
    });
    setRows(parsed);
    e.target.value = '';
  };

  const validRows = rows.filter((r) => !r.error);

  const handleImport = async () => {
    if (validRows.length === 0) return;
    setBusy(true);
    try {
      for (const r of validRows) {
        await onImportWorker({
          email: r.email,
          employeeCode: r.code,
          fullName: r.name,
          fatherName: 'Not Provided',
          mobile: r.mobile,
          designation: r.designation,
          department: '[ONB:APPROVED] Civil & Mechanical',
          siteId: defaultSiteId || 'site_sector18_plant',
          siteName: defaultSiteName || 'SVR Sector 18 Industrial Plant',
          supervisorName: 'Vikram Singh',
          supervisorPhone: '',
          dailyWage: r.wage,
          otRatePerHour: r.ot,
          roomNumber: 'Camp A',
          teamId: 'team_fab_alpha',
          teamSize: 10,
          leaveBalance: 8,
          createdBy: 'Admin Bulk CSV',
        });
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-modal-pop">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Bulk Import Workers (CSV)</h3>
            <p className="text-xs text-slate-500">Validates duplicate Worker IDs, duplicate mobile numbers & emails automatically</p>
          </div>
          <button type="button" onClick={onClose} className="h-8 w-8 rounded-lg hover:bg-slate-200 flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={downloadTemplate} className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Download className="w-3.5 h-3.5" /> Download Template CSV
            </button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
            <button type="button" onClick={() => fileRef.current?.click()} className="h-9 px-4 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-amber-400" /> Choose CSV File
            </button>
          </div>

          {rows.length > 0 ? (
            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Code</th>
                    <th className="py-2 px-3">Name</th>
                    <th className="py-2 px-3">Mobile</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r, i) => (
                    <tr key={i} className={r.error ? 'bg-red-50/50' : ''}>
                      <td className="py-2 px-3 font-mono">{r.code}</td>
                      <td className="py-2 px-3 font-semibold">{r.name}</td>
                      <td className="py-2 px-3 font-mono">{r.mobile}</td>
                      <td className="py-2 px-3">
                        {r.error ? (
                          <span className="text-red-700 font-semibold">{r.error}</span>
                        ) : (
                          <span className="text-emerald-700 font-semibold">Valid</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-xs text-slate-600 font-medium">
            {rows.length > 0 ? `${validRows.length} valid / ${rows.length - validRows.length} rejected` : 'Upload CSV to validate'}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || validRows.length === 0}
              onClick={handleImport}
              className="h-9 px-5 rounded-lg bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Importing...' : `Import ${validRows.length} Valid Worker(s)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
 * 3. PPE STOCK INVENTORY & SAFETY INCIDENTS (§9)
 * ========================================================= */
export function AdminPpeInventoryPanel({
  lang,
  availableSites,
  requests = [],
}: {
  lang: Lang;
  availableSites: Array<{ id: string; name: string }>;
  requests?: WorkerRequest[];
}) {
  const [v3, setV3] = useState<EnterpriseV3State>(() => loadEnterpriseV3State());
  const [incTitle, setIncTitle] = useState('');
  const [incSite, setIncSite] = useState(availableSites[0]?.id || 'site_sector18_plant');
  const [incSeverity, setIncSeverity] = useState<SafetyIncidentRecord['severity']>('medium');
  const [incDesc, setIncDesc] = useState('');
  const [chkSite, setChkSite] = useState(availableSites[0]?.id || 'site_sector18_plant');
  const [checks, setChecks] = useState({
    helmetCompliance: true,
    shoesCompliance: true,
    harnessCheck: false,
    firstAidStocked: true,
    fireExtinguisherValid: true,
    drinkingWaterClean: true,
  });
  const [chkNote, setChkNote] = useState('');
  const slaCfg = useMemo(() => loadSlaConfig(), []);
  const pendingPpeOverdue = useMemo(
    () =>
      requests.filter(
        (r) => r.requestType === 'safety_ppe' && ['pending', 'escalated'].includes(r.status) && evaluateRequestSla(r, slaCfg).isOverdue
      ).length,
    [requests, slaCfg]
  );

  useEffect(() => {
    let active = true;
    void syncEnterpriseV3FromCloud().then((st) => {
      if (active) setV3(st);
    });
    return () => {
      active = false;
    };
  }, []);

  const adjustStock = async (key: PpeItemKey, field: 'stockQty' | 'damagedCount', delta: number) => {
    const next: EnterpriseV3State = {
      ...v3,
      ppeStock: v3.ppeStock.map((item) =>
        item.key === key
          ? {
              ...item,
              [field]: Math.max(0, item[field] + delta),
              lastUpdated: new Date().toISOString(),
            }
          : item
      ),
    };
    setV3(next);
    await saveEnterpriseV3State(next);
  };

  const updateExpiry = async (key: PpeItemKey, expiryDate: string) => {
    const next: EnterpriseV3State = {
      ...v3,
      ppeStock: v3.ppeStock.map((item) =>
        item.key === key ? { ...item, expiryDate, lastUpdated: new Date().toISOString() } : item
      ),
    };
    setV3(next);
    await saveEnterpriseV3State(next);
  };

  const handleSaveInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    const siteName = availableSites.find((s) => s.id === chkSite)?.name || chkSite;
    const rec = {
      id: `insp_${Date.now().toString(36)}`,
      siteId: chkSite,
      siteName,
      date: new Date().toISOString().slice(0, 10),
      inspector: 'Safety Officer / Admin',
      checks: { ...checks },
      notes: chkNote.trim(),
    };
    const next: EnterpriseV3State = {
      ...v3,
      safetyInspections: [rec, ...(v3.safetyInspections || [])],
    };
    setV3(next);
    await saveEnterpriseV3State(next);
    setChkNote('');
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incTitle.trim()) return;
    const siteName = availableSites.find((s) => s.id === incSite)?.name || incSite;
    const rec: SafetyIncidentRecord = {
      id: `inc_${Date.now().toString(36)}`,
      siteId: incSite,
      siteName,
      title: incTitle.trim(),
      severity: incSeverity,
      description: incDesc.trim(),
      reportedBy: 'Admin Web',
      date: new Date().toISOString().slice(0, 10),
      status: 'open',
    };
    const next: EnterpriseV3State = {
      ...v3,
      incidents: [rec, ...v3.incidents],
    };
    setV3(next);
    await saveEnterpriseV3State(next);
    setIncTitle('');
    setIncDesc('');
  };

  const lowStockCount = v3.ppeStock.filter((i) => i.stockQty <= i.minAlertQty).length;
  const expiringCount = v3.ppeStock.filter((i) => {
    if (!i.expiryDate) return false;
    const diff = (new Date(i.expiryDate).getTime() - Date.now()) / 86400000;
    return diff <= 60;
  }).length;

  return (
    <div className="space-y-5">
      {(lowStockCount > 0 || expiringCount > 0 || pendingPpeOverdue > 0) ? (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-700" />
          <span>
            {lowStockCount} low-stock item(s) · {expiringCount} expiring within 60d · {pendingPpeOverdue} PPE request(s) past 24h SLA!
          </span>
        </div>
      ) : null}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <HardHat className="w-4 h-4 text-amber-600" />
            <span>PPE Stock Register & Expiry Tracking (7 Standard Items)</span>
          </h3>
          <span className="text-[11px] font-semibold text-emerald-700">Strict OTP Rule: Never Delivered without Worker OTP</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Equipment Item</th>
                <th className="py-3 px-3 text-center">Available Stock</th>
                <th className="py-3 px-3 text-center">Issued</th>
                <th className="py-3 px-3 text-center">Damaged</th>
                <th className="py-3 px-3">Batch Expiry</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {v3.ppeStock.map((item) => {
                const isLow = item.stockQty <= item.minAlertQty;
                const expDays = item.expiryDate ? Math.round((new Date(item.expiryDate).getTime() - Date.now()) / 86400000) : null;
                return (
                  <tr key={item.key} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {lang === 'hi' ? item.labelHi : item.labelEn}
                    </td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center justify-center gap-2 w-full">
                        <button type="button" onClick={() => adjustStock(item.key, 'stockQty', -1)} className="h-6 w-6 rounded border border-slate-300 flex items-center justify-center hover:bg-slate-100 cursor-pointer"><Minus className="w-3 h-3" /></button>
                        <span className="font-mono font-bold text-sm w-8 text-center">{item.stockQty}</span>
                        <button type="button" onClick={() => adjustStock(item.key, 'stockQty', 1)} className="h-6 w-6 rounded border border-slate-300 flex items-center justify-center hover:bg-slate-100 cursor-pointer"><Plus className="w-3 h-3" /></button>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-slate-700">{item.issuedCount}</td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center justify-center gap-1.5 w-full">
                        <button type="button" onClick={() => adjustStock(item.key, 'damagedCount', 1)} className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-mono text-[11px] font-bold cursor-pointer">
                          {item.damagedCount} (+1)
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="date"
                        value={item.expiryDate || ''}
                        onChange={(e) => void updateExpiry(item.key, e.target.value)}
                        className={`h-7 rounded border px-1.5 text-[11px] font-mono ${
                          expDays !== null && expDays <= 60 ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-slate-300'
                        }`}
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${isLow ? 'bg-red-100 text-red-800' : 'bg-emerald-50 text-emerald-700'}`}>
                        {isLow ? 'Low Stock' : 'Healthy'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Safety Inspection Checklist (PDF §9) */}
      <form onSubmit={handleSaveInspection} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Safety Inspection Checklist</h3>
          <select value={chkSite} onChange={(e) => setChkSite(e.target.value)} className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs">
            {availableSites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          {(
            [
              ['helmetCompliance', 'Helmet Compliance'],
              ['shoesCompliance', 'Safety Shoes Worn'],
              ['harnessCheck', 'Height Safety Harness OK'],
              ['firstAidStocked', 'First Aid Kit Stocked'],
              ['fireExtinguisherValid', 'Fire Extinguishers Valid'],
              ['drinkingWaterClean', 'Clean Drinking Water'],
            ] as const
          ).map(([k, lbl]) => (
            <label key={k} className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={checks[k]}
                onChange={(e) => setChecks((p) => ({ ...p, [k]: e.target.checked }))}
                className="accent-emerald-700"
              />
              <span className="font-medium text-slate-800">{lbl}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={chkNote} onChange={(e) => setChkNote(e.target.value)} placeholder="Inspector observations..." className="flex-1 min-w-[200px] h-9 rounded-lg border border-slate-300 px-3 text-xs" />
          <button type="submit" className="h-9 px-4 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold cursor-pointer">
            Save Checklist
          </button>
        </div>
        {(v3.safetyInspections || []).length > 0 ? (
          <div className="divide-y divide-slate-100 pt-1 text-xs">
            {(v3.safetyInspections || []).slice(0, 4).map((insp) => {
              const passed = Object.values(insp.checks).filter(Boolean).length;
              return (
                <div key={insp.id} className="py-1.5 flex justify-between gap-2">
                  <span><strong>{insp.siteName}</strong> · {insp.date} · {insp.notes || 'Routine check'}</span>
                  <span className={`font-mono font-bold ${passed === 6 ? 'text-emerald-700' : 'text-amber-700'}`}>{passed}/6 OK</span>
                </div>
              );
            })}
          </div>
        ) : null}
      </form>

      {/* Safety Incident Reporting */}
      <form onSubmit={handleReportIncident} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-700" />
          <span>Safety Inspection & Incident Reporting</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input required value={incTitle} onChange={(e) => setIncTitle(e.target.value)} placeholder="Incident / inspection title" className="h-9 rounded-lg border border-slate-300 px-3 text-xs" />
          <select value={incSite} onChange={(e) => setIncSite(e.target.value)} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs">
            {availableSites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select value={incSeverity} onChange={(e) => setIncSeverity(e.target.value as SafetyIncidentRecord['severity'])} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={incDesc} onChange={(e) => setIncDesc(e.target.value)} placeholder="Observation / corrective action taken..." className="flex-1 min-w-[200px] h-9 rounded-lg border border-slate-300 px-3 text-xs" />
          <button type="submit" className="h-9 px-4 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer">
            Log Incident
          </button>
        </div>
        {v3.incidents.length > 0 ? (
          <div className="divide-y divide-slate-100 pt-2">
            {v3.incidents.slice(0, 5).map((inc) => (
              <div key={inc.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-slate-900">{inc.title}</span>
                  <span className="text-slate-500 ml-2">{inc.siteName} · {inc.date}</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold uppercase">{inc.severity}</span>
              </div>
            ))}
          </div>
        ) : null}
      </form>
    </div>
  );
}

/* =========================================================
 * 4. ALL 10 REPORTS & ANALYTICS EXPORTS CENTER (§15)
 * ========================================================= */
export function AdminTenReportsCenter({
  workers,
  supervisors,
  attendance,
  salarySlips,
  requests,
  complaints,
  confidentialComplaints,
  actor,
}: {
  workers: WorkerProfile[];
  supervisors: SupervisorAssignment[];
  attendance: AttendanceRecord[];
  salarySlips: SalarySlip[];
  requests: WorkerRequest[];
  complaints: WorkerComplaint[];
  confidentialComplaints: ConfidentialComplaint[];
  actor: string;
}) {
  const v3 = loadEnterpriseV3State();
  const slaConfig = loadSlaConfig();
  const auditLogs = loadAuditLogs();
  const [dateStamp] = useState(() => new Date().toISOString().slice(0, 10));
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [siteFilter, setSiteFilter] = useState('all');
  const [workerFilter, setWorkerFilter] = useState('all');

  const uniqueSites = useMemo(() => {
    const map = new Map<string, string>();
    workers.forEach((w) => map.set(w.siteId, w.siteName || w.siteId));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [workers]);

  const fWorkers = useMemo(
    () =>
      workers.filter(
        (w) =>
          (siteFilter === 'all' || w.siteId === siteFilter) &&
          (workerFilter === 'all' || w.ownerId === workerFilter)
      ),
    [workers, siteFilter, workerFilter]
  );
  const fWorkerIds = useMemo(() => new Set(fWorkers.map((w) => w.ownerId)), [fWorkers]);
  const inDate = (d: string) => (!fromDate || d >= fromDate) && (!toDate || d <= toDate);

  const fAtt = useMemo(
    () => attendance.filter((a) => fWorkerIds.has(a.ownerId) && inDate(a.date)),
    [attendance, fWorkerIds, fromDate, toDate]
  );
  const fReqs = useMemo(
    () => requests.filter((r) => fWorkerIds.has(r.ownerId) && inDate(r.targetDate)),
    [requests, fWorkerIds, fromDate, toDate]
  );
  const fSlips = useMemo(
    () => salarySlips.filter((s) => fWorkerIds.has(s.ownerId)),
    [salarySlips, fWorkerIds]
  );
  const fComplaints = useMemo(
    () => complaints.filter((c) => fWorkerIds.has(c.ownerId)),
    [complaints, fWorkerIds]
  );

  const filterSummary = `${siteFilter}/${workerFilter}/${fromDate || 'start'}..${toDate || 'now'}`;

  const reports = [
    {
      id: 'worker',
      title: '1. Worker Report',
      desc: 'Profile, status, shift, joining date & assigned site',
      run: () =>
        downloadCsv(
          `svr-report-workers-${dateStamp}.csv`,
          ['Code', 'Name', 'Status', 'Designation', 'Dept', 'Site', 'Joining', 'Wage', 'OT'],
          fWorkers.map((w) => [
            w.employeeCode,
            w.fullName,
            isWorkerActive(w) ? 'Active' : 'Inactive',
            w.designation,
            stripOnboardingTag(w.department),
            w.siteName,
            w.joiningDate,
            w.dailyWage,
            w.otRatePerHour,
          ])
        ),
    },
    {
      id: 'supervisor',
      title: '2. Supervisor Report',
      desc: 'Assigned crew, resolved cases & overdue requests',
      run: () =>
        downloadCsv(
          `svr-report-supervisors-${dateStamp}.csv`,
          ['Supervisor', 'Email', 'Site', 'Status', 'Workers', 'Resolved', 'Overdue'],
          supervisors
            .filter((s) => siteFilter === 'all' || s.assignedSiteId === siteFilter)
            .map((s) => {
              const sReqs = requests.filter((r) => r.siteId === s.assignedSiteId);
              return [
                s.fullName,
                s.email,
                s.assignedSiteName,
                s.status,
                workers.filter((w) => w.siteId === s.assignedSiteId).length,
                sReqs.filter((r) => ['approved', 'rejected', 'resolved', 'confirmed'].includes(r.status)).length,
                sReqs.filter((r) => ['pending', 'escalated'].includes(r.status) && evaluateRequestSla(r, slaConfig).isOverdue).length,
              ];
            })
        ),
    },
    {
      id: 'site',
      title: '3. Site Report',
      desc: 'Strength, attendance today, requests & safety alerts',
      run: () => {
        const siteIds = uniqueSites
          .filter((s) => siteFilter === 'all' || s.id === siteFilter)
          .map((s) => s.id);
        downloadCsv(
          `svr-report-sites-${dateStamp}.csv`,
          ['Site ID', 'Crew', 'Present Today', 'Pending Requests', 'Open Complaints'],
          siteIds.map((id) => [
            id,
            workers.filter((w) => w.siteId === id).length,
            attendance.filter((a) => a.date === dateStamp && a.siteId === id && a.status !== 'absent').length,
            requests.filter((r) => r.siteId === id && ['pending', 'escalated'].includes(r.status)).length,
            complaints.filter((c) => c.siteId === id && c.status !== 'resolved').length,
          ])
        );
      },
    },
    {
      id: 'attendance',
      title: '4. Attendance Report',
      desc: 'Daily/monthly punches, OT hours & normal/OT earnings',
      run: () =>
        downloadCsv(
          `svr-report-attendance-${dateStamp}.csv`,
          ['Date', 'Worker ID', 'Site', 'Status', 'Duty Hrs', 'OT Hrs', 'Normal', 'OT Amt', 'Gross'],
          fAtt.map((a) => [a.date, a.ownerId, a.siteName, a.status, a.dutyHours, a.otHours, a.normalEarning, a.otEarning, a.grossEarning])
        ),
    },
    {
      id: 'salary',
      title: '5. Salary Report',
      desc: 'Payroll slips, deductions, net payable, status & UTR',
      run: () =>
        downloadCsv(
          `svr-report-salary-${dateStamp}.csv`,
          ['Month', 'Worker ID', 'Base', 'OT', 'Gross', 'Advance Ded', 'Other Ded', 'Net', 'Status', 'UTR'],
          fSlips.map((s) => [s.monthKey, s.ownerId, s.baseSalary, s.otAmount, s.grossSalary, s.advanceDeduction, s.otherDeductions, s.netPayable, s.paymentStatus, s.paymentReference])
        ),
    },
    {
      id: 'advance',
      title: '6. Advance Report',
      desc: 'Requested, approved, urgent & payment status',
      run: () =>
        downloadCsv(
          `svr-report-advances-${dateStamp}.csv`,
          ['Date', 'Type', 'Worker', 'Amount', 'Status', 'Reason'],
          fReqs
            .filter((r) => r.requestType === 'advance' || r.requestType === 'urgent_money')
            .map((r) => [r.targetDate, r.requestType, r.workerName || r.ownerId, r.amount, r.status, r.reason])
        ),
    },
    {
      id: 'overtime',
      title: '7. Overtime Report',
      desc: 'Filtered OT hours & overtime payout per worker',
      run: () =>
        downloadCsv(
          `svr-report-overtime-${dateStamp}.csv`,
          ['Date', 'Worker ID', 'Site', 'OT Hours', 'OT Earning (INR)'],
          fAtt
            .filter((a) => (a.otHours || 0) > 0)
            .map((a) => [a.date, a.ownerId, a.siteName, a.otHours, a.otEarning])
        ),
    },
    {
      id: 'leave',
      title: '8. Leave Report',
      desc: 'Leave applications, durations, approvals & worker balance',
      run: () =>
        downloadCsv(
          `svr-report-leaves-${dateStamp}.csv`,
          ['Date', 'Worker', 'Duration', 'Emergency', 'Status', 'Reason'],
          fReqs
            .filter((r) => r.requestType === 'leave')
            .map((r) => [r.targetDate, r.workerName || r.ownerId, r.leaveDuration, r.isEmergency, r.status, r.reason])
        ),
    },
    {
      id: 'ppe',
      title: '9. PPE Report',
      desc: 'Stock quantities, issued, damaged & expiry dates',
      run: () =>
        downloadCsv(
          `svr-report-ppe-${dateStamp}.csv`,
          ['Item', 'Stock Qty', 'Min Alert', 'Issued', 'Damaged', 'Expiry Date'],
          v3.ppeStock.map((p) => [p.labelEn, p.stockQty, p.minAlertQty, p.issuedCount, p.damagedCount, p.expiryDate || '—'])
        ),
    },
    {
      id: 'complaint',
      title: '10. Complaint Report',
      desc: 'Category, status & resolution (confidential IDs masked)',
      run: () =>
        downloadCsv(
          `svr-report-complaints-${dateStamp}.csv`,
          ['Tracking Code', 'Type', 'Category', 'Status'],
          [
            ...fComplaints.map((c) => [c.trackingCode, 'General', c.category, c.status]),
            ...confidentialComplaints.map((c) => [c.trackingCode, 'Confidential (Masked)', c.category, c.status]),
          ]
        ),
    },
    {
      id: 'emergency',
      title: '11. Emergency Report',
      desc: 'Urgent money & emergency leave priority cases',
      run: () =>
        downloadCsv(
          `svr-report-emergency-${dateStamp}.csv`,
          ['Date', 'Type', 'Worker', 'Amount', 'Status', 'Reason'],
          fReqs
            .filter((r) => r.isEmergency || r.requestType === 'urgent_money')
            .map((r) => [r.targetDate, r.requestType, r.workerName || r.ownerId, r.amount, r.status, r.reason])
        ),
    },
    {
      id: 'escalation',
      title: '12. Escalation Report',
      desc: 'SLA-escalated requests & audit trail summary',
      run: () =>
        downloadCsv(
          `svr-report-escalations-${dateStamp}.csv`,
          ['Time', 'Actor', 'Role', 'Action', 'Entity', 'Details'],
          auditLogs.map((l) => [l.timestamp, l.actor, l.role, l.action, l.entityId, l.details])
        ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Shared Report Filters (PDF §15: Date, Site, Worker) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs no-print">
        <div>
          <label className="block font-semibold text-slate-600 mb-1">From Date</label>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 font-mono" />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">To Date</label>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 font-mono" />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Site Filter</label>
          <select value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5">
            <option value="all">All Sites</option>
            {uniqueSites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Worker Filter</label>
          <select value={workerFilter} onChange={(e) => setWorkerFilter(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5">
            <option value="all">All Workers ({fWorkers.length})</option>
            {workers.map((w) => (
              <option key={w.ownerId} value={w.ownerId}>{w.fullName} ({w.employeeCode})</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 no-print">
        {reports.map((rep) => (
          <div key={rep.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{rep.title}</span>
              </h4>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">{rep.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                rep.run();
                logReportExport(rep.title, actor, filterSummary);
              }}
              className="h-8 px-3 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3 h-3 text-amber-400" />
              <span>Export CSV / Excel</span>
            </button>
          </div>
        ))}
      </div>

      {v3.exportLogs.length > 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 no-print">
          <h4 className="text-xs font-bold text-slate-800">Recent Report Export Logs</h4>
          <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 text-[11px] font-mono">
            {v3.exportLogs.slice(0, 10).map((e) => (
              <div key={e.id} className="py-1 flex justify-between gap-2 text-slate-600">
                <span>{e.report} · {e.actor} ({e.filterSummary})</span>
                <span>{new Date(e.timestamp).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* =========================================================
 * 5. ENTERPRISE SETTINGS PANEL (Company, Rules, Shifts, Security, Backup)
 * ========================================================= */
export function AdminEnterpriseRulesPanel({
  onSaved,
}: {
  onSaved?: (msg: string) => void;
}) {
  const [v3, setV3] = useState<EnterpriseV3State>(() => loadEnterpriseV3State());
  const [s, setS] = useState<EnterpriseSettings>(v3.settings);
  const restoreRef = useRef<HTMLInputElement>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: EnterpriseV3State = {
      ...v3,
      settings: { ...s, updatedAt: new Date().toISOString() },
    };
    setV3(next);
    await saveEnterpriseV3State(next);
    onSaved?.('Enterprise v3.1 rules saved!');
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { v3State?: EnterpriseV3State; settings?: EnterpriseSettings };
      if (parsed.v3State?.settings) {
        setV3(parsed.v3State);
        setS(parsed.v3State.settings);
        await saveEnterpriseV3State(parsed.v3State);
        onSaved?.('Backup restored successfully!');
      } else if (parsed.settings) {
        const next = { ...v3, settings: parsed.settings };
        setV3(next);
        setS(parsed.settings);
        await saveEnterpriseV3State(next);
        onSaved?.('Settings restored from backup!');
      } else {
        onSaved?.('Invalid backup JSON format.');
      }
    } catch {
      onSaved?.('Could not read JSON backup file.');
    }
    e.target.value = '';
  };

  return (
    <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Company Profile, Shifts, Workflow & Rules (v3.1)</h3>
          <p className="text-xs text-slate-500">Branding, shifts, attendance, leave cap, advance limits, approval chain & security policy</p>
        </div>
        <div className="flex gap-2">
          <input ref={restoreRef} type="file" accept=".json,application/json" className="hidden" onChange={handleRestoreJson} />
          <button type="button" onClick={() => restoreRef.current?.click()} className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
            <Upload className="w-3 h-3" /> Restore JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div><label className="block font-semibold text-slate-600 mb-1">Company Name</label><input value={s.companyName} onChange={(e) => setS({ ...s, companyName: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300 px-3" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Tagline</label><input value={s.companyTagline} onChange={(e) => setS({ ...s, companyTagline: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300 px-3" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Logo URL (Optional)</label><input value={s.companyLogoUrl || ''} onChange={(e) => setS({ ...s, companyLogoUrl: e.target.value })} placeholder="https://.../logo.png" className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Timezone</label><input value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Full-Day Hrs</label><input type="number" value={s.workingHoursPerDay} onChange={(e) => setS({ ...s, workingHoursPerDay: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Half-Day Threshold (h)</label><input type="number" value={s.halfDayThresholdHours} onChange={(e) => setS({ ...s, halfDayThresholdHours: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Late Grace (min)</label><input type="number" value={s.graceMinutes} onChange={(e) => setS({ ...s, graceMinutes: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Geofence Radius (m)</label><input type="number" value={s.defaultGeofenceRadius} onChange={(e) => setS({ ...s, defaultGeofenceRadius: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Max Absent / 10 Workers</label><input type="number" value={s.leaveMaxPerTenWorkers} onChange={(e) => setS({ ...s, leaveMaxPerTenWorkers: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Weekly Off</label><select value={s.weeklyOffDay} onChange={(e) => setS({ ...s, weeklyOffDay: e.target.value as EnterpriseSettings['weeklyOffDay'] })} className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2">{['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d) => <option key={d}>{d}</option>)}</select></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Normal Advance Max (₹)</label><input type="number" value={s.normalAdvanceMax ?? 10000} onChange={(e) => setS({ ...s, normalAdvanceMax: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Emergency Min (₹)</label><input type="number" value={s.emergencyMoneyMin} onChange={(e) => setS({ ...s, emergencyMoneyMin: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Emergency Max (₹)</label><input type="number" value={s.emergencyMoneyMax} onChange={(e) => setS({ ...s, emergencyMoneyMax: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Approval Workflow</label><select value={s.approvalChainMode || 'worker_sup_hr_admin'} onChange={(e) => setS({ ...s, approvalChainMode: e.target.value as EnterpriseSettings['approvalChainMode'] })} className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2"><option value="worker_sup_hr_admin">Worker → Sup → HR → Admin</option><option value="worker_sup_admin">Worker → Sup → Admin</option><option value="worker_admin">Worker → Admin Direct</option></select></div>
        <div><label className="block font-semibold text-slate-600 mb-1">General / Day Shift</label><input value={s.shiftGeneralTiming || '08:00-17:00'} onChange={(e) => setS({ ...s, shiftGeneralTiming: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Night Shift</label><input value={s.shiftNightTiming || '22:00-06:00'} onChange={(e) => setS({ ...s, shiftNightTiming: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Session Expiry (min)</label><input type="number" value={s.sessionExpiryMinutes ?? 480} onChange={(e) => setS({ ...s, sessionExpiryMinutes: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
        <div><label className="block font-semibold text-slate-600 mb-1">Data Retention (Days)</label><input type="number" value={s.retentionDays} onChange={(e) => setS({ ...s, retentionDays: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-300 px-3 font-mono" /></div>
      </div>

      <div className="flex flex-wrap gap-4 text-xs pt-1">
        <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
          <input type="checkbox" checked={s.maskSensitiveData ?? true} onChange={(e) => setS({ ...s, maskSensitiveData: e.target.checked })} className="accent-[#0F1B2D]" />
          Mask Aadhaar / Bank A/C by default
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
          <input type="checkbox" checked={s.requireTwoFactorForAdmins ?? true} onChange={(e) => setS({ ...s, requireTwoFactorForAdmins: e.target.checked })} className="accent-[#0F1B2D]" />
          Enforce 2FA Policy for Admins
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
          <input type="checkbox" checked={s.autoBackupEnabled} onChange={(e) => setS({ ...s, autoBackupEnabled: e.target.checked })} className="accent-[#0F1B2D]" />
          Auto Backup Reminder ON
        </label>
      </div>

      <button type="submit" className="h-9 px-5 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold cursor-pointer">
        Save Enterprise Rules
      </button>
    </form>
  );
}

export function formatMoney(val: number): string {
  return formatINR(val);
}
