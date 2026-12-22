import React, { useState } from 'react';
import {
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MessageCircle, Phone, Plus, Search, UserPlus } from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useVoipStore } from '@/store/voipStore';
import {
  Badge,
  BottomSheetModal,
  Button,
  EmptyState,
  Input,
  Pill,
  Screen,
} from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { formatDateShort, hapticSuccess } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { LeadSummary } from '@/types';

const STATUS_FILTERS = [
  'ALL',
  'NEW',
  'CALLBACK',
  'CONTACTED',
  'APPOINTMENT_BOOKED',
  'CLINIC_VISIT',
  'TREATMENT_APPROVED',
  'SOLD',
  'PRICE_HIGH',
  'IRRELEVANT',
] as const;

const SOURCES = ['WhatsApp', 'Instagram', 'Facebook', 'Web', 'Telefon', 'Kapıdan Gelen'];

export default function LeadsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const startCall = useVoipStore((s) => s.startCall);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '', source: 'WhatsApp', description: '' });
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'danger' } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const showToast = (msg: string, tone: 'success' | 'danger' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((prev) => (prev?.msg === msg ? null : prev)), 3000);
  };

  const { data: leads = [], isRefetching, refetch } = useQuery({
    queryKey: ['leads', search, statusFilter],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (search.trim()) params.q = search.trim();
      if (statusFilter !== 'ALL') params.status = statusFilter;
      const res = await clinicApi.get('/leads', { params });
      return (res.data?.data || []) as LeadSummary[];
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (form.name.trim().length < 2 || form.phone.trim().length < 5) {
        throw new Error('Ad ve telefon gereklidir.');
      }
      await clinicApi.post('/leads', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        source: form.source,
        description: form.description.trim() || undefined,
      });
    },
    onSuccess: () => {
      hapticSuccess();
      setCreateOpen(false);
      setForm({ name: '', phone: '', email: '', source: 'WhatsApp', description: '' });
      setFormError(null);
      showToast(t('leads.created'), 'success');
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
    },
    onError: (err) => setFormError(apiErrorMessage(err, t('common.error'))),
  });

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
          <View style={{ flex: 1 }}>
            <Text style={typography.caption}>{t('leads.subtitle')}</Text>
            <Text style={typography.titleLg}>{t('leads.title')}</Text>
          </View>
          <TouchableOpacity onPress={() => setCreateOpen(true)} style={styles.addBtn} hitSlop={8}>
            <Plus size={20} color={colors.textOnAccent} strokeWidth={2.6} />
          </TouchableOpacity>
        </View>

        <InlineToast
          message={toast?.msg || null}
          tone={toast?.tone || 'success'}
          onDismiss={() => setToast(null)}
        />

        <Input
          placeholder={t('leads.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          rightElement={<Search size={16} color={colors.textMuted} />}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
          {STATUS_FILTERS.map((st) => (
            <Pill
              key={st}
              label={t(`leads.statuses.${st}`)}
              active={statusFilter === st}
              onPress={() => setStatusFilter(st)}
            />
          ))}
        </ScrollView>

        {leads.length === 0 ? (
          <EmptyState
            icon={<UserPlus size={24} color={colors.accent} />}
            title={t('leads.empty')}
            actionLabel={t('leads.newLead')}
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <View style={{ gap: spacing.sm }}>
            {leads.map((lead) => {
              const wa = lead.phone.replace(/\D/g, '');
              return (
                <TouchableOpacity
                  key={lead.id}
                  activeOpacity={0.8}
                  onPress={() => router.push(`/lead/${lead.id}` as any)}
                  style={styles.card}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.cardTop}>
                      <Text style={typography.bodyMedium} numberOfLines={1}>
                        {lead.name}
                      </Text>
                      <Badge
                        label={t(`leads.statuses.${lead.status}`)}
                        tone={
                          lead.status === 'SOLD'
                            ? 'success'
                            : lead.status === 'CALLBACK'
                              ? 'warning'
                              : lead.status === 'NEW'
                                ? 'accent'
                                : 'neutral'
                        }
                      />
                    </View>
                    <Text style={typography.caption}>
                      {lead.source} · {lead.phone}
                    </Text>
                    {lead.callbackAt ? (
                      <Text style={styles.callbackText}>
                        Geri ara: {formatDateShort(lead.callbackAt, i18n.language)}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.actions}>
                    <TouchableOpacity
                      onPress={() => void startCall({ number: lead.phone, name: lead.name, leadId: lead.id })}
                      style={styles.actionBtn}
                      hitSlop={6}
                    >
                      <Phone size={15} color={colors.success} />
                    </TouchableOpacity>
                    {wa ? (
                      <TouchableOpacity
                        onPress={() => void Linking.openURL(`https://wa.me/${wa}`)}
                        style={styles.actionBtn}
                        hitSlop={6}
                      >
                        <MessageCircle size={15} color={colors.channels.WHATSAPP} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      <BottomSheetModal visible={createOpen} onClose={() => setCreateOpen(false)} title={t('leads.newLead')}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <InlineToast message={formError} tone="danger" onDismiss={() => setFormError(null)} />
          <Input label="Ad Soyad *" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
          <Input
            label={`${t('visits.phone')} *`}
            value={form.phone}
            onChangeText={(v) => setForm({ ...form, phone: v })}
            keyboardType="phone-pad"
          />
          <Input
            label={t('visits.emailOptional')}
            value={form.email}
            onChangeText={(v) => setForm({ ...form, email: v })}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            {SOURCES.map((src) => (
              <Pill key={src} label={src} active={form.source === src} onPress={() => setForm({ ...form, source: src })} />
            ))}
          </ScrollView>
          <Input
            label={t('leads.description')}
            value={form.description}
            onChangeText={(v) => setForm({ ...form, description: v })}
            multiline
            style={{ minHeight: 64, textAlignVertical: 'top' }}
          />
          <Button
            title={t('common.save')}
            loading={createMutation.isPending}
            onPress={() => createMutation.mutate()}
            style={{ marginTop: spacing.xs }}
          />
        </ScrollView>
      </BottomSheetModal>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pills: { gap: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  callbackText: {
    fontSize: 12,
    color: colors.warning,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
