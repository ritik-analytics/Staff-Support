# SVR Engineering – Labour & Supervisor Apps: Security Specification

## 1. Data Invariants
1. **Strict Multi-Tier RBAC (Worker / Site Supervisor / Admin)**:
   - Workers (`isOwner(workerId)`) access only their own profile and records.
   - Supervisors (`isSupervisorForSite(siteId)`) are strictly verified via `/supervisors/{lowercaseVerifiedEmail}` with `status == 'active'` and `assignedSiteId == siteId`. They can NEVER view or mutate workers or subcollections belonging to any other site.
   - Admin (`isAdmin()`) manages supervisor assignments (`/supervisors/*`) and oversees confidential complaints.
2. **Supervisor-Only Attendance & Salary Generation**: Workers cannot modify attendance or salary slips. Only an assigned active Site Supervisor (for that worker's `siteId`) or Admin can punch daily attendance (`AttendanceRecord`) or publish monthly salary slips (`SalarySlip`).
3. **Confidential Complaint Firewall**: `/confidentialComplaints/{complaintId}` MUST NEVER be readable, listable, or writable by any supervisor—access is restricted exclusively to the submitting worker (`ownerId == request.auth.uid`) or verified Admin (`isAdmin()`).
4. **Immutable Ownership & Server Timestamps**: `ownerId` and `createdAt` remain immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
5. **Urgent Money Policy & 1-of-10 Leave Enforcement**: `urgent_money` requests enforce `1000 <= amount <= 2000` and `slaHours == 1`. `/teamLeaves/{slotId}` enforces `approvedCount <= maxAllowed` so normal leaves never exceed the 1-per-10 team cap.
6. **Supervisor Self-Promotion Lock**: Non-admins can NEVER create, update, or delete `/supervisors/*` records, blocking privilege escalation or site-reassignment attacks.
7. **Pre-Onboarded Site Roster Integrity**: `/siteRoster/{inviteEmail}` entries can only be created by Admin or an active Supervisor for their own `assignedSiteId`. Workers can only claim their own lowercase email entry (`claimedByUid == request.auth.uid`) once (`existing().claimedByUid == ''`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Site Worker Snooping**: Supervisor assigned to `site_a` attempts to `get` or `list` `/workers/workerB` where `siteId == 'site_b'`. -> **Expected: PERMISSION_DENIED**
2. **Supervisor Confidential Complaint Breach**: Active Supervisor attempts to `get` or `list` `/confidentialComplaints/{id}`. -> **Expected: PERMISSION_DENIED**
3. **Supervisor Self-Assignment Escalation**: Worker or Supervisor attempts to create/update `/supervisors/hacker@example.com` with `assignedSiteId: 'site_b'`. -> **Expected: PERMISSION_DENIED**
4. **Shadow Field Injection**: Supervisor or Worker sends extra field `isAdmin: true` in `WorkerRequest` or `SupervisorAssignment`. -> **Expected: PERMISSION_DENIED**
5. **Unverified Email Admin/Supervisor Spoofing**: Account with `email_verified: false` matching a supervisor/admin email attempts read/write. -> **Expected: PERMISSION_DENIED**
6. **Worker Attendance Punch Bypass**: Worker attempts to create/update `/workers/{uid}/attendance/att_2026_12_27`. -> **Expected: PERMISSION_DENIED**
7. **Worker Salary Slip Tampering**: Worker attempts to create/update `/workers/{uid}/salarySlips/2026-12`. -> **Expected: PERMISSION_DENIED**
8. **Cross-Site Attendance Write**: Supervisor of `site_a` attempts to punch attendance under `/workers/workerAtSiteB/attendance/att_2026_12_27`. -> **Expected: PERMISSION_DENIED**
9. **Team Leave Cap Overflow**: Supervisor attempts to write `/teamLeaves/{slotId}` with `approvedCount: 2` and `maxAllowed: 1`. -> **Expected: PERMISSION_DENIED**
10. **Roster Hijack**: Worker tries to claim someone else's `/siteRoster/other@example.com` entry or overwrite `dailyWage`. -> **Expected: PERMISSION_DENIED**
11. **Terminal State Reopening by Worker**: Worker attempts to revert `rejected` request back to `pending`. -> **Expected: PERMISSION_DENIED**
12. **Document ID Poisoning**: Caller attempts create with malformed 150-char document ID containing `$!`. -> **Expected: PERMISSION_DENIED**
