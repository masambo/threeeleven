/**
 * Level 2 — danger-zone geofencing.
 *
 * The phone's OS watches the nearest danger zones (iOS allows 20 per app) and
 * wakes this task on entry/exit, even when the app is closed. Polygon zones
 * are watched as their enclosing circle; the server checks the real shape in
 * `dangerZones.recordEntry` before alerting.
 *
 * The task must be defined at module load, so this file is imported from the
 * app entry point (index.ts).
 */
import { api } from '@311-security/backend/convex/_generated/api';
import type { Id } from '@311-security/backend/convex/_generated/dataModel';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { getBackgroundConvex } from './backgroundConvex';
import { hasBackgroundPermission } from './location';
import { showLocalNotification } from './notifications';

export const GEOFENCE_TASK = 'danger-zone-geofence';

export type GeofenceTarget = {
  id: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
};

type GeofenceEvent = {
  eventType: Location.GeofencingEventType;
  region: Location.LocationRegion;
};

TaskManager.defineTask<GeofenceEvent>(GEOFENCE_TASK, async ({ data, error }) => {
  if (error || !data?.region?.identifier) {
    return;
  }
  const dangerZoneId = data.region.identifier as Id<'dangerZones'>;

  try {
    const convex = await getBackgroundConvex();
    if (!convex) {
      return;
    }

    if (data.eventType === Location.GeofencingEventType.Exit) {
      await convex.mutation(api.dangerZones.recordExit, { dangerZoneId });
      return;
    }

    const position = await Location.getLastKnownPositionAsync({ maxAge: 2 * 60_000 });
    const result = await convex.mutation(api.dangerZones.recordEntry, {
      dangerZoneId,
      latitude: position?.coords.latitude,
      longitude: position?.coords.longitude,
    });
    if (result.inside && result.isNew) {
      await showLocalNotification(`⚠️ Entering ${result.zoneName}`, result.message);
    }
  } catch {
    // Offline: the foreground check catches it next time the app is open.
  }
});

/**
 * Registers OS geofences for `zones` (replacing any previous set). Returns
 * false when background permission is missing, in which case only the
 * in-app check runs.
 */
export async function syncGeofences(zones: GeofenceTarget[]): Promise<boolean> {
  try {
    if (zones.length === 0 || !(await hasBackgroundPermission())) {
      await stopGeofences();
      return false;
    }
    await Location.startGeofencingAsync(
      GEOFENCE_TASK,
      zones.slice(0, 20).map((zone) => ({
        identifier: zone.id,
        latitude: zone.latitude,
        longitude: zone.longitude,
        radius: zone.radiusMeters,
        notifyOnEnter: true,
        notifyOnExit: true,
      })),
    );
    return true;
  } catch {
    return false; // e.g. Expo Go.
  }
}

export async function stopGeofences() {
  try {
    if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK)) {
      await Location.stopGeofencingAsync(GEOFENCE_TASK);
    }
  } catch {
    // Never started.
  }
}
