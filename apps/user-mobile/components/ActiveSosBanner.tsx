/**
 * Shown while the user has an active SOS: confirms live location sharing,
 * shows how fresh the last GPS fix is, and lets them mark themselves safe
 * (which closes the alert and stops tracking — see SosTracker).
 */
import { colors, radii, spacing } from '@/lib/theme';
import { api } from '@311-security/backend/convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

function secondsAgo(timestamp: number, now: number) {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  return seconds < 60 ? `${seconds}s ago` : `${Math.round(seconds / 60)} min ago`;
}

export function ActiveSosBanner() {
  const activeAlert = useQuery(api.emergencyAlerts.myActive);
  const markSafe = useMutation(api.emergencyAlerts.markSafe);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!activeAlert) return;
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, [activeAlert]);

  if (!activeAlert) {
    return null;
  }

  const confirmSafe = () => {
    Alert.alert('Mark yourself safe?', 'This closes your SOS and stops sharing your live location.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: "I'm safe",
        onPress: () => {
          void markSafe({ alertId: activeAlert._id }).catch((error: unknown) =>
            Alert.alert('Could not update', error instanceof Error ? error.message : 'Try again.'),
          );
        },
      },
    ]);
  };

  return (
    <View accessibilityRole="alert" style={styles.banner}>
      <Text style={styles.title}>● SOS active — sharing live location</Text>
      <Text style={styles.body}>Status: {activeAlert.status.replace(/_/g, ' ')}</Text>
      <Text style={styles.meta}>
        {activeAlert.lastLocationAt
          ? `Last location sent ${secondsAgo(activeAlert.lastLocationAt, now)}` +
            (activeAlert.locationAccuracy ? ` (±${Math.round(activeAlert.locationAccuracy)} m)` : '')
          : 'Waiting for GPS fix…'}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={confirmSafe}
        style={({ pressed }) => [styles.button, pressed ? styles.buttonPressed : null]}
      >
        <Text style={styles.buttonText}>I'm safe — stop sharing</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.danger,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: 4,
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  title: { color: colors.danger, fontSize: 16, fontWeight: '700' },
  body: { color: colors.textPrimary },
  meta: { color: colors.textSecondary },
  button: {
    alignItems: 'center',
    backgroundColor: colors.danger,
    borderRadius: radii.md,
    marginTop: spacing.sm,
    paddingVertical: 12,
  },
  buttonPressed: { opacity: 0.85 },
  buttonText: { color: colors.textInverse, fontSize: 15, fontWeight: '700' },
});
