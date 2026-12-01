"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

/** Right-hand panel for a record's details (full screen on phones). */
export function DetailDrawer({
  children,
  footer,
  isOpen,
  onClose,
  subtitle,
  title,
}: {
  children: ReactNode;
  footer?: ReactNode;
  isOpen: boolean;
  onClose: () => void;
  subtitle?: string;
  title: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Latest onClose without re-running effects: callers pass a new function
  // every render, and re-focusing on each render would steal focus from
  // inputs inside the drawer (e.g. while typing notes).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Focus the panel once when it opens, and close on Escape.
  useEffect(() => {
    if (!isOpen) return;
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[950]" role="dialog" aria-modal="true" aria-labelledby="detail-drawer-title">
      <button
        aria-label="Close details"
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]"
        onClick={onClose}
        type="button"
      />
      <div
        className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col bg-white shadow-2xl outline-none"
        ref={panelRef}
        tabIndex={-1}
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900" id="detail-drawer-title">
              {title}
            </h2>
            {subtitle ? <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p> : null}
          </div>
          <button
            aria-label="Close details"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden size={18} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer ? (
          <footer className="border-t border-slate-200 bg-slate-50 px-5 py-4">{footer}</footer>
        ) : null}
      </div>
    </div>
  );
}

export function DetailSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="mb-6">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

/** Label/value rows. Empty values are skipped. */
export function DetailList({ items }: { items: Array<[string, ReactNode | undefined | null]> }) {
  const shown = items.filter(([, value]) => value !== undefined && value !== null && value !== "");
  return (
    <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200">
      {shown.map(([label, value]) => (
        <div className="grid grid-cols-[130px_1fr] gap-3 px-3 py-2.5 text-sm" key={label}>
          <dt className="text-slate-500">{label}</dt>
          <dd className="min-w-0 break-words text-slate-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PhoneLink({ phone }: { phone?: string }) {
  if (!phone) return <span className="text-slate-400">Not provided</span>;
  return (
    <a className="font-semibold text-blue-600 hover:underline" href={`tel:${phone.replace(/\s+/g, "")}`}>
      {phone}
    </a>
  );
}

export function PhotoGrid({ urls }: { urls: string[] }) {
  if (urls.length === 0) {
    return <p className="text-sm text-slate-500">No photos attached.</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {urls.map((url) => (
        <a
          className="block aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
          href={url}
          key={url}
          rel="noreferrer"
          target="_blank"
        >
          {/* User-uploaded files from Convex storage; not optimisable by next/image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="Attached evidence" className="h-full w-full object-cover" src={url} />
        </a>
      ))}
    </div>
  );
}
