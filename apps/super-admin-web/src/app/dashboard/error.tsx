"use client"; // Error boundaries must be Client Components

import { AlertTriangle, RotateCw } from "lucide-react";
import { useEffect } from "react";
import { errorMessage } from "@/components/operations/toast";

export default function DashboardError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-3 rounded-lg border border-red-500/40 bg-[var(--color-operations-panel)] p-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-red-500/10 text-red-400">
        <AlertTriangle aria-hidden size={22} />
      </span>
      <h2 className="text-lg font-semibold text-white">This page couldn&apos;t load</h2>
      <p className="text-sm text-slate-300">{errorMessage(error)}</p>
      <button
        className="mt-2 inline-flex h-10 items-center gap-2 rounded-md bg-[var(--color-brand)] px-4 text-sm font-bold text-[#03111d] transition hover:opacity-90"
        onClick={() => unstable_retry()}
        type="button"
      >
        <RotateCw aria-hidden size={16} />
        Try again
      </button>
    </div>
  );
}
