export interface GpsFix {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAt: string;
}

export interface LocalPunchRecord {
  date: string;
  workerUid: string;
  siteId: string;
  siteName: string;
  punchInTime?: string;
  punchInGps?: GpsFix;
  punchInSelfie?: string;
  punchOutTime?: string;
  punchOutGps?: GpsFix;
  punchOutSelfie?: string;
  syncedRequestId?: string;
}

const PUNCH_STORAGE_PREFIX = 'svr_self_punch_';
const EVIDENCE_PREVIEW_PREFIX = 'svr_evidence_';

export async function captureCurrentGps(): Promise<GpsFix> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('GPS_UNSUPPORTED');
  }
  return new Promise<GpsFix>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy || 0),
          capturedAt: new Date().toISOString(),
        });
      },
      (err) => {
        reject(new Error(err.message || 'GPS_DENIED'));
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 15000,
      }
    );
  });
}

export function compressImageToDataUrl(file: File, maxDim = 480, quality = 0.65): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(typeof reader.result === 'string' ? reader.result : '');
        }
      };
      img.onerror = () => reject(new Error('IMAGE_DECODE_ERROR'));
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => reject(new Error('FILE_READ_ERROR'));
    reader.readAsDataURL(file);
  });
}

export function saveLocalPunch(record: LocalPunchRecord): void {
  try {
    window.localStorage.setItem(
      `${PUNCH_STORAGE_PREFIX}${record.workerUid}_${record.date}`,
      JSON.stringify(record)
    );
  } catch {
    // Ignore storage quota errors (e.g., if selfie is large)
  }
}

export function loadLocalPunch(workerUid: string, date: string): LocalPunchRecord | null {
  try {
    const raw = window.localStorage.getItem(`${PUNCH_STORAGE_PREFIX}${workerUid}_${date}`);
    if (!raw) return null;
    return JSON.parse(raw) as LocalPunchRecord;
  } catch {
    return null;
  }
}

export function saveEvidencePreview(key: string, dataUrl: string): void {
  if (!key || !dataUrl) return;
  try {
    window.localStorage.setItem(`${EVIDENCE_PREVIEW_PREFIX}${key}`, dataUrl);
  } catch {
    // Ignore quota overflow
  }
}

export function loadEvidencePreview(key: string): string {
  if (!key) return '';
  try {
    return window.localStorage.getItem(`${EVIDENCE_PREVIEW_PREFIX}${key}`) || '';
  } catch {
    return '';
  }
}
