import React from 'react';
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { LoadingView } from '@/components/ui';

export default function NotFoundScreen() {
  const hydrated = useAuthStore((s) => s.hydrated);
  const clinic = useAuthStore((s) => s.clinic);
  const token = useAuthStore((s) => s.token);

  if (!hydrated) {
    return <LoadingView />;
  }
  if (!clinic) {
    return <Redirect href="/(auth)/clinic-code" />;
  }
  if (!token) {
    return <Redirect href="/(auth)/login" />;
  }
  return <Redirect href="/(tabs)/today" />;
}
