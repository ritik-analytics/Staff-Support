import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

/* =====================================================================
 * SVR Engineering Admin Web – Enterprise v3.0 Centralized Config & Logs
 * Syncs with Firestore `systemConfig/*` with graceful localStorage fallback.
 * ===================================================================== */

export type ShiftType = 'General (08:00-17:00)' | 'Day (06:00-14:00)' | 'Evening (14:00-22:00)' | 'Night (22:00-06:00)';

export interface EnterpriseSettings {
  companyName: string;
  companyTagline: string;
  companyAddress: string;
  companyLogoUrl?: string;
  timezone: string;
  workingHoursPerDay: number;
  halfDayThresholdHours: number;
  graceMinutes: number;
  weeklyOffDay: 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  otEligibleAfterHours: number;
  defaultGeofenceRadius: number;
  leaveMaxPerTenWorkers: number; // Default 1 per 10 workers (configurable per company)
  normalAdvanceMax?: number;
  emergencyMoneyMin: number;
  emergencyMoneyMax: number;
  twoHourForwardingEnabled: boolean;
  approvalChainMode?: 'worker_sup_hr_admin' | 'worker_sup_admin' | 'worker_admin';
  shiftGeneralTiming?: string;
  shiftDayTiming?: string;
  shiftEveningTiming?: string;
  shiftNightTiming?: string;
  sessionExpiryMinutes?: number;
  accountLockoutAttempts?: number;
  requireTwoFactorForAdmins?: boolean;
  maskSensitiveData?: boolean;
  retentionDays: number;
  autoBackupEnabled: boolean;
  updatedAt: string;
}

export const DEFAULT_ENTERPRISE_SETTINGS: EnterpriseSettings = {
  companyName: 'SVR Engineering',
  companyTagline: 'Industrial Workforce & Site Operations',
  companyAddress: 'Plot 42, Sector 18 Industrial Area, Gurugram, Haryana',
  companyLogoUrl: '',
  timezone: 'Asia/Kolkata',
  workingHoursPerDay: 8,
  halfDayThresholdHours: 4,
  graceMinutes: 15,
  weeklyOffDay: 'Sunday',
  otEligibleAfterHours: 8,
  defaultGeofenceRadius: 250,
  leaveMaxPerTenWorkers: 1,
  normalAdvanceMax: 10000,
  emergencyMoneyMin: 1000,
  emergencyMoneyMax: 2000,
  twoHourForwardingEnabled: true,
  approvalChainMode: 'worker_sup_hr_admin',
  shiftGeneralTiming: '08:00-17:00',
  shiftDayTiming: '06:00-14:00',
  shiftEveningTiming: '14:00-22:00',
  shiftNightTiming: '22:00-06:00',
  sessionExpiryMinutes: 480,
  accountLockoutAttempts: 5,
  requireTwoFactorForAdmins: true,
  maskSensitiveData: true,
  retentionDays: 365,
  autoBackupEnabled: true,
  updatedAt: new Date().toISOString(),
};

export interface WorkerTransferRecord {
  id: string;
  workerId: string;
  workerName: string;
  employeeCode: string;
  fromSite: string;
  toSite: string;
  fromSupervisor: string;
  toSupervisor: string;
  reason: string;
  actor: string;
  timestamp: string;
}

export interface WorkerLifecycleRecord {
  workerId: string;
  shift: ShiftType;
  employmentStatus: 'active' | 'resigned' | 'exited' | 'rejoined' | 'inactive';
  exitDate?: string;
  exitReason?: string;
  rejoinDate?: string;
  updatedAt: string;
}

export interface AttendanceCorrectionLog {
  id: string;
  workerId: string;
  workerName: string;
  date: string;
  oldStatus: string;
  newStatus: string;
  oldOtHours: number;
  newOtHours: number;
  editor: string;
  reason: string;
  timestamp: string;
}

