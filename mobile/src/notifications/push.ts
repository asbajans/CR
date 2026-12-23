import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { clinicApi } from '@/api/client';
import i18n from '@/i18n';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

let cachedPushToken: string | null = null;

export async function registerDevicePushToken(): Promise<string | null> {
  if (!Device.isDevice) return null;

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Okliva Bildirimleri',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#7C9BFF',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ||
      (Constants as any).easConfig?.projectId ||
      undefined;

    const tokenData = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const expoPushToken = tokenData.data;
    if (!expoPushToken) return null;

    cachedPushToken = expoPushToken;

    await clinicApi.post('/notifications/devices', {
      expoPushToken,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      deviceName: Device.modelName || Device.deviceName || undefined,
      appVersion: Constants.expoConfig?.version || '1.0.0',
      locale: i18n.language || 'tr',
    });

    return expoPushToken;
  } catch (err) {
    console.warn('[push] kayıt başarısız:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function unregisterDevicePushToken(): Promise<void> {
  if (!cachedPushToken) return;
  const token = cachedPushToken;
  cachedPushToken = null;
  await clinicApi
    .delete('/notifications/devices', { data: { expoPushToken: token } })
    .catch(() => {});
}

export function resolveNotificationRoute(data?: Record<string, any> | null): string {
  const screen = String(data?.screen || '').toLowerCase();
  if (screen === 'chat' && data?.conversationId) return `/chat/${String(data.conversationId)}`;
  if (screen === 'call' && data?.callId) return `/call/${String(data.callId)}`;
  if (screen === 'lead' && data?.leadId) return `/lead/${String(data.leadId)}`;
  if (screen === 'patient' && data?.patientId) return `/patient/${String(data.patientId)}`;
  if (screen === 'chat' || screen === 'inbox') return '/(tabs)/inbox';
  if (screen === 'call' || screen === 'calls') return '/(tabs)/inbox';
  if (screen === 'lead' || screen === 'leads') return '/(tabs)/leads';
  if (screen === 'patient' || screen === 'patients') return '/(tabs)/patients';
  if (screen === 'payments' || screen === 'payment') return '/(tabs)/payments';
  return '/(tabs)/today';
}
