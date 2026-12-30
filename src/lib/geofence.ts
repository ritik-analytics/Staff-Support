import { collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';

export interface SiteGeofence {
  siteId: string;
  siteName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

const DEFAULT_GEOFENCES: Record<string, SiteGeofence> = {
  site_sector18_plant: {
    siteId: 'site_sector18_plant',
    siteName: 'SVR Sector 18 Industrial Plant',
    latitude: 28.4946,
    longitude: 77.0895,
    radiusMeters: 500,
  },
};

const STORAGE_KEY = 'svr_site_geofences_v1';

export function loadSiteGeofences(): Record<string, SiteGeofence> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GEOFENCES };
    return { ...DEFAULT_GEOFENCES, ...(JSON.parse(raw) as Record<string, SiteGeofence>) };
  } catch {
    return { ...DEFAULT_GEOFENCES };
  }
}

export function getSiteGeofence(siteId: string): SiteGeofence | null {
  const map = loadSiteGeofences();
  return map[siteId] || null;
}

export function saveSiteGeofence(fence: SiteGeofence): void {
  try {
    const current = loadSiteGeofences();
    current[fence.siteId] = fence;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors
  }
}

export async function syncGeofencesFromCloud(): Promise<Record<string, SiteGeofence>> {
  const local = loadSiteGeofences();
  try {
    const snap = await getDocs(collection(db, 'siteGeofences'));
    if (!snap.empty) {
      const merged: Record<string, SiteGeofence> = { ...local };
      snap.forEach((docSnap) => {
        const item = docSnap.data() as Partial<SiteGeofence>;
        if (
          typeof item.latitude === 'number' &&
          typeof item.longitude === 'number' &&
          typeof item.radiusMeters === 'number'
        ) {
          merged[docSnap.id] = {
            siteId: item.siteId || docSnap.id,
            siteName: item.siteName || docSnap.id,
            latitude: item.latitude,
            longitude: item.longitude,
            radiusMeters: item.radiusMeters,
          };
        }
      });
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // Ignore permission errors before updated Firestore rules are deployed
  }
  return local;
}

/** Haversine distance in meters between two lat/lng points */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export interface GeofenceCheckResult {
  configured: boolean;
  inside: boolean;
  distanceMeters: number;
  radiusMeters: number;
  labelEn: string;
  labelHi: string;
}

export function evaluateGeofence(
  siteId: string,
  lat: number,
  lng: number
): GeofenceCheckResult {
  const fence = getSiteGeofence(siteId);
  if (!fence) {
    return {
      configured: false,
      inside: true,
      distanceMeters: 0,
      radiusMeters: 0,
      labelEn: 'Site geofence not configured',
      labelHi: 'साइट जिओफेंस सेट नहीं है',
    };
  }
  const distanceMeters = calculateDistanceMeters(lat, lng, fence.latitude, fence.longitude);
  const inside = distanceMeters <= fence.radiusMeters;
  const distLabel =
    distanceMeters >= 1000 ? `${(distanceMeters / 1000).toFixed(2)} km` : `${distanceMeters} m`;
  return {
    configured: true,
    inside,
    distanceMeters,
    radiusMeters: fence.radiusMeters,
    labelEn: inside
      ? `Inside site zone (${distLabel} / ${fence.radiusMeters}m radius)`
      : `Outside site zone (${distLabel} away · ${fence.radiusMeters}m limit)`,
    labelHi: inside
      ? `साइट क्षेत्र के अंदर (${distLabel} / ${fence.radiusMeters}m सीमा)`
      : `साइट क्षेत्र से बाहर (${distLabel} दूर · ${fence.radiusMeters}m सीमा)`,
  };
}