export interface PayrollMonthLock {
  monthKey: string;
  status: 'draft' | 'approved' | 'locked';
  bonusByWorker: Record<string, number>;
  lockedBy?: string;
  lockedAt?: string;
  reopenHistory: Array<{ actor: string; reason: string; timestamp: string }>;
}

export type PpeItemKey =
  | 'helmet'
  | 'safety_shoes'
  | 'safety_jacket'
  | 'glasses'
  | 'gloves'
  | 'ear_protection'
  | 'safety_belt';

export interface PpeStockItem {
  key: PpeItemKey;
  labelEn: string;
  labelHi: string;
  stockQty: number;
  minAlertQty: number;
  issuedCount: number;
  damagedCount: number;
  expiryDate?: string;
  lastUpdated: string;
}

export interface SafetyInspectionRecord {
  id: string;
  siteId: string;
  siteName: string;
  date: string;
  inspector: string;
  checks: {
    helmetCompliance: boolean;
    shoesCompliance: boolean;
    harnessCheck: boolean;
    firstAidStocked: boolean;
    fireExtinguisherValid: boolean;
    drinkingWaterClean: boolean;
  };
  notes: string;
}

export interface LoginHistoryRecord {
  id: string;
  email: string;
  role: string;
  device: string;
  status: 'success' | 'failed';
  timestamp: string;
}

export interface SafetyIncidentRecord {
  id: string;
  siteId: string;
  siteName: string;
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  reportedBy: string;
  date: string;
  status: 'open' | 'investigating' | 'closed';
}

export interface SupervisorHistoryRecord {
  id: string;
  supervisorEmail: string;
  supervisorName: string;
  action: 'assigned' | 'reassigned' | 'activated' | 'deactivated';
  fromSite?: string;
  toSite?: string;
  note: string;
  actor: string;
  timestamp: string;
}

export interface EnterpriseV3State {
  settings: EnterpriseSettings;
  transfers: WorkerTransferRecord[];
  lifecycle: Record<string, WorkerLifecycleRecord>;
  attendanceCorrections: AttendanceCorrectionLog[];
  payrollLocks: Record<string, PayrollMonthLock>;
  ppeStock: PpeStockItem[];
  incidents: SafetyIncidentRecord[];
  safetyInspections?: SafetyInspectionRecord[];
  loginHistory?: LoginHistoryRecord[];
  supervisorHistory: SupervisorHistoryRecord[];
  exportLogs: Array<{ id: string; report: string; actor: string; filterSummary: string; timestamp: string }>;
}

export const DEFAULT_PPE_STOCK: PpeStockItem[] = [
  { key: 'helmet', labelEn: 'Safety Helmet', labelHi: 'सेफ्टी हेलमेट', stockQty: 45, minAlertQty: 10, issuedCount: 18, damagedCount: 2, expiryDate: '2027-12-31', lastUpdated: new Date().toISOString() },
  { key: 'safety_shoes', labelEn: 'Safety Shoes', labelHi: 'सेफ्टी शूज़', stockQty: 32, minAlertQty: 8, issuedCount: 20, damagedCount: 1, expiryDate: '2027-06-30', lastUpdated: new Date().toISOString() },
  { key: 'safety_jacket', labelEn: 'High-Vis Jacket', labelHi: 'सेफ्टी जैकेट', stockQty: 50, minAlertQty: 12, issuedCount: 22, damagedCount: 0, expiryDate: '2028-01-15', lastUpdated: new Date().toISOString() },
  { key: 'glasses', labelEn: 'Safety Glasses', labelHi: 'सेफ्टी चश्मा', stockQty: 60, minAlertQty: 15, issuedCount: 25, damagedCount: 3, expiryDate: '2027-09-30', lastUpdated: new Date().toISOString() },
  { key: 'gloves', labelEn: 'Industrial Gloves', labelHi: 'सेफ्टी दस्ताने', stockQty: 80, minAlertQty: 20, issuedCount: 40, damagedCount: 6, expiryDate: '2027-03-31', lastUpdated: new Date().toISOString() },
  { key: 'ear_protection', labelEn: 'Ear Protection', labelHi: 'ईयर प्रोटेक्शन', stockQty: 28, minAlertQty: 8, issuedCount: 10, damagedCount: 0, expiryDate: '2027-11-30', lastUpdated: new Date().toISOString() },
  { key: 'safety_belt', labelEn: 'Full Body Safety Belt', labelHi: 'सेफ्टी बेल्ट', stockQty: 14, minAlertQty: 5, issuedCount: 9, damagedCount: 1, expiryDate: '2027-02-28', lastUpdated: new Date().toISOString() },
];

