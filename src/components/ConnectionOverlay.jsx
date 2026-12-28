import React, { useEffect, useState } from 'react';
import { WifiOff, Loader2 } from 'lucide-react';

/**
 * Non-blocking Connection / Reconnect indicator.
 * Triggered by browser offline events or Supabase realtime socket drops.
 */
export default function ConnectionOverlay({ dark = false }) {
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [socketState, setSocketState] = useState('connected'); // 'connected' | 'reconnecting'

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    const onConn = (e) => {
      const status = String(e?.detail?.status || '').toUpperCase();
      if (status === 'SUBSCRIBED') setSocketState('connected');
      else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR' || status === 'CLOSED') {
        setSocketState('reconnecting');
      }
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('crvper_connection_status', onConn);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('crvper_connection_status', onConn);
    };
  }, []);

  if (!offline && socketState === 'connected') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-14 z-[65] flex justify-center px-4 pointer-events-none"
    >
      <div
        className={`pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-semibold shadow-lg backdrop-blur-md border animate-fade-in ${
          dark
            ? 'bg-[#161A24]/95 border-amber-500/40 text-amber-200'
            : 'bg-white/95 border-rose-200 text-rose-700'
        }`}
      >
        {offline ? (
          <>
            <WifiOff className="w-3.5 h-3.5 text-rose-500" />
            <span>Offline — reconnecting...</span>
          </>
        ) : (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
            <span>Connection...</span>
          </>
        )}
      </div>
    </div>
  );
}
