import React, { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MessageSquare, Search, Sparkles } from 'lucide-react-native';
import { clinicApi } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { Avatar, Badge, EmptyState, Input, Pill, Screen } from '@/components/ui';
import { PbxTabContent } from '@/components/PbxTabContent';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { ConversationItem } from '@/types';

type FilterKey = 'ALL' | 'WHATSAPP' | 'INSTAGRAM' | 'MESSENGER' | 'SMS' | 'PBX';

function relativeTime(iso?: string | null) {
  if (!iso) return '';
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (diffMin < 1) return 'şimdi';
  if (diffMin < 60) return `${diffMin} dk`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} sa`;
  const diffD = Math.floor(diffH / 24);
  if (diffD === 1) return 'Dün';
  return `${diffD} g`;
}

export default function InboxScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const canSeePbx = ['ADMIN', 'CALL_CENTER', 'SALES'].includes(user?.role || '');

  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState('');

  const { data, isRefetching, refetch } = useQuery({
    queryKey: ['conversations', filter, unreadOnly, search],
    enabled: filter !== 'PBX',
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (filter !== 'ALL') params.channelType = filter;
      if (unreadOnly) params.unread = '1';
      if (search.trim()) params.q = search.trim();
      const res = await clinicApi.get('/messaging/conversations', { params });
      return {
        items: (res.data?.data || []) as ConversationItem[],
        unread: Number(res.data?.meta?.unread || 0),
      };
    },
    refetchInterval: 10_000,
  });

  const conversations = data?.items || [];
  const unreadTotal = data?.unread || 0;

  const filters: Array<{ key: FilterKey; label: string }> = [
    { key: 'ALL', label: t('inbox.all') },
    { key: 'WHATSAPP', label: t('inbox.whatsapp') },
    { key: 'INSTAGRAM', label: t('inbox.instagram') },
    { key: 'MESSENGER', label: t('inbox.messenger') },
    { key: 'SMS', label: t('inbox.sms') },
    ...(canSeePbx ? [{ key: 'PBX' as FilterKey, label: t('inbox.pbx') }] : []),
  ];

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.header}>
          <Text style={typography.caption}>
            {t('inbox.unreadLabel', { count: unreadTotal })}
          </Text>
          <Text style={typography.titleLg}>{t('inbox.title')}</Text>
        </View>

        <Input
          placeholder={t('inbox.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          rightElement={<Search size={16} color={colors.textMuted} />}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pills}
        >
          {filters.map((item) => (
            <Pill
              key={item.key}
              label={item.label}
              active={filter === item.key}
              onPress={() => setFilter(item.key)}
            />
          ))}
          {filter !== 'PBX' ? (
            <Pill
              label={t('inbox.unreadOnly')}
              active={unreadOnly}
              onPress={() => setUnreadOnly((v) => !v)}
            />
          ) : null}
        </ScrollView>

        {filter === 'PBX' ? (
          <PbxTabContent search={search} />
        ) : conversations.length === 0 ? (
          <EmptyState
            icon={<MessageSquare size={24} color={colors.accent} />}
            title={t('inbox.empty')}
          />
        ) : (
          <View style={styles.list}>
            {conversations.map((conv) => {
              const displayName = conv.patient
                ? `${conv.patient.name} ${conv.patient.surname}`.trim()
                : conv.contact?.name || conv.contact?.phone || '-';
              const hasUnread = conv.unreadCount > 0;
              return (
                <TouchableOpacity
                  key={conv.id}
                  activeOpacity={0.8}
                  onPress={() => router.push(`/chat/${conv.id}` as any)}
                  style={styles.row}
                >
                  <Avatar name={displayName} size={48} channel={conv.channel.type} />
                  <View style={styles.rowMain}>
                    <View style={styles.rowTop}>
                      <Text
                        style={[typography.bodyMedium, hasUnread && { color: '#fff' }]}
                        numberOfLines={1}
                      >
                        {displayName}
                      </Text>
                      <Text style={styles.time}>
                        {relativeTime(conv.lastMessageAt || conv.createdAt)}
                      </Text>
                    </View>
                    <View style={styles.rowBottom}>
                      <Text
                        style={[
                          styles.preview,
                          hasUnread && { color: colors.textPrimary, fontWeight: '600' },
                        ]}
                        numberOfLines={1}
                      >
                        {conv.lastMessagePreview || '-'}
                      </Text>
                      {hasUnread ? (
                        <View style={styles.unreadBadge}>
                          <Text style={styles.unreadText}>
                            {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {conv.needsHumanAttention ? (
                      <View style={styles.handoffRow}>
                        <Sparkles size={11} color={colors.warning} />
                        <Badge label={t('inbox.aiHandoff')} tone="warning" />
                      </View>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: 120,
    gap: spacing.md,
  },
  header: {
    gap: 2,
  },
  pills: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  list: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowMain: {
    flex: 1,
    gap: 3,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  time: {
    fontSize: 12,
    color: colors.textMuted,
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  preview: {
    flex: 1,
    fontSize: 13,
    color: colors.textSecondary,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    color: colors.textOnAccent,
    fontSize: 11,
    fontWeight: '800',
  },
  handoffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
});
