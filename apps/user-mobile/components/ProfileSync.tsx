import { api } from '@311-security/backend/convex/_generated/api';
import { useAuth, useUser } from '@clerk/expo';
import { useConvexAuth, useMutation } from 'convex/react';
import { useEffect, useRef, useState } from 'react';

const clerkConfigured = Boolean(process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY);

export function ProfileSync({ appType }: { appType: string }) {
  if (clerkConfigured) {
    return <ClerkProfileSync appType={appType} />;
  }

  return <DemoProfileSync appType={appType} />;
}

function DemoProfileSync({ appType }: { appType: string }) {
  const syncProfile = useMutation(api.users.syncProfile);
  const syncedRef = useRef(false);

  useEffect(() => {
    if (syncedRef.current) {
      return;
    }

    syncedRef.current = true;

    void syncProfile({ appType }).catch(() => {
      syncedRef.current = false;
    });
  }, [appType, syncProfile]);

  return null;
}

function ClerkProfileSync({ appType }: { appType: string }) {
  const syncProfile = useMutation(api.users.syncProfile);
  const { isSignedIn } = useAuth();
  // Clerk can report "signed in" before Convex has the token; syncing then
  // fails with "Not authenticated" and the profile is never created.
  const { isAuthenticated } = useConvexAuth();
  const { user } = useUser();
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

    void syncProfile({
      appType,
      fullName: user?.fullName ?? undefined,
      profileImageUrl: user?.imageUrl ?? undefined,
    }).catch(() => {
      syncedRef.current = false;
      timer = setTimeout(() => setRetry((n) => n + 1), 3000);
    });

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [appType, isAuthenticated, isSignedIn, retry, syncProfile, user?.fullName, user?.imageUrl]);

  return null;
}
