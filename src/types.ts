export type Lang = 'hi' | 'en';

export type AppFlavor = 'labour' | 'supervisor' | 'admin';

export type PortalMode = 'labour' | 'supervisor' | 'admin';

export type ModuleId =
  | 'home'
  | 'profile'
  | 'attendance'
  | 'salary'
  | 'advance'
  | 'urgent_money'
  | 'leave'
  | 'safety'
  | 'complaints'
  | 'medical'
  | 'room'
  | 'site'
  | 'notifications'
  | 'site_chat'
  | 'documents'
  | 'help';

export type SupervisorModuleId =
  | 'sup_sites'
  | 'sup_attendance'
  | 'sup_cashbook'
  | 'sup_approvals'
  | 'sup_safety'
  | 'sup_crew'
  | 'sup_salary'
  | 'sup_chat'
  | 'sup_admin';

export type AdminModuleId =
  | 'admin_overview'
  | 'admin_crew'
  | 'admin_supervisors'
  | 'admin_hr'
  | 'admin_sites'
  | 'admin_attendance'
  | 'admin_attendance_matrix'
  | 'admin_salary'
  | 'admin_bulk_payroll'
  | 'admin_advance_money'
  | 'admin_leaves'
  | 'admin_safety'
  | 'admin_complaints'
  | 'admin_approvals'
  | 'admin_notifications'
  | 'admin_live_monitoring'
  | 'admin_reports'
  | 'admin_docs'
  | 'admin_chat'
  | 'admin_roles'
  | 'admin_confidential'
  | 'admin_sla_audit'
  | 'admin_settings';

export type RequestType =
  | 'advance'
  | 'urgent_money'
  | 'leave'
  | 'safety_ppe'
  | 'profile_edit'
  | 'attendance_correction'
  | 'salary_dispute'
  | 'room_facility'
  | 'medical_emergency'
  | 'site_transfer'
  | 'document_correction'
  | 'tech_support';

export type RequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'ready'
  | 'confirmed'
  | 'resolved'
  | 'escalated'
  | 'cancelled';

export interface SupervisorAssignment {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  assignedSiteId: string;
  assignedSiteName: string;
  status: 'active' | 'revoked';
  assignedBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SiteRosterEntry {
  id: string;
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
  claimedByUid: string;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface WorkerProfile {
  ownerId: string;
  employeeCode: string;
  fullName: string;
  fatherName: string;
  dob: string;
  mobile: string;
  address: string;
  designation: string;
  department: string;
  siteId: string;
  siteName: string;
  supervisorName: string;
  supervisorPhone: string;
  joiningDate: string;
  dailyWage: number;
  otRatePerHour: number;
  roomNumber: string;
  teamId: string;
  teamSize: number;
  leaveBalance: number;
  bankAccountMasked: string;
  bankName: string;
  bankStatus: 'verified' | 'pending' | 'update_requested';
  emergencyContactName: string;
  emergencyContactPhone: string;
  bloodGroup: string;
  photoUrl: string;
  preferredLang: Lang;
  sampleSeeded: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface AttendanceRecord {
  id: string;
  ownerId: string;
  siteId?: string;
  date: string;
  punchIn: string;
  punchOut: string;
  dutyHours: number;
  otHours: number;
  status: 'present' | 'half_day' | 'absent' | 'weekly_off';
  normalEarning: number;
  otEarning: number;
  grossEarning: number;
  punchedBy: string;
  siteName: string;
  createdAt: unknown;
}

export interface SalarySlip {
  id: string;
  ownerId: string;
  siteId?: string;
  monthKey: string;
  monthLabel: string;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  totalWorkingHours: number;
  totalOtHours: number;
  baseSalary: number;
  otAmount: number;
  grossSalary: number;
  advanceDeduction: number;
  otherDeductions: number;
  netPayable: number;
  paymentStatus: 'pending' | 'paid';
  paymentDate: string;
  paymentReference: string;
  createdAt: unknown;
}

export interface WorkerRequest {
  id: string;
  ownerId: string;
  siteId?: string;
  workerName?: string;
  teamId?: string;
  requestType: RequestType;
  title: string;
  category: string;
  reason: string;
  amount: number;
  quantity: number;
  targetDate: string;
  leaveDuration: 'none' | 'full_day' | 'half_day';
  isEmergency: boolean;
  slaHours: number;
  otpCode: string;
  otpConfirmed: boolean;
  attachmentName: string;
  status: RequestStatus;
  adminNote: string;
  expectedDate: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface WorkerComplaint {
  id: string;
  ownerId: string;
  siteId?: string;
  workerName?: string;
  trackingCode: string;
  category: string;
  description: string;
  evidenceType: 'none' | 'photo' | 'video' | 'audio';
  evidenceName: string;
  slaHours: number;
  status: 'open' | 'in_review' | 'resolved' | 'escalated';
  resolutionNote: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ConfidentialComplaint {
  id: string;
  ownerId: string;
  trackingCode: string;
  category:
    | 'supervisor_misbehaviour'
    | 'threatening'
    | 'harassment'
    | 'safety_retaliation'
    | 'other_confidential';
  description: string;
  evidenceType: 'none' | 'photo' | 'video' | 'audio';
  evidenceName: string;
  hideIdentityFromSupervisor: boolean;
  retaliationProtectionRequested: boolean;
  routedTo: string;
  status: 'submitted_to_officer' | 'under_independent_review' | 'resolved';
  officerNote: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface WorkerNotification {
  id: string;
  ownerId: string;
  category: string;
  titleEn: string;
  titleHi: string;
  messageEn: string;
  messageHi: string;
  isRead: boolean;
  dateLabel: string;
  createdAt: unknown;
}

export interface TeamLeaveSlot {
  id: string;
  siteId?: string;
  teamId: string;
  date: string;
  approvedCount: number;
  maxAllowed: number;
  teamSize: number;
}

export interface TimestampLike {
  toMillis?: () => number;
  seconds?: number;
}

export function getMillis(value: unknown): number {
  if (!value) return Date.now();
  if (typeof value === 'object' && value !== null) {
    const t = value as TimestampLike;
    if (typeof t.toMillis === 'function') return t.toMillis();
    if (typeof t.seconds === 'number') return t.seconds * 1000;
  }
  return Date.now();
}
