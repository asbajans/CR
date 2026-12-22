import React, { useMemo } from 'react';
import { Tabs } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { clinicApi } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { FloatingTabBar } from '@/components/FloatingTabBar';
import { MobileTodayResponse } from '@/types';

export default function TabsLayout() {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const role = user?.role || 'CALL_CENTER';

  const { data: todayData } = useQuery({
    queryKey: ['mobile-today-badges'],
    enabled: Boolean(token),
    queryFn: async () => (await clinicApi.get('/mobile/today')).data.data as MobileTodayResponse,
    refetchInterval: 30_000,
  });

  const visibleRoutes = useMemo(() => {
    const routes = ['today', 'inbox'];
    if (['ADMIN', 'CALL_CENTER', 'SALES'].includes(role)) {
      routes.push('leads');
    }
    routes.push('patients');
    if (['ADMIN', 'BANKO'].includes(role)) {
      routes.push('payments');
    }
    return routes;
  }, [role]);

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <FloatingTabBar
          {...props}
          visibleRoutes={visibleRoutes}
          badges={{
            inbox: (todayData?.badges?.unreadMessages || 0) + (todayData?.badges?.missedCalls || 0),
            payments: todayData?.badges?.pendingHandovers || 0,
          }}
        />
      )}
    >
      <Tabs.Screen name="today" />
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="leads" />
      <Tabs.Screen name="patients" />
      <Tabs.Screen name="payments" />
    </Tabs>
  );
}
