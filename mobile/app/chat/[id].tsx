import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  CalendarPlus,
  Info,
  Phone,
  Send,
  Sparkles,
  UserPlus,
} from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useVoipStore } from '@/store/voipStore';
import { Avatar, Badge, BottomSheetModal, Button, Card, Input, Pill, Screen } from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { AppointmentFormSheet } from '@/components/AppointmentSheets';
import { formatTimeTR, hapticSuccess, istanbulDateKey } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { ConversationContext, MessageItem } from '@/types';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const startCall = useVoipStore((s) => s.startCall);

  const listRef = useRef<FlatList<MessageItem>>(null);
  const [text, setText] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [apptOpen, setApptOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'danger' } | null>(null);
  const [patientForm, setPatientForm] = useState({ name: '', surname: '', tc: '', phone: '', email: '' });

  const showToast = (msg: string, tone: 'success' | 'danger' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((prev) => (prev?.msg === msg ? null : prev)), 3200);
  };

  useEffect(() => {
    if (!id) return;
    void clinicApi.post(`/messaging/conversations/${id}/read`).then(() => {
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
    });
  }, [id, queryClient]);

  const { data: context } = useQuery({
    queryKey: ['conversation-context', id],
    enabled: Boolean(id),
    queryFn: async () =>
      (await clinicApi.get(`/messaging/conversations/${id}/context`)).data
        .data as ConversationContext,
  });

  const { data: messages = [] } = useQuery({
    queryKey: ['conversation-messages', id],
    enabled: Boolean(id),
    queryFn: async () =>
      (await clinicApi.get(`/messaging/conversations/${id}/messages?limit=120`)).data
        .data as MessageItem[],
    refetchInterval: 5_000,
  });

  const conv = context?.conversation;
  const contact = context?.contact;
  const displayName = context?.patient
    ? `${context.patient.name} ${context.patient.surname}`.trim()
    : contact?.name || contact?.phone || '-';
  const contactPhone = context?.patient?.phone || contact?.phone || context?.lead?.phone || '';

  const sendMutation = useMutation({
    mutationFn: async () => {
      const body = text.trim();
      if (!body || !id) return;
      await clinicApi.post(`/messaging/conversations/${id}/messages`, { text: body });
    },
    onSuccess: () => {
      setText('');
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['conversation-messages', id] });
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const aiDraftMutation = useMutation({
    mutationFn: async () =>
      (await clinicApi.post(`/messaging/conversations/${id}/ai-reply`, { sendNow: false })).data
        .data as { reply?: string },
    onSuccess: (res) => {
      if (res?.reply) setText(res.reply);
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const aiAnalyzeMutation = useMutation({
    mutationFn: async () => (await clinicApi.post(`/messaging/conversations/${id}/ai-analyze`)).data.data,
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['conversation-context', id] });
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const resumeAiMutation = useMutation({
    mutationFn: async () => {
      await clinicApi.patch(`/messaging/conversations/${id}`, { resumeAi: true });
    },
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['conversation-context', id] });
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const statusMutation = useMutation({
    mutationFn: async (status: 'OPEN' | 'PENDING' | 'CLOSED') => {
      await clinicApi.patch(`/messaging/conversations/${id}`, { status });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['conversation-context', id] });
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  const convertMutation = useMutation({
    mutationFn: async () => {
      await clinicApi.post(`/messaging/conversations/${id}/convert-patient`, {
        name: patientForm.name.trim(),
        surname: patientForm.surname.trim(),
        tc: patientForm.tc.trim(),
        phone: patientForm.phone.trim(),
        email: patientForm.email.trim() || undefined,
      });
    },
    onSuccess: () => {
      hapticSuccess();
      setConvertOpen(false);
      setInfoOpen(false);
      showToast(t('inbox.convertDone'), 'success');
      void queryClient.invalidateQueries({ queryKey: ['conversation-context', id] });
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const isAiPaused =
    Boolean(conv?.needsHumanAttention) ||
    Boolean(conv?.aiPausedUntil && new Date(conv.aiPausedUntil).getTime() > Date.now());

  return (
    <Screen style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn} hitSlop={8}>
            <ArrowLeft size={20} color={colors.textPrimary} />
          </TouchableOpacity>
          <Avatar name={displayName} size={38} channel={conv?.channel.type} />
          <View style={{ flex: 1 }}>
            <Text style={typography.bodyMedium} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={[typography.caption, { fontSize: 12 }]} numberOfLines={1}>
              {conv?.channel.type || ''}
              {contactPhone ? ` · ${contactPhone}` : ''}
            </Text>
          </View>
          {contactPhone ? (
            <TouchableOpacity
              onPress={() =>
                void startCall({
                  number: contactPhone,
                  name: displayName,
                  patientId: context?.patient?.id,
                  leadId: context?.lead?.id,
                })
              }
              style={styles.iconBtn}
              hitSlop={8}
            >
              <Phone size={18} color={colors.success} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity onPress={() => setInfoOpen(true)} style={styles.iconBtn} hitSlop={8}>
            <Info size={19} color={colors.accent} />
          </TouchableOpacity>
        </View>

        {toast ? (
          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs }}>
            <InlineToast message={toast.msg} tone={toast.tone} onDismiss={() => setToast(null)} />
          </View>
        ) : null}

        {isAiPaused ? (
          <View style={styles.aiBanner}>
            <Sparkles size={15} color={colors.warning} />
            <Text style={styles.aiBannerText} numberOfLines={1}>
              {conv?.aiHandoffReason || t('inbox.aiPaused')}
            </Text>
            <TouchableOpacity
              onPress={() => resumeAiMutation.mutate()}
              style={styles.resumeBtn}
            >
              <Text style={styles.resumeText}>{t('inbox.resumeAi')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Messages */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.msgList}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => {
            const out = item.direction === 'OUTBOUND';
            return (
              <View style={[styles.bubbleWrap, out ? styles.bubbleRight : styles.bubbleLeft]}>
                <View style={[styles.bubble, out ? styles.bubbleOut : styles.bubbleIn]}>
                  {item.sentByAi ? (
                    <Text style={styles.aiTag}>AI</Text>
                  ) : null}
                  <Text style={[styles.bubbleText, out && { color: colors.textOnAccent }]}>
                    {item.body || `[${item.kind}]`}
                  </Text>
                  <Text style={[styles.bubbleTime, out && { color: 'rgba(7, 11, 20, 0.65)' }]}>
                    {formatTimeTR(item.sentAt)}
                  </Text>
                </View>
              </View>
            );
          }}
        />

        {/* Composer */}
        <View style={styles.composer}>
          <TouchableOpacity
            onPress={() => aiDraftMutation.mutate()}
            disabled={aiDraftMutation.isPending}
            style={styles.aiDraftBtn}
            hitSlop={8}
          >
            <Sparkles size={19} color={colors.accent} />
          </TouchableOpacity>
          <TextInput
            placeholder={t('inbox.messagePlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={text}
            onChangeText={setText}
            multiline
            style={styles.composerInput}
          />
          <TouchableOpacity
            onPress={() => sendMutation.mutate()}
            disabled={!text.trim() || sendMutation.isPending}
            style={[styles.sendBtn, (!text.trim() || sendMutation.isPending) && { opacity: 0.45 }]}
          >
            <Send size={18} color={colors.textOnAccent} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Context Sheet */}
      <BottomSheetModal visible={infoOpen} onClose={() => setInfoOpen(false)} title={t('inbox.contextTitle')}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
          <View style={styles.statusRow}>
            {(['OPEN', 'PENDING', 'CLOSED'] as const).map((st) => (
              <Pill
                key={st}
                label={
                  st === 'OPEN'
                    ? t('inbox.statusOpen')
                    : st === 'PENDING'
                      ? t('inbox.statusPending')
                      : t('inbox.statusClosed')
                }
                active={conv?.status === st}
                onPress={() => statusMutation.mutate(st)}
              />
            ))}
          </View>

          <Card style={{ gap: spacing.xs }}>
            <View style={styles.cardHeader}>
              <Text style={typography.label}>{t('inbox.aiAnalysis')}</Text>
              <TouchableOpacity onPress={() => aiAnalyzeMutation.mutate()}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.accent }}>
                  {aiAnalyzeMutation.isPending ? '...' : t('inbox.analyzeWithAi')}
                </Text>
              </TouchableOpacity>
            </View>
            {conv?.aiSummary ? (
              <Text style={[typography.body, { fontSize: 14, lineHeight: 20 }]}>{conv.aiSummary}</Text>
            ) : (
              <Text style={typography.caption}>—</Text>
            )}
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
              {conv?.aiSentiment ? <Badge label={conv.aiSentiment} tone="accent" /> : null}
              {conv?.aiIntent ? <Badge label={conv.aiIntent} tone="neutral" /> : null}
              {conv?.aiScore != null ? <Badge label={`Skor: ${conv.aiScore}`} tone="success" /> : null}
            </View>
          </Card>

          {!context?.patient ? (
            <Button
              title={t('inbox.convertPatient')}
              icon={<UserPlus size={16} color={colors.textOnAccent} />}
              onPress={() => {
                const parts = (contact?.name || '').trim().split(/\s+/);
                setPatientForm({
                  name: parts[0] || '',
                  surname: parts.slice(1).join(' ') || '',
                  tc: '',
                  phone: contactPhone,
                  email: contact?.email || '',
                });
                setInfoOpen(false);
                setConvertOpen(true);
              }}
            />
          ) : null}

          <Button
            title={t('inbox.bookAppointment')}
            variant="secondary"
            icon={<CalendarPlus size={16} color={colors.accent} />}
            onPress={() => {
              setInfoOpen(false);
              setApptOpen(true);
            }}
          />
        </ScrollView>
      </BottomSheetModal>

      {/* Convert to Patient Sheet */}
      <BottomSheetModal
        visible={convertOpen}
        onClose={() => setConvertOpen(false)}
        title={t('inbox.convertPatient')}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <Input
            label={t('visits.firstName')}
            value={patientForm.name}
            onChangeText={(v) => setPatientForm({ ...patientForm, name: v })}
          />
          <Input
            label={t('visits.lastName')}
            value={patientForm.surname}
            onChangeText={(v) => setPatientForm({ ...patientForm, surname: v })}
          />
          <Input
            label={t('visits.tc')}
            value={patientForm.tc}
            onChangeText={(v) => setPatientForm({ ...patientForm, tc: v })}
            keyboardType="number-pad"
          />
          <Input
            label={t('visits.phone')}
            value={patientForm.phone}
            onChangeText={(v) => setPatientForm({ ...patientForm, phone: v })}
            keyboardType="phone-pad"
          />
          <Input
            label={t('visits.emailOptional')}
            value={patientForm.email}
            onChangeText={(v) => setPatientForm({ ...patientForm, email: v })}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Button
            title={t('common.save')}
            loading={convertMutation.isPending}
            onPress={() => convertMutation.mutate()}
            style={{ marginTop: spacing.sm }}
          />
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
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    backgroundColor: colors.warningSoft,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(251, 191, 36, 0.25)',
  },
  aiBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.warning,
  },
  resumeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.warning,
  },
  resumeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#070B14',
  },
  msgList: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  bubbleWrap: {
    flexDirection: 'row',
  },
  bubbleLeft: { justifyContent: 'flex-start' },
  bubbleRight: { justifyContent: 'flex-end' },
  bubble: {
    maxWidth: '80%',
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
  },
  bubbleIn: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  bubbleOut: {
    backgroundColor: colors.accent,
    borderBottomRightRadius: 4,
  },
  aiTag: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.textOnAccent,
    opacity: 0.7,
  },
  bubbleText: {
    fontSize: 15,
    color: colors.textPrimary,
    lineHeight: 21,
  },
  bubbleTime: {
    fontSize: 10,
    color: colors.textMuted,
    alignSelf: 'flex-end',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  aiDraftBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    minHeight: 48,
    maxHeight: 130,
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 20,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
