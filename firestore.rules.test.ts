/**
 * SVR Engineering – Labour & Supervisor Apps
 * Phase 0 Firestore Security Rules Test Specification (Dirty Dozen Suite)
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
    name: 'Cross-Site Worker Snooping by Supervisor',
    collection: '/workers/workerAtSiteB',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'isSupervisorForSite(existing().siteId) restricts supervisors strictly to their assignedSiteId.',
  },
  {
    id: 2,
    name: 'Supervisor Reading Confidential Complaints',
    collection: '/confidentialComplaints/conf_01',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'Confidential complaints allow only owner or isAdmin(), never supervisors.',
  },
  {
    id: 3,
    name: 'Supervisor Self-Assignment Privilege Escalation',
    collection: '/supervisors/attacker@example.com',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: '/supervisors/* writes are restricted exclusively to isAdmin().',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Worker Request',
    collection: '/workers/workerA/requests/req_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'keys().hasOnly([...]) rejects undocumented fields such as isAdmin.',
  },
  {
    id: 5,
    name: 'Unverified Email Spoofing',
    collection: '/supervisors/sup@example.com',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'isVerified() requires request.auth.token.email_verified == true.',
  },
  {
    id: 6,
    name: 'Worker Attendance Punch Bypass',
    collection: '/workers/workerA/attendance/att_2026_12_27',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-seed attendance writes require isSupervisorForSite(workerSiteId(workerId)) or isAdmin().',
  },
  {
    id: 7,
    name: 'Worker Salary Slip Tampering',
    collection: '/workers/workerA/salarySlips/2026-12',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Salary slip updates require assigned site supervisor or admin.',
  },
  {
    id: 8,
    name: 'Cross-Site Attendance Write by Foreign Supervisor',
    collection: '/workers/workerAtSiteB/attendance/att_2026_12_27',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Supervisor siteId check compares supervisor doc assignedSiteId against parent worker siteId.',
  },
  {
    id: 9,
    name: 'Team Leave Quota Overflow (1-of-10 Rule)',
    collection: '/teamLeaves/team_alpha_2026-12-27',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidTeamLeaveSlot enforces approvedCount <= maxAllowed.',
  },
  {
    id: 10,
    name: 'Site Roster Claim Hijacking',
    collection: '/siteRoster/other@example.com',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Workers may only update claimedByUid on their own email document while unclaimed.',
  },
  {
    id: 11,
    name: 'Terminal State Reopening by Worker',
    collection: '/workers/workerA/requests/req_rejected',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-supervisor workers cannot transition terminal request states.',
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
