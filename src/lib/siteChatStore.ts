import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export type ChatRole = 'worker' | 'supervisor' | 'admin';
export type ChatTag = 'general' | 'shift' | 'safety' | 'payroll' | 'urgent';

export interface SiteChatMessage {
  id: string;
  siteId: string;
  senderName: string;
  senderRole: ChatRole;
  tag: ChatTag;
  text: string;
  createdAt: string; // ISO
}

function storageKey(siteId: string): string {
  return `svr_site_chat_v1_${siteId || 'site_sector18_plant'}`;
}

export function loadSiteChatMessages(siteId: string): SiteChatMessage[] {
  try {
    const raw = window.localStorage.getItem(storageKey(siteId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SiteChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocal(siteId: string, messages: SiteChatMessage[]): void {
  try {
    window.localStorage.setItem(storageKey(siteId), JSON.stringify(messages.slice(-120)));
  } catch {
    // Ignore storage errors
  }
}

export async function syncSiteChatFromCloud(siteId: string): Promise<SiteChatMessage[]> {
  const safeId = (siteId || 'site_sector18_plant').replace(/[^a-zA-Z0-9_-]/g, '_');
  const local = loadSiteChatMessages(siteId);
  try {
    const snap = await getDoc(doc(db, 'systemConfig', `siteChat_${safeId}`));
    if (snap.exists()) {
      const data = snap.data() as { items?: SiteChatMessage[] };
      if (Array.isArray(data.items)) {
        const mergedMap = new Map<string, SiteChatMessage>();
        [...local, ...data.items].forEach((m) => mergedMap.set(m.id, m));
        const merged = Array.from(mergedMap.values())
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .slice(-120);
        saveLocal(siteId, merged);
        return merged;
      }
    }
  } catch {
    // Safe fallback to localStorage
  }
  return local;
}

export async function postSiteChatMessage(
  siteId: string,
  msg: Omit<SiteChatMessage, 'id' | 'siteId' | 'createdAt'>
): Promise<{ messages: SiteChatMessage[]; synced: boolean }> {
  const safeId = (siteId || 'site_sector18_plant').replace(/[^a-zA-Z0-9_-]/g, '_');
  const entry: SiteChatMessage = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    siteId: siteId || 'site_sector18_plant',
    senderName: msg.senderName,
    senderRole: msg.senderRole,
    tag: msg.tag,
    text: msg.text.trim(),
    createdAt: new Date().toISOString(),
  };
  const next = [...loadSiteChatMessages(siteId), entry].slice(-120);
  saveLocal(siteId, next);

  let synced = false;
  try {
    await setDoc(
      doc(db, 'systemConfig', `siteChat_${safeId}`),
      {
        items: next,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    synced = true;
  } catch {
    // Works locally until Firestore rules allow write for this role
  }
  return { messages: next, synced };
}
