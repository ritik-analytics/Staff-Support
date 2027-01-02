import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export type NoticeCategory = 'general' | 'safety' | 'shift' | 'payroll' | 'urgent';
export type NoticeAudience = 'all' | 'supervisors' | 'workers';

export interface BroadcastNotice {
  id: string;
  title: string;
  message: string;
  category: NoticeCategory;
  audience: NoticeAudience;
  siteId: string; // 'all' or specific siteId
  pinned: boolean;
  createdBy: string;
  createdAt: string; // ISO string
}

const STORAGE_KEY = 'svr_broadcast_notices_v1';

const DEFAULT_NOTICES: BroadcastNotice[] = [];

export function loadBroadcastNotices(): BroadcastNotice[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_NOTICES];
    const parsed = JSON.parse(raw) as BroadcastNotice[];
    return Array.isArray(parsed) ? sortNotices(parsed) : [];
  } catch {
    return [];
  }
}

function sortNotices(items: BroadcastNotice[]): BroadcastNotice[] {
  return [...items].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function persistLocalNotices(items: BroadcastNotice[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sortNotices(items)));
  } catch {
    // Ignore storage quota errors
  }
}

export function filterNoticesForRole(
  items: BroadcastNotice[],
  role: 'worker' | 'supervisor' | 'admin',
  siteId?: string
): BroadcastNotice[] {
  return sortNotices(
    items.filter((n) => {
      if (role === 'admin') return true;
      if (n.audience === 'supervisors' && role !== 'supervisor') return false;
      if (n.audience === 'workers' && role !== 'worker') return false;
      if (n.siteId && n.siteId !== 'all' && siteId && n.siteId !== siteId) return false;
      return true;
    })
  );
}

export async function saveBroadcastNotices(items: BroadcastNotice[]): Promise<boolean> {
  const sorted = sortNotices(items);
  persistLocalNotices(sorted);
  try {
    await setDoc(
      doc(db, 'systemConfig', 'broadcastNotices'),
      {
        items: sorted.slice(0, 50),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch {
    // Graceful fallback when live Firestore rules do not yet permit systemConfig writes
    return false;
  }
}

export async function syncBroadcastNoticesFromCloud(): Promise<BroadcastNotice[]> {
  const local = loadBroadcastNotices();
  try {
    const snap = await getDoc(doc(db, 'systemConfig', 'broadcastNotices'));
    if (snap.exists()) {
      const data = snap.data() as { items?: BroadcastNotice[] };
      if (Array.isArray(data.items)) {
        const merged = sortNotices(data.items);
        persistLocalNotices(merged);
        return merged;
      }
    }
  } catch {
    // Safe fallback to local storage
  }
  return local;
}
