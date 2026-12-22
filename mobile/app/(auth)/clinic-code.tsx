import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { QrCode, ShieldCheck, X } from 'lucide-react-native';
import { apiErrorMessage, parseClinicCodeInput, resolveClinic } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { Button, Input, Screen } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export default function ClinicCodeScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { locale, setLocale, setClinic, clinicBlockedMessage, clearClinicBlockedMessage } =
    useAuthStore();

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  const submitCode = async (rawValue: string) => {
    const normalized = parseClinicCodeInput(rawValue);
    if (normalized.length < 3) {
      setError(t('auth.clinicCodeRequired'));
      return;
    }

    setLoading(true);
    setError(null);
    clearClinicBlockedMessage();
    try {
      const resolved = await resolveClinic(normalized);
      await setClinic(resolved);
      router.replace('/(auth)/login');
    } catch (err) {
      setError(apiErrorMessage(err, t('auth.invalidClinicCode')));
    } finally {
      setLoading(false);
    }
  };

  const openQrScanner = async () => {
    setError(null);
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        setError(t('auth.qrPermissionDenied'));
        return;
      }
    }
    setScanned(false);
    setQrOpen(true);
  };

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);
    setQrOpen(false);
    const parsed = parseClinicCodeInput(data);
    setCode(parsed);
    void submitCode(data);
  };

  return (
    <Screen style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.inner}
      >
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <View style={styles.logoMark}>
              <ShieldCheck size={20} color={colors.textOnAccent} strokeWidth={2.5} />
            </View>
            <Text style={styles.brandText}>Okliva</Text>
          </View>
          <View style={styles.langToggle}>
            <TouchableOpacity
              onPress={() => void setLocale('tr')}
              style={[styles.langBtn, locale === 'tr' && styles.langBtnActive]}
            >
              <Text style={[styles.langText, locale === 'tr' && styles.langTextActive]}>TR</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void setLocale('en')}
              style={[styles.langBtn, locale === 'en' && styles.langBtnActive]}
            >
              <Text style={[styles.langText, locale === 'en' && styles.langTextActive]}>EN</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.content}>
          <Text style={typography.titleLg}>{t('auth.clinicCodeTitle')}</Text>
          <Text style={styles.subtitle}>{t('auth.clinicCodeSubtitle')}</Text>

          {clinicBlockedMessage ? (
            <View style={styles.alertBox}>
              <Text style={styles.alertText}>{clinicBlockedMessage}</Text>
            </View>
          ) : null}

          <View style={styles.form}>
            <Input
              label={t('auth.clinicCodeLabel')}
              placeholder={t('auth.clinicCodePlaceholder')}
              value={code}
              onChangeText={(val) => {
                setCode(val.toUpperCase());
                if (error) setError(null);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={() => void submitCode(code)}
              error={error}
              style={{ fontWeight: '700', letterSpacing: 1.5 }}
            />

            <Button
              title={t('auth.continue')}
              loading={loading}
              onPress={() => void submitCode(code)}
              style={{ marginTop: spacing.md }}
            />

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>VEYA</Text>
              <View style={styles.dividerLine} />
            </View>

            <Button
              title={t('auth.scanQr')}
              variant="secondary"
              icon={<QrCode size={18} color={colors.accent} />}
              onPress={() => void openQrScanner()}
            />
          </View>
        </View>

        <Text style={styles.footerText}>{t('auth.brandSubtitle')}</Text>
      </KeyboardAvoidingView>

      <Modal visible={qrOpen} animationType="slide" onRequestClose={() => setQrOpen(false)}>
        <View style={styles.qrContainer}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={handleBarcodeScanned}
          />
          <View style={styles.qrOverlay}>
            <View style={styles.qrHeader}>
              <Text style={typography.heading}>{t('auth.qrModalTitle')}</Text>
              <TouchableOpacity
                onPress={() => setQrOpen(false)}
                style={styles.qrClose}
                hitSlop={10}
              >
                <X size={20} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={styles.qrFrameWrap}>
              <View style={styles.qrFrame} />
              <Text style={styles.qrHint}>{t('auth.qrHint')}</Text>
            </View>
            <View style={{ height: 48 }} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  inner: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoMark: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    fontSize: 21,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  langToggle: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  langBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  langBtnActive: {
    backgroundColor: colors.accent,
  },
  langText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  langTextActive: {
    color: colors.textOnAccent,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    lineHeight: 22,
  },
  alertBox: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  alertText: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 19,
  },
  form: {
    marginTop: spacing.xxl,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.lg,
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 1,
  },
  footerText: {
    textAlign: 'center',
    fontSize: 12,
    color: colors.textMuted,
  },
  qrContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  qrOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: 56,
    paddingBottom: 40,
    backgroundColor: 'rgba(7, 11, 20, 0.45)',
  },
  qrHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  qrClose: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(19, 28, 46, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrFrameWrap: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  qrFrame: {
    width: 240,
    height: 240,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: colors.accent,
    backgroundColor: 'transparent',
  },
  qrHint: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 20,
  },
});
