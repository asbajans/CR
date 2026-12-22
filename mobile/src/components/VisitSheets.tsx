import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { BottomSheetModal, Button, Input, Pill } from '@/components/ui';
import { InlineToast, PatientSearchPicker, StaffPicker } from '@/components/Pickers';
import { formatTimeTR, hapticSuccess } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { MobileTodayAppointment, PatientSummary, VisitRecord } from '@/types';

type CreateMode = 'appointment' | 'walkin_new' | 'walkin_existing';
const VISIT_CHANNELS = [
  'Kapıdan Gelen',
  'WhatsApp',
  'Instagram',
  'Facebook',
  'Web',
  'Telefon',
  'Referans',
  'Bilinmiyor',
];
const VISIT_STATUSES: Array<VisitRecord['status']> = [
  'WAITING',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
];

export function CreateVisitSheet({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated?: (msg: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<CreateMode>('appointment');
  const [selectedApptId, setSelectedApptId] = useState('');
  const [existingPatient, setExistingPatient] = useState<PatientSummary | null>(null);
  const [createInstantAppt, setCreateInstantAppt] = useState(true);
  const [apptType, setApptType] = useState<'EXAMINATION' | 'MEETING' | 'TREATMENT'>('EXAMINATION');
  const [staffId, setStaffId] = useState('');
  const [walkIn, setWalkIn] = useState({ name: '', surname: '', tc: '', phone: '', email: '' });
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: appointments = [] } = useQuery({
    queryKey: ['waiting-appointments-for-visit'],
    enabled: visible && mode === 'appointment',
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const res = await clinicApi.get('/appointments', { params: { from: start.toISOString() } });
      return ((res.data?.data || []) as MobileTodayAppointment[]).filter(
        (a) => !a.visit && !['CANCELLED', 'NO_SHOW'].includes(a.status)
      );
    },
  });

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setMode('appointment');
    setSelectedApptId('');
    setExistingPatient(null);
    setCreateInstantAppt(true);
    setApptType('EXAMINATION');
    setStaffId('');
    setWalkIn({ name: '', surname: '', tc: '', phone: '', email: '' });
    setNotes('');
  }, [visible]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (mode === 'appointment') {
        if (!selectedApptId) throw new Error(t('visits.requiredAppointment'));
        const res = await clinicApi.post('/visits', {
          appointmentId: selectedApptId,
          notes: notes.trim() || undefined,
        });
        return res.data?.data as VisitRecord;
      }

      if (mode === 'walkin_new') {
        if (!walkIn.name.trim() || !walkIn.surname.trim() || !walkIn.tc.trim() || !walkIn.phone.trim()) {
          throw new Error(t('visits.requiredWalkInFields'));
        }
        const res = await clinicApi.post('/visits/walk-in', {
          patient: {
            name: walkIn.name.trim(),
            surname: walkIn.surname.trim(),
            tc: walkIn.tc.trim(),
            phone: walkIn.phone.trim(),
            email: walkIn.email.trim() || undefined,
          },
          appointmentType: apptType,
          userId: staffId || null,
          notes: notes.trim() || undefined,
        });
        return res.data?.data as VisitRecord;
      }

      if (!existingPatient) throw new Error(t('today.requiredTarget'));
      const res = await clinicApi.post('/visits/walk-in', {
        patientId: existingPatient.id,
        createAppointment: createInstantAppt,
        appointmentType: apptType,
        userId: createInstantAppt ? staffId || null : null,
        notes: notes.trim() || undefined,
      });
      return res.data?.data as VisitRecord;
    },
    onSuccess: (visit) => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['visits'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
      void queryClient.invalidateQueries({ queryKey: ['waiting-appointments-for-visit'] });
      onCreated?.(`${t('visits.visitCreated')} (${visit?.protokolNo || ''})`);
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err, t('common.error'))),
  });

  const typeLabel = (val: 'MEETING' | 'EXAMINATION' | 'TREATMENT') =>
    val === 'MEETING'
      ? t('today.typeMeeting')
      : val === 'EXAMINATION'
        ? t('today.typeExamination')
        : t('today.typeTreatment');

  return (
    <BottomSheetModal visible={visible} onClose={onClose} title={t('visits.newVisit')}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formContent}>
        <InlineToast message={error} tone="danger" onDismiss={() => setError(null)} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowPills}>
          <Pill
            label={t('visits.modeAppointment')}
            active={mode === 'appointment'}
            onPress={() => setMode('appointment')}
          />
          <Pill
            label={t('visits.modeWalkInNew')}
            active={mode === 'walkin_new'}
            onPress={() => setMode('walkin_new')}
          />
          <Pill
            label={t('visits.modeWalkInExisting')}
            active={mode === 'walkin_existing'}
            onPress={() => setMode('walkin_existing')}
          />
        </ScrollView>

        {mode === 'appointment' ? (
          <View style={{ gap: spacing.xs }}>
            <Text style={styles.fieldLabel}>{t('visits.selectAppointment')}</Text>
            {appointments.length === 0 ? (
              <Text style={[typography.caption, { paddingVertical: spacing.md }]}>
                {t('visits.noWaitingAppointments')}
              </Text>
            ) : (
              <View style={{ gap: spacing.xs }}>
                {appointments.slice(0, 15).map((a) => {
                  const active = selectedApptId === a.id;
                  const who = a.patient
                    ? `${a.patient.name} ${a.patient.surname}`.trim()
                    : a.lead?.name || '-';
                  return (
                    <TouchableOpacity
                      key={a.id}
                      onPress={() => setSelectedApptId(a.id)}
                      style={[styles.apptOption, active && styles.apptOptionActive]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={typography.bodyMedium}>{who}</Text>
                        <Text style={typography.caption}>
                          {a.randevuNo} · {formatTimeTR(a.appointmentDate)}
                          {a.user?.name ? ` · ${a.user.name}` : ''}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        {mode === 'walkin_new' ? (
          <View style={{ gap: spacing.sm }}>
            <View style={styles.twoCol}>
              <Input
                label={`${t('visits.firstName')} *`}
                value={walkIn.name}
                onChangeText={(v) => setWalkIn({ ...walkIn, name: v })}
                containerStyle={{ flex: 1 }}
              />
              <Input
                label={`${t('visits.lastName')} *`}
                value={walkIn.surname}
                onChangeText={(v) => setWalkIn({ ...walkIn, surname: v })}
                containerStyle={{ flex: 1 }}
              />
            </View>
            <Input
              label={`${t('visits.tc')} *`}
              value={walkIn.tc}
              onChangeText={(v) => setWalkIn({ ...walkIn, tc: v })}
              keyboardType="number-pad"
            />
            <Input
              label={`${t('visits.phone')} *`}
              value={walkIn.phone}
              onChangeText={(v) => setWalkIn({ ...walkIn, phone: v })}
              keyboardType="phone-pad"
            />
            <Input
              label={t('visits.emailOptional')}
              value={walkIn.email}
              onChangeText={(v) => setWalkIn({ ...walkIn, email: v })}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <View style={styles.rowPills}>
              {(['EXAMINATION', 'MEETING', 'TREATMENT'] as const).map((tVal) => (
                <Pill
                  key={tVal}
                  label={typeLabel(tVal)}
                  active={apptType === tVal}
                  onPress={() => {
                    setApptType(tVal);
                    setStaffId('');
                  }}
                />
              ))}
            </View>
            <StaffPicker appointmentType={apptType} value={staffId} onChange={setStaffId} />
          </View>
        ) : null}

        {mode === 'walkin_existing' ? (
          <View style={{ gap: spacing.sm }}>
            <PatientSearchPicker value={existingPatient} onSelect={setExistingPatient} />
            <View style={styles.switchRow}>
              <Text style={typography.bodyMedium}>{t('visits.createInstantAppt')}</Text>
              <Switch
                value={createInstantAppt}
                onValueChange={setCreateInstantAppt}
                trackColor={{ false: colors.cardElevated, true: colors.accent }}
                thumbColor="#fff"
              />
            </View>
            {createInstantAppt ? (
              <>
                <View style={styles.rowPills}>
                  {(['EXAMINATION', 'MEETING', 'TREATMENT'] as const).map((tVal) => (
                    <Pill
                      key={tVal}
                      label={typeLabel(tVal)}
                      active={apptType === tVal}
                      onPress={() => {
                        setApptType(tVal);
                        setStaffId('');
                      }}
                    />
                  ))}
                </View>
                <StaffPicker appointmentType={apptType} value={staffId} onChange={setStaffId} />
              </>
            ) : null}
          </View>
        ) : null}

        <Input
          label={t('today.notesLabel')}
          placeholder={t('today.notesPlaceholder')}
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{ minHeight: 64, textAlignVertical: 'top' }}
        />

        <Button
          title={t('common.save')}
          loading={submitMutation.isPending}
          onPress={() => submitMutation.mutate()}
        />
      </ScrollView>
    </BottomSheetModal>
  );
}

export function EditVisitSheet({
  visit,
  onClose,
  onUpdated,
}: {
  visit: VisitRecord | null;
  onClose: () => void;
  onUpdated?: (msg: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState<VisitRecord['status']>('WAITING');
  const [channel, setChannel] = useState('Kapıdan Gelen');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visit) return;
    setStatus(visit.status);
    setChannel(visit.channel || 'Bilinmiyor');
    setNotes(visit.notes || '');
    setError(null);
  }, [visit]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!visit) return;
      await clinicApi.patch(`/visits/${visit.id}`, {
        status,
        channel,
        notes: notes.trim() || null,
      });
    },
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['visits'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
      onUpdated?.(t('visits.visitUpdated'));
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err, t('common.error'))),
  });

  if (!visit) return null;

  const who = visit.patient
    ? `${visit.patient.name} ${visit.patient.surname}`.trim()
    : visit.lead?.name || '-';

  return (
    <BottomSheetModal visible={Boolean(visit)} onClose={onClose} title={t('visits.editVisit')}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formContent}>
        <InlineToast message={error} tone="danger" onDismiss={() => setError(null)} />

        <View style={styles.readonlyBox}>
          <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
            {visit.protokolNo}
          </Text>
          <Text style={typography.bodyMedium}>{who}</Text>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={styles.fieldLabel}>{t('visits.status')}</Text>
          <View style={styles.rowPills}>
            {VISIT_STATUSES.map((s) => (
              <Pill
                key={s}
                label={t(`statuses.${s}`)}
                active={status === s}
                onPress={() => setStatus(s)}
              />
            ))}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={styles.fieldLabel}>{t('visits.channel')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowPills}>
            {VISIT_CHANNELS.map((ch) => (
              <Pill key={ch} label={ch} active={channel === ch} onPress={() => setChannel(ch)} />
            ))}
          </ScrollView>
        </View>

        <Input
          label={t('today.notesLabel')}
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{ minHeight: 72, textAlignVertical: 'top' }}
        />

        <Button
          title={t('common.save')}
          loading={updateMutation.isPending}
          onPress={() => updateMutation.mutate()}
        />
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  formContent: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  rowPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 4,
  },
  apptOption: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  apptOptionActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  readonlyBox: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
});
