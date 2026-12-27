# SVR Engineering – Labour Support App: Security Specification

## 1. Data Invariants
1. **Strict Worker PII Isolation**: Each worker document at `/workers/{workerId}` (containing mobile, address, bank details, DOB, father's name, emergency contact) is readable only by the owning authenticated verified user (`request.auth.uid == workerId && request.auth.token.email_verified == true`) or a verified admin.
2. **Supervisor-Only Attendance & Read-Only Salary**: Workers cannot update or delete records in `/workers/{workerId}/attendance/{recordId}` or `/workers/{workerId}/salarySlips/{slipId}`. Only admins (or one-time starter `seed_*` creation while `sampleSeeded == false`) can create initial records.
3. **Immutable Ownership & Server Timestamps**: `ownerId` and `createdAt` are immutable across updates. All `createdAt` on create and `updatedAt` on update must strictly equal `request.time`.
4. **Urgent Money Policy Enforcement**: Any `WorkerRequest` with `requestType == 'urgent_money'` must have `1000 <= amount <= 2000` and `slaHours == 1`.
5. **Confidential Complaint Isolation**: Complaints in `/confidentialComplaints/{complaintId}` always enforce `hideIdentityFromSupervisor == true`, `routedTo == 'authorized_company_officer'`, `trackingCode` prefixed `CONF-`, and are readable exclusively by the submitting worker (`resource.data.ownerId == request.auth.uid`) or a verified admin.
6. **Terminal State Locking**: Requests in terminal statuses (`approved`, `rejected`, `confirmed`, `resolved`, `cancelled`) cannot be updated by non-admin users.
7. **Strict Key Allowlists & Size Bounds**: Every `create` uses `hasAll` + `hasOnly`, every `update` action branch uses `affectedKeys().hasOnly(...)`, every string checks `.size() <= MAX`, and every single-document operation validates `isValidId()`.
8. **No Blanket List Reads**: Every `allow list` verifies ownership via `resource.data.ownerId == request.auth.uid` or bound parent `{workerId}`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Profile Create**: Worker A attempts to create `/workers/workerB` with `ownerId: "workerB"`. -> **Expected: PERMISSION_DENIED**
2. **Shadow Field Injection (Privilege Escalation)**: Worker creates a request with extra field `isAdmin: true` or `autoApproved: true`. -> **Expected: PERMISSION_DENIED**
3. **Email Spoofing**: Caller presents `email: "rk9407910@gmail.com"` with `email_verified: false`. -> **Expected: PERMISSION_DENIED**
4. **Attendance Punch Bypass**: Worker attempts to `create` `/workers/{uid}/attendance/2026-12-26` (non-seed ID) or `update` existing attendance record to change `otHours` from `2` to `10`. -> **Expected: PERMISSION_DENIED**
5. **Salary Tampering**: Worker attempts to `update` `/workers/{uid}/salarySlips/2026-11` to set `netPayable: 99999`. -> **Expected: PERMISSION_DENIED**
6. **Urgent Money Limit Breach**: Worker creates `urgent_money` request with `amount: 5000` (above ₹2,000 cap) or `amount: 500` (below ₹1,000 min). -> **Expected: PERMISSION_DENIED**
7. **Confidential Identity Exposure Attempt**: Worker creates `confidentialComplaints` document with `hideIdentityFromSupervisor: false` or `routedTo: "site_supervisor"`. -> **Expected: PERMISSION_DENIED**
8. **Cross-Worker Confidential Complaint Read**: Worker B tries to `get` or `list` Worker A's `/confidentialComplaints/{id}`. -> **Expected: PERMISSION_DENIED**
9. **Client Timestamp Forgery**: Worker creates a request with client-supplied `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`. -> **Expected: PERMISSION_DENIED**
10. **Terminal State Re-opening**: Worker tries to `update` a `WorkerRequest` whose existing status is `rejected` back to `pending`. -> **Expected: PERMISSION_DENIED**
11. **Value Poisoning on Update**: Worker updates `reason` with a 5,000-character string or non-string boolean when only `otpConfirmed` is allowed. -> **Expected: PERMISSION_DENIED**
12. **ID Poisoning**: Worker attempts to create `/workers/{uid}/requests/<150-char-invalid-id$!>` to exploit document path sizing. -> **Expected: PERMISSION_DENIED**
