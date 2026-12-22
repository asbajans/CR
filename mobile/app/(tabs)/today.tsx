import React, { useMemo, useState } from 'react';
import {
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
import { Bell, ChevronRight, Plus } from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingView,
  Screen,
  SectionHeader,
} from '@/components/ui';
import { ProfileSheet } from '@/components/ProfileSheet';
import { InlineToast } from '@/components/Pickers';
import { AppointmentActionSheet, AppointmentFormSheet } from '@/components/AppointmentSheets';
import { CreateVisitSheet } from '@/components/VisitSheets';
import { ProtocolTabContent } from '@/components/ProtocolTabContent';
import { buildDayStrip, formatTimeTR, hapticLight, hapticSuccess, istanbulDateKey } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { MobileTodayAppointment, MobileTodayResponse } from '@/types';

export default function TodayScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const clinic = useAuthStore((s) => s.clinic);

  const todayKey = useMemo(() => istanbulDateKey(), []);
  const dayStrip = useMemo(() => buildDayStrip(todayKey, i18n.language), [todayKey, i18n.language]);

  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [segment, setSegment] = useState<'appointments' | 'protocols'>('appointments');
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'danger' } | null>(null);

  const [apptFormOpen, setApptFormOpen] = useState(false);
  const [editingAppt, setEditingAppt] = useState<MobileTodayAppointment | null>(null);
  const [actionAppt, setActionAppt] = useState<MobileTodayAppointment | null>(null);
  const [visitCreateOpen, setVisitCreateOpen] = useState(false);

  const canCreateAppointment = user?.role !== 'DENTIST';

  const showToast = (msg: string, tone: 'success' | 'danger' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3200);
  };

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['mobile-today', selectedDate],
    queryFn: async () =>
      (await clinicApi.get('/mobile/today', { params: { date: selectedDate } })).data
        .data as MobileTodayResponse,
  });

  const seatMutation = useMutation({
    mutationFn: async (appointmentId: string) => {
      const res = await clinicApi.post('/visits', { appointmentId });
      const visitId = res.data?.data?.id;
      if (visitId) {
        await clinicApi.patch(`/visits/${visitId}/status`, { status: 'IN_PROGRESS' });
      }
    },
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
      void queryClient.invalidateQueries({ queryKey: ['visits'] });
      showToast(t('today.seatDone'), 'success');
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const handleQuickAdd = () => {
    hapticLight();
    if (segment === 'protocols' || !canCreateAppointment) {
      setVisitCreateOpen(true);
    } else {
      setEditingAppt(null);
      setApptFormOpen(true);
    }
  };

  if (isLoading && !data) {
    return <LoadingView label={t('common.loading')} />;
  }

  const activeSession = data?.activeSession || null;
  const needsYou = data?.needsYou || [];
  const appointments = data?.schedule?.appointments || [];
  const unreadNotif = data?.badges?.unreadNotifications || 0;

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
              void queryClient.invalidateQueries({ queryKey: ['visits'] });
            }}
            tintColor={colors.accent}
          />
        }
      >
        {/* Top bar */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={typography.caption} numberOfLines={1}>
              {clinic?.clinicName || 'Okliva'}
            </Text>
            <Text style={typography.title}>{t('tabs.today')}</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={handleQuickAdd} style={styles.addBtn} hitSlop={8}>
              <Plus size={20} color={colors.textOnAccent} strokeWidth={2.6} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/notifications')}
              style={styles.iconBtn}
              hitSlop={8}
            >
              <Bell size={20} color={colors.textPrimary} />
              {unreadNotif > 0 ? (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{unreadNotif > 99 ? '99+' : unreadNotif}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setProfileOpen(true)} activeOpacity={0.8}>
              <Avatar name={user?.name} size={38} />
            </TouchableOpacity>
          </View>
        </View>

        <InlineToast
          message={toast?.msg || null}
          tone={toast?.tone || 'success'}
          onDismiss={() => setToast(null)}
        />

        {/* Active chair strip */}
        {activeSession ? (
          <Card style={styles.activeStrip}>
            <View style={{ flex: 1 }}>
              <Text style={styles.activeTitle} numberOfLines={1}>
                {activeSession.title}
              </Text>
              <Text style={[typography.caption, { marginTop: 2 }]} numberOfLines={1}>
                {activeSession.patientName}
                {activeSession.staffName ? ` · ${activeSession.staffName}` : ''} ·{' '}
                {activeSession.protokolNo}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.openChartBtn}
              onPress={() =>
                router.push(
                  (activeSession.patientId ? `/patient/${activeSession.patientId}` : '/(tabs)/patients') as any
                )
              }
            >
              <Text style={styles.openChartText}>{t('today.openChart')}</Text>
              <ChevronRight size={15} color={colors.accent} />
            </TouchableOpacity>
          </Card>
        ) : null}

        {/* 7-day strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dayStrip}
        >
          {dayStrip.map((day) => {
            const active = selectedDate === day.key;
            return (
              <TouchableOpacity
                key={day.key}
                activeOpacity={0.8}
                onPress={() => {
                  hapticLight();
                  setSelectedDate(day.key);
                }}
                style={[styles.dayPill, active && styles.dayPillActive]}
              >
                <Text style={[styles.dayWeekday, active && styles.dayWeekdayActive]}>
                  {day.weekday}
                </Text>
                <Text style={[styles.dayNum, active && styles.dayNumActive]}>{day.dayNum}</Text>
                {day.isToday ? (
                  <View style={[styles.todayDot, active && { backgroundColor: colors.textOnAccent }]} />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Segment: Appointments / Protocol Log */}
        <View style={styles.segmentWrap}>
          <TouchableOpacity
            onPress={() => setSegment('appointments')}
            style={[styles.segmentBtn, segment === 'appointments' && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, segment === 'appointments' && styles.segmentTextActive]}>
              {t('today.appointments')} ({appointments.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSegment('protocols')}
            style={[styles.segmentBtn, segment === 'protocols' && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, segment === 'protocols' && styles.segmentTextActive]}>
              {t('today.protocols')} ({data?.visitsSummary?.today || 0})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Needs You horizontal cards */}
        {segment === 'appointments' && needsYou.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title={t('today.needsYou')} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.needsRow}
            >
              {needsYou.map((item) => (
                <Card
                  key={item.id}
                  style={styles.needsCard}
                  onPress={() => {
                    if (item.target.screen === 'chat') {
                      router.push(`/chat/${item.target.id}` as any);
                    } else if (item.target.screen === 'call') {
                      router.push(`/call/${item.target.id}` as any);
                    } else if (item.target.screen === 'lead') {
                      router.push(`/lead/${item.target.id}` as any);
                    } else if (item.target.screen === 'payments') {
                      router.push('/(tabs)/payments');
                    } else if (item.target.screen === 'patient') {
                      router.push(`/patient/${item.target.id}` as any);
                    } else {
                      router.push('/(tabs)/patients');
                    }
                  }}
                >
                  <View style={styles.needsCardTop}>
                    <Avatar name={item.title} size={36} channel={item.channel} />
                    <View style={{ flex: 1 }}>
                      <Text style={typography.bodyMedium} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={[typography.caption, { fontSize: 12 }]} numberOfLines={1}>
                        {item.subtitle}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.needsPreview} numberOfLines={2}>
                    {item.preview}
                  </Text>
                </Card>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {segment === 'appointments' ? (
          <View style={styles.section}>
            <SectionHeader
              title={t('today.schedule')}
              actionLabel={canCreateAppointment ? `+ ${t('today.newAppointment')}` : undefined}
              onAction={
                canCreateAppointment
                  ? () => {
                      setEditingAppt(null);
                      setApptFormOpen(true);
                    }
                  : undefined
              }
            />
            {appointments.length === 0 ? (
              <EmptyState
                title={t('today.noAppointments')}
                actionLabel={canCreateAppointment ? t('today.newAppointment') : undefined}
                onAction={
                  canCreateAppointment
                    ? () => {
                        setEditingAppt(null);
                        setApptFormOpen(true);
                      }
                    : undefined
                }
              />
            ) : (
              <View style={{ gap: spacing.sm }}>
                {appointments.map((appt) => {
                  const who = appt.patient
                    ? `${appt.patient.name} ${appt.patient.surname}`.trim()
                    : appt.lead?.name || appt.title || '-';
                  const isWaitingSeat =
                    !appt.visit && ['PENDING', 'CONFIRMED'].includes(appt.status);
                  return (
                    <TouchableOpacity
                      key={appt.id}
                      activeOpacity={0.8}
                      onPress={() => setActionAppt(appt)}
                      style={styles.scheduleRow}
                    >
                      <View style={styles.timeCol}>
                        <Text
                          style={[
                            styles.timeText,
                            appt.status === 'COMPLETED' && { color: colors.textMuted },
                          ]}
                        >
                          {formatTimeTR(appt.appointmentDate)}
                        </Text>
                        <Text style={styles.durationText}>
                          {appt.duration || 30} {t('common.min')}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={typography.bodyMedium} numberOfLines={1}>
                          {who}
                        </Text>
                        <Text style={typography.caption} numberOfLines={1}>
                          {appt.procedureType || appt.title || appt.randevuNo}
                          {appt.user?.name ? ` · ${appt.user.name}` : ''}
                        </Text>
                      </View>
                      {isWaitingSeat ? (
                        <Button
                          title={t('today.seat')}
                          compact
                          loading={seatMutation.isPending && seatMutation.variables === appt.id}
                          onPress={() => seatMutation.mutate(appt.id)}
                        />
                      ) : (
                        <Badge
                          label={t(`statuses.${appt.visit?.status || appt.status}`)}
                          tone={
                            appt.visit?.status === 'IN_PROGRESS'
                              ? 'accent'
                              : appt.status === 'COMPLETED'
                                ? 'success'
                                : appt.status === 'CANCELLED' || appt.status === 'NO_SHOW'
                                  ? 'danger'
                                  : 'neutral'
                          }
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        ) : (
          <ProtocolTabContent
            selectedDate={selectedDate}
            onOpenCreate={() => setVisitCreateOpen(true)}
            onFeedback={showToast}
          />
        )}
      </ScrollView>

      <ProfileSheet visible={profileOpen} onClose={() => setProfileOpen(false)} />

      <AppointmentFormSheet
        visible={apptFormOpen}
        onClose={() => {
          setApptFormOpen(false);
          setEditingAppt(null);
        }}
        defaultDateKey={selectedDate}
        editingAppointment={editingAppt}
        onSaved={(msg) => showToast(msg, 'success')}
      />

      <AppointmentActionSheet
        appointment={actionAppt}
        onClose={() => setActionAppt(null)}
        onEdit={(appt) => {
          setEditingAppt(appt);
          setApptFormOpen(true);
        }}
        onOpenPatient={(patientId) => router.push(`/patient/${patientId}` as any)}
        onFeedback={showToast}
      />

      <CreateVisitSheet
        visible={visitCreateOpen}
        onClose={() => setVisitCreateOpen(false)}
        onCreated={(msg) => {
          showToast(msg, 'success');
          setSegment('protocols');
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  notifBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  activeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#101B33',
    borderColor: colors.borderStrong,
  },
  activeTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  openChartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  openChartText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.accent,
  },
  dayStrip: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  dayPill: {
    width: 54,
    paddingVertical: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    gap: 3,
  },
  dayPillActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  dayWeekday: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
  },
  dayWeekdayActive: {
    color: colors.textOnAccent,
  },
  dayNum: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  dayNumActive: {
    color: colors.textOnAccent,
  },
  todayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.accent,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.textOnAccent,
  },
  section: {
    gap: spacing.xs,
  },
  needsRow: {
    gap: spacing.md,
    paddingRight: spacing.lg,
  },
  needsCard: {
    width: 248,
    gap: spacing.sm,
  },
  needsCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  needsPreview: {
    fontSize: 13,
    color: colors.textPrimary,
    lineHeight: 19,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  timeCol: {
    width: 56,
  },
  timeText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.accent,
  },
  durationText: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
});