const STORAGE_KEY = 'svr_enterprise_v3_state';

export function getDefaultEnterpriseV3State(): EnterpriseV3State {
  return {
    settings: { ...DEFAULT_ENTERPRISE_SETTINGS },
    transfers: [],
    lifecycle: {},
    attendanceCorrections: [],
    payrollLocks: {},
    ppeStock: DEFAULT_PPE_STOCK.map((item) => ({ ...item })),
    incidents: [],
    safetyInspections: [],
    loginHistory: [],
    supervisorHistory: [],
    exportLogs: [],
  };
}

export function loadEnterpriseV3State(): EnterpriseV3State {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultEnterpriseV3State();
    const parsed = JSON.parse(raw) as Partial<EnterpriseV3State>;
    const defaults = getDefaultEnterpriseV3State();
    return {
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
      transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
      lifecycle: parsed.lifecycle && typeof parsed.lifecycle === 'object' ? parsed.lifecycle : {},
      attendanceCorrections: Array.isArray(parsed.attendanceCorrections) ? parsed.attendanceCorrections : [],
      payrollLocks: parsed.payrollLocks && typeof parsed.payrollLocks === 'object' ? parsed.payrollLocks : {},
      ppeStock: Array.isArray(parsed.ppeStock) && parsed.ppeStock.length > 0 ? parsed.ppeStock : defaults.ppeStock,
      incidents: Array.isArray(parsed.incidents) ? parsed.incidents : [],
      safetyInspections: Array.isArray(parsed.safetyInspections) ? parsed.safetyInspections : [],
      loginHistory: Array.isArray(parsed.loginHistory) ? parsed.loginHistory : [],
      supervisorHistory: Array.isArray(parsed.supervisorHistory) ? parsed.supervisorHistory : [],
      exportLogs: Array.isArray(parsed.exportLogs) ? parsed.exportLogs : [],
    };
  } catch {
    return getDefaultEnterpriseV3State();
  }
}

