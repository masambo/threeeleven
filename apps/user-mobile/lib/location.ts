import * as Location from 'expo-location';

export type CurrentLocation = {
  latitude: number;
  longitude: number;
  accuracy?: number;
};

export type PlaceName = {
  city?: string;
  region?: string;
  label: string;
};

export function formatCurrentLocation(location: CurrentLocation, fallbackLabel?: string) {
  const coordinates = `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;

  return fallbackLabel !== undefined && fallbackLabel.length > 0
    ? `${fallbackLabel} - GPS ${coordinates}`
    : `GPS ${coordinates}`;
}

export async function getLocationPermissionStatus() {
  const permission = await Location.getForegroundPermissionsAsync();
  return permission.status;
}

export async function hasForegroundPermission(): Promise<boolean> {
  const permission = await Location.getForegroundPermissionsAsync();
  return permission.status === Location.PermissionStatus.GRANTED;
}

export async function requestForegroundPermission(): Promise<boolean> {
  const permission = await Location.requestForegroundPermissionsAsync();
  return permission.status === Location.PermissionStatus.GRANTED;
}

export async function hasBackgroundPermission(): Promise<boolean> {
  const permission = await Location.getBackgroundPermissionsAsync();
  return permission.status === Location.PermissionStatus.GRANTED;
}

/**
 * Asks for "Always" access. Must only be called after foreground access is
 * granted; on Android 11+ this opens the system settings page.
 */
export async function requestBackgroundPermission(): Promise<boolean> {
  if (!(await requestForegroundPermission())) {
    return false;
  }
  const permission = await Location.requestBackgroundPermissionsAsync();
  return permission.status === Location.PermissionStatus.GRANTED;
}

function toCurrentLocation(position: Location.LocationObject): CurrentLocation {
  return {
    accuracy: position.coords.accuracy ?? undefined,
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  };
}

/** A recent fix without prompting for permission (null if not granted). */
export async function getKnownLocation(): Promise<CurrentLocation | null> {
  if (!(await hasForegroundPermission())) {
    return null;
  }

  const position =
    (await Location.getLastKnownPositionAsync({
      maxAge: 300000,
      requiredAccuracy: 1000,
    })) ??
    (await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    }).catch(() => null));

  return position === null ? null : toCurrentLocation(position);
}

/**
 * One position fix, asking for permission if needed. `precise` uses the
 * highest GPS accuracy (slower, a few metres) — use it for SOS alerts.
 */
export async function getCurrentLocation(
  { precise = false }: { precise?: boolean } = {},
): Promise<CurrentLocation | null> {
  if (!(await requestForegroundPermission())) {
    return null;
  }

  const position = await Location.getCurrentPositionAsync({
    accuracy: precise ? Location.Accuracy.Highest : Location.Accuracy.High,
  }).catch(async () => {
    // GPS can time out indoors; a recent cached fix is better than nothing.
    return await Location.getLastKnownPositionAsync({
      maxAge: 120000,
      requiredAccuracy: 500,
    });
  });

  return position === null ? null : toCurrentLocation(position);
}

/** Town and region names for a point, using the phone's built-in geocoder. */
export async function describePlace(point: CurrentLocation): Promise<PlaceName | null> {
  try {
    const [address] = await Location.reverseGeocodeAsync(point);
    if (!address) {
      return null;
    }
    const city = address.city ?? address.subregion ?? address.district ?? undefined;
    const region = address.region ?? undefined;
    const label = [city, region].filter(Boolean).join(', ');
    return { city, region, label: label || 'Namibia' };
  } catch {
    return null;
  }
}

export { Location };
