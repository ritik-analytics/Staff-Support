/**
 * Centralized sync state tracker for SVR Admin Web (Enterprise v3.1 P1 §8 & §10).
 * Tracks authoritative cloud sync status so UI never silently hides stale or failed states.
 */
export type SyncState = 'synced' | 'pending' | 'failed';

export interface SyncHealthSnapshot {
  state: SyncState;
  lastSyncedAt: string | null;
  pendingCount: number;
  lastError: string | null;
}

let current: SyncHealthSnapshot = {
  state: 'synced',
  lastSyncedAt: null,
  pendingCount: 0,
  lastError: null,
};

const listeners = new Set<(snap: SyncHealthSnapshot) => void>();

function emit(): void {
  const copy = { ...current };
  listeners.forEach((fn) => fn(copy));
}

export function getSyncHealth(): SyncHealthSnapshot {
  return { ...current };
}

export function subscribeSyncHealth(cb: (snap: SyncHealthSnapshot) => void): () => void {
  listeners.add(cb);
  cb({ ...current });
  return () => {
    listeners.delete(cb);
  };
}

export function markSyncPending(): void {
  current = {
    ...current,
    state: 'pending',
    pendingCount: current.pendingCount + 1,
  };
  emit();
}

export function markSyncSucceeded(): void {
  const pendingCount = Math.max(0, current.pendingCount - 1);
  current = {
    state: pendingCount > 0 ? 'pending' : 'synced',
    lastSyncedAt: new Date().toISOString(),
    pendingCount,
    lastError: null,
  };
  emit();
}

export function markSyncFailed(error: unknown): void {
  const message =
    error instanceof Error
      ? error.message.slice(0, 160)
      : String(error || 'Sync failed').slice(0, 160);
  current = {
    ...current,
    state: 'failed',
    pendingCount: Math.max(0, current.pendingCount - 1),
    lastError: message,
  };
  emit();
}

/**
 * Redacts sensitive tokens, OTPs, Aadhaar numbers, and bank credentials for UI diagnostics.
 */
export function redactDiagnosticText(raw: string): string {
  return String(raw || '')
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, 'XXXX-XXXX-XXXX')
    .replace(/\b(otp|pin|passcode|password|secret|token)\s*[:=]?\s*\S+/gi, '$1:[REDACTED]')
    .replace(/\b(a\/c|acct|account)\s*[:=#]?\s*\d{6,18}\b/gi, '$1:[REDACTED]');
}
