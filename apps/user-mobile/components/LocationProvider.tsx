/**
 * Level 3 — location while the app is open.
 *
 * Watches the phone's position at battery-friendly accuracy and shares it with
 * the backend (`userLocations.upsertMine`) at most every 100 m / 2 minutes.
 * That powers "incident reported near you" alerts and the danger-zone checks.
 * Users can turn sharing off; their stored location is then deleted.
 */
import { api } from '@311-security/backend/convex/_generated/api';
import { distanceMeters } from '@311-security/backend/convex/geo';
import { useMutation } from 'convex/react';
import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  type CurrentLocation,
  describePlace,
  hasForegroundPermission,
  Location,
  type PlaceName,
  requestForegroundPermission,
} from '@/lib/location';

const SHARING_KEY = 'location.sharingEnabled';
const UPLOAD_MIN_DISTANCE_M = 100;
const UPLOAD_MIN_INTERVAL_MS = 2 * 60_000;
const GEOCODE_MIN_DISTANCE_M = 1_000;

export type LocationPermissionState = 'unknown' | 'granted' | 'denied';

type LocationContextValue = {
  location: CurrentLocation | null;
  place: PlaceName | null;
  permission: LocationPermissionState;
  sharingEnabled: boolean;
  setSharingEnabled: (enabled: boolean) => Promise<void>;
  /** Re-asks for permission (e.g. after the user denied it once). */
  requestPermission: () => Promise<boolean>;
};

const LocationContext = createContext<LocationContextValue | null>(null);

export function useLocationContext(): LocationContextValue {
  const value = useContext(LocationContext);
  if (value === null) {
    throw new Error('useLocationContext must be used inside <LocationProvider>');
  }
  return value;
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const upsertLocation = useMutation(api.userLocations.upsertMine);
  const clearLocation = useMutation(api.userLocations.clearMine);
  const syncProfile = useMutation(api.users.syncProfile);
  const lastSyncedRegion = useRef<string | null>(null);

  const [location, setLocation] = useState<CurrentLocation | null>(null);
  const [place, setPlace] = useState<PlaceName | null>(null);
  const [permission, setPermission] = useState<LocationPermissionState>('unknown');
  const [sharingEnabled, setSharingState] = useState(true);
  const [prefLoaded, setPrefLoaded] = useState(false);

  const lastUpload = useRef<{ point: CurrentLocation; at: number } | null>(null);
  const lastGeocoded = useRef<CurrentLocation | null>(null);

  useEffect(() => {
    void SecureStore.getItemAsync(SHARING_KEY).then((value) => {
      setSharingState(value !== 'false');
      setPrefLoaded(true);
    });
  }, []);

  const handlePosition = useCallback(
    (point: CurrentLocation) => {
      setLocation(point);

      const previous = lastUpload.current;
      const now = Date.now();
      if (
        previous === null ||
        distanceMeters(previous.point, point) >= UPLOAD_MIN_DISTANCE_M ||
        now - previous.at >= UPLOAD_MIN_INTERVAL_MS
      ) {
        lastUpload.current = { point, at: now };
        void upsertLocation({ ...point, source: 'foreground' }).catch(() => {
          lastUpload.current = previous; // retry on the next fix
        });
      }

      if (
        lastGeocoded.current === null ||
        distanceMeters(lastGeocoded.current, point) >= GEOCODE_MIN_DISTANCE_M
      ) {
        lastGeocoded.current = point;
        void describePlace(point).then((name) => {
          if (!name) return;
          setPlace(name);
          // Keep the profile's region current so SOS alerts and reports
          // reach the right regional admins.
          if (name.region && name.region !== lastSyncedRegion.current) {
            lastSyncedRegion.current = name.region;
            void syncProfile({ region: name.region }).catch(() => {
              lastSyncedRegion.current = null;
            });
          }
        });
      }
    },
    [syncProfile, upsertLocation],
  );

  useEffect(() => {
    if (!prefLoaded || !sharingEnabled) {
      return;
    }
    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    void (async () => {
      const granted =
        (await hasForegroundPermission()) || (await requestForegroundPermission());
      if (cancelled) return;
      setPermission(granted ? 'granted' : 'denied');
      if (!granted) return;

      const watcher = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          distanceInterval: 50,
          timeInterval: 60_000,
        },
        (position) =>
          handlePosition({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy ?? undefined,
          }),
      );
      if (cancelled) {
        watcher.remove();
      } else {
        subscription = watcher;
      }
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [handlePosition, prefLoaded, sharingEnabled]);

  const setSharingEnabled = useCallback(
    async (enabled: boolean) => {
      await SecureStore.setItemAsync(SHARING_KEY, enabled ? 'true' : 'false');
      setSharingState(enabled);
      if (!enabled) {
        lastUpload.current = null;
        setLocation(null);
        await clearLocation({}).catch(() => undefined);
      }
    },
    [clearLocation],
  );

  const requestPermission = useCallback(async () => {
    const granted = await requestForegroundPermission();
    setPermission(granted ? 'granted' : 'denied');
    return granted;
  }, []);

  const value = useMemo(
    () => ({
      location,
      place,
      permission,
      sharingEnabled,
      setSharingEnabled,
      requestPermission,
    }),
    [location, place, permission, sharingEnabled, setSharingEnabled, requestPermission],
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}
