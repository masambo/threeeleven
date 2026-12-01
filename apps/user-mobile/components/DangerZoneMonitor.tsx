/**
 * Danger-zone warnings.
 *
 * - With "Always" location access: registers OS geofences for the nearest 20
 *   zones (lib/geofencing.ts), refreshed as the user moves, so warnings
 *   arrive even when the app is closed.
 * - Always, while the app is open: checks each new position against nearby
 *   zones and shows an in-app warning on entry.
 *
 * The server de-duplicates entries, so the two paths never double-alert.
 */
import { api } from '@311-security/backend/convex/_generated/api';
import type { Id } from '@311-security/backend/convex/_generated/dataModel';
import { distanceMeters, pointInPolygon } from '@311-security/backend/convex/geo';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { useLocationContext } from '@/components/LocationProvider';
import { stopGeofences, syncGeofences } from '@/lib/geofencing';
import { configureNotifications, requestNotificationPermission } from '@/lib/notifications';

type NearbyZone = FunctionReturnType<typeof api.dangerZones.nearby>[number];

// Round the query point to ~1 km so the subscription only changes when the
// user has actually moved.
const roundCoord = (value: number) => Math.round(value * 100) / 100;

function isInside(zone: NearbyZone, point: { latitude: number; longitude: number }) {
  if (zone.geometryType === 'polygon' && zone.polygonPoints.length >= 3) {
    return pointInPolygon(point, zone.polygonPoints);
  }
  return distanceMeters(point, zone) <= zone.radiusMeters;
}

export function DangerZoneMonitor() {
  const { location, sharingEnabled } = useLocationContext();
  const recordEntry = useMutation(api.dangerZones.recordEntry);
  const recordExit = useMutation(api.dangerZones.recordExit);
  const insideZones = useRef(new Set<Id<'dangerZones'>>());

  const queryPoint =
    location && sharingEnabled
      ? { latitude: roundCoord(location.latitude), longitude: roundCoord(location.longitude) }
      : null;
  const zones = useQuery(api.dangerZones.nearby, queryPoint ?? 'skip');

  useEffect(() => {
    void configureNotifications().then(requestNotificationPermission);
  }, []);

  // Keep OS geofences in sync with the nearest zones.
  const zoneKey = zones?.map((zone) => `${zone.id}:${zone.radiusMeters}`).join('|');
  useEffect(() => {
    if (!sharingEnabled) {
      void stopGeofences();
      return;
    }
    if (zones === undefined) return;
    void syncGeofences(
      zones.map((zone) => ({
        id: zone.id,
        latitude: zone.latitude,
        longitude: zone.longitude,
        radiusMeters: zone.radiusMeters,
      })),
    );
    // zoneKey captures every field syncGeofences uses.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoneKey, sharingEnabled]);

  // In-app check on every position update.
  useEffect(() => {
    if (!location || !zones) return;

    for (const zone of zones) {
      const inside = isInside(zone, location);
      const wasInside = insideZones.current.has(zone.id);

      if (inside && !wasInside) {
        insideZones.current.add(zone.id);
        void recordEntry({
          dangerZoneId: zone.id,
          latitude: location.latitude,
          longitude: location.longitude,
        })
          .then((result) => {
            if (result.inside && result.isNew) {
              Alert.alert(`⚠️ ${result.zoneName}`, [result.message, zone.safetyTips]
                .filter(Boolean)
                .join('\n\n'));
            }
          })
          .catch(() => insideZones.current.delete(zone.id));
      } else if (!inside && wasInside) {
        insideZones.current.delete(zone.id);
        void recordExit({ dangerZoneId: zone.id }).catch(() => undefined);
      }
    }
  }, [location, zones, recordEntry, recordExit]);

  return null;
}
