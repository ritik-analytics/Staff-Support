import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export type PayMode = 'daily_wage' | 'monthly_fixed';

export interface CustomPayComponent {
  id: string;
  label: string;
  type: 'earning' | 'deduction';
  monthlyRate: number;
  arrears: number;
}

export interface WorkerPayrollConfig {
  payMode: PayMode;
  fixedMonthlySalary: number;
  basicSalaryMonthly: number;
  hraMonthly: number;
  mobileAllowance: number;
  performancePay: number;
  monthlyIncentive: number;
  leavePay: number;
  conveyanceExemption: number;
  taxRegime: 'New Tax Regime' | 'Old Tax Regime';
  stateName: string;
  subDepartment: string;
  arrearsDays: number;
  customComponents: CustomPayComponent[];
  localPhotoDataUrl?: string;
  updatedAt: string;
}

const STORAGE_PREFIX = 'svr_payroll_cfg_v1_';

export function getDefaultPayrollConfig(): WorkerPayrollConfig {
  return {
    payMode: 'daily_wage',
    fixedMonthlySalary: 0,
    basicSalaryMonthly: 0,
    hraMonthly: 0,
    mobileAllowance: 0,
    performancePay: 0,
    monthlyIncentive: 0,
    leavePay: 0,
    conveyanceExemption: 0,
    taxRegime: 'New Tax Regime',
    stateName: 'HARYANA',
    subDepartment: 'OPERATIONS',
    arrearsDays: 0,
    customComponents: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadWorkerPayrollConfig(workerId: string): WorkerPayrollConfig {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${workerId}`);
    if (!raw) return getDefaultPayrollConfig();
    return {
      ...getDefaultPayrollConfig(),
      ...(JSON.parse(raw) as Partial<WorkerPayrollConfig>),
    };
  } catch {
    return getDefaultPayrollConfig();
  }
}

export function saveWorkerPayrollConfig(
  workerId: string,
  config: WorkerPayrollConfig
): void {
  const next: WorkerPayrollConfig = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${workerId}`, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  // Best-effort live Firestore sync (works once updated firestore.rules are deployed)
  void setDoc(
    doc(db, 'workers', workerId, 'privateProfile', 'payroll'),
    {
      ...next,
      ownerId: workerId,
      cloudUpdatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => {
    // Graceful local-only fallback while rules await deploy
  });
}

export async function syncWorkerPayrollConfigFromCloud(
  workerId: string
): Promise<WorkerPayrollConfig> {
  try {
    const snap = await getDoc(doc(db, 'workers', workerId, 'privateProfile', 'payroll'));
    if (snap.exists()) {
      const merged: WorkerPayrollConfig = {
        ...getDefaultPayrollConfig(),
        ...(snap.data() as Partial<WorkerPayrollConfig>),
      };
      window.localStorage.setItem(`${STORAGE_PREFIX}${workerId}`, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // Fallback to local
  }
  return loadWorkerPayrollConfig(workerId);
}

const PHOTO_PREFIX = 'svr_worker_photo_v1_';

export function loadLocalWorkerPhoto(workerId: string): string {
  try {
    return window.localStorage.getItem(`${PHOTO_PREFIX}${workerId}`) || '';
  } catch {
    return '';
  }
}

export function saveLocalWorkerPhoto(workerId: string, dataUrl: string): void {
  try {
    if (dataUrl) {
      window.localStorage.setItem(`${PHOTO_PREFIX}${workerId}`, dataUrl);
    } else {
      window.localStorage.removeItem(`${PHOTO_PREFIX}${workerId}`);
    }
  } catch {
    // ignore storage quota errors
  }
  void setDoc(
    doc(db, 'workers', workerId, 'privateProfile', 'photo'),
    {
      ownerId: workerId,
      photoDataUrl: dataUrl,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => {
    // Graceful local-only fallback
  });
}
