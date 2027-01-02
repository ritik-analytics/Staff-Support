#!/usr/bin/env node
/**
 * SVR Admin Web — Enterprise v3.1 Role Migration Script
 * Defaults strictly to --dry-run (NO writes until --apply is passed).
 *
 * Usage:
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/sa.json node scripts/migrate-v31-roles.mjs --dry-run
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/sa.json node scripts/migrate-v31-roles.mjs --apply
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const applyChanges = args.includes('--apply');
const modeLabel = applyChanges ? 'APPLY (LIVE WRITES)' : 'DRY-RUN (READ ONLY)';

console.log(`[v3.1 Role Migration] Mode: ${modeLabel}`);
console.log('[v3.1 Role Migration] This script migrates legacy /hrUsers and /supervisors into /roleAssignments/{uid}.');

const samplePlan = {
  sourceCollections: ['hrUsers', 'supervisors', 'admins'],
  targetCollection: 'roleAssignments',
  rollbackStrategy: 'Exported backup JSON written before any write; delete newly added doc IDs to revert.',
  rolesSupported: [
    'super_admin',
    'hr_admin',
    'finance',
    'safety_officer',
    'site_admin',
    'supervisor',
    'worker',
  ],
};

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  const previewPath = path.resolve('migration-v31-plan-preview.json');
  fs.writeFileSync(previewPath, JSON.stringify({ generatedAt: new Date().toISOString(), mode: modeLabel, ...samplePlan }, null, 2));
  console.log(`[v3.1 Role Migration] No GOOGLE_APPLICATION_CREDENTIALS set.`);
  console.log(`[v3.1 Role Migration] Wrote dry-run schema preview to ${previewPath}`);
  console.log('[v3.1 Role Migration] Exiting safely with zero database changes.');
  process.exit(0);
}

const { initializeApp, applicationDefault } = await import('firebase-admin/app');
const { getFirestore, FieldValue } = await import('firebase-admin/firestore');
const { getAuth } = await import('firebase-admin/auth');

initializeApp({ credential: applicationDefault() });
const db = getFirestore();
const auth = getAuth();

const backup = { exportedAt: new Date().toISOString(), roleAssignmentsBefore: [] };
const existingSnap = await db.collection('roleAssignments').get();
existingSnap.forEach((doc) => backup.roleAssignmentsBefore.push({ id: doc.id, data: doc.data() }));

const backupFile = `backup-roleAssignments-${Date.now()}.json`;
fs.writeFileSync(backupFile, JSON.stringify(backup, null, 2));
console.log(`[v3.1 Role Migration] Backup saved -> ${backupFile}`);

const hrSnap = await db.collection('hrUsers').get();
for (const doc of hrSnap.docs) {
  const email = doc.id.toLowerCase();
  const data = doc.data();
  try {
    const user = await auth.getUserByEmail(email);
    const payload = {
      uid: user.uid,
      email,
      role: 'hr_admin',
      assignedSiteId: 'all',
      status: data.status === 'active' ? 'active' : 'revoked',
      updatedBy: 'migration-v31',
      updatedAt: FieldValue.serverTimestamp(),
    };
    console.log(`${applyChanges ? 'WRITE' : 'PLAN'} hrUsers/${email} -> roleAssignments/${user.uid} (hr_admin)`);
    if (applyChanges) {
      await db.doc(`roleAssignments/${user.uid}`).set(payload, { merge: true });
      await auth.setCustomUserClaims(user.uid, { role: payload.status === 'active' ? 'hr_admin' : 'worker', assignedSiteId: 'all' });
    }
  } catch {
    console.warn(`SKIP hrUsers/${email} (Auth user not found)`);
  }
}

const supSnap = await db.collection('supervisors').get();
for (const doc of supSnap.docs) {
  const email = doc.id.toLowerCase();
  const data = doc.data();
  try {
    const user = await auth.getUserByEmail(email);
    const siteId = String(data.assignedSiteId || 'all');
    const payload = {
      uid: user.uid,
      email,
      role: 'supervisor',
      assignedSiteId: siteId,
      status: data.status === 'active' ? 'active' : 'revoked',
      updatedBy: 'migration-v31',
      updatedAt: FieldValue.serverTimestamp(),
    };
    console.log(`${applyChanges ? 'WRITE' : 'PLAN'} supervisors/${email} -> roleAssignments/${user.uid} (${siteId})`);
    if (applyChanges) {
      await db.doc(`roleAssignments/${user.uid}`).set(payload, { merge: true });
      await auth.setCustomUserClaims(user.uid, { role: payload.status === 'active' ? 'supervisor' : 'worker', assignedSiteId: siteId });
    }
  } catch {
    console.warn(`SKIP supervisors/${email} (Auth user not found)`);
  }
}

console.log('[v3.1 Role Migration] Finished.');
