"use client";

import { UserButton } from "@clerk/nextjs";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { ConnectionStatus } from "@/components/operations/connection-status";
import { NotificationBell } from "@/components/operations/notification-bell";
import { ToastProvider } from "@/components/operations/toast";
import { superAdminNavItems } from "@/lib/super-admin-nav";

/** Notification links are written for the regional console; map the ones we have. */
function resolveNotificationUrl(actionUrl: string): string | null {
  if (actionUrl.startsWith("/dashboard/emergency")) return "/dashboard/emergencies";
  return null;
}

function NavLinks({
  onNavigate,
  pathname,
}: {
  onNavigate?: () => void;
  pathname: string;
}) {
  return (
    <>
      {superAdminNavItems.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === "/dashboard"
            ? pathname === item.href
            : pathname.startsWith(item.href);

        return (
          <Link
            aria-current={isActive ? "page" : undefined}
            className={`group flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${
              isActive
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
            href={item.href}
            key={item.href}
            onClick={onNavigate}
          >
            <Icon
              aria-hidden
              className={isActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600"}
              size={18}
            />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

function Brand() {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600">
        3:11 Security
      </p>
      <p className="mt-1 text-xl font-semibold text-slate-900">Super Admin</p>
    </div>
  );
}

export function SuperAdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // Open only on the page it was opened from, so navigating closes it.
  const [menuOpenedAt, setMenuOpenedAt] = useState<string | null>(null);
  const isMenuOpen = menuOpenedAt === pathname;

  return (
    <ToastProvider>
      <main className="min-h-screen bg-slate-50 text-slate-900">
        <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[244px_1fr]">
          <aside className="hidden border-r border-slate-200 bg-white p-5 lg:flex lg:flex-col">
            <Link className="mb-8 block" href="/dashboard">
              <Brand />
            </Link>
            <nav className="flex flex-1 flex-col gap-0.5">
              <NavLinks pathname={pathname} />
            </nav>
            <div className="mt-4">
              <ConnectionStatus variant="card" />
            </div>
          </aside>

          <section className="flex min-w-0 flex-col">
            <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:px-6">
              <div className="flex items-center gap-3">
                <button
                  aria-expanded={isMenuOpen}
                  aria-label="Open navigation menu"
                  className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-blue-300 hover:text-blue-600 lg:hidden"
                  onClick={() => setMenuOpenedAt(pathname)}
                  type="button"
                >
                  <Menu aria-hidden size={18} />
                </button>
                <span className="text-sm font-semibold text-slate-900 lg:hidden">Super Admin</span>
              </div>
              <div className="flex items-center gap-3">
                <ConnectionStatus />
                <NotificationBell resolveUrl={resolveNotificationUrl} />
                <div className="h-8 w-px bg-slate-200" />
                <UserButton
                  appearance={{ elements: { avatarBox: "h-9 w-9 ring-2 ring-blue-100" } }}
                />
              </div>
            </header>
            <div className="flex-1 overflow-auto px-4 py-6 lg:px-8 lg:py-8">{children}</div>
          </section>
        </div>

        {isMenuOpen ? (
          <div
            aria-label="Navigation"
            aria-modal="true"
            className="fixed inset-0 z-[900] lg:hidden"
            role="dialog"
          >
            <button
              aria-label="Close navigation menu"
              className="absolute inset-0 bg-slate-900/40"
              onClick={() => setMenuOpenedAt(null)}
              type="button"
            />
            <nav className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-0.5 bg-white p-5 shadow-xl">
              <div className="mb-6 flex items-start justify-between">
                <Brand />
                <button
                  aria-label="Close navigation menu"
                  className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                  onClick={() => setMenuOpenedAt(null)}
                  type="button"
                >
                  <X aria-hidden size={18} />
                </button>
              </div>
              <NavLinks onNavigate={() => setMenuOpenedAt(null)} pathname={pathname} />
            </nav>
          </div>
        ) : null}
      </main>
    </ToastProvider>
  );
}
