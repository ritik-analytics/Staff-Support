import type { SiteRosterEntry } from '../types';

export type OnboardingStatus = 'pending' | 'approved' | 'rejected';

const PENDING_PREFIX = '[ONB:PENDING]';
const APPROVED_PREFIX = '[ONB:APPROVED]';
const REJECTED_PREFIX_RE = /^\[ONB:REJECTED(?::([^\]]*))?\]\s*/i;
const ANY_PREFIX_RE = /^\[ONB:(?:PENDING|APPROVED|REJECTED(?::[^\]]*)?)\]\s*/i;

export function parseOnboardingMeta(department: string | undefined | null): {
  status: OnboardingStatus;
  reason: string;
  cleanDepartment: string;
} {
  const raw = (department || '').trim();
  if (raw.toUpperCase().startsWith(PENDING_PREFIX)) {
    return {
      status: 'pending',
      reason: '',
      cleanDepartment: raw.slice(PENDING_PREFIX.length).trim() || 'Civil & Mechanical',
    };
  }
  if (raw.toUpperCase().startsWith(APPROVED_PREFIX)) {
    return {
      status: 'approved',
      reason: '',
      cleanDepartment: raw.slice(APPROVED_PREFIX.length).trim() || 'Civil & Mechanical',
    };
  }
  const rejMatch = raw.match(REJECTED_PREFIX_RE);
  if (rejMatch) {
    return {
      status: 'rejected',
      reason: (rejMatch[1] || '').trim(),
      cleanDepartment: raw.replace(REJECTED_PREFIX_RE, '').trim() || 'Civil & Mechanical',
    };
  }
  // Legacy entries created before approval workflow stay approved for backward compatibility
  return {
    status: 'approved',
    reason: '',
    cleanDepartment: raw || 'Civil & Mechanical',
  };
}

export function stripOnboardingTag(department: string | undefined | null): string {
  return (department || '').replace(ANY_PREFIX_RE, '').trim() || 'Civil & Mechanical';
}

export function encodeOnboardingDepartment(
  status: OnboardingStatus,
  department: string | undefined | null,
  reason?: string
): string {
  const cleanDept = stripOnboardingTag(department).slice(0, 42);
  if (status === 'pending') {
    return `${PENDING_PREFIX} ${cleanDept}`.slice(0, 80);
  }
  if (status === 'approved') {
    return `${APPROVED_PREFIX} ${cleanDept}`.slice(0, 80);
  }
  const safeReason = (reason || '')
    .replace(/[\[\]]/g, '')
    .trim()
    .slice(0, 22);
  const tag = safeReason ? `[ONB:REJECTED:${safeReason}]` : '[ONB:REJECTED]';
  return `${tag} ${cleanDept}`.slice(0, 80);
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
