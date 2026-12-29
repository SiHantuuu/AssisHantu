import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { flushOfflineQueue, listOfflineQueue } from '@/lib/offlineQueue';

export function OfflineBanner() {
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pendingCount, setPendingCount] = useState(0);

  const refreshQueue = async () => {
    const items = await listOfflineQueue();
    setPendingCount(items.length);
  };

  useEffect(() => {
    void refreshQueue();
    const onOffline = () => setOnline(false);
    const onOnline = () => {
      setOnline(true);
      void flushOfflineQueue().then(() => refreshQueue());
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (online && pendingCount === 0) return null;

  return (
    <div
      role="status"
      className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-amber-700/30 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {!online
            ? 'Mode offline aktif. Perubahan akan disinkronkan saat koneksi kembali.'
            : `${pendingCount} perubahan offline menunggu sinkronisasi.`}
        </span>
      </div>
      {online && pendingCount > 0 && (
        <button
          type="button"
          onClick={() => void flushOfflineQueue().then(() => refreshQueue())}
          className="shrink-0 rounded-md bg-amber-700 text-white px-2.5 py-1 text-[11px] font-semibold"
        >
          Sinkronkan
        </button>
      )}
    </div>
  );
}
