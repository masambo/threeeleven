"use client";

import { UserButton } from "@clerk/nextjs";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { ConnectionStatus } from "@/components/operations/connection-status";
import { NotificationBell } from "@/components/operations/notification-bell";
import { ToastProvider } from "@/components/operations/toast";
import { adminNavItems } from "@/lib/operations-data";

function NavLinks({
  onNavigate,
  pathname,
}: {
  onNavigate?: () => void;
  pathname: string;
}) {
  return (
    <>
      {adminNavItems.map((item) => {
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
              className={
                isActive
                  ? "text-blue-600"
                  : "text-slate-400 group-hover:text-slate-600"
              }
              size={18}
            />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

export function OperationsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // The mobile menu is open only on the page it was opened from, so it
  // closes by itself after navigating.
  const [menuOpenedAt, setMenuOpenedAt] = useState<string | null>(null);
  const isMenuOpen = menuOpenedAt === pathname;
  const setIsMenuOpen = (open: boolean) =>
    setMenuOpenedAt(open ? pathname : null);

  const activeNav = adminNavItems.find((item) =>
    item.href === "/dashboard"
      ? pathname === item.href
      : pathname.startsWith(item.href),
  );

  return (
    <ToastProvider>
      <main className="min-h-screen bg-slate-50 text-slate-900">
        {isMenuOpen ? (
          <div
            className="fixed inset-0 z-[900] lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
          >
            <button
              aria-label="Close navigation menu"
              className="absolute inset-0 bg-slate-900/40"
              onClick={() => setIsMenuOpen(false)}
              type="button"
            />
            <nav className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-0.5 bg-white p-5 shadow-xl">
              <div className="mb-6 flex items-center justify-between">
                <Logo size="md" />
                <button
                  aria-label="Close navigation menu"
                  className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                  onClick={() => setIsMenuOpen(false)}
                  type="button"
                >
                  <X aria-hidden size={18} />
                </button>
              </div>
              <NavLinks pathname={pathname} />
            </nav>
          </div>
        ) : null}
        <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[256px_1fr]">
          {/* ── Sidebar ── */}
          <aside className="hidden border-r border-slate-200 bg-white p-5 lg:flex lg:flex-col">
            <Link className="mb-8 block" href="/dashboard">
              <Logo size="md" />
            </Link>

            <nav className="flex flex-1 flex-col gap-0.5">
              <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Operations
              </p>
              <NavLinks pathname={pathname} />
            </nav>

            <div className="mt-4">
              <ConnectionStatus variant="card" />
            </div>
          </aside>

          {/* ── Main column ── */}
          <section className="flex min-w-0 flex-col">
            {/* Top bar */}
            <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
              <div className="flex min-w-0 items-center gap-4">
                <button
                  aria-expanded={isMenuOpen}
                  aria-label="Open navigation menu"
                  className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-blue-300 hover:text-blue-600 lg:hidden"
                  onClick={() => setIsMenuOpen(true)}
                  type="button"
                >
                  <Menu aria-hidden size={18} />
                </button>
                <div className="lg:hidden">
                  <Logo showText={false} size="sm" />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <ConnectionStatus />
                <NotificationBell />
                <div className="h-8 w-px bg-slate-200" />
                {process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
                  <UserButton
                    appearance={{
                      elements: {
                        avatarBox: "h-9 w-9 ring-2 ring-blue-100",
                      },
                    }}
                  />
                ) : (
                  <div className="grid h-9 w-9 place-items-center rounded-full bg-blue-600 text-xs font-black text-white ring-2 ring-blue-100">
                    DA
                  </div>
                )}
              </div>
            </header>

            {/* Page title strip */}
            {activeNav ? (
              <div className="hidden border-b border-slate-200 bg-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400 md:block">
                <span>3:11 Command</span>
                <span className="mx-2 text-slate-300">/</span>
                <span className="text-blue-600">{activeNav.label}</span>
              </div>
            ) : null}

            <div className="flex-1 overflow-auto px-4 py-6 lg:px-8 lg:py-8">
              {children}
            </div>
          </section>
        </div>
      </main>
    </ToastProvider>
  );
}
