import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Building2, Eye, EyeOff, RefreshCw } from 'lucide-react-native';
import { apiErrorMessage } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { Button, Input, Screen } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { clinic, login, clearClinic, clinicBlockedMessage } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError(t('auth.loginFailed'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await login(email, password);
      router.replace('/(tabs)/today');
    } catch (err) {
      setError(apiErrorMessage(err, t('auth.loginFailed')));
    } finally {
      setLoading(false);
    }
  };

  const handleChangeClinic = async () => {
    await clearClinic();
    router.replace('/(auth)/clinic-code');
  };

  return (
    <Screen style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.inner}
      >
        <View style={styles.clinicCard}>
          <View style={styles.clinicIcon}>
            <Building2 size={20} color={colors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={typography.bodyMedium} numberOfLines={1}>
              {clinic?.clinicName || '-'}
            </Text>
            <Text style={styles.clinicCode}>{clinic?.clinicCode || ''}</Text>
          </View>
          <TouchableOpacity
            onPress={() => void handleChangeClinic()}
            style={styles.switchBtn}
            hitSlop={8}
          >
            <RefreshCw size={14} color={colors.accent} />
            <Text style={styles.switchText}>{t('auth.changeClinic')}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.content}>
          <Text style={typography.titleLg}>{t('auth.loginTitle')}</Text>
          <Text style={styles.subtitle}>{t('auth.loginSubtitle')}</Text>

          {clinicBlockedMessage ? (
            <View style={styles.alertBox}>
              <Text style={styles.alertText}>{clinicBlockedMessage}</Text>
            </View>
          ) : null}

          <View style={styles.form}>
            <Input
              label={t('auth.emailLabel')}
              placeholder={t('auth.emailPlaceholder')}
              value={email}
              onChangeText={(val) => {
                setEmail(val);
                if (error) setError(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
            />

            <Input
              label={t('auth.passwordLabel')}
              placeholder={t('auth.passwordPlaceholder')}
              value={password}
              onChangeText={(val) => {
                setPassword(val);
                if (error) setError(null);
              }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => void handleLogin()}
              containerStyle={{ marginTop: spacing.md }}
              error={error}
              rightElement={
                <TouchableOpacity onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                  {showPassword ? (
                    <EyeOff size={18} color={colors.textSecondary} />
                  ) : (
                    <Eye size={18} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>
              }
            />

            <Button
              title={t('auth.signIn')}
              loading={loading}
              onPress={() => void handleLogin()}
              style={{ marginTop: spacing.xl }}
            />
          </View>
        </View>

        <Text style={styles.footerText}>Okliva CRM</Text>
      </KeyboardAvoidingView>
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
  clinicCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.md,
  },
  clinicIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clinicCode: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accent,
    marginTop: 1,
    letterSpacing: 0.6,
  },
  switchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
  },
  switchText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accent,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.sm,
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
  },
  form: {
    marginTop: spacing.xxl,
  },
  footerText: {
    textAlign: 'center',
    fontSize: 12,
    color: colors.textMuted,
  },
});
