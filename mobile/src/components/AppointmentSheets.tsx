import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Calendar, CheckCircle2, Edit3, UserCheck, XCircle } from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { Badge, BottomSheetModal, Button, Input, Pill } from '@/components/ui';
import {
  InlineToast,
  LeadSearchPicker,
  PatientSearchPicker,
  StaffPicker,
} from '@/components/Pickers';
import {
  combineIstanbulDateTime,
  extractIstanbulDateAndTime,
  formatTimeTR,
  hapticSuccess,
} from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { LeadSummary, MobileTodayAppointment, PatientSummary } from '@/types';

const QUICK_TIMES = ['09:00', '10:00', '11:00', '13:30', '15:00', '16:30', '18:00'];
const DURATIONS = [15, 30, 45, 60];
const TYPES: Array<'MEETING' | 'EXAMINATION' | 'TREATMENT'> = ['MEETING', 'EXAMINATION', 'TREATMENT'];

export function AppointmentFormSheet({
  visible,
  onClose,
  defaultDateKey,
  editingAppointment,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  defaultDateKey: string;
  editingAppointment?: MobileTodayAppointment | null;
  onSaved?: (msg: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [sourceMode, setSourceMode] = useState<'patient' | 'lead'>('patient');
  const [selectedPatient, setSelectedPatient] = useState<PatientSummary | null>(null);
  const [selectedLead, setSelectedLead] = useState<LeadSummary | null>(null);
  const [type, setType] = useState<'MEETING' | 'EXAMINATION' | 'TREATMENT'>('EXAMINATION');
  const [staffId, setStaffId] = useState('');
  const [dateKey, setDateKey] = useState(defaultDateKey);
  const [time, setTime] = useState('10:00');
  const [duration, setDuration] = useState(30);
  const [unitNo, setUnitNo] = useState('');
  const [procedureType, setProcedureType] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (editingAppointment) {
      const dt = extractIstanbulDateAndTime(editingAppointment.appointmentDate);
      setDateKey(dt.dateKey);
      setTime(dt.time);
      setType(editingAppointment.type);
      setStaffId(editingAppointment.user?.id || '');
      setDuration(editingAppointment.duration || 30);
      setProcedureType(editingAppointment.procedureType || editingAppointment.title || '');
      setNotes(editingAppointment.notes || '');
      setUnitNo('');
      if (editingAppointment.patient) {
        setSourceMode('patient');
        setSelectedPatient({
          id: editingAppointment.patient.id,
          hastaNo: editingAppointment.patient.hastaNo,
          name: editingAppointment.patient.name,
          surname: editingAppointment.patient.surname,
          phone: editingAppointment.patient.phone,
        });
        setSelectedLead(null);
      } else if (editingAppointment.lead) {
        setSourceMode('lead');
        setSelectedLead({
          id: editingAppointment.lead.id,
          name: editingAppointment.lead.name,
          phone: editingAppointment.lead.phone,
          source: editingAppointment.lead.source,
          status: editingAppointment.lead.status,
        });
        setSelectedPatient(null);
      }
    } else {
      setSourceMode('patient');
      setSelectedPatient(null);
      setSelectedLead(null);
      setType('EXAMINATION');
      setStaffId('');
      setDateKey(defaultDateKey);
      setTime('10:00');
      setDuration(30);
      setUnitNo('');
      setProcedureType('');
      setNotes('');
    }
  }, [visible, editingAppointment, defaultDateKey]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!editingAppointment && !selectedPatient && !selectedLead) {
        throw new Error(t('today.requiredTarget'));
      }
      const iso = combineIstanbulDateTime(dateKey, time);
      if (!iso) {
        throw new Error(t('today.invalidDateTime'));
      }
      const endIso = new Date(new Date(iso).getTime() + duration * 60_000).toISOString();

      const payload: Record<string, unknown> = {
        type,
        userId: staffId || null,
        appointmentDate: iso,
        endDate: endIso,
        duration,
        ...(unitNo.trim() ? { unitNo: Number(unitNo.trim()) } : {}),
        procedureType: procedureType.trim() || undefined,
        title: procedureType.trim() || undefined,
        notes: notes.trim() || undefined,
      };

      if (editingAppointment) {
        await clinicApi.patch(`/appointments/${editingAppointment.id}`, payload);
      } else {
        await clinicApi.post('/appointments', {
          ...payload,
          patientId: sourceMode === 'patient' ? selectedPatient?.id || null : null,
          leadId: sourceMode === 'lead' ? selectedLead?.id || null : null,
          phone:
            sourceMode === 'patient'
              ? selectedPatient?.phone || undefined
              : selectedLead?.phone || undefined,
        });
      }
    },
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
      void queryClient.invalidateQueries({ queryKey: ['visits'] });
      void queryClient.invalidateQueries({ queryKey: ['waiting-appointments-for-visit'] });
      onSaved?.(editingAppointment ? t('today.appointmentUpdated') : t('today.appointmentCreated'));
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
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title={editingAppointment ? t('today.editAppointment') : t('today.newAppointment')}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formContent}>
        <InlineToast message={error} tone="danger" onDismiss={() => setError(null)} />

        {!editingAppointment ? (
          <>
            <View style={styles.segmentRow}>
              <Pill
                label={t('today.sourcePatient')}
                active={sourceMode === 'patient'}
                onPress={() => {
                  setSourceMode('patient');
                  setSelectedLead(null);
                }}
              />
              <Pill
                label={t('today.sourceLead')}
                active={sourceMode === 'lead'}
                onPress={() => {
                  setSourceMode('lead');
                  setSelectedPatient(null);
                }}
              />
            </View>
            {sourceMode === 'patient' ? (
              <PatientSearchPicker value={selectedPatient} onSelect={setSelectedPatient} />
            ) : (
              <LeadSearchPicker value={selectedLead} onSelect={setSelectedLead} />
            )}
          </>
        ) : (
          <View style={styles.readonlyBox}>
            <Text style={typography.caption}>{editingAppointment.randevuNo}</Text>
            <Text style={typography.bodyMedium}>
              {editingAppointment.patient
                ? `${editingAppointment.patient.name} ${editingAppointment.patient.surname}`
                : editingAppointment.lead?.name || '-'}
            </Text>
          </View>
        )}

        <View style={styles.rowPills}>
          {TYPES.map((item) => (
            <Pill
              key={item}
              label={typeLabel(item)}
              active={type === item}
              onPress={() => {
                setType(item);
                setStaffId('');
              }}
            />
          ))}
        </View>

        <StaffPicker appointmentType={type} value={staffId} onChange={setStaffId} />

        <View style={styles.twoCol}>
          <Input
            label={t('today.dateLabel')}
            value={dateKey}
            onChangeText={setDateKey}
            placeholder="2026-12-22"
            containerStyle={{ flex: 1 }}
          />
          <Input
            label={t('today.timeLabel')}
            value={time}
            onChangeText={setTime}
            placeholder="10:00"
            containerStyle={{ flex: 1 }}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowPills}>
          {QUICK_TIMES.map((qt) => (
            <TouchableOpacity
              key={qt}
              onPress={() => setTime(qt)}
              style={[styles.miniChip, time === qt && styles.miniChipActive]}
            >
              <Text style={[styles.miniChipText, time === qt && styles.miniChipTextActive]}>{qt}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>{t('today.durationLabel')}</Text>
            <View style={styles.rowPills}>
              {DURATIONS.map((d) => (
                <TouchableOpacity
                  key={d}
                  onPress={() => setDuration(d)}
                  style={[styles.miniChip, duration === d && styles.miniChipActive]}
                >
                  <Text style={[styles.miniChipText, duration === d && styles.miniChipTextActive]}>
                    {d}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <Input
            label={t('today.unitNoLabel')}
            value={unitNo}
            onChangeText={setUnitNo}
            keyboardType="number-pad"
            placeholder="1"
            containerStyle={{ width: 110 }}
          />
        </View>

        <Input
          label={t('today.procedureLabel')}
          placeholder={t('today.procedurePlaceholder')}
          value={procedureType}
          onChangeText={setProcedureType}
        />

        <Input
          label={t('today.notesLabel')}
          placeholder={t('today.notesPlaceholder')}
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{ minHeight: 68, textAlignVertical: 'top' }}
        />

        <Button
          title={t('common.save')}
          loading={saveMutation.isPending}
          onPress={() => saveMutation.mutate()}
          style={{ marginTop: spacing.sm }}
        />
      </ScrollView>
    </BottomSheetModal>
  );
}

export function AppointmentActionSheet({
  appointment,
  onClose,
  onEdit,
  onOpenPatient,
  onFeedback,
}: {
  appointment: MobileTodayAppointment | null;
  onClose: () => void;
  onEdit: (appt: MobileTodayAppointment) => void;
  onOpenPatient?: (patientId: string) => void;
  onFeedback?: (msg: string, tone?: 'success' | 'danger') => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
    void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
    void queryClient.invalidateQueries({ queryKey: ['visits'] });
    void queryClient.invalidateQueries({ queryKey: ['waiting-appointments-for-visit'] });
  };

  const statusMutation = useMutation({
    mutationFn: async (status: string) => {
      if (!appointment) return;
      await clinicApi.patch(`/appointments/${appointment.id}/status`, { status });
    },
    onSuccess: () => {
      hapticSuccess();
      invalidateAll();
      onFeedback?.(t('today.statusUpdated'), 'success');
      onClose();
    },
    onError: (err) => onFeedback?.(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const seatMutation = useMutation({
    mutationFn: async () => {
      if (!appointment) return;
      const res = await clinicApi.post('/visits', { appointmentId: appointment.id });
      const visitId = res.data?.data?.id;
      if (visitId) {
        await clinicApi.patch(`/visits/${visitId}/status`, { status: 'IN_PROGRESS' });
      }
    },
    onSuccess: () => {
      hapticSuccess();
      invalidateAll();
      onFeedback?.(t('today.seatDone'), 'success');
      onClose();
    },
    onError: (err) => onFeedback?.(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  if (!appointment) return null;

  const who = appointment.patient
    ? `${appointment.patient.name} ${appointment.patient.surname}`.trim()
    : appointment.lead?.name || appointment.title || '-';

  return (
    <BottomSheetModal visible={Boolean(appointment)} onClose={onClose} title={who}>
      <View style={styles.actionContent}>
        <View style={styles.readonlyBox}>
          <View style={styles.actionHeaderRow}>
            <Text style={typography.caption}>
              {appointment.randevuNo} · {formatTimeTR(appointment.appointmentDate)} ·{' '}
              {appointment.duration || 30} {t('common.min')}
            </Text>
            <Badge label={t(`statuses.${appointment.visit?.status || appointment.status}`)} tone="accent" />
          </View>
          {appointment.user ? (
            <Text style={[typography.bodyMedium, { marginTop: 4 }]}>{appointment.user.name}</Text>
          ) : null}
          {appointment.visit?.protokolNo ? (
            <Text style={[typography.caption, { color: colors.accent, marginTop: 2 }]}>
              {appointment.visit.protokolNo}
            </Text>
          ) : null}
          {appointment.notes ? (
            <Text style={[typography.caption, { marginTop: 6 }]}>{appointment.notes}</Text>
          ) : null}
        </View>

        {!appointment.visit && ['PENDING', 'CONFIRMED'].includes(appointment.status) ? (
          <Button
            title={t('today.seat')}
            loading={seatMutation.isPending}
            icon={<UserCheck size={17} color={colors.textOnAccent} />}
            onPress={() => seatMutation.mutate()}
          />
        ) : null}

        <View style={styles.statusGrid}>
          <Button
            title={t('today.confirm')}
            variant="secondary"
            compact
            icon={<CheckCircle2 size={15} color={colors.success} />}
            onPress={() => statusMutation.mutate('CONFIRMED')}
            style={{ flex: 1 }}
          />
          <Button
            title={t('today.complete')}
            variant="secondary"
            compact
            icon={<Calendar size={15} color={colors.accent} />}
            onPress={() => statusMutation.mutate('COMPLETED')}
            style={{ flex: 1 }}
          />
        </View>

        <View style={styles.statusGrid}>
          <Button
            title={t('today.noShow')}
            variant="secondary"
            compact
            onPress={() => statusMutation.mutate('NO_SHOW')}
            style={{ flex: 1 }}
          />
          <Button
            title={t('today.cancelAppt')}
            variant="danger"
            compact
            icon={<XCircle size={15} color={colors.danger} />}
            onPress={() => statusMutation.mutate('CANCELLED')}
            style={{ flex: 1 }}
          />
        </View>

        <View style={styles.statusGrid}>
          <Button
            title={t('today.editAppointment')}
            variant="secondary"
            compact
            icon={<Edit3 size={15} color={colors.textPrimary} />}
            onPress={() => {
              onClose();
              onEdit(appointment);
            }}
            style={{ flex: 1 }}
          />
          {appointment.patientId && onOpenPatient ? (
            <Button
              title={t('today.openPatientChart')}
              variant="secondary"
              compact
              onPress={() => {
                onClose();
                onOpenPatient(appointment.patientId!);
              }}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  formContent: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  rowPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 6,
  },
  miniChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  miniChipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  miniChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  miniChipTextActive: {
    color: colors.accent,
  },
  readonlyBox: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  actionContent: {
    gap: spacing.md,
  },
  actionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  statusGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
