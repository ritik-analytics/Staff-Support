import { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import type { Lang } from '../../types';

export function NetworkStatusBar({ lang }: { lang: Lang }) {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    const handleOffline = () => {
      setOnline(false);
      setJustReconnected(false);
    };
    const handleOnline = () => {
      setOnline(true);
      setJustReconnected(true);
      window.setTimeout(() => setJustReconnected(false), 3200);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (online && !justReconnected) return null;

  return (
    <div
      role="status"
      className={`px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
        online
          ? 'bg-emerald-600 text-white'
          : 'bg-amber-600 text-white'
      }`}
    >
      {online ? <Wifi className="w-3.5 h-3.5 shrink-0" /> : <WifiOff className="w-3.5 h-3.5 shrink-0" />}
      <span>
        {online
          ? lang === 'hi'
            ? 'इंटरनेट वापस आ गया — लाइव सिंक सक्रिय है'
            : 'Back online — live Firebase sync active'
          : lang === 'hi'
            ? 'ऑफ़लाइन मोड — आपका डेटा सुरक्षित है और नेटवर्क आने पर सिंक होगा'
            : 'Offline mode — local data is safe and will sync when back online'}
      </span>
    </div>
  );
}
