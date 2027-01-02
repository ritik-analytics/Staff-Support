import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export type WorkerDocType =
  | 'aadhaar'
  | 'pan'
  | 'safety_induction'
  | 'medical_fitness'
  | 'gate_pass'
  | 'bank_passbook';

export interface WorkerDocumentRecord {
  id: string;
  workerId: string;
  docType: WorkerDocType;
  docNumber: string;
  issuedDate: string;
  expiryDate: string; // YYYY-MM-DD or '' if no expiry
  status: 'verified' | 'pending' | 'rejected';
  note: string;
  updatedAt: string;
}

export const DOC_TYPE_LABELS: Record<WorkerDocType, { en: string; hi: string; hasExpiry: boolean }> = {
  aadhaar: { en: 'Aadhaar Card', hi: 'आधार कार्ड', hasExpiry: false },
  pan: { en: 'PAN Card', hi: 'पैन कार्ड', hasExpiry: false },
  bank_passbook: { en: 'Bank Passbook / Cheque', hi: 'बैंक पासबुक / चेक', hasExpiry: false },
  safety_induction: { en: 'Safety Induction Cert.', hi: 'सेफ्टी इंडक्शन प्रमाणपत्र', hasExpiry: true },
  medical_fitness: { en: 'Medical Fitness Cert.', hi: 'मेडिकल फिटनेस प्रमाणपत्र', hasExpiry: true },
  gate_pass: { en: 'Site Gate Pass', hi: 'साइट गेट पास', hasExpiry: true },
};

const STORAGE_KEY = 'svr_worker_docs_vault_v1';

export function getDocExpiryState(expiryDate: string): {
  state: 'none' | 'valid' | 'expiring' | 'expired';
  daysLeft: number | null;
} {
  if (!expiryDate) return { state: 'none', daysLeft: null };
  const target = new Date(`${expiryDate}T00:00:00`).getTime();
  if (Number.isNaN(target)) return { state: 'none', daysLeft: null };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((target - today.getTime()) / 86400000);
  if (diffDays < 0) return { state: 'expired', daysLeft: diffDays };
  if (diffDays <= 15) return { state: 'expiring', daysLeft: diffDays };
  return { state: 'valid', daysLeft: diffDays };
}

export function loadWorkerDocs(): WorkerDocumentRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WorkerDocumentRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveWorkerDocs(items: WorkerDocumentRecord[]): Promise<boolean> {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
  try {
    await setDoc(doc(db, 'systemConfig', 'workerDocs'), {
      items,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncWorkerDocsFromCloud(): Promise<WorkerDocumentRecord[]> {
  try {
    const snap = await getDoc(doc(db, 'systemConfig', 'workerDocs'));
    if (snap.exists()) {
      const data = snap.data() as { items?: WorkerDocumentRecord[] };
      if (Array.isArray(data.items)) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data.items));
        return data.items;
      }
    }
  } catch {
    // fallback local
  }
  return loadWorkerDocs();
}
