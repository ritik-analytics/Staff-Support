import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

const PREF_KEY = 'svr_push_opt_in_v1';

export type PushState = 'unsupported' | 'default' | 'granted' | 'denied';

export function getPushState(): PushState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as PushState;
}

export function isPushOptedIn(): boolean {
  try {
    return window.localStorage.getItem(PREF_KEY) === 'true' && getPushState() === 'granted';
  } catch {
    return false;
  }
}

export async function requestPushPermission(uid?: string): Promise<{
  state: PushState;
  savedToCloud: boolean;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { state: 'unsupported', savedToCloud: false };
  }
  const permission = (await Notification.requestPermission()) as PushState;
  try {
    window.localStorage.setItem(PREF_KEY, permission === 'granted' ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }

  let savedToCloud = false;
  if (permission === 'granted' && uid) {
    try {
      await setDoc(
        doc(db, 'workers', uid, 'fcmTokens', 'web_device'),
        {
          enabled: true,
          platform: navigator.userAgent.slice(0, 120),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      savedToCloud = true;
    } catch {
      // Safe fallback until Cloud Functions + FCM VAPID & updated rules are deployed
    }
  }

  if (permission === 'granted') {
    showLocalNotification(
      'SVR Engineering Alerts Enabled',
      'You will now receive shift, safety, salary, and approval alerts.'
    );
  }

  return { state: permission, savedToCloud };
}

export function showLocalNotification(title: string, body: string): void {
  try {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch {
    // Ignore on restricted WebViews
  }
}
