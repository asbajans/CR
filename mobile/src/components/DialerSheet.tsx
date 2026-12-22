import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Delete, Phone } from 'lucide-react-native';
import { useVoipStore } from '@/store/voipStore';
import { BottomSheetModal, Pill } from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { apiErrorMessage } from '@/api/client';
import { colors, radius, spacing, typography } from '@/theme/tokens';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export function DialerSheet() {
  const { t } = useTranslation();
  const { dialerOpen, dialerPreset, closeDialer, startCall, registrationState, sipConfig } =
    useVoipStore();

  const [number, setNumber] = useState('');
  const [mode, setMode] = useState<'sip' | 'ami' | 'tel'>('sip');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!dialerOpen) return;
    setNumber(dialerPreset || '');
    setError(null);
    if (registrationState === 'registered') setMode('sip');
    else if (sipConfig?.fallbackClickToCall) setMode('ami');
    else setMode('tel');
  }, [dialerOpen, dialerPreset, registrationState, sipConfig?.fallbackClickToCall]);

  const handleCall = async () => {
    if (!number.trim()) return;
    setError(null);
    try {
      await startCall({ number: number.trim(), preferMode: mode });
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    }
  };

  return (
    <BottomSheetModal visible={dialerOpen} onClose={closeDialer} title={t('calls.dialer')}>
      <View style={styles.container}>
        <InlineToast message={error} tone="danger" onDismiss={() => setError(null)} />

        <View style={styles.modeRow}>
          <Pill
            label={t('calls.callModeSip')}
            active={mode === 'sip'}
            onPress={() => setMode('sip')}
          />
          <Pill
            label={t('calls.callModeAmi')}
            active={mode === 'ami'}
            onPress={() => setMode('ami')}
          />
          <Pill
            label={t('calls.callModeTel')}
            active={mode === 'tel'}
            onPress={() => setMode('tel')}
          />
        </View>

        <View style={styles.displayBox}>
          <Text style={styles.displayText} numberOfLines={1}>
            {number || t('calls.enterNumber')}
          </Text>
          {number ? (
            <TouchableOpacity onPress={() => setNumber((v) => v.slice(0, -1))} hitSlop={10}>
              <Delete size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.keypad}>
          {KEYS.map((key) => (
            <TouchableOpacity
              key={key}
              style={styles.key}
              onPress={() => setNumber((v) => `${v}${key}`)}
            >
              <Text style={styles.keyText}>{key}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          onPress={() => void handleCall()}
          disabled={!number.trim()}
          style={[styles.callBtn, !number.trim() && { opacity: 0.45 }]}
        >
          <Phone size={24} color={colors.textOnAccent} />
          <Text style={styles.callBtnText}>{t('calls.call')}</Text>
        </TouchableOpacity>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    alignItems: 'center',
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  displayBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
  displayText: {
    ...typography.title,
    flex: 1,
    fontSize: 24,
    letterSpacing: 1,
  },
  keypad: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  key: {
    width: '31%',
    height: 54,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  callBtn: {
    width: '100%',
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: colors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: spacing.xs,
  },
  callBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textOnAccent,
  },
});