export async function saveEnterpriseV3State(next: EnterpriseV3State): Promise<boolean> {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  try {
    await setDoc(doc(db, 'systemConfig', 'enterpriseV3'), {
      ...next,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncEnterpriseV3FromCloud(): Promise<EnterpriseV3State> {
  try {
    const snap = await getDoc(doc(db, 'systemConfig', 'enterpriseV3'));
    if (snap.exists()) {
      const data = snap.data() as Partial<EnterpriseV3State>;
      const defaults = getDefaultEnterpriseV3State();
      const merged: EnterpriseV3State = {
        settings: { ...defaults.settings, ...(data.settings || {}) },
        transfers: Array.isArray(data.transfers) ? data.transfers : defaults.transfers,
        lifecycle: data.lifecycle && typeof data.lifecycle === 'object' ? data.lifecycle : {},
        attendanceCorrections: Array.isArray(data.attendanceCorrections) ? data.attendanceCorrections : [],
        payrollLocks: data.payrollLocks && typeof data.payrollLocks === 'object' ? data.payrollLocks : {},
        ppeStock: Array.isArray(data.ppeStock) && data.ppeStock.length > 0 ? data.ppeStock : defaults.ppeStock,
        incidents: Array.isArray(data.incidents) ? data.incidents : [],
        safetyInspections: Array.isArray(data.safetyInspections) ? data.safetyInspections : [],
        loginHistory: Array.isArray(data.loginHistory) ? data.loginHistory : [],
        supervisorHistory: Array.isArray(data.supervisorHistory) ? data.supervisorHistory : [],
        exportLogs: Array.isArray(data.exportLogs) ? data.exportLogs : [],
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // fallback local
  }
  return loadEnterpriseV3State();
}

export function getPayrollLock(monthKey: string): PayrollMonthLock {
  const state = loadEnterpriseV3State();
  return (
    state.payrollLocks[monthKey] || {
      monthKey,
      status: 'draft',
      bonusByWorker: {},
      reopenHistory: [],
    }
  );
}

export function getWorkerShift(workerId: string): ShiftType {
  const state = loadEnterpriseV3State();
  return state.lifecycle[workerId]?.shift || 'General (08:00-17:00)';
}

export function logReportExport(report: string, actor: string, filterSummary = 'All'): void {
  const state = loadEnterpriseV3State();
  const next: EnterpriseV3State = {
    ...state,
    exportLogs: [
      {
        id: `exp_${Date.now().toString(36)}`,
        report,
        actor,
        filterSummary,
        timestamp: new Date().toISOString(),
      },
      ...state.exportLogs.slice(0, 99),
    ],
  };
  void saveEnterpriseV3State(next);
}

export function logWorkerTransfer(entry: Omit<WorkerTransferRecord, 'id' | 'timestamp'>): void {
  const state = loadEnterpriseV3State();
  const next: EnterpriseV3State = {
    ...state,
    transfers: [
      {
        ...entry,
        id: `tr_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
      },
      ...state.transfers.slice(0, 199),
    ],
  };
  void saveEnterpriseV3State(next);
}

export function logAttendanceCorrection(entry: Omit<AttendanceCorrectionLog, 'id' | 'timestamp'>): void {
  const state = loadEnterpriseV3State();
  const next: EnterpriseV3State = {
    ...state,
    attendanceCorrections: [
      {
        ...entry,
        id: `ac_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
      },
      ...state.attendanceCorrections.slice(0, 299),
    ],
  };
  void saveEnterpriseV3State(next);
}

export function logSupervisorHistory(entry: Omit<SupervisorHistoryRecord, 'id' | 'timestamp'>): void {
  const state = loadEnterpriseV3State();
  const next: EnterpriseV3State = {
    ...state,
    supervisorHistory: [
      {
        ...entry,
        id: `sh_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
      },
      ...state.supervisorHistory.slice(0, 199),
    ],
  };
  void saveEnterpriseV3State(next);
}

export function logSecurityLogin(entry: Omit<LoginHistoryRecord, 'id' | 'timestamp'>): void {
  const state = loadEnterpriseV3State();
  const prev = Array.isArray(state.loginHistory) ? state.loginHistory : [];
  const next: EnterpriseV3State = {
    ...state,
    loginHistory: [
      {
        ...entry,
        id: `lg_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
      },
      ...prev.slice(0, 99),
    ],
  };
  void saveEnterpriseV3State(next);
}

export function updateWorkerLifecycle(
  workerId: string,
  patch: Partial<Omit<WorkerLifecycleRecord, 'workerId' | 'updatedAt'>>
): EnterpriseV3State {
  const state = loadEnterpriseV3State();
  const curr = state.lifecycle[workerId] || {
    workerId,
    shift: 'General (08:00-17:00)' as ShiftType,
    employmentStatus: 'active' as const,
    updatedAt: new Date().toISOString(),
  };
  const next: EnterpriseV3State = {
    ...state,
    lifecycle: {
      ...state.lifecycle,
      [workerId]: {
        ...curr,
        ...patch,
        workerId,
        updatedAt: new Date().toISOString(),
      },
    },
  };
  void saveEnterpriseV3State(next);
  return next;
}

export function maskSensitiveValue(value: string | undefined | null, visibleTail = 4): string {
  const clean = (value || '').trim();
  if (!clean) return '—';
  if (clean.length <= visibleTail) return clean;
  return `${'•'.repeat(Math.min(8, clean.length - visibleTail))}${clean.slice(-visibleTail)}`;
}
