export function normalizeIndianPhone(phone: string | undefined | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function openWhatsAppMessage(phone: string | undefined | null, message: string): boolean {
  const cleaned = normalizeIndianPhone(phone);
  const encoded = encodeURIComponent(message);
  const url = cleaned ? `https://wa.me/${cleaned}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  return Boolean(cleaned);
}

export function buildWorkerInviteMessage(input: {
  fullName: string;
  employeeCode: string;
  email: string;
  siteName: string;
  dailyWage: number;
}): string {
  return [
    `Namaste ${input.fullName},`,
    `Welcome to SVR Engineering! Your worker profile is ready.`,
    `• Employee Code: ${input.employeeCode}`,
    `• Site: ${input.siteName}`,
    `• Daily Wage: Rs. ${input.dailyWage}`,
    `• Login Email: ${input.email}`,
    ``,
    `Please download the SVR Labour app and sign in with your email to view attendance, salary slips, and requests.`,
  ].join('\n');
}

export function buildSalaryCreditWhatsAppMessage(input: {
  fullName: string;
  monthLabel: string;
  netPayable: number;
  status: 'paid' | 'pending';
  utr?: string;
  bankMasked?: string;
}): string {
  if (input.status === 'paid' && input.utr && input.utr !== 'PENDING-CYCLE') {
    return [
      `Namaste ${input.fullName},`,
      `Your SVR Engineering salary for *${input.monthLabel}* has been CREDITED.`,
      `• Net Payable: *Rs. ${input.netPayable.toLocaleString('en-IN')}*`,
      input.bankMasked ? `• Account: ${input.bankMasked}` : '',
      `• UTR Ref: ${input.utr}`,
      ``,
      `Download your PDF payslip anytime from the SVR Labour app.`,
    ]
      .filter(Boolean)
      .join('\n');
  }
  return [
    `Namaste ${input.fullName},`,
    `Your SVR Engineering salary slip for *${input.monthLabel}* is generated.`,
    `• Net Payable: *Rs. ${input.netPayable.toLocaleString('en-IN')}*`,
    `• Status: Payment Pending (UTR update soon).`,
  ].join('\n');
}

export function buildAttendanceAlertWhatsAppMessage(input: {
  fullName: string;
  monthLabel: string;
  presentDays: number;
  absentDays: number;
  siteName: string;
}): string {
  return [
    `Namaste ${input.fullName},`,
    `SVR Engineering Attendance Update (${input.monthLabel} - ${input.siteName}):`,
    `• Present: ${input.presentDays} day(s)`,
    `• Absent: ${input.absentDays} day(s)`,
    ``,
    `Please contact your site supervisor if you have any attendance correction request.`,
  ].join('\n');
}
