import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  Grid3x3,
  Minimize2,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Volume2,
} from 'lucide-react-native';
import { useVoipStore } from '@/store/voipStore';
import { Avatar } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme/tokens';

const DTMF_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

function formatElapsed(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function SoftphoneOverlay() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const {
    activeCall,
    answerCall,
    hangupCall,
    toggleMute,
    toggleSpeaker,
    toggleHold,
    sendDtmf,
    setMinimized,
  } = useVoipStore();

  const [elapsed, setElapsed] = useState(0);
  const [showDtmf, setShowDtmf] = useState(false);

  useEffect(() => {
    if (!activeCall?.connectedAt) {
      setElapsed(0);
      return;
    }
    const tick = () => {
      setElapsed(Math.max(0, Math.floor((Date.now() - activeCall.connectedAt!) / 1000)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeCall?.connectedAt]);

  if (!activeCall) return null;

  const statusText =
    activeCall.state === 'ringing'
      ? activeCall.direction === 'in'
        ? t('calls.incoming')
        : t('calls.calling')
      : activeCall.state === 'connecting'
        ? t('calls.calling')
        : activeCall.state === 'held'
          ? t('calls.held')
          : `${t('calls.connected')} · ${formatElapsed(elapsed)}`;

  if (activeCall.minimized) {
    return (
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => setMinimized(false)}
        style={[styles.banner, { top: insets.top + 8 }]}
      >
        <View style={styles.bannerDot} />
        <Text style={styles.bannerText} numberOfLines={1}>
          {activeCall.remoteName || activeCall.remoteNumber} ·{' '}
          {activeCall.connectedAt ? formatElapsed(elapsed) : statusText}
        </Text>
        <TouchableOpacity onPress={() => void hangupCall()} hitSlop={8}>
          <PhoneOff size={18} color="#fff" />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  }

  return (
    <Modal visible animationType="slide" statusBarTranslucent>
      <View style={[styles.full, { paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 28) }]}>
        <View style={styles.topBar}>
          <Text style={styles.modeTag}>{activeCall.mode.toUpperCase()}</Text>
          <TouchableOpacity onPress={() => setMinimized(true)} style={styles.minBtn} hitSlop={10}>
            <Minimize2 size={18} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <View style={styles.center}>
          <Avatar name={activeCall.remoteName || activeCall.remoteNumber} size={96} />
          <Text style={[typography.titleLg, { marginTop: spacing.xl, textAlign: 'center' }]}>
            {activeCall.remoteName || activeCall.remoteNumber}
          </Text>
          <Text style={[typography.body, { color: colors.textSecondary, marginTop: 4 }]}>
            {activeCall.remoteNumber}
          </Text>
          <Text style={[styles.statusText, { marginTop: spacing.md }]}>{statusText}</Text>
        </View>

        {showDtmf ? (
          <View style={styles.dtmfGrid}>
            {DTMF_KEYS.map((key) => (
              <TouchableOpacity
                key={key}
                style={styles.dtmfKey}
                onPress={() => sendDtmf(key)}
              >
                <Text style={styles.dtmfText}>{key}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={styles.controlsGrid}>
            <TouchableOpacity
              onPress={toggleMute}
              style={[styles.ctrlBtn, activeCall.muted && styles.ctrlBtnActive]}
            >
              {activeCall.muted ? (
                <MicOff size={24} color={colors.textOnAccent} />
              ) : (
                <Mic size={24} color={colors.textPrimary} />
              )}
              <Text style={[styles.ctrlLabel, activeCall.muted && { color: colors.accent }]}>
                {t('calls.mute')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setShowDtmf(true)}
              style={styles.ctrlBtn}
            >
              <Grid3x3 size={24} color={colors.textPrimary} />
              <Text style={styles.ctrlLabel}>{t('calls.keypad')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={toggleSpeaker}
              style={[styles.ctrlBtn, activeCall.speaker && styles.ctrlBtnActive]}
            >
              <Volume2 size={24} color={activeCall.speaker ? colors.textOnAccent : colors.textPrimary} />
              <Text style={[styles.ctrlLabel, activeCall.speaker && { color: colors.accent }]}>
                {t('calls.speaker')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void toggleHold()}
              style={[styles.ctrlBtn, activeCall.onHold && styles.ctrlBtnActive]}
            >
              {activeCall.onHold ? (
                <Play size={24} color={colors.textOnAccent} />
              ) : (
                <Pause size={24} color={colors.textPrimary} />
              )}
              <Text style={[styles.ctrlLabel, activeCall.onHold && { color: colors.accent }]}>
                {t('calls.hold')}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.bottomActions}>
          {showDtmf ? (
            <TouchableOpacity onPress={() => setShowDtmf(false)} style={styles.hideKeypadBtn}>
              <Text style={typography.bodyMedium}>{t('common.close')}</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.callButtons}>
            {activeCall.direction === 'in' && activeCall.state === 'ringing' ? (
              <TouchableOpacity
                onPress={() => void answerCall()}
                style={[styles.roundAction, { backgroundColor: colors.success }]}
              >
                <Phone size={28} color={colors.textOnAccent} />
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              onPress={() => void hangupCall()}
              style={[styles.roundAction, { backgroundColor: '#EF4444' }]}
            >
              <PhoneOff size={28} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#16A34A',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 11,
    elevation: 16,
  },
  bannerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#fff',
  },
  bannerText: {
    flex: 1,
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  full: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.xl,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modeTag: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.accent,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    letterSpacing: 1,
  },
  minBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
  },
  statusText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.accent,
  },
  controlsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: spacing.lg,
  },
  ctrlBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    gap: 4,
  },
  ctrlBtnActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  ctrlLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textSecondary,
    position: 'absolute',
    bottom: -20,
  },
  dtmfGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 14,
  },
  dtmfKey: {
    width: 72,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dtmfText: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  bottomActions: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  hideKeypadBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  callButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
  },
  roundAction: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
