import React from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  Calendar,
  CheckCheck,
  CreditCard,
  FileCheck,
  MessageSquare,
  PhoneIncoming,
  PhoneMissed,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react-native';
import { clinicApi } from '@/api/client';
import { resolveNotificationRoute } from '@/notifications/push';
import { EmptyState, LoadingView, Screen } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { NotificationItem } from '@/types';

function renderNotifIcon(type: string) {
  switch (type) {
    case 'INBOUND_MESSAGE':
      return { icon: <MessageSquare size={18} color={colors.channels.WHATSAPP} />, bg: 'rgba(37, 211, 102, 0.14)' };
    case 'AI_HANDOFF':
      return { icon: <Sparkles size={18} color={colors.warning} />, bg: colors.warningSoft };
    case 'NEW_LEAD':
      return { icon: <UserPlus size={18} color={colors.accent} />, bg: colors.accentSoft };
    case 'INCOMING_CALL':
      return { icon: <PhoneIncoming size={18} color={colors.channels.PBX} />, bg: 'rgba(167, 139, 250, 0.16)' };
    case 'MISSED_CALL':
      return { icon: <PhoneMissed size={18} color={colors.danger} />, bg: colors.dangerSoft };
    case 'PLAN_APPROVED':
      return { icon: <FileCheck size={18} color={colors.success} />, bg: colors.successSoft };
    case 'PAYMENT_RECEIVED':
    case 'CASH_HANDOVER':
      return { icon: <CreditCard size={18} color={colors.success} />, bg: colors.successSoft };
    case 'PATIENT_ARRIVED':
    case 'APPOINTMENT_REMINDER':
      return { icon: <Calendar size={18} color={colors.info} />, bg: colors.infoSoft };
    default:
      return { icon: <Bell size={18} color={colors.accent} />, bg: colors.accentSoft };
  }
}

function formatDateTime(iso: string) {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export default function NotificationsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await clinicApi.get('/notifications?limit=80');
      return {
        items: (res.data?.data || []) as NotificationItem[],
        unreadCount: Number(res.data?.meta?.unreadCount || 0),
      };
    },
  });

  const readAllMutation = useMutation({
    mutationFn: async () => {
      await clinicApi.post('/notifications/read-all');
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
    },
  });

  const handleOpen = async (item: NotificationItem) => {
    if (!item.readAt) {
      void clinicApi.post(`/notifications/${item.id}/read`).then(() => {
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
        void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
      });
    }
    const route = resolveNotificationRoute(item.data);
    router.replace(route as any);
  };

  const items = data?.items || [];
  const unreadCount = data?.unreadCount || 0;

  return (
    <Screen style={styles.screen}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={typography.title}>{t('notifications.title')}</Text>
          {unreadCount > 0 ? (
            <Text style={typography.caption}>
              {t('notifications.unreadCount', { count: unreadCount })}
            </Text>
          ) : null}
        </View>
        <View style={styles.headerRight}>
          {unreadCount > 0 ? (
            <TouchableOpacity
              onPress={() => readAllMutation.mutate()}
              style={styles.readAllBtn}
              hitSlop={8}
            >
              <CheckCheck size={15} color={colors.accent} />
              <Text style={styles.readAllText}>{t('notifications.readAll')}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn} hitSlop={8}>
            <X size={18} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      {isLoading && !data ? (
        <LoadingView />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={items.length === 0 ? { flex: 1 } : styles.list}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon={<Bell size={24} color={colors.accent} />}
              title={t('notifications.empty')}
              subtitle={t('notifications.emptySubtitle')}
            />
          }
          renderItem={({ item }) => {
            const meta = renderNotifIcon(item.type);
            const unread = !item.readAt;
            return (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => void handleOpen(item)}
                style={[styles.row, unread && styles.rowUnread]}
              >
                <View style={[styles.iconWrap, { backgroundColor: meta.bg }]}>{meta.icon}</View>
                <View style={{ flex: 1 }}>
                  <View style={styles.rowTop}>
                    <Text style={typography.bodyMedium} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {unread ? <View style={styles.dot} /> : null}
                  </View>
                  <Text style={styles.bodyText} numberOfLines={2}>
                    {item.body}
                  </Text>
                  <Text style={styles.timeText}>{formatDateTime(item.createdAt)}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  readAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
  },
  readAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accent,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowUnread: {
    backgroundColor: '#13203A',
    borderColor: colors.borderStrong,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  bodyText: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 3,
    lineHeight: 18,
  },
  timeText: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 6,
  },
});
