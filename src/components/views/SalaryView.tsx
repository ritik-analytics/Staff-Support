import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Download, FileWarning, Printer, ShieldCheck } from 'lucide-react';
import { loadExtendedProfile } from '../../lib/employeeProfileStore';
import { APP_TEXT } from '../../lib/i18n';
import { amountInWordsEn, amountInWordsHi } from '../../lib/numberToWords';
import { loadWorkerPayrollConfig } from '../../lib/payrollConfigStore';
import { downloadSalarySlipPdf } from '../../lib/salaryPdfGenerator';
import type { AttendanceRecord, Lang, SalarySlip, WorkerProfile, WorkerRequest } from '../../types';
import { BottomSheet, formatINR, SectionHeader, StatusText } from '../ui/Primitives';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function SalaryView({
  lang,
  profile,
  attendance,
  salarySlips,
  requests,
  onSubmitDispute,
}: {
  lang: Lang;
  profile: WorkerProfile;
  attendance: AttendanceRecord[];
  salarySlips: SalarySlip[];
  requests: WorkerRequest[];
  onSubmitDispute: (monthLabel: string, reason: string) => Promise<void>;
}) {
  const t = APP_TEXT[lang];
  const [selectedSlipId, setSelectedSlipId] = useState<string>(salarySlips[0]?.id || '');
  const [showDispute, setShowDispute] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const activeSlip = salarySlips.find((s) => s.id === selectedSlipId) || salarySlips[0];
  const latestDay = attendance[0];
  const disputes = requests.filter((r) => r.requestType === 'salary_dispute');
  const ext = useMemo(() => loadExtendedProfile(profile.ownerId, profile), [profile]);
  const payrollCfg = useMemo(() => loadWorkerPayrollConfig(profile.ownerId), [profile.ownerId]);

  const activeMonthKey = activeSlip?.monthKey || new Date().toISOString().slice(0, 7);
  const monthAtt = attendance.filter((a) => a.date.startsWith(activeMonthKey));
  const monthOtHours = activeSlip?.totalOtHours ?? monthAtt.reduce((s, a) => s + a.otHours, 0);
  const monthOtAmount = activeSlip?.otAmount ?? monthAtt.reduce((s, a) => s + a.otEarning, 0);
  const monthAdvanceFromReqs = requests
    .filter(
      (r) =>
        (r.requestType === 'advance' || r.requestType === 'urgent_money') &&
        ['approved', 'confirmed', 'resolved'].includes(r.status) &&
        (r.targetDate || '').startsWith(activeMonthKey)
    )
    .reduce((s, r) => s + Number(r.amount || 0), 0);
  const monthAdvanceDed = Math.max(activeSlip?.advanceDeduction || 0, monthAdvanceFromReqs);
  const monthGross =
    activeSlip?.grossSalary && activeSlip.grossSalary > 0
      ? activeSlip.grossSalary
      : payrollCfg.payMode === 'monthly_fixed' && payrollCfg.fixedMonthlySalary > 0
        ? payrollCfg.fixedMonthlySalary + monthOtAmount
        : monthAtt.reduce((s, a) => s + a.grossEarning, 0);
  const monthNet =
    activeSlip?.netPayable !== undefined
      ? activeSlip.netPayable
      : Math.max(0, monthGross - monthAdvanceDed);
  void latestDay;

  const [pdfBusy, setPdfBusy] = useState(false);
  const handleDownloadPdf = async () => {
    if (!activeSlip) return;
    setPdfBusy(true);
    try {
      await downloadSalarySlipPdf({
        profile,
        ext,
        cfg: payrollCfg,
        slip: activeSlip,
      });
    } finally {
      setPdfBusy(false);
    }
  };

  const slipId = activeSlip
    ? `SVR-${activeSlip.monthKey}-${profile.employeeCode}`
    : '';

  useEffect(() => {
    if (!activeSlip) {
      setQrDataUrl('');
      return;
    }
    let alive = true;
    const payload = [
      `SVR ENGINEERING PAYSLIP`,
      `ID:${slipId}`,
      `EMP:${profile.employeeCode}`,
      `MONTH:${activeSlip.monthKey}`,
      `NET:${activeSlip.netPayable}`,
      `STATUS:${activeSlip.paymentStatus}`,
      `REF:${activeSlip.paymentReference || 'NA'}`,
    ].join('|');
    QRCode.toDataURL(payload, { width: 120, margin: 1 })
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {
        if (alive) setQrDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [activeSlip, profile.employeeCode, slipId]);

  const handleDownloadHtmlSlip = () => {
    if (!activeSlip) return;
    const totalDeductions = activeSlip.advanceDeduction + activeSlip.otherDeductions;
    const epfEst = Math.round(Math.min(15000, activeSlip.baseSalary) * 0.12);
    const esicEst =
      activeSlip.grossSalary <= 21000 ? Math.round(activeSlip.grossSalary * 0.0075) : 0;
    const words =
      lang === 'hi'
        ? amountInWordsHi(activeSlip.netPayable)
        : amountInWordsEn(activeSlip.netPayable);

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>SVR Salary Slip - ${escapeHtml(activeSlip.monthLabel)} - ${escapeHtml(profile.employeeCode)}</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; background: #f1f5f9; margin: 0; padding: 24px; color: #0f172a; }
  .sheet { max-width: 780px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; }
  .hdr { background: #0f1b2d; color: #fff; padding: 22px 26px; display: flex; justify-content: space-between; align-items: center; border-bottom: 4px solid #d97706; }
  .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.04em; }
  .sub { font-size: 11px; color: #cbd5e1; margin-top: 4px; }
  .badge { background: #d97706; color: #fff; font-size: 11px; font-weight: 700; padding: 5px 12px; border-radius: 99px; display: inline-block; }
  .sec { padding: 16px 26px; border-bottom: 1px solid #e2e8f0; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 24px; font-size: 12px; }
  .lbl { color: #64748b; }
  .val { font-weight: 600; color: #0f172a; }
  .att { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; text-align: center; }
  .pill { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; }
  .pill b { display: block; font-size: 15px; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th { background: #f8fafc; text-align: left; padding: 9px 12px; border: 1px solid #cbd5e1; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #334155; }
  td { padding: 9px 12px; border: 1px solid #e2e8f0; }
  .num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
  .net { background: #0f1b2d; color: #fff; border-radius: 10px; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
  .net-amt { font-size: 26px; font-weight: 800; color: #fbbf24; }
  .sigs { display: flex; justify-content: space-between; align-items: flex-end; padding: 26px 26px 20px; font-size: 11px; color: #475569; }
  .sig-line { border-top: 1px solid #64748b; padding-top: 6px; width: 190px; text-align: center; font-weight: 600; color: #0f172a; }
  .note { font-size: 10.5px; color: #64748b; padding: 10px 26px 18px; background: #f8fafc; }
  @media print { body { background: #fff; padding: 0; } .sheet { border-radius: 0; border: 1px solid #94a3b8; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="hdr">
      <div>
        <div class="brand">SVR ENGINEERING</div>
        <div class="sub">Workforce Payroll &amp; Compliance Division · ${escapeHtml(profile.siteName)}</div>
      </div>
      <div style="text-align:right">
        <span class="badge">SALARY SLIP / वेतन पर्ची</span>
        <div class="sub" style="margin-top:6px">${escapeHtml(activeSlip.monthLabel)} · ${escapeHtml(slipId)}</div>
      </div>
    </div>
    <div class="sec" style="display:flex;justify-content:space-between;gap:20px;align-items:center;">
      <div class="grid" style="flex:1">
        <div><span class="lbl">Employee Name:</span> <span class="val">${escapeHtml(profile.fullName)}</span></div>
        <div><span class="lbl">Employee Code:</span> <span class="val">${escapeHtml(profile.employeeCode)}</span></div>
        <div><span class="lbl">Designation:</span> <span class="val">${escapeHtml(profile.designation)}</span></div>
        <div><span class="lbl">Department:</span> <span class="val">${escapeHtml(profile.department)}</span></div>
        <div><span class="lbl">PF / UAN No:</span> <span class="val">${escapeHtml(ext.uanNumber || ext.pfMemberId || 'Pending')}</span></div>
        <div><span class="lbl">ESIC No:</span> <span class="val">${escapeHtml(ext.esicNumber || 'Pending')}</span></div>
        <div><span class="lbl">Bank &amp; A/C:</span> <span class="val">${escapeHtml(profile.bankName)} (${escapeHtml(profile.bankAccountMasked)})</span></div>
        <div><span class="lbl">IFSC / PAN:</span> <span class="val">${escapeHtml(ext.bankIfsc || '—')} / ${escapeHtml(ext.panNumber || '—')}</span></div>
      </div>
      ${qrDataUrl ? `<div style="text-align:center"><img src="${qrDataUrl}" width="78" height="78" alt="QR" style="border:1px solid #cbd5e1;border-radius:6px;padding:3px" /><div style="font-size:9px;color:#64748b;margin-top:2px">Scan to Verify</div></div>` : ''}
    </div>
    <div class="sec">
      <div class="att">
        <div class="pill"><span class="lbl">Present</span><b>${activeSlip.presentDays}d</b></div>
        <div class="pill"><span class="lbl">Half Day</span><b>${activeSlip.halfDays}d</b></div>
        <div class="pill"><span class="lbl">Absent</span><b>${activeSlip.absentDays}d</b></div>
        <div class="pill"><span class="lbl">Work Hrs</span><b>${activeSlip.totalWorkingHours}h</b></div>
        <div class="pill"><span class="lbl">OT Hrs</span><b style="color:#b45309">${activeSlip.totalOtHours}h</b></div>
      </div>
    </div>
    <div class="sec">
      <table>
        <thead>
          <tr><th>Earnings (आय विवरण)</th><th style="text-align:right">Amount (₹)</th><th>Deductions (कटौती)</th><th style="text-align:right">Amount (₹)</th></tr>
        </thead>
        <tbody>
          <tr><td>Basic Wages / मूल वेतन</td><td class="num">${escapeHtml(formatINR(activeSlip.baseSalary))}</td><td>Salary Advance / एडवांस</td><td class="num">${escapeHtml(formatINR(activeSlip.advanceDeduction))}</td></tr>
          <tr><td>Overtime Wages / ओवरटाइम</td><td class="num">${escapeHtml(formatINR(activeSlip.otAmount))}</td><td>Other Deductions / अन्य कटौती</td><td class="num">${escapeHtml(formatINR(activeSlip.otherDeductions))}</td></tr>
          <tr><td>&nbsp;</td><td></td><td style="color:#64748b;font-size:11px">EPF 12% (ref. only)</td><td class="num" style="color:#64748b;font-size:11px">${escapeHtml(formatINR(epfEst))}</td></tr>
          <tr><td>&nbsp;</td><td></td><td style="color:#64748b;font-size:11px">ESIC 0.75% (ref. only)</td><td class="num" style="color:#64748b;font-size:11px">${escapeHtml(formatINR(esicEst))}</td></tr>
          <tr style="background:#f8fafc;font-weight:700"><td>Gross Earnings / कुल आय</td><td class="num">${escapeHtml(formatINR(activeSlip.grossSalary))}</td><td>Total Deductions / कुल कटौती</td><td class="num">${escapeHtml(formatINR(totalDeductions))}</td></tr>
        </tbody>
      </table>
    </div>
    <div class="sec">
      <div class="net">
        <div>
          <div style="font-size:11px;color:#cbd5e1;text-transform:uppercase;letter-spacing:0.06em">Net Payable Salary / कुल देय वेतन</div>
          <div style="font-size:11.5px;color:#e2e8f0;margin-top:4px">${escapeHtml(words)}</div>
        </div>
        <div class="net-amt">${escapeHtml(formatINR(activeSlip.netPayable))}</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:18px;font-size:11.5px;color:#475569;margin-top:12px">
        <span><b>Status:</b> ${escapeHtml(activeSlip.paymentStatus.toUpperCase())}</span>
        <span><b>Payment Date:</b> ${escapeHtml(activeSlip.paymentDate)}</span>
        <span><b>UTR / Ref:</b> ${escapeHtml(activeSlip.paymentReference)}</span>
        <span><b>Mode:</b> Bank Transfer (NEFT/IMPS)</span>
      </div>
    </div>
    <div class="sigs">
      <div><div class="sig-line">Employee Signature / कर्मचारी</div></div>
      <div><div class="sig-line">SVR Engineering — Authorized Signatory</div></div>
    </div>
    <div class="note">
      This is a computer-generated payslip from the SVR Engineering Workforce Suite (${escapeHtml(slipId)}). For any OT, attendance, or deduction query, raise a Salary Dispute from the app within 7 days.
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SVR_SalarySlip_${activeSlip.monthKey}_${profile.employeeCode}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSlip || disputeReason.trim().length < 5) return;
    setBusy(true);
    try {
      await onSubmitDispute(activeSlip.monthLabel, disputeReason.trim());
      setDisputeReason('');
      setShowDispute(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="no-print">
        <SectionHeader
          title={t.salary}
          subtitle={
            lang === 'hi'
              ? 'दैनिक कमाई, कॉर्पोरेट हिंदी/अंग्रेज़ी सैलरी स्लिप, PF/ESIC और PDF प्रिंट'
              : 'Daily earnings, corporate bilingual payslip, PF/ESIC summary, and PDF export'
          }
          action={
            activeSlip ? (
              <button
                type="button"
                onClick={() => setShowDispute(true)}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <FileWarning className="w-4 h-4 text-amber-600" />
                <span>{lang === 'hi' ? 'सैलरी विवाद' : 'Salary Dispute'}</span>
              </button>
            ) : null
          }
        />
      </div>

      {/* Monthly Salary Summary (Net, OT, Gross, Advance Deduction) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 no-print">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'hi' ? 'मासिक सैलरी सारांश' : 'Monthly Salary Summary'}
          </h3>
          <span className="text-xs font-mono text-slate-500">
            {activeSlip ? activeSlip.monthLabel : activeMonthKey} ·{' '}
            {payrollCfg.payMode === 'monthly_fixed'
              ? lang === 'hi'
                ? 'मासिक फिक्स'
                : 'Fixed Monthly'
              : lang === 'hi'
                ? 'दैनिक मजदूरी'
                : 'Daily Wage'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-100 pt-4">
          <div>
            <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल देय (Net Amount)' : 'Net Amount'}</p>
            <p className="text-lg font-bold text-emerald-700 font-mono tabular-nums mt-1">
              {formatINR(monthNet)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">
              {lang === 'hi' ? `कुल OT (${monthOtHours}h)` : `Total OT (${monthOtHours} hrs)`}
            </p>
            <p className="text-lg font-bold text-amber-700 font-mono tabular-nums mt-1">
              {formatINR(monthOtAmount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल ग्रॉस (Gross)' : 'Gross Salary'}</p>
            <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
              {formatINR(monthGross)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{lang === 'hi' ? 'एडवांस कटौती (इस माह)' : 'Advance Deduction'}</p>
            <p className="text-lg font-bold text-rose-700 font-mono tabular-nums mt-1">
              {formatINR(monthAdvanceDed)}
            </p>
          </div>
        </div>
      </div>

      {/* Month Switcher + Export Actions */}
      {salarySlips.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {salarySlips.map((slip) => {
              const active = activeSlip?.id === slip.id;
              return (
                <button
                  key={slip.id}
                  type="button"
                  onClick={() => setSelectedSlipId(slip.id)}
                  className={`min-h-[42px] px-4 rounded-xl text-sm font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {slip.monthLabel}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold hover:bg-[#1B2D47] whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4 text-amber-400" />
              <span>{pdfBusy ? '...' : lang === 'hi' ? 'PDF डाउनलोड / शेयर' : 'Download PDF Slip'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadHtmlSlip}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{lang === 'hi' ? 'HTML स्लिप' : 'HTML Slip'}</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Corporate Bilingual Payslip Template */}
      {activeSlip ? (
        (() => {
          const totalDeductions = activeSlip.advanceDeduction + activeSlip.otherDeductions;
          const epfEst = Math.round(Math.min(15000, activeSlip.baseSalary) * 0.12);
          const esicEst =
            activeSlip.grossSalary <= 21000 ? Math.round(activeSlip.grossSalary * 0.0075) : 0;

          return (
            <div
              id="svr-payslip-sheet"
              className="bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-sm"
            >
              {/* Navy Corporate Letterhead */}
              <div className="bg-[#0F1B2D] text-white px-5 sm:px-7 py-5 border-b-4 border-amber-500 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
                    <h2 className="text-lg sm:text-xl font-extrabold tracking-wide">
                      SVR ENGINEERING
                    </h2>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-300 mt-1">
                    {lang === 'hi'
                      ? `पेरोल एवं अनुपालन विभाग · ${profile.siteName}`
                      : `Workforce Payroll & Compliance · ${profile.siteName}`}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="inline-block px-3 py-1 rounded-full bg-amber-500 text-[#0F1B2D] text-[11px] font-extrabold tracking-wide uppercase">
                    {lang === 'hi' ? 'वेतन पर्ची / SALARY SLIP' : 'SALARY SLIP / वेतन पर्ची'}
                  </span>
                  <p className="text-xs font-mono text-slate-200 mt-1.5 tabular-nums">
                    {activeSlip.monthLabel} · {slipId}
                  </p>
                </div>
              </div>

              {/* Employee & Statutory KYC Grid + QR */}
              <div className="px-5 sm:px-7 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-xs flex-1">
                  <div className="flex justify-between sm:justify-start gap-2">
                    <span className="text-slate-500">{lang === 'hi' ? 'कर्मचारी नाम:' : 'Employee Name:'}</span>
                    <span className="font-bold text-slate-900">{profile.fullName}</span>
                  </div>
                  <div className="flex justify-between sm:justify-start gap-2">
                    <span className="text-slate-500">{lang === 'hi' ? 'कर्मचारी ID:' : 'Employee Code:'}</span>
                    <span className="font-bold font-mono text-slate-900">{profile.employeeCode}</span>
                  </div>
                  <div className="flex justify-between sm:justify-start gap-2">
                    <span className="text-slate-500">{lang === 'hi' ? 'पद / ट्रेड:' : 'Designation:'}</span>
                    <span className="font-semibold text-slate-800">{profile.designation}</span>
                  </div>
                  <div className="flex justify-between sm:justify-start gap-2">
                    <span className="text-slate-500">{lang === 'hi' ? 'विभाग / टीम:' : 'Dept / Team:'}</span>
                    <span className="font-semibold text-slate-800">{profile.department} ({profile.teamId})</span>
                  </div>
                  <div className="flex justify-between sm:justify-start gap-2">
                    <span className="text-slate-500">PF / UAN No:</span>
                    <span className="font-semibold font-mono text-slate-900">
                      {ext.uanNumber || ext.pfMemberId || 'Pending'}
                    </span>
                  </div>
                  <div className="flex justify-between sm:justify-start gap-2">
                    <span className="text-slate-500">ESIC No:</span>
                    <span className="font-semibold font-mono text-slate-900">
                      {ext.esicNumber || 'Pending'}
                    </span>
                  </div>
                  <div className="flex justify-between sm:justify-start gap-2">
                    <span className="text-slate-500">{lang === 'hi' ? 'बैंक खाता:' : 'Bank A/C:'}</span>
                    <span className="font-semibold font-mono text-slate-900">
                      {profile.bankName} ({profile.bankAccountMasked})
                    </span>
                  </div>
                  <div className="flex justify-between sm:justify-start gap-2">
                    <span className="text-slate-500">IFSC / PAN:</span>
                    <span className="font-semibold font-mono text-slate-900">
                      {ext.bankIfsc || '—'} / {ext.panNumber || '—'}
                    </span>
                  </div>
                </div>

                {qrDataUrl ? (
                  <div className="flex sm:flex-col items-center gap-2 shrink-0">
                    <img
                      src={qrDataUrl}
                      alt="Payslip verification QR"
                      className="w-20 h-20 rounded-lg border border-slate-300 p-1 bg-white"
                    />
                    <span className="text-[10px] font-semibold text-slate-500">
                      {lang === 'hi' ? 'QR सत्यापन' : 'Scan to Verify'}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Attendance & Hours Pills */}
              <div className="px-5 sm:px-7 py-4 border-b border-slate-200 bg-slate-50">
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 text-center">
                  <div className="bg-white border border-slate-200 rounded-xl py-2.5 px-2">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase">
                      {lang === 'hi' ? 'उपस्थित' : 'Present'}
                    </p>
                    <p className="text-base font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
                      {activeSlip.presentDays}d
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl py-2.5 px-2">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase">
                      {lang === 'hi' ? 'आधा दिन' : 'Half Day'}
                    </p>
                    <p className="text-base font-bold text-slate-800 font-mono tabular-nums mt-0.5">
                      {activeSlip.halfDays}d
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl py-2.5 px-2">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase">
                      {lang === 'hi' ? 'अनुपस्थित' : 'Absent'}
                    </p>
                    <p className="text-base font-bold text-red-700 font-mono tabular-nums mt-0.5">
                      {activeSlip.absentDays}d
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl py-2.5 px-2">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase">
                      {lang === 'hi' ? 'ड्यूटी घंटे' : 'Work Hrs'}
                    </p>
                    <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                      {activeSlip.totalWorkingHours}h
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl py-2.5 px-2 col-span-2 sm:col-span-1">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase">
                      {lang === 'hi' ? 'ओवरटाइम' : 'OT Hrs'}
                    </p>
                    <p className="text-base font-bold text-amber-700 font-mono tabular-nums mt-0.5">
                      {activeSlip.totalOtHours}h
                    </p>
                  </div>
                </div>
              </div>

              {/* Side-by-Side Earnings & Deductions Ledger */}
              <div className="px-5 sm:px-7 py-5 border-b border-slate-200 overflow-x-auto">
                <table className="w-full border-collapse text-xs sm:text-sm min-w-[480px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="py-2.5 px-3 text-left border border-slate-300 font-bold text-[11px] uppercase tracking-wide">
                        {lang === 'hi' ? 'आय विवरण (Earnings)' : 'Earnings (आय)'}
                      </th>
                      <th className="py-2.5 px-3 text-right border border-slate-300 font-bold text-[11px] uppercase tracking-wide">
                        ₹
                      </th>
                      <th className="py-2.5 px-3 text-left border border-slate-300 font-bold text-[11px] uppercase tracking-wide">
                        {lang === 'hi' ? 'कटौती (Deductions)' : 'Deductions (कटौती)'}
                      </th>
                      <th className="py-2.5 px-3 text-right border border-slate-300 font-bold text-[11px] uppercase tracking-wide">
                        ₹
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-2.5 px-3 border border-slate-200 text-slate-800">
                        {lang === 'hi' ? 'मूल वेतन (Basic Wages)' : 'Basic Wages / मूल वेतन'}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatINR(activeSlip.baseSalary)}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 text-slate-800">
                        {lang === 'hi' ? 'एडवांस कटौती (Advance)' : 'Salary Advance / एडवांस'}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 text-right font-mono font-semibold tabular-nums text-red-700">
                        {formatINR(activeSlip.advanceDeduction)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 border border-slate-200 text-slate-800">
                        {lang === 'hi' ? 'ओवरटाइम वेतन (Overtime)' : 'Overtime Wages / ओवरटाइम'}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatINR(activeSlip.otAmount)}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 text-slate-800">
                        {lang === 'hi' ? 'अन्य कटौती (Other)' : 'Other Deductions / अन्य'}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 text-right font-mono font-semibold tabular-nums text-red-700">
                        {formatINR(activeSlip.otherDeductions)}
                      </td>
                    </tr>
                    <tr className="text-[11px] text-slate-500">
                      <td className="py-2 px-3 border border-slate-200">—</td>
                      <td className="py-2 px-3 border border-slate-200 text-right">—</td>
                      <td className="py-2 px-3 border border-slate-200">
                        {lang === 'hi' ? 'EPF 12% (केवल संदर्भ अनुमान)' : 'EPF 12% (statutory ref.)'}
                      </td>
                      <td className="py-2 px-3 border border-slate-200 text-right font-mono tabular-nums">
                        {formatINR(epfEst)}
                      </td>
                    </tr>
                    <tr className="text-[11px] text-slate-500">
                      <td className="py-2 px-3 border border-slate-200">—</td>
                      <td className="py-2 px-3 border border-slate-200 text-right">—</td>
                      <td className="py-2 px-3 border border-slate-200">
                        {lang === 'hi' ? 'ESIC 0.75% (केवल संदर्भ अनुमान)' : 'ESIC 0.75% (statutory ref.)'}
                      </td>
                      <td className="py-2 px-3 border border-slate-200 text-right font-mono tabular-nums">
                        {formatINR(esicEst)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50 font-bold">
                      <td className="py-3 px-3 border border-slate-300 text-slate-900">
                        {lang === 'hi' ? 'सकल कुल आय (Gross)' : 'Gross Earnings'}
                      </td>
                      <td className="py-3 px-3 border border-slate-300 text-right font-mono tabular-nums text-slate-900">
                        {formatINR(activeSlip.grossSalary)}
                      </td>
                      <td className="py-3 px-3 border border-slate-300 text-slate-900">
                        {lang === 'hi' ? 'कुल कटौती (Total Ded.)' : 'Total Deductions'}
                      </td>
                      <td className="py-3 px-3 border border-slate-300 text-right font-mono tabular-nums text-red-700">
                        {formatINR(totalDeductions)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Net Payable Highlight Banner + Words */}
              <div className="px-5 sm:px-7 py-5 space-y-4">
                <div className="rounded-xl bg-[#0F1B2D] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                      {lang === 'hi' ? 'कुल देय वेतन (Net Payable Salary)' : 'Net Payable Salary / कुल देय वेतन'}
                    </p>
                    <p className="text-xs text-slate-200 mt-1 leading-relaxed">
                      {lang === 'hi'
                        ? amountInWordsHi(activeSlip.netPayable)
                        : amountInWordsEn(activeSlip.netPayable)}
                    </p>
                  </div>
                  <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-amber-400 shrink-0">
                    {formatINR(activeSlip.netPayable)}
                  </p>
                </div>

                {/* Payment Metadata */}
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 pt-1">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <StatusText status={activeSlip.paymentStatus} lang={lang} />
                    </span>
                    <span>
                      {lang === 'hi' ? 'भुगतान तिथि:' : 'Date:'} {activeSlip.paymentDate}
                    </span>
                    <span>
                      UTR / Ref: {activeSlip.paymentReference}
                    </span>
                    <span>NEFT / IMPS</span>
                  </div>
                </div>

                {/* Dual Signature Footer */}
                <div className="grid grid-cols-2 gap-6 pt-8 pb-1 text-center text-[11px] text-slate-600">
                  <div>
                    <div className="border-t border-slate-400 pt-1.5 mx-auto max-w-[190px] font-semibold text-slate-800">
                      {lang === 'hi' ? 'कर्मचारी के हस्ताक्षर' : 'Employee Signature'}
                    </div>
                  </div>
                  <div>
                    <div className="border-t border-slate-400 pt-1.5 mx-auto max-w-[210px] font-semibold text-slate-800">
                      SVR Engineering — {lang === 'hi' ? 'अधिकृत हस्ताक्षरकर्ता' : 'Authorized Signatory'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer Disclaimer */}
              <div className="px-5 sm:px-7 py-3 bg-slate-50 border-t border-slate-200 text-[10.5px] text-slate-500 flex flex-wrap justify-between gap-2">
                <span>
                  {lang === 'hi'
                    ? 'यह SVR Engineering Workforce Suite द्वारा जनित डिजिटल वेतन पर्ची है।'
                    : 'System-generated payslip issued by SVR Engineering Workforce Suite.'}
                </span>
                <span className="font-mono">{slipId}</span>
              </div>
            </div>
          );
        })()
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-sm text-slate-500">
          {t.noRecords}
        </div>
      )}

      {disputes.length > 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 no-print">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            {lang === 'hi' ? 'सैलरी विवाद अनुरोध' : 'Salary Dispute Requests'}
          </h3>
          <ul className="divide-y divide-slate-100">
            {disputes.map((d) => (
              <li key={d.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{d.category}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{d.reason}</p>
                </div>
                <StatusText status={d.status} lang={lang} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <BottomSheet
        open={showDispute}
        title={lang === 'hi' ? 'सैलरी विवाद दर्ज करें' : 'Raise Salary Dispute'}
        onClose={() => setShowDispute(false)}
      >
        <form onSubmit={handleDispute} className="space-y-4">
          <p className="text-xs text-slate-600 font-mono">
            {activeSlip?.monthLabel} · {formatINR(activeSlip?.netPayable || 0)}
          </p>
          <textarea
            required
            minLength={5}
            maxLength={500}
            rows={4}
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value)}
            placeholder={
              lang === 'hi'
                ? 'ओवरटाइम या कटौती में अंतर का विवरण लिखें...'
                : 'Describe the discrepancy in OT, days, or deductions...'
            }
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
          />
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setShowDispute(false)}
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busy || disputeReason.trim().length < 5}
              className="flex-1 min-h-[44px] rounded-xl bg-[#0F1B2D] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {busy ? '...' : t.submit}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
