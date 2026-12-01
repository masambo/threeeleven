"use client";

import { useEffect } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  useMap,
} from "react-leaflet";
import type { MiniMapProps } from "./mini-map";

const COLORS = { emergency: "#ef4444", brand: "#2563eb" } as const;

/** Pans to the latest position as a live SOS moves, without re-mounting. */
function FollowPosition({ center }: { center: [number, number] }) {
  const map = useMap();
  const [lat, lng] = center;
  useEffect(() => {
    map.panTo([lat, lng]);
  }, [map, lat, lng]);
  return null;
}

export function MiniMapView({
  accuracyMeters,
  latitude,
  longitude,
  tone = "brand",
  trail,
}: MiniMapProps) {
  const color = COLORS[tone];
  const center: [number, number] = [latitude, longitude];

  return (
    <MapContainer
      attributionControl={false}
      center={center}
      className="h-64 w-full"
      scrollWheelZoom={false}
      zoom={15}
    >
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <FollowPosition center={center} />
      {trail !== undefined && trail.length > 1 ? (
        <Polyline
          pathOptions={{ color, dashArray: "6 6", opacity: 0.8, weight: 3 }}
          positions={trail.map((point) => [point.latitude, point.longitude] as [number, number])}
        />
      ) : null}
      {accuracyMeters !== undefined && accuracyMeters > 0 ? (
        <Circle
          center={center}
          pathOptions={{ color, fillColor: color, fillOpacity: 0.1, opacity: 0.4, weight: 1 }}
          radius={accuracyMeters}
        />
      ) : null}
      <CircleMarker
        center={center}
        pathOptions={{ color: "#ffffff", fillColor: color, fillOpacity: 1, weight: 3 }}
        radius={8}
      />
    </MapContainer>
  );
}
