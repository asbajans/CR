import React from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Building2, Fingerprint, Globe, LogOut, RefreshCw } from 'lucide-react-native';
import { useAuthStore } from '@/store/authStore';
import { Avatar, Badge, BottomSheetModal, Button } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export function ProfileSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const {
    user,
    clinic,
    locale,
    biometricEnabled,
    setLocale,
    setBiometricEnabled,
    logout,
    clearClinic,
  } = useAuthStore();

  const handleChangeClinic = async () => {
    onClose();
    await clearClinic();
  };

  const handleLogout = async () => {
    onClose();
    await logout();
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose} title={t('profile.title')}>
      <View style={styles.container}>
        <View style={styles.userRow}>
          <Avatar name={user?.name} size={52} />
          <View style={styles.userMeta}>
            <Text style={typography.heading}>{user?.name || '-'}</Text>
            <Text style={[typography.caption, { marginTop: 2 }]}>{user?.email || ''}</Text>
            {user?.role ? (
              <Badge label={t(`roles.${user.role}`)} tone="accent" style={{ marginTop: 6 }} />
            ) : null}
          </View>
        </View>

        <View style={styles.infoCard}>
          <View style={styles.infoIcon}>
            <Building2 size={18} color={colors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={typography.caption}>{t('profile.activeClinic')}</Text>
            <Text style={typography.bodyMedium}>{clinic?.clinicName || '-'}</Text>
            <Text style={styles.codeText}>
              {t('profile.clinicCode')}: {clinic?.clinicCode || '-'}
            </Text>
          </View>
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <Globe size={18} color={colors.textSecondary} />
            <Text style={typography.bodyMedium}>{t('profile.language')}</Text>
          </View>
          <View style={styles.langToggle}>
            <TouchableOpacity
              onPress={() => setLocale('tr')}
              style={[styles.langBtn, locale === 'tr' && styles.langBtnActive]}
            >
              <Text style={[styles.langText, locale === 'tr' && styles.langTextActive]}>TR</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setLocale('en')}
              style={[styles.langBtn, locale === 'en' && styles.langBtnActive]}
            >
              <Text style={[styles.langText, locale === 'en' && styles.langTextActive]}>EN</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <Fingerprint size={18} color={colors.textSecondary} />
            <View style={{ flex: 1 }}>
              <Text style={typography.bodyMedium}>{t('profile.biometric')}</Text>
              <Text style={[typography.caption, { fontSize: 12 }]}>{t('profile.biometricHint')}</Text>
            </View>
          </View>
          <Switch
            value={biometricEnabled}
            onValueChange={(val) => void setBiometricEnabled(val)}
            trackColor={{ false: colors.cardElevated, true: colors.accent }}
            thumbColor="#fff"
          />
        </View>

        <View style={styles.actions}>
          <Button
            title={t('profile.changeClinic')}
            variant="secondary"
            icon={<RefreshCw size={16} color={colors.textPrimary} />}
            onPress={() => void handleChangeClinic()}
          />
          <Button
            title={t('profile.logout')}
            variant="danger"
            icon={<LogOut size={16} color={colors.danger} />}
            onPress={() => void handleLogout()}
          />
        </View>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  userMeta: {
    flex: 1,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
    marginTop: 2,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  settingLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  langToggle: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  langBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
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
  actions: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
});
