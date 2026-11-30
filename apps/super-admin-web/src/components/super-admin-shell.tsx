"use client";

import { UserButton } from "@clerk/nextjs";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { ConvexStatus } from "@/app/ConvexStatus";
import { ToastProvider } from "@/components/operations/toast";
import { superAdminNavItems } from "@/lib/super-admin-nav";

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
            className={`flex h-10 items-center gap-3 rounded-md px-3 text-sm font-semibold transition ${
              isActive
                ? "bg-[var(--color-operations-panel-subtle)] text-[var(--color-brand)]"
                : "text-slate-300 hover:bg-[var(--color-operations-panel-subtle)] hover:text-white"
            }`}
            href={item.href}
            key={item.href}
            onClick={onNavigate}
          >
            <Icon aria-hidden size={17} />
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
      <p className="text-xs font-bold uppercase text-[var(--color-brand)]">
        3:11 Security
      </p>
      <h1 className="mt-1 text-xl font-semibold">Super Admin</h1>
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
      <main className="min-h-screen bg-[var(--color-operations-bg)] p-4 text-[var(--color-app-foreground)] lg:p-6">
        <div className="grid min-h-[calc(100vh-32px)] overflow-hidden rounded-lg border border-[var(--color-operations-border)] bg-[#061927] lg:min-h-[calc(100vh-48px)] lg:grid-cols-[244px_1fr]">
          <aside className="hidden border-r border-[var(--color-operations-border)] bg-[var(--color-operations-panel)] p-5 lg:block">
            <div className="mb-8">
              <Brand />
            </div>
            <nav className="flex flex-col gap-1">
              <NavLinks pathname={pathname} />
            </nav>
          </aside>

          <section className="flex min-w-0 flex-col">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--color-operations-border)] bg-[var(--color-operations-panel)] px-4 lg:px-6">
              <div className="flex items-center gap-3">
                <button
                  aria-expanded={isMenuOpen}
                  aria-label="Open navigation menu"
                  className="grid h-9 w-9 place-items-center rounded-md border border-[var(--color-operations-border)] text-slate-300 transition hover:text-white lg:hidden"
                  onClick={() => setMenuOpenedAt(pathname)}
                  type="button"
                >
                  <Menu aria-hidden size={18} />
                </button>
                <ConvexStatus />
              </div>
              <UserButton />
            </div>
            <div className="flex-1 overflow-auto p-4 lg:p-6">{children}</div>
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
              className="absolute inset-0 bg-black/60"
              onClick={() => setMenuOpenedAt(null)}
              type="button"
            />
            <nav className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-1 border-r border-[var(--color-operations-border)] bg-[var(--color-operations-panel)] p-5">
              <div className="mb-6 flex items-start justify-between">
                <Brand />
                <button
                  aria-label="Close navigation menu"
                  className="grid h-9 w-9 place-items-center rounded-md text-slate-300 hover:text-white"
                  onClick={() => setMenuOpenedAt(null)}
                  type="button"
                >
                  <X aria-hidden size={18} />
                </button>
              </div>
              <NavLinks
                onNavigate={() => setMenuOpenedAt(null)}
                pathname={pathname}
              />
            </nav>
          </div>
        ) : null}
      </main>
    </ToastProvider>
  );
}
