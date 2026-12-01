"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import { useAuth } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import type { ReactNode } from "react";

export function SuperAdminGate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const profile = useQuery(
    api.users.current,
    isLoaded && isSignedIn && isAuthenticated ? {} : "skip",
  );

  if (!isLoaded || !isSignedIn || !isAuthenticated) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-400">
        Checking session...
      </div>
    );
  }

  // null right after sign-in means ProfileSync hasn't created the profile yet.
  if (profile === undefined || profile === null) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-400">
        Syncing profile...
      </div>
    );
  }

  if (profile === null || profile.role !== "super_admin") {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-center">
        <p className="text-lg font-semibold text-slate-900">Super admin required</p>
        <p className="max-w-md text-sm text-slate-600">
          Only accounts whose email is listed in SUPER_ADMIN_BOOTSTRAP_EMAILS on
          the Convex deployment are promoted automatically. Sign in with a
          listed, verified email, or ask an existing super admin.
        </p>
      </div>
    );
  }

  return children;
}
