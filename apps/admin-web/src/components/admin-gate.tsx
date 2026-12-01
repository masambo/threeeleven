"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import { useAuth } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

type AllowedRole = "admin" | "super_admin";

export function AdminGate({
  allowedRoles = ["admin", "super_admin"],
  children,
}: {
  allowedRoles?: AllowedRole[];
  children: ReactNode;
}) {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <DemoAdminGate allowedRoles={allowedRoles}>{children}</DemoAdminGate>;
  }

  return <ClerkAdminGate allowedRoles={allowedRoles}>{children}</ClerkAdminGate>;
}

function DemoAdminGate({
  allowedRoles,
  children,
}: {
  allowedRoles: AllowedRole[];
  children: ReactNode;
}) {
  const profile = useQuery(api.users.current, {});

  if (profile === undefined) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-400">
        Syncing demo admin profile...
      </div>
    );
  }

  const allowed = new Set<string>(allowedRoles);
  if (profile === null || !allowed.has(profile.role)) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-center">
        <p className="text-lg font-semibold text-white">Preparing demo admin</p>
        <p className="max-w-md text-sm text-slate-400">
          Refresh in a moment while the local demo profile is bootstrapped.
        </p>
      </div>
    );
  }

  return children;
}

function ClerkAdminGate({
  allowedRoles,
  children,
}: {
  allowedRoles: AllowedRole[];
  children: ReactNode;
}) {
  const { isLoaded, isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const router = useRouter();
  // No Clerk middleware guards /dashboard, so send signed-out visitors to
  // sign-in instead of leaving them on "Checking session...".
  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.replace("/sign-in");
    }
  }, [isLoaded, isSignedIn, router]);
  const profile = useQuery(
    api.users.current,
    isLoaded && isSignedIn && isAuthenticated ? {} : "skip",
  );

  if (!isLoaded || !isSignedIn || !isAuthenticated) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">
        Checking session...
      </div>
    );
  }

  // null right after sign-in means ProfileSync hasn't created the profile yet.
  if (profile === undefined || profile === null) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">
        Syncing profile...
      </div>
    );
  }

  const allowed = new Set<string>(allowedRoles);
  if (profile === null || !allowed.has(profile.role) || !profile.isActive) {
    return (
      <GateMessage title="Admin access required">
        This console requires an active admin account. Contact a super admin to
        assign the correct role and region.
      </GateMessage>
    );
  }

  // Regional admins work entirely within their region; without one every
  // page would be empty or fail, so explain instead.
  if (profile.role === "admin" && profile.region === undefined) {
    return (
      <GateMessage title="No region assigned yet">
        Your admin account is set up, but a super admin still needs to assign
        you a region. Once they do, this page will load automatically.
      </GateMessage>
    );
  }

  return children;
}

function GateMessage({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-center">
      <p className="text-lg font-semibold text-slate-900">{title}</p>
      <p className="max-w-md text-sm text-slate-600">{children}</p>
    </div>
  );
}
