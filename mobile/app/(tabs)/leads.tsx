import React, { useEffect, useState } from 'react';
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
  const [dupCheck, setDupCheck] = useState<{ leads: any[]; patients: any[] } | null>(null);

  useEffect(() => {
    if (!createOpen) {
      setDupCheck(null);
      return;
    }
    const digits = form.phone.replace(/\D/g, '');
    if (digits.length < 7) {
      setDupCheck(null);
      return;
    }
    const timer = setTimeout(() => {
      clinicApi
        .get('/leads/check-duplicate', { params: { phone: form.phone.trim() } })
        .then((res) => {
          const d = res.data?.data;
          setDupCheck(d?.hasDuplicates ? { leads: d.leads || [], patients: d.patients || [] } : null);
        })
        .catch(() => setDupCheck(null));
    }, 350);
    return () => clearTimeout(timer);
  }, [createOpen, form.phone]);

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
    mutationFn: async (opts?: { duplicateAction?: 'attach' | 'create_new'; targetLeadId?: string }) => {
      if (form.name.trim().length < 2 || form.phone.trim().length < 5) {
        throw new Error('Ad ve telefon gereklidir.');
      }
      const res = await clinicApi.post('/leads', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        source: form.source,
        description: form.description.trim() || undefined,
        duplicateAction: opts?.duplicateAction,
        targetLeadId: opts?.targetLeadId,
      });
      return res.data;
    },
    onSuccess: (res) => {
      hapticSuccess();
      setCreateOpen(false);
      setDupCheck(null);
      setForm({ name: '', phone: '', email: '', source: 'WhatsApp', description: '' });
      setFormError(null);
      showToast(res?.meta?.attached ? t('leads.attached') : t('leads.created'), 'success');
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
    },
    onError: (err: any) => {
      const resp = err?.response?.data;
      if (resp?.code === 'DUPLICATE_PHONE') {
        setDupCheck({
          leads: resp?.data?.leads || [],
          patients: resp?.data?.patients || [],
        });
        return;
      }
      setFormError(apiErrorMessage(err, t('common.error')));
    },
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
                    {(lead._count?.submissions ?? 0) > 1 ? (
                      <View style={{ alignSelf: 'flex-start', marginTop: 2 }}>
                        <Badge
                          label={t('leads.submissionsCount', { count: lead._count!.submissions })}
                          tone="accent"
                        />
                      </View>
                    ) : null}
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
          {dupCheck ? (
            <View style={styles.dupBox}>
              <Text style={styles.dupTitle}>{t('leads.duplicateWarning')}</Text>
              {dupCheck.leads.map((l: any) => (
                <View key={l.id} style={styles.dupRow}>
                  <Text style={styles.dupText} numberOfLines={2}>
                    {l.name} · {l.phone} · {l.source}
                  </Text>
                  <View style={styles.dupActions}>
                    <Button
                      title={t('leads.openExisting')}
                      variant="secondary"
                      compact
                      onPress={() => {
                        setCreateOpen(false);
                        router.push(`/lead/${l.id}` as any);
                      }}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title={t('leads.attachExisting')}
                      compact
                      loading={createMutation.isPending}
                      onPress={() => createMutation.mutate({ duplicateAction: 'attach', targetLeadId: l.id })}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              ))}
              {dupCheck.patients.map((p: any) => (
                <Text key={p.id} style={styles.dupPatient}>
                  {t('leads.existingPatient')}: {p.name} {p.surname} ({p.hastaNo})
                </Text>
              ))}
            </View>
          ) : null}
          {dupCheck?.leads?.length ? (
            <Button
              title={t('leads.createSeparate')}
              variant="secondary"
              loading={createMutation.isPending}
              onPress={() => createMutation.mutate({ duplicateAction: 'create_new' })}
              style={{ marginTop: spacing.xs }}
            />
          ) : (
            <Button
              title={t('common.save')}
              loading={createMutation.isPending}
              onPress={() => createMutation.mutate(undefined)}
              style={{ marginTop: spacing.xs }}
            />
          )}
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
  dupBox: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.warningSoft,
    gap: spacing.xs,
  },
  dupTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.warning,
  },
  dupRow: {
    gap: 6,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
  },
  dupText: {
    fontSize: 12,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  dupActions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  dupPatient: {
    fontSize: 12,
    color: colors.success,
    fontWeight: '600',
  },
});
