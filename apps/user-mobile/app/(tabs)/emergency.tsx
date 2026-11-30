import { styles } from '@/lib/styles';
import { getCurrentLocation, hasBackgroundPermission, requestBackgroundPermission } from '@/lib/location';
import { colors } from '@/lib/theme';
import { api } from '@311-security/backend/convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

type EmergencyType = 'panic' | 'medical' | 'fire' | 'crime_in_progress';

/** Explains why we need "Always" access before the OS prompt appears. */
function askForLiveTracking(): Promise<void> {
  return new Promise((resolve) => {
    Alert.alert(
      'Keep sharing if your screen locks?',
      'Allow location "Always" so responders can keep following your live location while your phone is in your pocket. It is only used during an active SOS and for danger-zone warnings.',
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve() },
        {
          text: 'Allow',
          onPress: () => {
            void requestBackgroundPermission().finally(resolve);
          },
        },
      ],
      { cancelable: false },
    );
  });
}

function secondsAgo(timestamp: number, now: number) {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  return seconds < 60 ? `${seconds}s ago` : `${Math.round(seconds / 60)} min ago`;
}

export default function EmergencyScreen() {
  const triggerAlert = useMutation(api.emergencyAlerts.trigger);
  const markSafe = useMutation(api.emergencyAlerts.markSafe);
  const activeAlert = useQuery(api.emergencyAlerts.myActive);
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!activeAlert) return;
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, [activeAlert]);

  const handleTrigger = async (type: EmergencyType) => {
    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      // Send the alert as fast as possible; live tracking refines it after.
      const currentLocation = await getCurrentLocation({ precise: true });
      await triggerAlert({
        type,
        description: description.trim() || undefined,
        locationDescription: location.trim() || undefined,
        latitude: currentLocation?.latitude,
        longitude: currentLocation?.longitude,
        accuracy: currentLocation?.accuracy,
      });
      setDescription('');

      if (currentLocation && !(await hasBackgroundPermission())) {
        await askForLiveTracking();
      }

      Alert.alert(
        'Emergency sent',
        currentLocation
          ? 'Responders have been notified and can see your live location.'
          : 'Responders have been notified, but location permission was not granted. Describe where you are in the details.',
      );
    } catch (error) {
      Alert.alert('Emergency failed', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkSafe = () => {
    if (!activeAlert) return;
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
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>Emergency</Text>
      <Text style={styles.title}>Immediate help</Text>

      {activeAlert ? (
        <View
          style={{
            backgroundColor: colors.dangerBg,
            borderColor: colors.danger,
            borderRadius: 12,
            borderWidth: 1,
            gap: 6,
            padding: 16,
          }}
        >
          <Text style={{ color: colors.danger, fontSize: 16, fontWeight: '700' }}>
            ● SOS active — sharing live location
          </Text>
          <Text style={{ color: colors.textPrimary }}>
            Status: {activeAlert.status.replace(/_/g, ' ')}
          </Text>
          <Text style={{ color: colors.textSecondary }}>
            {activeAlert.lastLocationAt
              ? `Last location sent ${secondsAgo(activeAlert.lastLocationAt, now)}` +
                (activeAlert.locationAccuracy
                  ? ` (±${Math.round(activeAlert.locationAccuracy)} m)`
                  : '')
              : 'Waiting for GPS fix…'}
          </Text>
          <Pressable onPress={handleMarkSafe} style={[styles.primaryButton, { marginTop: 8 }]}>
            <Text style={styles.primaryButtonText}>I'm safe — stop sharing</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.body}>
          Trigger an emergency alert. Regional responders will be notified and can follow your live
          location until the alert is closed.
        </Text>
      )}

      <TextInput
        multiline
        onChangeText={setDescription}
        placeholder="Optional details"
        placeholderTextColor="#94a3b8"
        style={styles.input}
        value={description}
      />
      <TextInput
        onChangeText={setLocation}
        placeholder="Landmark or address (optional)"
        placeholderTextColor="#94a3b8"
        style={styles.input}
        value={location}
      />

      <Pressable disabled={isSubmitting} onPress={() => void handleTrigger('panic')} style={styles.emergencyButton}>
        <Text style={styles.primaryButtonText}>{isSubmitting ? 'Sending...' : 'Panic SOS'}</Text>
      </Pressable>
      <Pressable disabled={isSubmitting} onPress={() => void handleTrigger('medical')} style={styles.primaryButton}>
        <Text style={styles.primaryButtonText}>Medical emergency</Text>
      </Pressable>
      <Pressable disabled={isSubmitting} onPress={() => void handleTrigger('fire')} style={styles.primaryButton}>
        <Text style={styles.primaryButtonText}>Fire emergency</Text>
      </Pressable>
      <Pressable disabled={isSubmitting} onPress={() => void handleTrigger('crime_in_progress')} style={styles.primaryButton}>
        <Text style={styles.primaryButtonText}>Crime in progress</Text>
      </Pressable>
    </ScrollView>
  );
}
