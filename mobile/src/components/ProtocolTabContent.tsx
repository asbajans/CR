import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, ClipboardList, Plus, UserCheck } from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { Badge, Button, Card, EmptyState, Pill } from '@/components/ui';
import { EditVisitSheet } from '@/components/VisitSheets';
import { formatDateShort, formatTimeTR, hapticSuccess } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { VisitRecord } from '@/types';

const STATUS_FILTERS = ['ALL', 'WAITING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;

export function ProtocolTabContent({
  selectedDate,
  onOpenCreate,
  onFeedback,
}: {
  selectedDate: string;
  onOpenCreate: () => void;
  onFeedback: (msg: string, tone?: 'success' | 'danger') => void;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [allDays, setAllDays] = useState(false);
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('ALL');
  const [editingVisit, setEditingVisit] = useState<VisitRecord | null>(null);

  const { data: visits = [] } = useQuery({
    queryKey: ['visits', { selectedDate, allDays, statusFilter }],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (!allDays) {
        params.from = new Date(`${selectedDate}T00:00:00+03:00`).toISOString();
        params.to = new Date(`${selectedDate}T23:59:59+03:00`).toISOString();
      }
      if (statusFilter !== 'ALL') {
        params.status = statusFilter;
      }
      const res = await clinicApi.get('/visits', { params });
      return (res.data?.data || []) as VisitRecord[];
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: VisitRecord['status'] }) => {
      await clinicApi.patch(`/visits/${id}/status`, { status });
    },
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['visits'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
      onFeedback(t('visits.visitUpdated'), 'success');
    },
    onError: (err) => onFeedback(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const summary = useMemo(
    () => ({
      total: visits.length,
      waiting: visits.filter((v) => v.status === 'WAITING').length,
      inProgress: visits.filter((v) => v.status === 'IN_PROGRESS').length,
      completed: visits.filter((v) => v.status === 'COMPLETED').length,
    }),
    [visits]
  );

  return (
    <View style={styles.container}>
      <View style={styles.summaryRow}>
        <Card style={styles.summaryCard}>
          <Text style={styles.summaryValue}>{summary.total}</Text>
          <Text style={styles.summaryLabel}>{t('today.totalToday')}</Text>
        </Card>
        <Card style={styles.summaryCard}>
          <Text style={[styles.summaryValue, { color: colors.warning }]}>{summary.waiting}</Text>
          <Text style={styles.summaryLabel}>{t('today.waiting')}</Text>
        </Card>
        <Card style={styles.summaryCard}>
          <Text style={[styles.summaryValue, { color: colors.accent }]}>{summary.inProgress}</Text>
          <Text style={styles.summaryLabel}>{t('today.inProgress')}</Text>
        </Card>
        <Card style={styles.summaryCard}>
          <Text style={[styles.summaryValue, { color: colors.success }]}>{summary.completed}</Text>
          <Text style={styles.summaryLabel}>{t('today.completed')}</Text>
        </Card>
      </View>

      <View style={styles.topControls}>
        <View style={styles.dayToggle}>
          <TouchableOpacity
            onPress={() => setAllDays(false)}
            style={[styles.dayBtn, !allDays && styles.dayBtnActive]}
          >
            <Text style={[styles.dayText, !allDays && styles.dayTextActive]}>
              {t('visits.filterDay')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setAllDays(true)}
            style={[styles.dayBtn, allDays && styles.dayBtnActive]}
          >
            <Text style={[styles.dayText, allDays && styles.dayTextActive]}>
              {t('visits.filterAllDays')}
            </Text>
          </TouchableOpacity>
        </View>
        <Button
          title={t('visits.newVisit')}
          compact
          icon={<Plus size={15} color={colors.textOnAccent} />}
          onPress={onOpenCreate}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {STATUS_FILTERS.map((key) => (
          <Pill
            key={key}
            label={key === 'ALL' ? t('visits.all') : t(`statuses.${key}`)}
            active={statusFilter === key}
            onPress={() => setStatusFilter(key)}
          />
        ))}
      </ScrollView>

      {visits.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={24} color={colors.accent} />}
          title={t('today.noProtocols')}
          actionLabel={t('visits.newVisit')}
          onAction={onOpenCreate}
        />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {visits.map((visit) => {
            const who = visit.patient
              ? `${visit.patient.name} ${visit.patient.surname}`.trim()
              : visit.lead?.name || '-';
            const tone =
              visit.status === 'IN_PROGRESS'
                ? 'accent'
                : visit.status === 'COMPLETED'
                  ? 'success'
                  : visit.status === 'WAITING'
                    ? 'warning'
                    : 'danger';

            return (
              <Card key={visit.id} style={styles.visitCard} onPress={() => setEditingVisit(visit)}>
                <View style={styles.visitMain}>
                  <View style={styles.visitTop}>
                    <Text style={styles.protocolNo}>{visit.protokolNo}</Text>
                    <Text style={styles.visitTime}>
                      {allDays ? `${formatDateShort(visit.visitDate, i18n.language)} · ` : ''}
                      {formatTimeTR(visit.visitDate)}
                    </Text>
                  </View>
                  <Text style={typography.bodyMedium} numberOfLines={1}>
                    {who}
                  </Text>
                  <Text style={[typography.caption, { fontSize: 12 }]} numberOfLines={1}>
                    {visit.channel || 'Bilinmiyor'}
                    {visit.appointment?.user?.name ? ` · ${visit.appointment.user.name}` : ''}
                    {visit.appointment?.procedureType ? ` · ${visit.appointment.procedureType}` : ''}
                  </Text>
                </View>

                <View style={styles.visitRight}>
                  {visit.status === 'WAITING' ? (
                    <Button
                      title={t('visits.takeSeat')}
                      compact
                      icon={<UserCheck size={14} color={colors.textOnAccent} />}
                      onPress={() => statusMutation.mutate({ id: visit.id, status: 'IN_PROGRESS' })}
                    />
                  ) : visit.status === 'IN_PROGRESS' ? (
                    <Button
                      title={t('visits.finish')}
                      compact
                      variant="secondary"
                      icon={<Check size={14} color={colors.success} />}
                      onPress={() => statusMutation.mutate({ id: visit.id, status: 'COMPLETED' })}
                    />
                  ) : (
                    <Badge label={t(`statuses.${visit.status}`)} tone={tone} />
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <EditVisitSheet
        visit={editingVisit}
        onClose={() => setEditingVisit(null)}
        onUpdated={(msg) => onFeedback(msg, 'success')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  summaryCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  summaryLabel: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  topControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dayToggle: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  dayBtnActive: {
    backgroundColor: colors.cardElevated,
  },
  dayText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  dayTextActive: {
    color: colors.textPrimary,
  },
  filterRow: {
    gap: spacing.sm,
  },
  visitCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  visitMain: {
    flex: 1,
    gap: 2,
  },
  visitTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  protocolNo: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.accent,
    letterSpacing: 0.4,
  },
  visitTime: {
    fontSize: 11,
    color: colors.textMuted,
  },
  visitRight: {
    alignItems: 'flex-end',
  },
});
