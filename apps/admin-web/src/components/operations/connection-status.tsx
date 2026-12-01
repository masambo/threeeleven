"use client";

import { useConvexConnectionState } from "convex/react";

type Health = "online" | "reconnecting" | "connecting";

function useHealth(): Health {
  const state = useConvexConnectionState();
  if (state.isWebSocketConnected) return "online";
  return state.hasEverConnected ? "reconnecting" : "connecting";
}

const LABELS: Record<Health, { short: string; detail: string; dot: string }> = {
  online: {
    short: "Live",
    detail: "Connected. Updates appear in real time.",
    dot: "bg-green-500",
  },
  reconnecting: {
    short: "Reconnecting",
    detail: "Connection lost. Data may be out of date until it reconnects.",
    dot: "bg-amber-500 animate-pulse",
  },
  connecting: {
    short: "Connecting",
    detail: "Connecting to the live data service…",
    dot: "bg-slate-400 animate-pulse",
  },
};

/** Real connection state of the live data service (not a fixed label). */
export function ConnectionStatus({ variant = "pill" }: { variant?: "pill" | "card" }) {
  const health = useHealth();
  const label = LABELS[health];

  if (variant === "card") {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3" role="status">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${label.dot}`} />
          <p className="text-xs font-semibold text-slate-700">
            {health === "online" ? "Live data connected" : label.short}
          </p>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{label.detail}</p>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-xs font-semibold sm:px-3 ${
        health === "online"
          ? "border-green-200 bg-green-50 text-green-700"
          : health === "reconnecting"
            ? "border-amber-200 bg-amber-50 text-amber-700"
            : "border-slate-200 bg-slate-50 text-slate-600"
      }`}
      role="status"
      title={label.detail}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${label.dot}`} />
      {/* Dot only on phones, where the header is tight; text stays for screen readers. */}
      <span className="sr-only sm:not-sr-only">{label.short}</span>
    </div>
  );
}
