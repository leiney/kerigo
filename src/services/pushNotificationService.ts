import { Capacitor } from '@capacitor/core';
import { PushNotifications, PermissionStatus, Token, ActionPerformed, PushNotificationSchema } from '@capacitor/push-notifications';
import { deviceApi } from '../../lib/api';

export interface DeviceRegistrationResponse {
  message: string;
  token?: string;
  platform?: string;
}

let isInitialized = false;

/**
 * Register FCM push notifications on native mobile devices (Android/iOS)
 * Requests user permissions, retrieves the FCM token, and posts to `/register-device`.
 */
export async function registerPushNotifications(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    console.info('[PushNotifications] Push notifications skipped: Not running on a native device (Android/iOS).');
    return false;
  }

  try {
    // 1. Check current permissions
    let permStatus: PermissionStatus = await PushNotifications.checkPermissions();

    if (permStatus.receive === 'prompt') {
      permStatus = await PushNotifications.requestPermissions();
    }

    if (permStatus.receive !== 'granted') {
      console.warn('[PushNotifications] User denied push notification permissions.');
      return false;
    }

    // 2. Setup listeners if not already done
    if (!isInitialized) {
      setupListeners();
      isInitialized = true;
    }
    // 3. Register device with FCM
    await PushNotifications.register();
    return true;
  } catch (error) {
    console.error('[PushNotifications] Error initializing push notifications:', error);
    return false;
  }
}

/**
 * Configure push notification event listeners
 */
function setupListeners(): void {
  // FCM Token received
  PushNotifications.addListener('registration', async (token: Token) => {
    console.log('[PushNotifications] FCM Token received:', token.value);
    await sendTokenToBackend(token.value);
  });

  // Registration error
  PushNotifications.addListener('registrationError', (error: any) => {
    console.error('[PushNotifications] Error on registration:', error);
  });

  // Notification received while app is in foreground
  PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
    console.log('[PushNotifications] Received in foreground:', notification);
  });

  // User tapped / performed action on notification
  PushNotifications.addListener('pushNotificationActionPerformed', (notification: ActionPerformed) => {
    console.log('[PushNotifications] Action performed:', notification);
    const data = notification.notification.data;
    if (data?.url) {
      window.location.href = data.url;
    }
  });
}

/**
 * Send the FCM token to the backend API endpoint /register-device using deviceApi 
 */
export async function sendTokenToBackend(fcmToken: string): Promise<DeviceRegistrationResponse | null> {
  try {
    const platform = Capacitor.getPlatform(); // 'android' or 'ios'
    const data = await deviceApi.registerDevice({
      token: fcmToken,
      platform,
    });

    console.log('[PushNotifications] Successfully sent FCM token to /register-device backend API:', JSON.stringify(data, null, 2));
    return data;
  } catch (err) {
    console.error('[PushNotifications] Failed to send FCM token to backend API /register-device:', JSON.stringify(err, null, 2));
    return null;
  }
}
