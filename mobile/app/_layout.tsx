import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { useVoipStore } from '@/store/voipStore';
import { registerDevicePushToken, resolveNotificationRoute } from '@/notifications/push';
import { LoadingView } from '@/components/ui';
import { SoftphoneOverlay } from '@/components/SoftphoneOverlay';
import { DialerSheet } from '@/components/DialerSheet';
import { colors } from '@/theme/tokens';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function RootNavigator() {
  const router = useRouter();
  const segments = useSegments();
  const { hydrated, clinic, token, hydrate, refreshSession } = useAuthStore();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && useAuthStore.getState().clinic) {
        void refreshSession();
      }
    });
    return () => sub.remove();
  }, [refreshSession]);

  useEffect(() => {
    if (!token) {
      void useVoipStore.getState().shutdownVoip();
      return;
    }
    void registerDevicePushToken();
    void useVoipStore.getState().initVoip();
  }, [token]);

  useEffect(() => {
    const receivedSub = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });
    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, any> | undefined;
      const target = resolveNotificationRoute(data);
      router.push(target as any);
    });
    return () => {
      receivedSub.remove();
      responseSub.remove();
    };
  }, [router]);

  useEffect(() => {
    if (!hydrated) return;
    const segs: string[] = segments;
    const first = segs[0];
    // Allow deep link handler route to run freely
    if (first === 'clinic') return;

    const inAuthGroup = first === '(auth)';

    if (!clinic) {
      if (!inAuthGroup || segs[1] !== 'clinic-code') {
        router.replace('/(auth)/clinic-code');
      }
      return;
    }

    if (!token) {
      if (!inAuthGroup || segs[1] !== 'login') {
        router.replace('/(auth)/login');
      }
      return;
    }

    if (inAuthGroup || !first) {
      router.replace('/(tabs)/today');
    }
  }, [hydrated, clinic, token, segments, router]);

  if (!hydrated) {
    return <LoadingView />;
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="notifications" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="chat/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="call/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="lead/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="patient/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="clinic/[code]" />
      </Stack>
      <SoftphoneOverlay />
      <DialerSheet />
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <RootNavigator />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
