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

/**
 * One position fix. `precise` uses the GPS chip (slower, accurate to a few
 * metres) — use it for SOS and incident reports.
 */
export async function getCurrentLocation(
  { precise = false }: { precise?: boolean } = {},
): Promise<CurrentLocation | null> {
  if (!(await requestForegroundPermission())) {
    return null;
  }

  try {
    const position = await Location.getCurrentPositionAsync({
      accuracy: precise ? Location.Accuracy.Highest : Location.Accuracy.Balanced,
    });
    return toCurrentLocation(position);
  } catch {
    // GPS can time out indoors; a recent cached fix is better than nothing.
    const lastKnown = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 });
    return lastKnown ? toCurrentLocation(lastKnown) : null;
  }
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
