"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import { useAuth } from "@clerk/nextjs";
import { useConvexAuth, useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";

export function ProfileSync({ appType }: { appType: string }) {
  const { isSignedIn } = useAuth();
  // Clerk can report "signed in" before Convex has the token; syncing then
  // fails with "Not authenticated" and the profile is never created.
  const { isAuthenticated } = useConvexAuth();
  const syncProfile = useMutation(api.users.syncProfile);
  const bootstrapFirstSuperAdmin = useMutation(api.users.bootstrapFirstSuperAdmin);
  const syncedRef = useRef(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!isSignedIn) {
      syncedRef.current = false;
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (!isSignedIn || !isAuthenticated || syncedRef.current) {
      return;
    }

    syncedRef.current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    void (async () => {
      try {
        await syncProfile({ appType });
        await bootstrapFirstSuperAdmin().catch(() => undefined);
      } catch {
        syncedRef.current = false;
        timer = setTimeout(() => setRetry((n) => n + 1), 3000);
      }
    })();

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [appType, bootstrapFirstSuperAdmin, isAuthenticated, isSignedIn, retry, syncProfile]);

  return null;
}
