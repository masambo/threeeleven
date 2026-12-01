"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Doc } from "@311-security/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { timeAgo } from "@/lib/live-operations-data";

/**
 * Header bell: unread badge plus a dropdown of recent notifications (new SOS
 * alerts, reports awaiting review…). Clicking one marks it read and opens the
 * related page.
 */
export function NotificationBell({
  resolveUrl = (url) => (url.startsWith("/dashboard") ? url : null),
}: {
  /** Maps a notification's link to a page in this console (null = none). */
  resolveUrl?: (actionUrl: string) => string | null;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const unread = useQuery(api.notifications.unreadCount);
  const recent = usePaginatedQuery(
    api.notifications.mine,
    isOpen ? {} : "skip",
    { initialNumItems: 8 },
  );
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);

  // Close when clicking outside or pressing Escape.
  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  const openNotification = (notification: Doc<"notifications">) => {
    if (!notification.isRead) {
      void markRead({ notificationId: notification._id }).catch(() => undefined);
    }
    setIsOpen(false);
    const target = notification.actionUrl ? resolveUrl(notification.actionUrl) : null;
    if (target) {
      router.push(target);
    }
  };

  const badge = unread === undefined || unread === 0 ? null : unread >= 100 ? "99+" : String(unread);

  return (
    <div className="relative" ref={containerRef}>
      <button
        aria-expanded={isOpen}
        aria-label={badge ? `Notifications, ${badge} unread` : "Notifications"}
        className="relative grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-blue-300 hover:text-blue-600"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <Bell aria-hidden size={17} />
        {badge ? (
          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {badge}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <div className="absolute right-0 top-11 z-[800] w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">Notifications</p>
            {badge ? (
              <button
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                onClick={() => void markAllRead({}).catch(() => undefined)}
                type="button"
              >
                Mark all read
              </button>
            ) : null}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {recent.status === "LoadingFirstPage" ? (
              <li className="px-4 py-6 text-center text-sm text-slate-500">Loading…</li>
            ) : recent.results.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-slate-500">
                You&apos;re all caught up.
              </li>
            ) : (
              recent.results.map((notification) => (
                <li key={notification._id}>
                  <button
                    className={`flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50 ${
                      notification.isRead ? "" : "bg-blue-50/50"
                    }`}
                    onClick={() => openNotification(notification)}
                    type="button"
                  >
                    <span
                      aria-hidden
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        notification.isRead ? "bg-transparent" : "bg-blue-600"
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900">
                        {notification.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-600">
                        {notification.message}
                      </span>
                      <span className="mt-1 block text-[11px] text-slate-400">
                        {timeAgo(notification._creationTime)}
                      </span>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
