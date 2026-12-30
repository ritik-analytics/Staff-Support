import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import { db, storage } from './firebase';
import type { ExtendedEmployeeProfile } from './employeeProfileStore';
import type { AuditLogEntry, SlaConfig } from './slaEngine';

/**
 * Safely uploads private evidence (selfie, bill, complaint media) to Firebase Storage.
 * Returns the private storage path (never a public URL). If Storage bucket/rules are
 * not yet deployed, returns null cleanly so local preview fallback still works.
 */
export async function tryUploadPrivateEvidence(
  ownerId: string,
  folder: 'selfies' | 'bills' | 'complaints',
  file: File
): Promise<string | null> {
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const storagePath = `evidence/${ownerId}/${folder}/${Date.now()}_${safeName}`;
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, file, {
      contentType: file.type || 'application/octet-stream',
      customMetadata: { ownerId, folder },
    });
    return storagePath;
  } catch (err) {
    console.warn('Private Storage upload skipped (bucket/rules pending deploy):', err);
    return null;
  }
}

/**
 * Syncs extended KYC / PF / UAN / ESIC / Family profile to Firestore when the
 * upgraded firestore.rules are deployed. Never throws so local save stays reliable.
 */
export async function trySyncExtendedProfileToCloud(
  workerUid: string,
  data: ExtendedEmployeeProfile
): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'workers', workerUid, 'privateProfile', 'kyc'),
      {
        ...data,
        ownerId: workerUid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Syncs global SLA configuration to systemConfig/sla (requires upgraded firestore.rules).
 */
export async function trySyncSlaConfigToCloud(config: SlaConfig, updatedBy: string): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'systemConfig', 'sla'),
      {
        ...config,
        updatedBy,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Writes an immutable audit log entry to /auditLogs/{id} when upgraded rules are deployed.
 */
export async function trySyncAuditLogToCloud(entry: AuditLogEntry): Promise<boolean> {
  try {
    await setDoc(doc(db, 'auditLogs', entry.id), {
      ...entry,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}
