# SVR Admin Web – Enterprise v3.1 Security, Deployment & Rollback Guide

This guide covers the **P0 & P1 security hardening** implemented in Enterprise v3.1 without removing or changing any existing working features.

## 1. What Was Hardened in v3.1
- **Server-Enforced 7-Role RBAC (`firestore.rules`):** Added protected `/roleAssignments/{uid}` + Auth custom-claims checks (`super_admin`, `hr_admin`, `finance`, `safety_officer`, `site_admin`, `supervisor`, `worker`). Users cannot self-promote or modify their own `assignedSiteId`.
- **Field-Group Separation (`privateProfile/{docId}`):**
  - `kyc`: Owner, `hr_admin`, `super_admin` only (Finance & Supervisors denied).
  - `payroll`: Owner, `finance`, `hr_admin`, `super_admin` (writes strictly `finance`/`super_admin`).
  - `photo`: Owner, `hr_admin`, `super_admin`, assigned `site_admin`.
- **Trusted Immutable Audit Logs (`auditLogs` + `functions/src/index.ts`):** Clients can no longer create/update/delete `auditLogs` (`allow create, update, delete: if false`). All authoritative entries are written by Cloud Functions (`writeTrustedAuditLog`, `assignUserRole`, `autoEscalateOverdueRequests`) with automatic secret/OTP/Aadhaar/account redaction.
- **Transactional, Idempotent Auto-Escalation (`autoEscalateOverdueRequests`):** Uses Firestore transactions (`db.runTransaction`) and deterministic event IDs (`esc_req_<id>`) in `/escalationEvents`, eliminating race conditions and duplicate alerts even when all browsers & apps are closed.
- **Lock-Screen Notification Redaction (`onRequestStatusChanged`, `onConfidentialComplaintCreated`):** Push alerts never expose OTP plaintext or confidential complaint details on locked screens.
- **Hardened Storage Rules (`storage.rules`):** Separate private paths (`/workerDocs`, `/payrollDocs`, `/ppeEvidence`, `/confidentialEvidence`) with strict role checks, MIME validation, filename sanitization, and size limits (10 MB docs / 15 MB media).
- **Automated Test Gate (`tests/v31-security.test.mjs` + `.github/workflows/deploy-pages.yml`):** CI runs `npm test` + `npm run lint` + `npm run build` before every GitHub Pages deployment.

## 2. Backup & Staged Production Deploy Sequence
1. **Tag a known-good backup:**
   ```bash
   git tag -a v3.0-backup -m "Pre-v3.1 rollback point"
   git push origin v3.0-backup
   ```
2. **Dry-run role migration (creates backup JSON, zero DB writes):**
   ```bash
   GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json node scripts/migrate-v31-roles.mjs --dry-run
   ```
3. **Deploy backend functions & rules in sequence (requires Firebase Blaze plan for scheduled Cloud Functions):**
   ```bash
   cd functions && npm install && npm run build && cd ..
   firebase deploy --only firestore:rules,storage:rules
   firebase deploy --only functions
   ```
4. **Apply role migration after verifying dry-run output:**
   ```bash
   GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json node scripts/migrate-v31-roles.mjs --apply
   ```

## 3. Rollback Checklist
- **Frontend rollback:** Revert commit on `main` or redeploy tag `v3.0-backup` via GitHub Actions `workflow_dispatch`.
- **Rules rollback:** Restore previous `firestore.rules` / `storage.rules` from `v3.0-backup` and run `firebase deploy --only firestore:rules,storage:rules`.
- **Functions rollback:** Redeploy previous function version from `v3.0-backup`.
- **Role assignments rollback:** Restore from the generated `backup-roleAssignments-<timestamp>.json` file.

## 4. Incident Response Checklist
1. Revoke compromised accounts immediately via Firebase Auth Console or `assignUserRole` (`status: 'revoked'`).
2. Inspect `auditLogs` for `outcome == 'denied'` spikes and export events (`exportLogs`).
3. Inspect `systemConfig/health` for `schedulerLastRunAt`, `lastErrorCount`, and escalation delays.
4. Rotate any affected credentials/API keys if exposure is suspected.
