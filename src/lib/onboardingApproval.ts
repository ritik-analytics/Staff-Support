import type { SiteRosterEntry, WorkerProfile } from '../types';

export type OnboardingStatus = 'pending' | 'approved' | 'rejected';

const INACTIVE_PREFIX = '[STATUS:INACTIVE]';
const INACTIVE_PREFIX_RE = /^\[STATUS:INACTIVE\]\s*/i;
const PENDING_PREFIX = '[ONB:PENDING]';
const APPROVED_PREFIX = '[ONB:APPROVED]';
const REJECTED_PREFIX_RE = /^\[ONB:REJECTED(?::([^\]]*))?\]\s*/i;
const ANY_ONB_PREFIX_RE = /^\[ONB:(?:PENDING|APPROVED|REJECTED(?::[^\]]*)?)\]\s*/i;

export function parseWorkerActiveMeta(department: string | undefined | null): {
  active: boolean;
  remainder: string;
} {
  const raw = (department || '').trim();
  if (raw.toUpperCase().startsWith(INACTIVE_PREFIX)) {
    return {
      active: false,
      remainder: raw.replace(INACTIVE_PREFIX_RE, '').trim(),
    };
  }
  return { active: true, remainder: raw };
}

export function isWorkerActive(
  entity: Pick<WorkerProfile, 'department'> | Pick<SiteRosterEntry, 'department'> | string | undefined | null
): boolean {
  const dept = typeof entity === 'string' ? entity : entity?.department;
  return parseWorkerActiveMeta(dept).active;
}

export function encodeWorkerActiveDepartment(
  department: string | undefined | null,
  active: boolean
): string {
  const clean = stripOnboardingTag(department).slice(0, 60);
  if (active) return clean || 'Civil & Mechanical';
  return `${INACTIVE_PREFIX} ${clean || 'Civil & Mechanical'}`.slice(0, 80);
}

export function parseOnboardingMeta(department: string | undefined | null): {
  status: OnboardingStatus;
  reason: string;
  cleanDepartment: string;
  active: boolean;
} {
  const { active, remainder } = parseWorkerActiveMeta(department);
  const raw = remainder.trim();
  if (raw.toUpperCase().startsWith(PENDING_PREFIX)) {
    return {
      status: 'pending',
      reason: '',
      active,
      cleanDepartment: raw.slice(PENDING_PREFIX.length).trim() || 'Civil & Mechanical',
    };
  }
  if (raw.toUpperCase().startsWith(APPROVED_PREFIX)) {
    return {
      status: 'approved',
      reason: '',
      active,
      cleanDepartment: raw.slice(APPROVED_PREFIX.length).trim() || 'Civil & Mechanical',
    };
  }
  const rejMatch = raw.match(REJECTED_PREFIX_RE);
  if (rejMatch) {
    return {
      status: 'rejected',
      reason: (rejMatch[1] || '').trim(),
      active,
      cleanDepartment: raw.replace(REJECTED_PREFIX_RE, '').trim() || 'Civil & Mechanical',
    };
  }
  // Legacy entries created before approval workflow stay approved for backward compatibility
  return {
    status: 'approved',
    reason: '',
    active,
    cleanDepartment: raw || 'Civil & Mechanical',
  };
}

export function stripOnboardingTag(department: string | undefined | null): string {
  return (
    (department || '')
      .replace(INACTIVE_PREFIX_RE, '')
      .replace(ANY_ONB_PREFIX_RE, '')
      .trim() || 'Civil & Mechanical'
  );
}

export function encodeOnboardingDepartment(
  status: OnboardingStatus,
  department: string | undefined | null,
  reason?: string,
  active = true
): string {
  const cleanDept = stripOnboardingTag(department).slice(0, 34);
  const activeTag = active ? '' : `${INACTIVE_PREFIX} `;
  if (status === 'pending') {
    return `${activeTag}${PENDING_PREFIX} ${cleanDept}`.slice(0, 80);
  }
  if (status === 'approved') {
    return `${activeTag}${APPROVED_PREFIX} ${cleanDept}`.slice(0, 80);
  }
  const safeReason = (reason || '')
    .replace(/[\[\]]/g, '')
    .trim()
    .slice(0, 18);
  const tag = safeReason ? `[ONB:REJECTED:${safeReason}]` : '[ONB:REJECTED]';
  return `${activeTag}${tag} ${cleanDept}`.slice(0, 80);
}

export function isPendingOnboarding(entry: SiteRosterEntry): boolean {
  return !entry.claimedByUid && parseOnboardingMeta(entry.department).status === 'pending';
}

export function isRejectedOnboarding(entry: SiteRosterEntry): boolean {
  return !entry.claimedByUid && parseOnboardingMeta(entry.department).status === 'rejected';
}

export function isApprovedUnclaimed(entry: SiteRosterEntry): boolean {
  return !entry.claimedByUid && parseOnboardingMeta(entry.department).status === 'approved';
}
