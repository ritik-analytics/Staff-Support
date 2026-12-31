import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, initializeFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  { experimentalAutoDetectLongPolling: true },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

import workerAvatarImg from '../assets/images/worker_avatar_1798340207259.jpg';
import siteHeroBannerImg from '../assets/images/site_hero_banner_1798340205563.jpg';
import ppeKitBannerImg from '../assets/images/ppe_kit_banner_1798340207490.jpg';

export const WORKER_AVATAR_URL = workerAvatarImg;
export const SITE_HERO_BANNER_URL = siteHeroBannerImg;
export const PPE_KIT_BANNER_URL = ppeKitBannerImg;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyError(error: unknown, lang: 'hi' | 'en' = 'en'): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let codeOrMsg = raw;
  try {
    if (raw.trim().startsWith('{')) {
      const parsed = JSON.parse(raw) as { error?: string; path?: string };
      if (parsed?.error) codeOrMsg = parsed.error;
    }
  } catch {
    // keep raw string
  }

  const lower = codeOrMsg.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return lang === 'hi'
      ? 'अनुमति त्रुटि: यह रिकॉर्ड पहले से मौजूद है या इसके लिए Firebase permissions अपडेट नहीं हैं।'
      : 'Permission denied: record may already exist or Firebase rules need updating.';
  }
  if (lower.includes('offline') || lower.includes('network')) {
    return lang === 'hi'
      ? 'इंटरनेट कनेक्शन नहीं है। कृपया नेटवर्क जांचकर दोबारा कोशिश करें।'
      : 'No internet connection. Please check network and try again.';
  }
  if (lower.includes('already exists')) {
    return lang === 'hi' ? 'यह रिकॉर्ड पहले से सेव है।' : 'This record already exists.';
  }
  return codeOrMsg.length > 100 ? `${codeOrMsg.slice(0, 97)}...` : codeOrMsg || 'Error';
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
