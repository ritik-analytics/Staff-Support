import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export interface ManagedSite {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  plantDept?: string;
  siteInCharge?: string;
  shiftTiming?: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  monthlyBudget: number;
  status: 'active' | 'closed';
  updatedAt: string;
}

const STORAGE_KEY = 'svr_managed_sites_v1';

export const DEFAULT_MANAGED_SITES: ManagedSite[] = [
  {
    id: 'site_sector18_plant',
    name: 'SVR Sector 18 Industrial Plant',
    address: 'Plot 42, Sector 18 Industrial Area',
    city: 'Gurugram',
    state: 'Haryana',
    plantDept: 'Fabrication & Assembly',
    siteInCharge: 'Vikram Singh',
    shiftTiming: 'General (08:00-17:00)',
    lat: 28.4817,
    lng: 77.0873,
    radiusMeters: 250,
    monthlyBudget: 850000,
    status: 'active',
    updatedAt: new Date().toISOString(),
  },
];

export function loadManagedSites(): ManagedSite[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_MANAGED_SITES;
    const parsed = JSON.parse(raw) as ManagedSite[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_MANAGED_SITES;
  } catch {
    return DEFAULT_MANAGED_SITES;
  }
}

export async function saveManagedSites(sites: ManagedSite[]): Promise<boolean> {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sites));
  } catch {
    // ignore storage errors
  }
  try {
    await setDoc(doc(db, 'systemConfig', 'sites'), {
      items: sites,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncManagedSitesFromCloud(): Promise<ManagedSite[]> {
  try {
    const snap = await getDoc(doc(db, 'systemConfig', 'sites'));
    if (snap.exists()) {
      const data = snap.data() as { items?: ManagedSite[] };
      if (Array.isArray(data.items) && data.items.length > 0) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data.items));
        return data.items;
      }
    }
  } catch {
    // fallback to local
  }
  return loadManagedSites();
}
