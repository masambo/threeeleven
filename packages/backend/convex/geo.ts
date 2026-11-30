// Plain geo helpers shared by location-aware Convex functions. No Convex
// functions are registered in this file.

export type LatLng = { latitude: number; longitude: number };

const EARTH_RADIUS_METERS = 6_371_000;

/** Great-circle distance in metres. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) *
      Math.cos(toRad(b.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

export function isValidLatLng(point: LatLng): boolean {
  return (
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    Math.abs(point.latitude) <= 90 &&
    Math.abs(point.longitude) <= 180
  );
}

/**
 * Grid cell size in degrees (~2.2 km north–south, ~2 km east–west across
 * Namibia). Locations are bucketed into cells so "who is near this point"
 * becomes an indexed lookup of the 3×3 block of cells around it.
 */
export const CELL_DEGREES = 0.02;

/** Largest radius `nearbyCells` is guaranteed to cover. */
export const MAX_NEARBY_RADIUS_METERS = 2_000;

export function cellKey(point: LatLng): string {
  const row = Math.floor(point.latitude / CELL_DEGREES);
  const col = Math.floor(point.longitude / CELL_DEGREES);
  return `${row}:${col}`;
}

/** The cell containing `point` and its eight neighbours. */
export function nearbyCells(point: LatLng): string[] {
  const row = Math.floor(point.latitude / CELL_DEGREES);
  const col = Math.floor(point.longitude / CELL_DEGREES);
  const cells: string[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      cells.push(`${row + dr}:${col + dc}`);
    }
  }
  return cells;
}

/** Ray-casting point-in-polygon test (fine for city-scale polygons). */
export function pointInPolygon(point: LatLng, polygon: LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const intersects =
      a.latitude > point.latitude !== b.latitude > point.latitude &&
      point.longitude <
        ((b.longitude - a.longitude) * (point.latitude - a.latitude)) /
          (b.latitude - a.latitude) +
          a.longitude;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Smallest-effort enclosing circle for a polygon: centred on the vertex
 * average, radius reaching the furthest vertex. Used where only circles are
 * supported (OS geofencing).
 */
export function polygonBoundingCircle(polygon: LatLng[]): {
  center: LatLng;
  radiusMeters: number;
} | null {
  if (polygon.length === 0) {
    return null;
  }
  const center = {
    latitude: polygon.reduce((sum, p) => sum + p.latitude, 0) / polygon.length,
    longitude:
      polygon.reduce((sum, p) => sum + p.longitude, 0) / polygon.length,
  };
  const radiusMeters = Math.max(
    ...polygon.map((p) => distanceMeters(center, p)),
  );
  return { center, radiusMeters };
}
