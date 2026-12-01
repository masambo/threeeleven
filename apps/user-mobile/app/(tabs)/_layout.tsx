import { DangerZoneMonitor } from '@/components/DangerZoneMonitor';
import { LocationProvider } from '@/components/LocationProvider';
import { SosTracker } from '@/components/SosTracker';
import { stopGeofences } from '@/lib/geofencing';
import { stopSosTracking } from '@/lib/sosTracking';
import { useAuth } from '@clerk/expo';
import { Tabs } from 'expo-router';
import { useEffect } from 'react';

const clerkConfigured = Boolean(process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY);

/** Background location work belongs to the signed-in user; stop it on sign-out. */
function StopTrackingOnSignOut() {
  const { isLoaded, isSignedIn } = useAuth();

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      void stopSosTracking();
      void stopGeofences();
    }
  }, [isLoaded, isSignedIn]);

  return null;
}

export default function TabsLayout() {
  return (
    <LocationProvider>
      {/* Only mounted with Clerk: useAuth needs its provider. */}
      {clerkConfigured ? <StopTrackingOnSignOut /> : null}
      <SosTracker />
      <DangerZoneMonitor />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: { display: 'none' },
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="report" />
        <Tabs.Screen name="notifications" />
        <Tabs.Screen name="profile" />
        <Tabs.Screen name="alerts" />
        <Tabs.Screen name="emergency" />
        <Tabs.Screen name="missing" />
        <Tabs.Screen name="stolen" />
        <Tabs.Screen name="serial-scanner" />
        <Tabs.Screen name="wanted" />
        <Tabs.Screen name="my-reports" />
      </Tabs>
    </LocationProvider>
  );
}
