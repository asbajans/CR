import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage, resolveClinic } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { Button, LoadingView, Screen } from '@/components/ui';
import { colors, spacing, typography } from '@/theme/tokens';

export default function ClinicDeepLinkScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const setClinic = useAuthStore((s) => s.setClinic);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        if (!code) throw new Error(t('auth.invalidClinicCode'));
        const resolved = await resolveClinic(String(code));
        if (!active) return;
        await setClinic(resolved);
        router.replace('/(auth)/login');
      } catch (err) {
        if (!active) return;
        setError(apiErrorMessage(err, t('auth.invalidClinicCode')));
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [code, router, setClinic, t]);

  if (!error) {
    return <LoadingView label={t('common.loading')} />;
  }

  return (
    <Screen style={styles.container}>
      <View style={styles.box}>
        <Text style={typography.title}>{t('auth.clinicCodeTitle')}</Text>
        <Text style={[typography.body, { color: colors.danger, textAlign: 'center', marginTop: spacing.md }]}>
          {error}
        </Text>
        <Button
          title={t('auth.continue')}
          onPress={() => router.replace('/(auth)/clinic-code')}
          style={{ marginTop: spacing.xl, width: '100%' }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  box: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
  },
});
