import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { AdminModuleId } from '../types';
import { db } from './firebase';

/**
 * Exact 7 Roles defined in SVR Engineering Enterprise v3.0 Roadmap (§16).
 */
export type SubAdminRole =
  | 'super_admin'
  | 'hr_admin'
  | 'finance'
  | 'safety_officer'
  | 'site_admin'
  | 'supervisor'
  | 'worker';

export interface SubAdminMember {
  email: string;
  fullName: string;
  role: SubAdminRole;
  assignedSiteId: string; // 'all' or siteId
  status: 'active' | 'revoked';
  updatedAt: string;
}

export const ROLE_META: Record<
  SubAdminRole,
  { labelEn: string; labelHi: string; descEn: string; modules: AdminModuleId[] }
> = {
  super_admin: {
    labelEn: 'Super Admin',
    labelHi: 'सुपर एडमिन',
    descEn: 'Full system configuration, oversight, confidential vault & RBAC.',
    modules: [
      'admin_overview',
      'admin_crew',
      'admin_supervisors',
      'admin_hr',
      'admin_sites',
      'admin_attendance',
      'admin_attendance_matrix',
      'admin_salary',
      'admin_bulk_payroll',
      'admin_advance_money',
      'admin_leaves',
      'admin_safety',
      'admin_complaints',
      'admin_approvals',
      'admin_notifications',
      'admin_live_monitoring',
      'admin_reports',
      'admin_docs',
      'admin_chat',
      'admin_roles',
      'admin_confidential',
      'admin_sla_audit',
      'admin_settings',
    ],
  },
  hr_admin: {
    labelEn: 'HR Admin',
    labelHi: 'एचआर एडमिन',
    descEn: 'Worker records, joining/exit/rejoin, documents, leave & complaint workflow.',
    modules: [
      'admin_overview',
      'admin_crew',
      'admin_hr',
      'admin_sites',
      'admin_attendance',
      'admin_attendance_matrix',
      'admin_leaves',
      'admin_complaints',
      'admin_approvals',
      'admin_notifications',
      'admin_reports',
      'admin_docs',
      'admin_chat',
    ],
  },
  finance: {
    labelEn: 'Finance',
    labelHi: 'फाइनेंस / अकाउंट्स',
    descEn: 'Payroll, bonus, lock/reopen, advances, emergency money & payment records.',
    modules: [
      'admin_overview',
      'admin_salary',
      'admin_bulk_payroll',
      'admin_advance_money',
      'admin_attendance_matrix',
      'admin_reports',
    ],
  },
  safety_officer: {
    labelEn: 'Safety Officer',
    labelHi: 'सेफ्टी ऑफिसर',
    descEn: 'PPE stock, OTP handover, safety inspections, incidents & safety complaints.',
    modules: [
      'admin_overview',
      'admin_safety',
      'admin_complaints',
      'admin_live_monitoring',
      'admin_reports',
      'admin_notifications',
    ],
  },
  site_admin: {
    labelEn: 'Site Admin',
    labelHi: 'साइट एडमिन',
    descEn: 'Assigned site operations, workers, attendance, leaves, PPE & monitoring.',
    modules: [
      'admin_overview',
      'admin_crew',
      'admin_sites',
      'admin_attendance',
      'admin_attendance_matrix',
      'admin_leaves',
      'admin_safety',
      'admin_approvals',
      'admin_live_monitoring',
      'admin_chat',
    ],
  },
  supervisor: {
    labelEn: 'Supervisor',
    labelHi: 'सुपरवाइजर',
    descEn: 'Assigned workers and permitted site requests (uses SVR Supervisor app).',
    modules: ['admin_overview', 'admin_attendance', 'admin_safety', 'admin_approvals'],
  },
  worker: {
    labelEn: 'Worker',
    labelHi: 'वर्कर / लेबर',
    descEn: 'Own profile, attendance and requests (uses SVR Labour app).',
    modules: [],
  },
};

const STORAGE_KEY = 'svr_rbac_subadmins_v1';

export function loadSubAdmins(): SubAdminMember[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SubAdminMember[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveSubAdmins(members: SubAdminMember[]): Promise<boolean> {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(members));
  } catch {
    // ignore storage errors
  }
  try {
    await setDoc(doc(db, 'systemConfig', 'rbac'), {
      items: members,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncSubAdminsFromCloud(): Promise<SubAdminMember[]> {
  try {
    const snap = await getDoc(doc(db, 'systemConfig', 'rbac'));
    if (snap.exists()) {
      const data = snap.data() as { items?: SubAdminMember[] };
      if (Array.isArray(data.items)) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data.items));
        return data.items;
      }
    }
  } catch {
    // fallback local
  }
  return loadSubAdmins();
}

export function canRoleAccessModule(role: SubAdminRole, moduleId: AdminModuleId): boolean {
  return ROLE_META[role]?.modules.includes(moduleId) ?? false;
}
