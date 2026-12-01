"use client";

import dynamic from "next/dynamic";

export type MiniMapProps = {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  trail?: Array<{ latitude: number; longitude: number }>;
  tone?: "emergency" | "brand";
};

const MiniMapView = dynamic(() => import("./mini-map-view").then((module) => module.MiniMapView), {
  loading: () => (
    <div className="grid h-64 place-items-center rounded-lg bg-slate-100 text-sm text-slate-500">
      Loading map…
    </div>
  ),
  ssr: false,
});

/** Small map of one location, optionally with its movement trail. */
export function MiniMap(props: MiniMapProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <MiniMapView {...props} />
      <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <span className="tabular-nums">
          {props.latitude.toFixed(5)}, {props.longitude.toFixed(5)}
          {props.accuracyMeters !== undefined ? ` · ±${Math.round(props.accuracyMeters)} m` : ""}
        </span>
        <a
          className="font-semibold text-blue-600 hover:underline"
          href={`https://www.google.com/maps/dir/?api=1&destination=${props.latitude},${props.longitude}`}
          rel="noreferrer"
          target="_blank"
        >
          Directions
        </a>
      </div>
    </div>
  );
}
