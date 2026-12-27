/**
 * SVR Engineering – Labour Support App
 * Phase 0 Firestore Security Rules Test Specification (Dirty Dozen Suite)
 *
 * Run against the Firebase Local Emulator Suite when configured:
 *   npm i -D @firebase/rules-unit-testing
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Profile Create',
    collection: '/workers/workerB',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isOwner(workerId) && incoming().ownerId == request.auth.uid blocks cross-user creation.',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Request',
    collection: '/workers/workerA/requests/req_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'keys().hasOnly([...]) rejects unexpected privilege fields such as isAdmin.',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoofing',
    collection: '/confidentialComplaints/conf_01',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'isAdmin() requires request.auth.token.email_verified == true.',
  },
  {
    id: 4,
    name: 'Worker Attendance Punch Bypass',
    collection: '/workers/workerA/attendance/2026-12-26',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Attendance update and delete are restricted exclusively to verified admins.',
  },
  {
    id: 5,
    name: 'Salary Slip Net Payable Tampering',
    collection: '/workers/workerA/salarySlips/2026-11',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Salary slips are immutable/read-only for workers.',
  },
  {
    id: 6,
    name: 'Urgent Money Amount Out of Policy Range',
    collection: '/workers/workerA/requests/urg_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Enforces 1000 <= amount <= 2000 and slaHours == 1 for requestType == urgent_money.',
  },
  {
    id: 7,
    name: 'Confidential Routing Bypass',
    collection: '/confidentialComplaints/conf_02',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Requires hideIdentityFromSupervisor == true and routedTo == authorized_company_officer.',
  },
  {
    id: 8,
    name: 'Cross-Worker Confidential Read',
    collection: '/confidentialComplaints/conf_01',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'Restricts get/list strictly to resource.data.ownerId == request.auth.uid or isAdmin().',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    collection: '/workers/workerA/requests/req_02',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Enforces incoming().createdAt == request.time && incoming().updatedAt == request.time.',
  },
  {
    id: 10,
    name: 'Terminal State Reopening',
    collection: '/workers/workerA/requests/req_rejected',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Rejects updates once existing().status is approved/rejected/confirmed/resolved/cancelled.',
  },
  {
    id: 11,
    name: 'Value Poisoning During Update',
    collection: '/workers/workerA/requests/req_03',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidWorkerRequest wraps every update branch plus affectedKeys().hasOnly([...]).',
  },
  {
    id: 12,
    name: 'Document ID Poisoning',
    collection: '/workers/workerA/requests/' + 'a'.repeat(140) + '$!',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId enforces <= 128 chars matching ^[a-zA-Z0-9_\\-]+$.',
  },
];
