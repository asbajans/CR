import React, { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  CalendarPlus,
  MessageCircle,
  Phone,
  UserCheck,
  UserPlus,
} from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useVoipStore } from '@/store/voipStore';
import {
  Avatar,
  Badge,
  BottomSheetModal,
  Button,
  Card,
  Input,
  LoadingView,
  Pill,
  Screen,
} from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { AppointmentFormSheet } from '@/components/AppointmentSheets';
import { combineIstanbulDateTime, formatDateShort, hapticSuccess, istanbulDateKey } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { LeadDetail } from '@/types';

const LEAD_STATUSES = [
  'NEW',
  'CONTACTED',
  'CALLBACK',
  'APPOINTMENT_BOOKED',
  'CLINIC_VISIT',
  'TREATMENT_APPROVED',
  'SOLD',
  'PRICE_HIGH',
  'IRRELEVANT',
] as const;

export default function LeadDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const startCall = useVoipStore((s) => s.startCall);

  const [noteText, setNoteText] = useState('');
  const [callbackOpen, setCallbackOpen] = useState(false);
  const [cbDate, setCbDate] = useState(istanbulDateKey());
  const [cbTime, setCbTime] = useState('14:00');
  const [cbNote, setCbNote] = useState('');
  const [convertOpen, setConvertOpen] = useState(false);
  const [patientForm, setPatientForm] = useState({ name: '', surname: '', tc: '', phone: '', email: '' });
  const [apptOpen, setApptOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'danger' } | null>(null);

  const showToast = (msg: string, tone: 'success' | 'danger' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((prev) => (prev?.msg === msg ? null : prev)), 3200);
  };

  const { data: lead, isLoading } = useQuery({
    queryKey: ['lead-detail', id],
    enabled: Boolean(id),
    queryFn: async () => (await clinicApi.get(`/leads/${id}`)).data.data as LeadDetail,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['lead-detail', id] });
    void queryClient.invalidateQueries({ queryKey: ['leads'] });
    void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
  };

  const statusMutation = useMutation({
    mutationFn: async (params: { status: string; callbackAt?: string; callbackNote?: string }) => {
      await clinicApi.patch(`/leads/${id}/status`, params);
    },
    onSuccess: () => {
      hapticSuccess();
      setCallbackOpen(false);
      showToast(t('leads.updated'), 'success');
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const noteMutation = useMutation({
    mutationFn: async () => {
      if (!noteText.trim()) return;
      await clinicApi.post(`/leads/${id}/notes`, { content: noteText.trim() });
    },
    onSuccess: () => {
      setNoteText('');
      hapticSuccess();
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const convertMutation = useMutation({
    mutationFn: async () => {
      const res = await clinicApi.post('/patients', {
        name: patientForm.name.trim(),
        surname: patientForm.surname.trim(),
        tc: patientForm.tc.trim(),
        phone: patientForm.phone.trim(),
        email: patientForm.email.trim() || undefined,
      });
      const patient = res.data?.data;
      if (patient?.id) {
        await clinicApi.patch(`/leads/${id}`, { patientId: patient.id });
      }
      return patient;
    },
    onSuccess: (patient) => {
      hapticSuccess();
      setConvertOpen(false);
      showToast(t('leads.converted'), 'success');
      invalidate();
      if (patient?.id) {
        router.push(`/patient/${patient.id}` as any);
      }
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  if (isLoading || !lead) return <LoadingView />;

  const wa = lead.phone.replace(/\D/g, '');

  return (
    <Screen style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={typography.heading}>{t('leads.title')}</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <InlineToast
          message={toast?.msg || null}
          tone={toast?.tone || 'success'}
          onDismiss={() => setToast(null)}
        />

        <Card style={styles.hero}>
          <Avatar name={lead.name} size={64} channel={lead.source} />
          <Text style={[typography.title, { marginTop: spacing.sm }]}>{lead.name}</Text>
          <Text style={typography.caption}>
            {lead.source} · {lead.phone}
          </Text>
          <Badge label={t(`leads.statuses.${lead.status}`)} tone="accent" style={{ marginTop: 6 }} />
          {lead.description ? (
            <Text style={[typography.body, { fontSize: 13, color: colors.textSecondary, marginTop: 8, textAlign: 'center' }]}>
              {lead.description}
            </Text>
          ) : null}

          <View style={styles.actionRow}>
            <Button
              title={t('patients.call')}
              compact
              icon={<Phone size={15} color={colors.textOnAccent} />}
              onPress={() => void startCall({ number: lead.phone, name: lead.name, leadId: lead.id })}
              style={{ flex: 1 }}
            />
            {wa ? (
              <Button
                title="WhatsApp"
                variant="secondary"
                compact
                icon={<MessageCircle size={15} color={colors.channels.WHATSAPP} />}
                onPress={() => void Linking.openURL(`https://wa.me/${wa}`)}
                style={{ flex: 1 }}
              />
            ) : null}
          </View>

          <View style={styles.actionRow}>
            <Button
              title={t('leads.bookMeeting')}
              variant="secondary"
              compact
              icon={<CalendarPlus size={15} color={colors.accent} />}
              onPress={() => setApptOpen(true)}
              style={{ flex: 1 }}
            />
            {lead.patient?.id ? (
              <Button
                title={t('today.openPatientChart')}
                variant="secondary"
                compact
                icon={<UserCheck size={15} color={colors.success} />}
                onPress={() => router.push(`/patient/${lead.patient!.id}` as any)}
                style={{ flex: 1 }}
              />
            ) : (
              <Button
                title={t('leads.convertPatient')}
                variant="secondary"
                compact
                icon={<UserPlus size={15} color={colors.accent} />}
                onPress={() => {
                  const parts = lead.name.trim().split(/\s+/);
                  setPatientForm({
                    name: parts[0] || '',
                    surname: parts.slice(1).join(' ') || '',
                    tc: '',
                    phone: lead.phone,
                    email: lead.email || '',
                  });
                  setConvertOpen(true);
                }}
                style={{ flex: 1 }}
              />
            )}
          </View>
        </Card>

        <Card style={{ gap: spacing.sm }}>
          <Text style={typography.label}>Durum Güncelle</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            {LEAD_STATUSES.map((st) => (
              <Pill
                key={st}
                label={t(`leads.statuses.${st}`)}
                active={lead.status === st}
                onPress={() => {
                  if (st === 'CALLBACK') {
                    setCallbackOpen(true);
                  } else {
                    statusMutation.mutate({ status: st });
                  }
                }}
              />
            ))}
          </ScrollView>
        </Card>

        {(lead.submissions || []).length > 0 ? (
          <Card style={{ gap: spacing.sm }}>
            <Text style={typography.label}>
              {t('leads.submissionsTitle')} ({lead.submissions!.length})
            </Text>
            {lead.submissions!.map((sub) => (
              <View key={sub.id} style={styles.noteItem}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <Badge label={sub.source} tone="accent" />
                  <Text style={styles.noteMeta}>{formatDateShort(sub.submittedAt, i18n.language)}</Text>
                </View>
                {sub.campaign?.name ? (
                  <Text style={[typography.caption, { marginTop: 4 }]}>{sub.campaign.name}</Text>
                ) : null}
                {sub.description ? <Text style={[styles.noteBody, { marginTop: 4 }]}>{sub.description}</Text> : null}
              </View>
            ))}
          </Card>
        ) : null}

        <Card style={{ gap: spacing.sm }}>
          <Text style={typography.label}>{t('leads.notes')}</Text>
          <View style={styles.noteInputRow}>
            <Input
              placeholder={t('leads.notePlaceholder')}
              value={noteText}
              onChangeText={setNoteText}
              containerStyle={{ flex: 1 }}
            />
            <Button
              title={t('leads.addNote')}
              compact
              loading={noteMutation.isPending}
              onPress={() => noteMutation.mutate()}
            />
          </View>
          {(lead.notes || []).map((n) => (
            <View key={n.id} style={styles.noteItem}>
              <Text style={styles.noteBody}>{n.content}</Text>
              <Text style={styles.noteMeta}>
                {n.createdBy?.name || '-'} · {formatDateShort(n.createdAt, i18n.language)}
              </Text>
            </View>
          ))}
        </Card>
      </ScrollView>

      <BottomSheetModal visible={callbackOpen} onClose={() => setCallbackOpen(false)} title={t('leads.statuses.CALLBACK')}>
        <View style={{ gap: spacing.sm }}>
          <Input label={t('leads.callbackDate')} value={cbDate} onChangeText={setCbDate} />
          <Input label={t('leads.callbackTime')} value={cbTime} onChangeText={setCbTime} />
          <Input label={t('leads.callbackNote')} value={cbNote} onChangeText={setCbNote} multiline />
          <Button
            title={t('common.save')}
            loading={statusMutation.isPending}
            onPress={() => {
              const iso = combineIstanbulDateTime(cbDate, cbTime);
              if (!iso) {
                showToast(t('leads.callbackRequired'), 'danger');
                return;
              }
              statusMutation.mutate({ status: 'CALLBACK', callbackAt: iso, callbackNote: cbNote.trim() || undefined });
            }}
          />
        </View>
      </BottomSheetModal>

      <BottomSheetModal visible={convertOpen} onClose={() => setConvertOpen(false)} title={t('leads.convertPatient')}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <Input label={t('visits.firstName')} value={patientForm.name} onChangeText={(v) => setPatientForm({ ...patientForm, name: v })} />
          <Input label={t('visits.lastName')} value={patientForm.surname} onChangeText={(v) => setPatientForm({ ...patientForm, surname: v })} />
          <Input label={t('visits.tc')} value={patientForm.tc} onChangeText={(v) => setPatientForm({ ...patientForm, tc: v })} keyboardType="number-pad" />
          <Input label={t('visits.phone')} value={patientForm.phone} onChangeText={(v) => setPatientForm({ ...patientForm, phone: v })} keyboardType="phone-pad" />
          <Input label={t('visits.emailOptional')} value={patientForm.email} onChangeText={(v) => setPatientForm({ ...patientForm, email: v })} autoCapitalize="none" />
          <Button title={t('common.save')} loading={convertMutation.isPending} onPress={() => convertMutation.mutate()} />
        </ScrollView>
      </BottomSheetModal>

      <AppointmentFormSheet
        visible={apptOpen}
        onClose={() => setApptOpen(false)}
        defaultDateKey={istanbulDateKey()}
        onSaved={(msg) => showToast(msg, 'success')}
      />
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
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: 48,
  },
  hero: {
    alignItems: 'center',
    gap: 4,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
    marginTop: spacing.sm,
  },
  pills: { gap: spacing.sm },
  noteInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  noteItem: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  noteBody: {
    fontSize: 14,
    color: colors.textPrimary,
    lineHeight: 20,
  },
  noteMeta: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 4,
  },
});
