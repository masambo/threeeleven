/**
 * Level 1 — live SOS tracking.
 *
 * While an emergency alert is active, the phone streams high-accuracy GPS
 * fixes to `emergencyAlerts.appendLocations`. With "Always" location access it
 * runs as a background task (Android shows a persistent notification, iOS the
 * blue location pill) so tracking continues with the screen locked. Without
 * it, `watchSosInForeground` streams while the app is open.
 *
 * The task must be defined at module load, so this file is imported from the
 * app entry point (index.ts) before anything else.
 */
import { api } from '@311-security/backend/convex/_generated/api';
import type { Id } from '@311-security/backend/convex/_generated/dataModel';
import * as Location from 'expo-location';
import * as SecureStore from './storage';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';
import { getBackgroundConvex } from './backgroundConvex';
import { hasBackgroundPermission } from './location';

export const SOS_TASK = 'sos-live-location';
const ACTIVE_ALERT_KEY = 'sos.activeAlertId';
const MAX_QUEUED_POINTS = 300;

type TrackPoint = {
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number;
  heading?: number;
  recordedAt: number;
};

export type SosTrackingMode = 'background' | 'foreground';

// Fixes that could not be uploaded yet (e.g. no signal). Lives as long as the
// JS runtime; flushed on the next successful upload.
let pending: TrackPoint[] = [];
let flushing = false;

function toTrackPoint(location: Location.LocationObject): TrackPoint {
  const { coords } = location;
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy ?? undefined,
    speed: coords.speed !== null && coords.speed >= 0 ? coords.speed : undefined,
    heading: coords.heading !== null && coords.heading >= 0 ? coords.heading : undefined,
    recordedAt: location.timestamp,
  };
}

async function getActiveAlertId(): Promise<Id<'emergencyAlerts'> | null> {
  const value = await SecureStore.getItemAsync(ACTIVE_ALERT_KEY);
  return (value as Id<'emergencyAlerts'> | null) ?? null;
}

/**
 * Uploads queued fixes. Returns false once the server says the alert is
 * closed, so callers can stop tracking.
 */
async function flush(alertId: Id<'emergencyAlerts'>): Promise<boolean> {
  if (flushing || pending.length === 0) {
    return true;
  }
  flushing = true;
  const batch = pending.slice(0, 50);
  try {
    const convex = await getBackgroundConvex();
    if (!convex) {
      return true; // Signed out or offline token refresh; keep the queue.
    }
    const result = await convex.mutation(api.emergencyAlerts.appendLocations, {
      alertId,
      points: batch,
    });
    pending = pending.slice(batch.length);
    return result.tracking;
  } catch {
    return true; // Network error: keep the points and retry with the next fix.
  } finally {
    flushing = false;
  }
}

/** Queues fixes for `alertId` and uploads them. Exposed for the foreground path. */
export async function sendSosLocations(
  alertId: Id<'emergencyAlerts'>,
  locations: Location.LocationObject[],
): Promise<boolean> {
  pending = [...pending, ...locations.map(toTrackPoint)].slice(-MAX_QUEUED_POINTS);
  let stillTracking = await flush(alertId);
  // Drain any backlog left from a period without signal.
  while (stillTracking && pending.length > 0 && !flushing) {
    const before = pending.length;
    stillTracking = await flush(alertId);
    if (pending.length === before) break;
  }
  return stillTracking;
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
  SOS_TASK,
  async ({ data, error }) => {
    if (error || !data?.locations?.length) {
      return;
    }
    const alertId = await getActiveAlertId();
    if (!alertId) {
      await stopSosTracking();
      return;
    }
    const stillTracking = await sendSosLocations(alertId, data.locations);
    if (!stillTracking) {
      await stopSosTracking();
    }
  },
);

/**
 * Starts streaming location for `alertId`. Returns 'background' when the OS
 * task is running, or 'foreground' when the caller should use
 * `watchSosInForeground` instead (no "Always" permission).
 */
export async function startSosTracking(
  alertId: Id<'emergencyAlerts'>,
): Promise<SosTrackingMode> {
  await SecureStore.setItemAsync(ACTIVE_ALERT_KEY, alertId);

  if (!(await hasBackgroundPermission())) {
    return 'foreground';
  }

  try {
    if (await Location.hasStartedLocationUpdatesAsync(SOS_TASK)) {
      return 'background';
    }
    // Android 12+ kills the app if a location foreground service is started
    // while the app is not visible; the caller retries when it is.
    if (AppState.currentState !== 'active') {
      return 'foreground';
    }
    await Location.startLocationUpdatesAsync(SOS_TASK, {
      accuracy: Location.Accuracy.Highest,
      timeInterval: 5_000,
      distanceInterval: 5,
      activityType: Location.ActivityType.Other,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Sharing your live location',
        notificationBody: 'Responders can see where you are until your SOS is closed.',
        notificationColor: '#DC2626',
        killServiceOnDestroy: false,
      },
    });
    return 'background';
  } catch {
    // e.g. Expo Go, which cannot run background location.
    return 'foreground';
  }
}

export async function stopSosTracking() {
  await SecureStore.deleteItemAsync(ACTIVE_ALERT_KEY);
  pending = [];
  try {
    if (await Location.hasStartedLocationUpdatesAsync(SOS_TASK)) {
      await Location.stopLocationUpdatesAsync(SOS_TASK);
    }
  } catch {
    // Task was never registered (e.g. Expo Go).
  }
}

/** Foreground-only streaming. Returns a function that stops it. */
export async function watchSosInForeground(
  alertId: Id<'emergencyAlerts'>,
  onClosed: () => void,
): Promise<() => void> {
  const subscription = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.Highest,
      timeInterval: 5_000,
      distanceInterval: 5,
    },
    (location) => {
      void sendSosLocations(alertId, [location]).then((stillTracking) => {
        if (!stillTracking) onClosed();
      });
    },
  );
  return () => subscription.remove();
}
