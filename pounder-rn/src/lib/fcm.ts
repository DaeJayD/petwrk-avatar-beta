import messaging, { getMessaging, getToken } from '@react-native-firebase/messaging';
import { getApp } from '@react-native-firebase/app';
import { PermissionsAndroid, Platform, Linking, Alert } from 'react-native';
import apiClient from './api';
import { toastUtils } from './utils';
import { useEffect } from 'react';
import * as Notifications from "expo-notifications";
import { navigate, navigationRef } from '@/navigation/RootNavigator';

Notifications.setNotificationHandler({
  handleNotification: async () => {
    return {
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true, 
      shouldShowList: true  
    };
  },
});

/**
 * Android default channel
 */
export async function createDefaultChannel() {
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Default',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#FF231F7C',
  });
}

/**
 * Opens the app system settings so user can enable notifications manually.
 */
async function openSystemSettings() {
  Alert.alert(
    'Enable Notifications',
    'To receive notifications, please enable them in your app settings.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ],
  );
}

/**
 * Requests notification permission for iOS and Android 13+
 */
export async function requestUserPermission() {
  try {
    let permissionGranted = false;

    // Android 13+
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      const androidStatus = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );

      permissionGranted = androidStatus === PermissionsAndroid.RESULTS.GRANTED;
    }

    // iOS
    if (Platform.OS === 'ios') {
      const authStatus = await messaging().requestPermission();
      permissionGranted =
        authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
        authStatus === messaging.AuthorizationStatus.PROVISIONAL;
    }

    if (!permissionGranted) {
      toastUtils.error('Notification permission denied');
      return false;
    }

    console.log('Notifications enabled');
    return true;
  } catch (error) {
    console.error('Notification permission error:', error);
    return false;
  }
}

/**
 * Get the FCM token
 */
async function getFCMToken(retries = 3, delayMs = 2000) {
  try {
    const messaging = getMessaging(getApp());
    const token = await getToken(messaging);
    // console.log('FCM token:', token);
    return token;
  } catch (err) {
    console.warn(`FCM token fetch failed: ${err}`);
    if (retries > 0) {
      await new Promise(res => setTimeout(res, delayMs));
      return getFCMToken(retries - 1, delayMs);
    } else {
      throw err;
    }
  }
}

/**
 * Register device token on backend
 */
export async function registerDeviceToken(): Promise<boolean> {
  try {

    const token = await getFCMToken();
    if (!token) {
      console.log('FCM token not available. Notifications may be blocked.');
      // await openSystemSettings();
      return false;
    }

    await apiClient.post('/fcm/register-device/', {
      token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
    });
    // console.log('Device registered successfully!');
    return true;
  } catch (error) {
    console.error('Failed to register device token:', error);
    return false;
  }
}

/**
 * Handle showing notification when app is in foreground.
 */
export function unreadMessageListener(
  callback: (message: any) => void,
  show = false
) {
  return messaging().onMessage(async (remoteMessage) => {
    callback(remoteMessage);

    if (show) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: remoteMessage.notification?.title || 'New Message',
          body: remoteMessage.notification?.body || '',
          data: remoteMessage.data
        },
        trigger: null,
      });
    }
  });
}

/**
 * Handle when notification is tap.
 */
export function useNotificationHandler() {
  useEffect(() => {
    if (process.env.EXPO_PUBLIC_PETS_PREVIEW === '1') return;
    // Foreground / background
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const request = response.notification.request;

        const rawId = request.content.data?.conversation_id ||
          ('payload' in (request.trigger || {})
            ? (request.trigger as any).payload?.conversation_id
            : undefined);
        const conversationId =
          rawId && Number.isInteger(Number(rawId)) && Number(rawId) > 0
            ? Number(rawId)
            : null;

        if (conversationId) {
          navigate("Main", {screen: "Messages", params: { conversation: conversationId }});
        }
      }
    );

    // App is not open yet
    async function handleInitialNotification() {
      const lastResponse = await Notifications.getLastNotificationResponseAsync();
      const request = lastResponse?.notification.request;

      const rawId = request?.content.data?.conversation_id ||
        ('payload' in (request?.trigger || {})
          ? (request?.trigger as any).payload?.conversation_id
          : undefined);
      const conversationId =
        rawId && Number.isInteger(Number(rawId)) && Number(rawId) > 0
          ? Number(rawId)
          : null;

      const waitForNavigation = setInterval(() => {
        if (navigationRef.isReady() && conversationId) {
          clearInterval(waitForNavigation);
            navigate("Main", {screen: "Messages", params: { conversation: conversationId }});
        }
      }, 50);
    }

    handleInitialNotification();

    return () => {
      subscription.remove();
    };
  }, []);
}

/**
 * Background message handler
 */
export function setupBackgroundHandler() {
  messaging().setBackgroundMessageHandler(async remoteMessage => {
    console.log('Background message received:',JSON.stringify(remoteMessage, null, 2));
  });
}

export function foregroundNotificationHandler() {
  messaging().onMessage(async (remoteMessage) => {
    const { title, body, conversation_id, sender_id, message_id, type } : any = remoteMessage.data;

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data: {
          type,
          conversation_id,
          sender_id,
          message_id,
        },
      },
      trigger: null,
    });
  });
}
