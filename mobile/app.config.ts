import type { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Okliva',
  slug: 'okliva-mobile',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'okliva',
  userInterfaceStyle: 'dark',
  backgroundColor: '#070B14',
  splash: {
    backgroundColor: '#070B14',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'tr.com.okliva.mobile',
    infoPlist: {
      NSCameraUsageDescription: 'Klinik QR kodunu okutmak için kamera izni gereklidir.',
      NSMicrophoneUsageDescription: 'Uygulama içi santral aramaları için mikrofon izni gereklidir.',
      NSFaceIDUsageDescription: 'Okliva uygulamasına hızlı ve güvenli giriş için Face ID kullanılır.',
      UIBackgroundModes: ['audio', 'voip', 'remote-notification'],
    },
  },
  android: {
    package: 'tr.com.okliva.mobile',
    backgroundColor: '#070B14',
    adaptiveIcon: {
      backgroundColor: '#070B14',
    },
    permissions: [
      'CAMERA',
      'RECORD_AUDIO',
      'POST_NOTIFICATIONS',
      'USE_BIOMETRIC',
      'USE_FINGERPRINT',
    ],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-localization',
    [
      'expo-camera',
      {
        cameraPermission: 'Klinik QR kodunu okutmak için kamera izni gereklidir.',
      },
    ],
    [
      'expo-notifications',
      {
        color: '#7C9BFF',
      },
    ],
    [
      'expo-local-authentication',
      {
        faceIDPermission: 'Okliva uygulamasına hızlı giriş için Face ID kullanılır.',
      },
    ],
  ],
  experiments: {
    typedRoutes: false,
  },
  extra: {
    oklivaHubUrl: process.env.EXPO_PUBLIC_OKLIVA_HUB_URL || 'https://okliva.com.tr/api/v1',
  },
});
