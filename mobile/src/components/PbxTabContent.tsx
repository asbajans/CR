import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Grid3x3,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Plus,
} from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useVoipStore } from '@/store/voipStore';
import { Badge, BottomSheetModal, Button, Card, EmptyState, Input, Pill } from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { formatTimeTR, hapticSuccess } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { CallLogItem } from '@/types';

const STATUS_FILTERS = ['ALL', 'MISSED', 'COMPLETED', 'RINGING'] as const;

function formatDur(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function PbxTabContent({ search }: { search: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { registrationState, sipConfig, openDialer, startCall } = useVoipStore();

  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('ALL');
  const [logOpen, setLogOpen] = useState(false);
  const [form, setForm] = useState({ fromNumber: '', durationSec: '60', notes: '' });
  const [error, setError] = useState<string | null>(null);

  const { data: calls = [] } = useQuery({
    queryKey: ['telephony-calls', search, statusFilter],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (search.trim()) params.q = search.trim();
      if (statusFilter !== 'ALL') params.status = statusFilter;
      const res = await clinicApi.get('/telephony/calls', { params });
      return (res.data?.data || []) as CallLogItem[];
    },
    refetchInterval: 15_000,
  });

  const createCallMutation = useMutation({
    mutationFn: async () => {
      await clinicApi.post('/telephony/calls', {
        fromNumber: form.fromNumber.trim(),
        direction: 'INBOUND',
        status: 'COMPLETED',
        durationSec: Number(form.durationSec) || 0,
        notes: form.notes.trim() || undefined,
      });
    },
    onSuccess: () => {
      hapticSuccess();
      setLogOpen(false);
      setForm({ fromNumber: '', durationSec: '60', notes: '' });
      void queryClient.invalidateQueries({ queryKey: ['telephony-calls'] });
    },
    onError: (err) => setError(apiErrorMessage(err, t('common.error'))),
  });

  const statusText =
    registrationState === 'registered'
      ? t('calls.sipRegistered', { ext: sipConfig?.sipExtension || '-' })
      : registrationState === 'registering'
        ? t('calls.sipRegistering')
        : sipConfig?.fallbackClickToCall
          ? t('calls.sipFallbackAmi')
          : t('calls.sipFallbackTel');

  const statusTone =
    registrationState === 'registered'
      ? 'success'
      : sipConfig?.fallbackClickToCall
        ? 'accent'
        : 'neutral';

  return (
    <View style={styles.container}>
      <Card style={styles.sipCard}>
        <View style={{ flex: 1, gap: 6 }}>
          <Badge label={statusText} tone={statusTone} />
          <Text style={typography.caption}>{calls.length} {t('calls.title').toLowerCase()}</Text>
        </View>
        <View style={styles.sipActions}>
          <TouchableOpacity onPress={() => setLogOpen(true)} style={styles.smallBtn}>
            <Plus size={18} color={colors.textPrimary} />
          </TouchableOpacity>
          <Button
            title={t('calls.dialer')}
            compact
            icon={<Grid3x3 size={15} color={colors.textOnAccent} />}
            onPress={() => openDialer('')}
          />
        </View>
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {STATUS_FILTERS.map((key) => (
          <Pill
            key={key}
            label={
              key === 'ALL'
                ? t('inbox.all')
                : key === 'MISSED'
                  ? t('calls.missed')
                  : key === 'COMPLETED'
                    ? t('calls.completed')
                    : t('calls.ringing')
            }
            active={statusFilter === key}
            onPress={() => setStatusFilter(key)}
          />
        ))}
      </ScrollView>

      {calls.length === 0 ? (
        <EmptyState
          icon={<Phone size={24} color={colors.channels.PBX} />}
          title={t('calls.empty')}
        />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {calls.map((call) => {
            const targetNumber = call.direction === 'OUTBOUND' ? call.toNumber || call.fromNumber : call.fromNumber;
            const who = call.patient
              ? `${call.patient.name} ${call.patient.surname}`.trim()
              : call.lead?.name || targetNumber;
            const isMissed = call.status === 'MISSED';

            return (
              <TouchableOpacity
                key={call.id}
                activeOpacity={0.8}
                onPress={() => router.push(`/call/${call.id}` as any)}
                style={styles.callRow}
              >
                <View
                  style={[
                    styles.dirIcon,
                    { backgroundColor: isMissed ? colors.dangerSoft : 'rgba(167, 139, 250, 0.16)' },
                  ]}
                >
                  {isMissed ? (
                    <PhoneMissed size={18} color={colors.danger} />
                  ) : call.direction === 'OUTBOUND' ? (
                    <PhoneOutgoing size={18} color={colors.accent} />
                  ) : (
                    <PhoneIncoming size={18} color={colors.success} />
                  )}
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={typography.bodyMedium} numberOfLines={1}>
                    {who}
                  </Text>
                  <Text style={[typography.caption, { fontSize: 12 }]} numberOfLines={1}>
                    {formatTimeTR(call.startedAt)} · {formatDur(call.durationSec)}
                    {call.aiSentiment ? ` · ${call.aiSentiment}` : ''}
                  </Text>
                  {call.aiSummary ? (
                    <Text style={styles.summary} numberOfLines={1}>
                      {call.aiSummary}
                    </Text>
                  ) : null}
                </View>

                <TouchableOpacity
                  onPress={() =>
                    void startCall({
                      number: targetNumber,
                      name: who,
                      patientId: call.patient?.id,
                      leadId: call.lead?.id,
                    })
                  }
                  style={styles.callbackBtn}
                  hitSlop={8}
                >
                  <Phone size={16} color={colors.success} />
                </TouchableOpacity>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <BottomSheetModal visible={logOpen} onClose={() => setLogOpen(false)} title={t('calls.newCallLog')}>
        <View style={{ gap: spacing.md }}>
          <InlineToast message={error} tone="danger" onDismiss={() => setError(null)} />
          <Input
            label={t('visits.phone')}
            value={form.fromNumber}
            onChangeText={(v) => setForm({ ...form, fromNumber: v })}
            keyboardType="phone-pad"
          />
          <Input
            label="Süre (sn)"
            value={form.durationSec}
            onChangeText={(v) => setForm({ ...form, durationSec: v })}
            keyboardType="number-pad"
          />
          <Input
            label={t('calls.notes')}
            value={form.notes}
            onChangeText={(v) => setForm({ ...form, notes: v })}
            multiline
          />
          <Button
            title={t('common.save')}
            loading={createCallMutation.isPending}
            onPress={() => createCallMutation.mutate()}
          />
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  sipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    padding: spacing.md,
  },
  sipActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  smallBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.cardElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: { gap: spacing.sm },
  callRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  dirIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  callbackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
