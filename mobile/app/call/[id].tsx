import React, { useEffect, useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Audio } from 'expo-av';
import {
  ArrowLeft,
  MessageCircle,
  Pause,
  Phone,
  Play,
  Sparkles,
  FileAudio,
} from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useVoipStore } from '@/store/voipStore';
import { Avatar, Badge, Button, Card, Input, LoadingView, Screen } from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { formatTimeTR, hapticSuccess } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { CallLogItem } from '@/types';

function formatDur(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function CallDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const startCall = useVoipStore((s) => s.startCall);

  const soundRef = useRef<Audio.Sound | null>(null);
  const [playing, setPlaying] = useState(false);
  const [positionSec, setPositionSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [notes, setNotes] = useState('');
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'danger' } | null>(null);

  const showToast = (msg: string, tone: 'success' | 'danger' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((prev) => (prev?.msg === msg ? null : prev)), 3200);
  };

  const { data: call, isLoading } = useQuery({
    queryKey: ['call-detail', id],
    enabled: Boolean(id),
    queryFn: async () => (await clinicApi.get(`/telephony/calls/${id}`)).data.data as CallLogItem,
  });

  useEffect(() => {
    if (call?.notes !== undefined && call.notes !== null) {
      setNotes(call.notes);
    }
  }, [call?.notes]);

  useEffect(() => {
    return () => {
      if (soundRef.current) {
        void soundRef.current.unloadAsync();
      }
    };
  }, []);

  const toggleAudio = async () => {
    if (!call?.recordingUrl) return;
    try {
      if (!soundRef.current) {
        const { sound } = await Audio.Sound.createAsync(
          { uri: call.recordingUrl },
          { shouldPlay: true },
          (status) => {
            if (status.isLoaded) {
              setPlaying(status.isPlaying);
              setPositionSec((status.positionMillis || 0) / 1000);
              setDurationSec((status.durationMillis || 0) / 1000);
              if (status.didJustFinish) setPlaying(false);
            }
          }
        );
        soundRef.current = sound;
        return;
      }
      if (playing) {
        await soundRef.current.pauseAsync();
      } else {
        await soundRef.current.playAsync();
      }
    } catch (err) {
      showToast(apiErrorMessage(err, t('common.error')), 'danger');
    }
  };

  const transcribeMutation = useMutation({
    mutationFn: async () =>
      (await clinicApi.post(`/telephony/calls/${id}/transcribe`, { autoAnalyze: true })).data.data,
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['call-detail', id] });
      void queryClient.invalidateQueries({ queryKey: ['telephony-calls'] });
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const analyzeMutation = useMutation({
    mutationFn: async () => (await clinicApi.post(`/telephony/calls/${id}/analyze`)).data.data,
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['call-detail', id] });
      void queryClient.invalidateQueries({ queryKey: ['telephony-calls'] });
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const saveNotesMutation = useMutation({
    mutationFn: async () => {
      await clinicApi.patch(`/telephony/calls/${id}`, { notes: notes.trim() || null });
    },
    onSuccess: () => {
      hapticSuccess();
      showToast(t('calls.notesSaved'), 'success');
      void queryClient.invalidateQueries({ queryKey: ['call-detail', id] });
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  if (isLoading || !call) {
    return <LoadingView />;
  }

  const targetNumber = call.direction === 'OUTBOUND' ? call.toNumber || call.fromNumber : call.fromNumber;
  const who = call.patient
    ? `${call.patient.name} ${call.patient.surname}`.trim()
    : call.lead?.name || targetNumber;
  const waDigits = targetNumber.replace(/\D/g, '');

  return (
    <Screen style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={typography.heading}>{t('calls.title')}</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <InlineToast
          message={toast?.msg || null}
          tone={toast?.tone || 'success'}
          onDismiss={() => setToast(null)}
        />

        <Card style={styles.heroCard}>
          <Avatar name={who} size={64} channel="PBX" />
          <Text style={[typography.title, { marginTop: spacing.md }]}>{who}</Text>
          <Text style={typography.caption}>
            {targetNumber} · {formatTimeTR(call.startedAt)} · {formatDur(call.durationSec)}
          </Text>
          <View style={styles.badgeRow}>
            <Badge
              label={call.status}
              tone={call.status === 'MISSED' ? 'danger' : call.status === 'COMPLETED' ? 'success' : 'accent'}
            />
            {call.extension ? <Badge label={`Dahili ${call.extension}`} tone="neutral" /> : null}
          </View>
          <View style={styles.actionRow}>
            <Button
              title={t('calls.call')}
              compact
              icon={<Phone size={15} color={colors.textOnAccent} />}
              onPress={() =>
                void startCall({
                  number: targetNumber,
                  name: who,
                  patientId: call.patient?.id,
                  leadId: call.lead?.id,
                })
              }
              style={{ flex: 1 }}
            />
            {waDigits ? (
              <Button
                title="WhatsApp"
                variant="secondary"
                compact
                icon={<MessageCircle size={15} color={colors.channels.WHATSAPP} />}
                onPress={() => void Linking.openURL(`https://wa.me/${waDigits}`)}
                style={{ flex: 1 }}
              />
            ) : null}
          </View>
        </Card>

        {call.recordingUrl ? (
          <Card style={{ gap: spacing.sm }}>
            <Text style={typography.label}>{t('calls.recording')}</Text>
            <View style={styles.playerRow}>
              <TouchableOpacity onPress={() => void toggleAudio()} style={styles.playBtn}>
                {playing ? (
                  <Pause size={18} color={colors.textOnAccent} />
                ) : (
                  <Play size={18} color={colors.textOnAccent} />
                )}
              </TouchableOpacity>
              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0}%`,
                      },
                    ]}
                  />
                </View>
                <Text style={typography.caption}>
                  {formatDur(positionSec)} / {formatDur(durationSec || call.durationSec)}
                </Text>
              </View>
            </View>
          </Card>
        ) : null}

        <Card style={{ gap: spacing.sm }}>
          <View style={styles.cardHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} color={colors.accent} />
              <Text style={typography.label}>{t('calls.aiAnalysis')}</Text>
            </View>
            <Button
              title={t('calls.analyze')}
              variant="secondary"
              compact
              loading={analyzeMutation.isPending}
              onPress={() => analyzeMutation.mutate()}
            />
          </View>
          {call.aiSummary ? (
            <Text style={styles.bodyText}>{call.aiSummary}</Text>
          ) : (
            <Text style={typography.caption}>—</Text>
          )}
          <View style={styles.badgeRow}>
            {call.aiSentiment ? <Badge label={call.aiSentiment} tone="accent" /> : null}
            {call.aiIntent ? <Badge label={call.aiIntent} tone="neutral" /> : null}
            {call.aiScore != null ? <Badge label={`Skor: ${call.aiScore}`} tone="success" /> : null}
          </View>
          {call.aiSuggestedAction ? (
            <View style={styles.suggestedBox}>
              <Text style={typography.label}>{t('calls.suggestedAction')}</Text>
              <Text style={[styles.bodyText, { marginTop: 4 }]}>{call.aiSuggestedAction}</Text>
            </View>
          ) : null}
        </Card>

        <Card style={{ gap: spacing.sm }}>
          <View style={styles.cardHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <FileAudio size={15} color={colors.accent} />
              <Text style={typography.label}>{t('calls.transcript')}</Text>
            </View>
            {call.recordingUrl ? (
              <Button
                title={t('calls.transcribe')}
                variant="secondary"
                compact
                loading={transcribeMutation.isPending}
                onPress={() => transcribeMutation.mutate()}
              />
            ) : null}
          </View>
          <Text style={call.transcriptText ? styles.bodyText : typography.caption}>
            {call.transcriptText || '—'}
          </Text>
        </Card>

        <Card style={{ gap: spacing.sm }}>
          <Input
            label={t('calls.notes')}
            value={notes}
            onChangeText={setNotes}
            multiline
            style={{ minHeight: 80, textAlignVertical: 'top' }}
          />
          <Button
            title={t('calls.saveNotes')}
            loading={saveNotesMutation.isPending}
            onPress={() => saveNotesMutation.mutate()}
          />
        </Card>
      </ScrollView>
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
  heroCard: {
    alignItems: 'center',
    gap: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: spacing.xs,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
    marginTop: spacing.md,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  playBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.accent,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  bodyText: {
    fontSize: 14,
    color: colors.textPrimary,
    lineHeight: 20,
  },
  suggestedBox: {
    marginTop: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
  },
});
