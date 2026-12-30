import { useState } from 'react';
import { Download, FileWarning, Printer } from 'lucide-react';
import { APP_TEXT } from '../../lib/i18n';
import type { AttendanceRecord, Lang, SalarySlip, WorkerProfile, WorkerRequest } from '../../types';
import { BottomSheet, formatINR, SectionHeader, StatusText } from '../ui/Primitives';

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

  const activeSlip = salarySlips.find((s) => s.id === selectedSlipId) || salarySlips[0];
  const latestDay = attendance[0];
  const disputes = requests.filter((r) => r.requestType === 'salary_dispute');

  const handleDownloadSlip = () => {
    if (!activeSlip) return;
    const text = [
      `SVR ENGINEERING — MONTHLY SALARY SLIP`,
      `======================================`,
      `Employee Name : ${profile.fullName}`,
      `Employee Code : ${profile.employeeCode}`,
      `Designation   : ${profile.designation}`,
      `Site          : ${profile.siteName}`,
      `Month         : ${activeSlip.monthLabel}`,
      `--------------------------------------`,
      `Present Days  : ${activeSlip.presentDays}`,
      `Half Days     : ${activeSlip.halfDays}`,
      `Absent Days   : ${activeSlip.absentDays}`,
      `Working Hours : ${activeSlip.totalWorkingHours} hrs`,
      `OT Hours      : ${activeSlip.totalOtHours} hrs`,
      `--------------------------------------`,
      `Base Salary        : ${formatINR(activeSlip.baseSalary)}`,
      `OT Amount          : ${formatINR(activeSlip.otAmount)}`,
      `Gross Salary       : ${formatINR(activeSlip.grossSalary)}`,
      `Advance Deduction  : -${formatINR(activeSlip.advanceDeduction)}`,
      `Other Deductions   : -${formatINR(activeSlip.otherDeductions)}`,
      `NET PAYABLE SALARY : ${formatINR(activeSlip.netPayable)}`,
      `--------------------------------------`,
      `Payment Status     : ${activeSlip.paymentStatus.toUpperCase()}`,
      `Payment Date       : ${activeSlip.paymentDate}`,
      `Reference          : ${activeSlip.paymentReference}`,
    ].join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SVR_SalarySlip_${activeSlip.monthKey}_${profile.employeeCode}.txt`;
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
      <SectionHeader
        title={t.salary}
        subtitle={
          lang === 'hi'
            ? 'दैनिक कमाई, मासिक सैलरी स्लिप, कटौती और भुगतान स्थिति'
            : 'Daily earnings summary, monthly payslip, deductions, and payment status'
        }
        action={
          activeSlip ? (
            <button
              type="button"
              onClick={() => setShowDispute(true)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer no-print"
            >
              <FileWarning className="w-4 h-4 text-amber-600" />
              <span>{lang === 'hi' ? 'सैलरी विवाद' : 'Salary Dispute'}</span>
            </button>
          ) : null
        }
      />

      {/* Daily Earning Summary */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'hi' ? 'दैनिक कमाई विवरण' : 'Daily Earning Summary'}
          </h3>
          <span className="text-xs font-mono text-slate-500">
            {latestDay ? latestDay.date : `${formatINR(profile.dailyWage)}/day`}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-100 pt-4">
          <div>
            <p className="text-xs text-slate-500">{lang === 'hi' ? 'सामान्य ड्यूटी' : 'Normal Duty'}</p>
            <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
              {formatINR(latestDay ? latestDay.normalEarning : profile.dailyWage)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">
              {lang === 'hi' ? `ओवरटाइम (${latestDay?.otHours ?? 0}h)` : `OT (${latestDay?.otHours ?? 0} hrs)`}
            </p>
            <p className="text-lg font-bold text-amber-700 font-mono tabular-nums mt-1">
              {formatINR(latestDay ? latestDay.otEarning : 0)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल कमाई' : 'Gross Earning'}</p>
            <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
              {formatINR(latestDay ? latestDay.grossEarning : 0)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{lang === 'hi' ? 'एडवांस कटौती' : 'Advance Deduction'}</p>
            <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">₹0</p>
          </div>
        </div>
      </div>

      {/* Month Switcher */}
      {salarySlips.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-print">
          {salarySlips.map((slip) => {
            const active = activeSlip?.id === slip.id;
            return (
              <button
                key={slip.id}
                type="button"
                onClick={() => setSelectedSlipId(slip.id)}
                className={`min-h-[44px] px-4 rounded-xl text-sm font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
      ) : null}

      {/* Monthly Salary Slip Card */}
      {activeSlip ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs text-slate-500 font-mono">{profile.employeeCode} · {profile.siteName}</p>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">{activeSlip.monthLabel}</h3>
              <div className="mt-1.5">
                <StatusText status={activeSlip.paymentStatus} lang={lang} />
              </div>
            </div>
            <div className="flex gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{lang === 'hi' ? 'प्रिंट' : 'Print'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSlip}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#0F1B2D] text-white text-xs font-semibold hover:bg-[#1B2D47] whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4 text-amber-400" />
                <span>{lang === 'hi' ? 'स्लिप डाउनलोड' : 'Download Slip'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-100 text-sm">
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'उपस्थित दिन' : 'Present Days'}</p>
              <p className="font-semibold text-slate-900 font-mono tabular-nums mt-0.5">{activeSlip.presentDays}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'हाफ / अनुपस्थित' : 'Half / Absent'}</p>
              <p className="font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                {activeSlip.halfDays} / {activeSlip.absentDays}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल घंटे' : 'Working Hours'}</p>
              <p className="font-semibold text-slate-900 font-mono tabular-nums mt-0.5">{activeSlip.totalWorkingHours}h</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{lang === 'hi' ? 'कुल OT घंटे' : 'OT Hours'}</p>
              <p className="font-semibold text-amber-700 font-mono tabular-nums mt-0.5">{activeSlip.totalOtHours}h</p>
            </div>
          </div>

          <div className="space-y-3 py-4 text-sm">
            {(() => {
              const epfEst = Math.round(Math.min(15000, activeSlip.baseSalary) * 0.12);
              const esicEst = activeSlip.grossSalary <= 21000 ? Math.round(activeSlip.grossSalary * 0.0075) : 0;
              return (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-600">{lang === 'hi' ? 'मूल वेतन (Base Salary)' : 'Base Salary'}</span>
                    <span className="tabular-nums font-semibold text-slate-900">{formatINR(activeSlip.baseSalary)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">{lang === 'hi' ? 'ओवरटाइम राशि (OT Amount)' : 'Overtime Amount'}</span>
                    <span className="tabular-nums font-semibold text-slate-900">{formatINR(activeSlip.otAmount)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-100">
                    <span className="font-medium text-slate-800">{lang === 'hi' ? 'सकल वेतन (Gross)' : 'Gross Salary'}</span>
                    <span className="tabular-nums font-bold text-slate-900">{formatINR(activeSlip.grossSalary)}</span>
                  </div>
                  <div className="flex justify-between text-red-700">
                    <span>{lang === 'hi' ? 'एडवांस कटौती' : 'Advance Deduction'}</span>
                    <span className="tabular-nums">- {formatINR(activeSlip.advanceDeduction)}</span>
                  </div>
                  <div className="flex justify-between text-red-700">
                    <span>{lang === 'hi' ? 'अन्य कटौती' : 'Other Deductions'}</span>
                    <span className="tabular-nums">- {formatINR(activeSlip.otherDeductions)}</span>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs space-y-1">
                    <div className="flex justify-between text-slate-600">
                      <span>{lang === 'hi' ? 'EPF (12% अनुमानित कर्मचारी अंश)' : 'EPF (12% statutory reference)'}</span>
                      <span className="tabular-nums font-semibold">{formatINR(epfEst)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>{lang === 'hi' ? 'ESIC (0.75% अनुमानित कर्मचारी अंश)' : 'ESIC (0.75% statutory reference)'}</span>
                      <span className="tabular-nums font-semibold">{formatINR(esicEst)}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 pt-0.5">
                      {lang === 'hi'
                        ? 'बैंक: '
                        : 'Bank: '}
                      {profile.bankName} ({profile.bankAccountMasked})
                    </p>
                  </div>
                  <div className="flex justify-between items-baseline pt-3 border-t border-slate-200">
                    <span className="text-base font-bold text-[#0F1B2D]">{lang === 'hi' ? 'कुल देय वेतन (Net Payable)' : 'Net Payable Salary'}</span>
                    <span className="text-2xl font-bold tabular-nums text-[#0F1B2D]">{formatINR(activeSlip.netPayable)}</span>
                  </div>
                </>
              );
            })()}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap justify-between items-end gap-4 text-xs text-slate-500">
            <div className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
              <span>{lang === 'hi' ? 'भुगतान तिथि' : 'Payment Date'}: {activeSlip.paymentDate}</span>
              <span>{lang === 'hi' ? 'UTR / रेफरेंस' : 'UTR / Ref'}: {activeSlip.paymentReference}</span>
            </div>
            <div className="hidden print:block text-right pt-6">
              <p className="border-t border-slate-400 pt-1 px-6 font-semibold text-slate-800">
                SVR Engineering — Authorized Signatory
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-sm text-slate-500">
          {t.noRecords}
        </div>
      )}

      {disputes.length > 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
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
