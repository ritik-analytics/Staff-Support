import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ExtendedEmployeeProfile } from './employeeProfileStore';
import { amountInWordsEn } from './numberToWords';
import type { WorkerPayrollConfig } from './payrollConfigStore';
import type { SalarySlip, WorkerProfile } from '../types';

function num(v: number): string {
  return Number(v || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getFinancialYearLabel(monthKey: string): string {
  const [yrStr, moStr] = monthKey.split('-');
  const yr = Number(yrStr) || new Date().getFullYear();
  const mo = Number(moStr) || 1;
  if (mo >= 4) return `${yr}-${yr + 1}`;
  return `${yr - 1}-${yr}`;
}

export function buildSalarySlipPdf(params: {
  profile: WorkerProfile;
  ext: ExtendedEmployeeProfile;
  cfg: WorkerPayrollConfig;
  slip: SalarySlip;
}): jsPDF {
  const { profile, ext, cfg, slip } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 10;

  // Determine earnings line items from Admin config (reused every month) + slip values
  const effectiveGrossBase =
    cfg.payMode === 'monthly_fixed' && cfg.fixedMonthlySalary > 0
      ? cfg.fixedMonthlySalary
      : slip.baseSalary;

  const basicMonthly =
    cfg.basicSalaryMonthly > 0
      ? cfg.basicSalaryMonthly
      : Math.round(effectiveGrossBase * (cfg.hraMonthly > 0 || cfg.mobileAllowance > 0 ? 0.6 : 1));
  const hraMonthly = cfg.hraMonthly || 0;
  const mobileMonthly = cfg.mobileAllowance || 0;
  const perfMonthly = cfg.performancePay || 0;
  const incMonthly = cfg.monthlyIncentive || 0;
  const leavePay = cfg.leavePay || 0;

  const customEarnings = cfg.customComponents.filter((c) => c.type === 'earning');
  const customDeductions = cfg.customComponents.filter((c) => c.type === 'deduction');

  const earningsRows: Array<{ label: string; rate: number; cur: number; arr: number; total: number }> = [];
  if (perfMonthly > 0) earningsRows.push({ label: 'Performance Enhancement Pay', rate: perfMonthly, cur: perfMonthly, arr: 0, total: perfMonthly });
  earningsRows.push({ label: 'Basic Salary / Wages', rate: basicMonthly, cur: slip.baseSalary > 0 ? (hraMonthly || mobileMonthly ? Math.min(slip.baseSalary, basicMonthly) : slip.baseSalary) : basicMonthly, arr: 0, total: slip.baseSalary > 0 ? (hraMonthly || mobileMonthly ? Math.min(slip.baseSalary, basicMonthly) : slip.baseSalary) : basicMonthly });
  if (hraMonthly > 0) earningsRows.push({ label: 'House Rent Allowance (HRA)', rate: hraMonthly, cur: hraMonthly, arr: 0, total: hraMonthly });
  if (mobileMonthly > 0) earningsRows.push({ label: 'Mobile / Conveyance Allowance', rate: mobileMonthly, cur: mobileMonthly, arr: 0, total: mobileMonthly });
  if (incMonthly > 0) earningsRows.push({ label: 'Monthly Incentive / Bonus', rate: incMonthly, cur: incMonthly, arr: 0, total: incMonthly });
  if (slip.otAmount > 0) earningsRows.push({ label: `Overtime Wages (${slip.totalOtHours} hrs)`, rate: profile.otRatePerHour, cur: slip.otAmount, arr: 0, total: slip.otAmount });
  if (leavePay > 0) earningsRows.push({ label: 'Leave Pay', rate: leavePay, cur: leavePay, arr: 0, total: leavePay });
  customEarnings.forEach((ce) => {
    earningsRows.push({ label: ce.label, rate: ce.monthlyRate, cur: ce.monthlyRate, arr: ce.arrears, total: ce.monthlyRate + ce.arrears });
  });

  const grossEarnings = earningsRows.reduce((s, r) => s + r.total, 0);

  const epfEst = Math.round(Math.min(15000, basicMonthly) * 0.12);
  const esicEst = grossEarnings <= 21000 ? Math.round(grossEarnings * 0.0075) : 0;

  const dedRows: Array<{ label: string; amount: number }> = [];
  if (epfEst > 0) dedRows.push({ label: 'Provident Fund (EPF 12% ref.)', amount: epfEst });
  if (esicEst > 0) dedRows.push({ label: 'ESIC (0.75% ref.)', amount: esicEst });
  if (slip.advanceDeduction > 0) dedRows.push({ label: 'Salary Advance Deduction', amount: slip.advanceDeduction });
  if (slip.otherDeductions > 0) dedRows.push({ label: 'Other Deductions', amount: slip.otherDeductions });
  customDeductions.forEach((cd) => {
    dedRows.push({ label: cd.label, amount: cd.monthlyRate + cd.arrears });
  });

  const totalDeductions = slip.advanceDeduction + slip.otherDeductions + customDeductions.reduce((s, c) => s + c.monthlyRate + c.arrears, 0);
  const netPayable = Math.max(0, slip.netPayable || grossEarnings - totalDeductions);
  const slipId = `SVR-${slip.monthKey}-${profile.employeeCode}`;
  const fyLabel = getFinancialYearLabel(slip.monthKey);

  // Outer Frame Border
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.35);
  doc.rect(margin, margin, pageW - margin * 2, 277);

  // Header Band
  doc.setFillColor(15, 27, 45);
  doc.rect(margin, margin, pageW - margin * 2, 22, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(margin, margin + 22, pageW - margin * 2, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('SVR ENGINEERING', margin + 5, margin + 8.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(
    `Workforce Payroll & Compliance Division  |  ${profile.siteName}`,
    margin + 5,
    margin + 13.5
  );
  doc.text(
    'Sector 18 Industrial Area, Gurugram, Haryana  |  Pay Mode: ' +
      (cfg.payMode === 'monthly_fixed' ? 'Monthly Fixed' : 'Daily Wage'),
    margin + 5,
    margin + 18
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(251, 191, 36);
  doc.text('OFFICIAL PAYSLIP', pageW - margin - 5, margin + 9, { align: 'right' });
  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(slipId, pageW - margin - 5, margin + 14.5, { align: 'right' });
  doc.text(
    `Status: ${slip.paymentStatus.toUpperCase()}`,
    pageW - margin - 5,
    margin + 18.5,
    { align: 'right' }
  );

  // Sub-header Month Title
  doc.setTextColor(15, 27, 45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Payslip for the month of ${slip.monthLabel}`, pageW / 2, margin + 28.5, {
    align: 'center',
  });

  // 2-Column Employee Details Grid (matching reference PDF!)
  const daysWorked = slip.presentDays + slip.halfDays * 0.5;
  autoTable(doc, {
    startY: margin + 31,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 6.7,
      cellPadding: 1.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: 'bold', textColor: [71, 85, 105], fillColor: [248, 250, 252] },
      1: { cellWidth: 63 },
      2: { cellWidth: 35, fontStyle: 'bold', textColor: [71, 85, 105], fillColor: [248, 250, 252] },
      3: { cellWidth: 60 },
    },
    body: [
      ['Employee Code', profile.employeeCode, 'Employee Name', profile.fullName],
      ['Date of Birth', profile.dob || '-', 'Date of Joining', profile.joiningDate || '-'],
      ['Department', profile.department || '-', 'Bank Name', profile.bankName || '-'],
      ['Sub Department', cfg.subDepartment || profile.teamId, 'Bank Account No', profile.bankAccountMasked || ext.bankAccountNumber || '-'],
      ['Site / Branch', profile.siteName, 'PF Account Number', ext.pfMemberId || '-'],
      ['Designation', profile.designation, 'PAN Number', ext.panNumber || '-'],
      ['State', cfg.stateName || ext.homeState || 'HARYANA', 'ESIC Account No', ext.esicNumber || '-'],
      ['Days Worked', String(daysWorked), 'LWP / Absent', String(slip.absentDays)],
      ['Arrears Days', String(cfg.arrearsDays || 0), 'UAN Number', ext.uanNumber || '-'],
      ['Tax Regime', cfg.taxRegime, 'IFSC / UTR Ref', `${ext.bankIfsc || '-'} / ${slip.paymentReference || 'PENDING'}`],
    ],
  });

  // Side-by-Side Earnings & Deductions Table
  const earnDedStartY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 72) + 2;
  const maxRows = Math.max(earningsRows.length, dedRows.length, 5);
  const combinedBody: Array<Array<string>> = [];
  for (let i = 0; i < maxRows; i++) {
    const e = earningsRows[i];
    const d = dedRows[i];
    combinedBody.push([
      e ? e.label : '',
      e ? num(e.rate) : '',
      e ? num(e.cur) : '',
      e ? num(e.arr) : '',
      e ? num(e.total) : '',
      d ? d.label : '',
      d ? num(d.amount) : '',
    ]);
  }
  combinedBody.push([
    'Gross Earnings',
    '',
    '',
    '',
    num(grossEarnings),
    'Total Deductions (excl. ref.)',
    num(totalDeductions),
  ]);

  autoTable(doc, {
    startY: earnDedStartY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 6.7,
      cellPadding: 1.7,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 27, 45],
      fontStyle: 'bold',
      fontSize: 6.5,
    },
    columnStyles: {
      0: { cellWidth: 44 },
      1: { cellWidth: 20, halign: 'right' },
      2: { cellWidth: 20, halign: 'right' },
      3: { cellWidth: 16, halign: 'right' },
      4: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 46 },
      6: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
    },
    head: [['Earnings', 'Monthly Rate', 'Current Month', 'Arrears', 'Total', 'Deductions', 'Amount']],
    body: combinedBody,
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === combinedBody.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [241, 245, 249];
      }
    },
  });

  // In Words + Net Salary Bar
  const netY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120) + 1.5;
  doc.setFillColor(15, 27, 45);
  doc.rect(margin, netY, pageW - margin * 2, 10, 'F');
  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(`In words (Rs.): ${amountInWordsEn(netPayable)}`, margin + 3.5, netY + 6.3);
  doc.setTextColor(251, 191, 36);
  doc.setFontSize(9.5);
  doc.text(`Net Salary: Rs. ${num(netPayable)}`, pageW - margin - 3.5, netY + 6.5, { align: 'right' });

  // Income Tax Calculation for Financial Year (matching reference PDF!)
  const taxTitleY = netY + 14;
  doc.setTextColor(15, 27, 45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(
    `Income Tax Calculation for the Financial Year ${fyLabel} (${cfg.taxRegime})`,
    pageW / 2,
    taxTitleY,
    { align: 'center' }
  );

  const annualBasic = basicMonthly * 12;
  const annualHra = hraMonthly * 12;
  const annualMob = mobileMonthly * 12;
  const annualInc = incMonthly * 12;
  const annualGross = annualBasic + annualHra + annualMob + annualInc + perfMonthly * 12 + leavePay * 12 + slip.otAmount * 12;
  const stdDed = cfg.taxRegime === 'New Tax Regime' ? 75000 : 50000;
  const netTaxable = Math.max(0, annualGross - stdDed);

  autoTable(doc, {
    startY: taxTitleY + 2,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 6.4,
      cellPadding: 1.4,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [30, 64, 175],
      fontStyle: 'bold',
      fontSize: 6.3,
    },
    columnStyles: {
      0: { cellWidth: 48 },
      1: { cellWidth: 22, halign: 'right' },
      2: { cellWidth: 22, halign: 'right' },
      3: { cellWidth: 22, halign: 'right' },
      4: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 54 },
    },
    head: [['Particular', 'Cumulative', 'Projected', 'Current', 'Annual', 'Details Of Exemption U/S 10']],
    body: [
      ['Basic Salary', num(basicMonthly * 2), num(basicMonthly * 9), num(basicMonthly), num(annualBasic), `Conveyance Exemption: Rs. ${num(cfg.conveyanceExemption || 0)}`],
      ['House Rent Allowance', num(hraMonthly * 2), num(hraMonthly * 9), num(hraMonthly), num(annualHra), ''],
      ['Mobile / Other Allowance', num(mobileMonthly * 2), num(mobileMonthly * 9), num(mobileMonthly), num(annualMob), ''],
      ['Monthly Incentive / Perf.', num((incMonthly + perfMonthly) * 2), num((incMonthly + perfMonthly) * 9), num(incMonthly + perfMonthly), num((incMonthly + perfMonthly) * 12), ''],
      ['Leave Pay / OT Projection', num(leavePay), num(slip.otAmount * 11), num(slip.otAmount), num(leavePay + slip.otAmount * 12), ''],
      ['Gross Salary (Annual)', '', '', '', num(annualGross), ''],
      ['Less: Standard Deduction', '', '', '', num(stdDed), ''],
      ['Net Taxable Income (Rounded)', '', '', '', num(netTaxable), ''],
      ['Rebate u/s 87A', '', '', '', netTaxable <= 700000 ? 'Applicable' : '0.00', ''],
      ['Income Tax Payable / Month', '', '', '', '0.00', ''],
    ],
  });

  // Payment Summary + Dual Signatures
  const footY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 220) + 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Payment Date: ${slip.paymentDate}    |    Payment Mode: Bank Transfer (NEFT/IMPS)    |    UTR / Ref: ${slip.paymentReference || 'PENDING'}`,
    margin + 4,
    footY
  );

  doc.setDrawColor(100, 116, 139);
  doc.line(margin + 12, footY + 22, margin + 72, footY + 22);
  doc.line(pageW - margin - 78, footY + 22, pageW - margin - 12, footY + 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 23, 42);
  doc.text('Employee Signature', margin + 42, footY + 26.5, { align: 'center' });
  doc.text('SVR Engineering — Authorized Signatory', pageW - margin - 45, footY + 26.5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `This is a computer-generated payslip (${slipId}) issued by SVR Engineering Workforce Suite. For queries, raise a Salary Dispute in the app.`,
    pageW / 2,
    281,
    { align: 'center' }
  );

  return doc;
}

export async function downloadSalarySlipPdf(params: {
  profile: WorkerProfile;
  ext: ExtendedEmployeeProfile;
  cfg: WorkerPayrollConfig;
  slip: SalarySlip;
}): Promise<void> {
  const doc = buildSalarySlipPdf(params);
  const filename = `SVR_SalarySlip_${params.slip.monthKey}_${params.profile.employeeCode}.pdf`;

  try {
    const blob = doc.output('blob');
    const file = new File([blob], filename, { type: 'application/pdf' });
    // On Android WebView / mobile browsers, native share sheet lets user save/WhatsApp the PDF reliably!
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `SVR Salary Slip — ${params.slip.monthLabel}`,
        });
        return;
      } catch {
        // user cancelled or unsupported — fall through to save()
      }
    }
    doc.save(filename);
  } catch {
    doc.save(filename);
  }
}
