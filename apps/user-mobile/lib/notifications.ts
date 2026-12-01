import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const SAFETY_CHANNEL_ID = 'safety-alerts';

let configured = false;

/** Show local alerts even while the app is open. Safe to call repeatedly. */
export async function configureNotifications() {
  if (configured) {
    return;
  }
  configured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(SAFETY_CHANNEL_ID, {
      name: 'Safety alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/** Immediately shows a notification on this phone. Never throws. */
export async function showLocalNotification(title: string, body: string) {
  try {
    await configureNotifications();
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: true },
      trigger: Platform.OS === 'android' ? { channelId: SAFETY_CHANNEL_ID } : null,
    });
  } catch {
    // Notifications are best effort; the in-app notification list still has it.
  }
}
