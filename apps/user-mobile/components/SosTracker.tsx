/**
 * Keeps live SOS tracking in step with the server: starts when the user has
 * an active emergency alert (including after an app restart) and stops as
 * soon as it is resolved — by an admin, or by the user marking themselves safe.
 */
import { api } from '@311-security/backend/convex/_generated/api';
import { useQuery } from 'convex/react';
import { useEffect } from 'react';
import { startSosTracking, stopSosTracking, watchSosInForeground } from '@/lib/sosTracking';

export function SosTracker() {
  const activeAlert = useQuery(api.emergencyAlerts.myActive);
  const alertId = activeAlert?._id;

  useEffect(() => {
    if (activeAlert === undefined) {
      return; // still loading
    }
    if (alertId === undefined) {
      void stopSosTracking();
      return;
    }

    let stopForeground: (() => void) | null = null;
    let cancelled = false;

    void (async () => {
      const mode = await startSosTracking(alertId);
      if (cancelled || mode === 'background') return;
      const stop = await watchSosInForeground(alertId, () => void stopSosTracking());
      if (cancelled) stop();
      else stopForeground = stop;
    })();

    return () => {
      cancelled = true;
      stopForeground?.();
    };
    // Re-run only when the alert itself changes, not on every field update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertId, activeAlert === undefined]);

  return null;
}
