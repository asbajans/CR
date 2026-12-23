import React, { useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Search, Users } from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import {
  Avatar,
  Badge,
  BottomSheetModal,
  Button,
  EmptyState,
  Input,
  Screen,
} from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { formatMoney, hapticSuccess } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { PatientSummary } from '@/types';

export default function PatientsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const role = useAuthStore((s) => s.user?.role || 'CALL_CENTER');
  const canSeeBalance = ['ADMIN', 'BANKO', 'DENTIST'].includes(role);

  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', surname: '', tc: '', phone: '', email: '', birthDate: '', address: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [dupCheck, setDupCheck] = useState<{ patients: any[]; tcConflict: any } | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'danger' } | null>(null);

  useEffect(() => {
    if (!createOpen) {
      setDupCheck(null);
      return;
    }
    const phoneDigits = form.phone.replace(/\D/g, '');
    const tcClean = form.tc.trim();
    if (phoneDigits.length < 7 && tcClean.length < 5) {
      setDupCheck(null);
      return;
    }
    const timer = setTimeout(() => {
      clinicApi
        .get('/patients/check-duplicate', { params: { phone: form.phone.trim(), tc: tcClean } })
        .then((res) => {
          const d = res.data?.data;
          setDupCheck(
            d?.hasDuplicates ? { patients: d.patients || [], tcConflict: d.tcConflict || null } : null
          );
        })
        .catch(() => setDupCheck(null));
    }, 350);
    return () => clearTimeout(timer);
  }, [createOpen, form.phone, form.tc]);

  const showToast = (msg: string, tone: 'success' | 'danger' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((prev) => (prev?.msg === msg ? null : prev)), 3000);
  };

  const { data: patients = [], isRefetching, refetch } = useQuery({
    queryKey: ['patients', search],
    queryFn: async () => {
      const res = await clinicApi.get('/patients', {
        params: search.trim() ? { search: search.trim() } : {},
      });
      return (res.data?.data || []) as PatientSummary[];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (allowDuplicatePhone?: boolean) => {
      const res = await clinicApi.post('/patients', {
        name: form.name.trim(),
        surname: form.surname.trim(),
        tc: form.tc.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        birthDate: form.birthDate.trim() || undefined,
        address: form.address.trim() || undefined,
        allowDuplicatePhone: Boolean(allowDuplicatePhone),
      });
      return res.data?.data as PatientSummary;
    },
    onSuccess: (patient) => {
      hapticSuccess();
      setCreateOpen(false);
      setDupCheck(null);
      setForm({ name: '', surname: '', tc: '', phone: '', email: '', birthDate: '', address: '' });
      setFormError(null);
      showToast(t('patients.created'), 'success');
      void queryClient.invalidateQueries({ queryKey: ['patients'] });
      if (patient?.id) {
        router.push(`/patient/${patient.id}` as any);
      }
    },
    onError: (err: any) => {
      const resp = err?.response?.data;
      if (resp?.code === 'DUPLICATE_TC' || resp?.code === 'DUPLICATE_PHONE') {
        setDupCheck({
          patients: resp?.data?.patients || [],
          tcConflict: resp?.code === 'DUPLICATE_TC' ? resp?.data?.patients?.[0] || null : null,
        });
        return;
      }
      setFormError(apiErrorMessage(err, t('common.error')));
    },
  });

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={typography.caption}>{t('patients.subtitle')}</Text>
            <Text style={typography.titleLg}>{t('patients.title')}</Text>
          </View>
          <TouchableOpacity onPress={() => setCreateOpen(true)} style={styles.addBtn} hitSlop={8}>
            <Plus size={20} color={colors.textOnAccent} strokeWidth={2.6} />
          </TouchableOpacity>
        </View>

        <InlineToast
          message={toast?.msg || null}
          tone={toast?.tone || 'success'}
          onDismiss={() => setToast(null)}
        />

        <Input
          placeholder={t('patients.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          rightElement={<Search size={16} color={colors.textMuted} />}
        />

        {patients.length === 0 ? (
          <EmptyState
            icon={<Users size={24} color={colors.accent} />}
            title={t('patients.empty')}
            actionLabel={t('patients.newPatient')}
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <View style={{ gap: spacing.sm }}>
            {patients.map((p) => {
              const fullName = `${p.name} ${p.surname}`.trim();
              const bal = Number(p.balance || 0);
              return (
                <TouchableOpacity
                  key={p.id}
                  activeOpacity={0.8}
                  onPress={() => router.push(`/patient/${p.id}` as any)}
                  style={styles.row}
                >
                  <Avatar name={fullName} size={46} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={typography.bodyMedium} numberOfLines={1}>
                      {fullName}
                    </Text>
                    <Text style={typography.caption} numberOfLines={1}>
                      {p.hastaNo} · {p.phone}
                    </Text>
                  </View>
                  {canSeeBalance && bal > 0 ? (
                    <Badge label={formatMoney(bal)} tone="warning" />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      <BottomSheetModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('patients.newPatient')}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <InlineToast message={formError} tone="danger" onDismiss={() => setFormError(null)} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Input
              label={`${t('visits.firstName')} *`}
              value={form.name}
              onChangeText={(v) => setForm({ ...form, name: v })}
              containerStyle={{ flex: 1 }}
            />
            <Input
              label={`${t('visits.lastName')} *`}
              value={form.surname}
              onChangeText={(v) => setForm({ ...form, surname: v })}
              containerStyle={{ flex: 1 }}
            />
          </View>
          <Input
            label={`${t('visits.tc')} *`}
            value={form.tc}
            onChangeText={(v) => setForm({ ...form, tc: v })}
            keyboardType="number-pad"
          />
          <Input
            label={`${t('visits.phone')} *`}
            value={form.phone}
            onChangeText={(v) => setForm({ ...form, phone: v })}
            keyboardType="phone-pad"
          />
          <Input
            label={t('visits.emailOptional')}
            value={form.email}
            onChangeText={(v) => setForm({ ...form, email: v })}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Input
            label={t('patients.birthDate')}
            value={form.birthDate}
            onChangeText={(v) => setForm({ ...form, birthDate: v })}
            placeholder="1990-05-15"
          />
          <Input
            label={t('patients.address')}
            value={form.address}
            onChangeText={(v) => setForm({ ...form, address: v })}
            multiline
          />
          {dupCheck && dupCheck.patients.length > 0 ? (
            <View style={styles.dupBox}>
              <Text style={styles.dupTitle}>
                {dupCheck.tcConflict ? t('patients.duplicateTcWarning') : t('patients.duplicatePhoneWarning')}
              </Text>
              {dupCheck.patients.map((p: any) => (
                <View key={p.id} style={styles.dupRow}>
                  <Text style={styles.dupText}>
                    {p.name} {p.surname} · {p.hastaNo} · {p.phone}
                  </Text>
                  <Button
                    title={t('patients.openExisting')}
                    variant="secondary"
                    compact
                    onPress={() => {
                      setCreateOpen(false);
                      router.push(`/patient/${p.id}` as any);
                    }}
                  />
                </View>
              ))}
            </View>
          ) : null}
          {dupCheck?.tcConflict ? null : dupCheck?.patients?.length ? (
            <Button
              title={t('patients.saveAnyway')}
              loading={createMutation.isPending}
              onPress={() => createMutation.mutate(true)}
              style={{ marginTop: spacing.xs }}
            />
          ) : (
            <Button
              title={t('common.save')}
              loading={createMutation.isPending}
              onPress={() => createMutation.mutate(false)}
              style={{ marginTop: spacing.xs }}
            />
          )}
        </ScrollView>
      </BottomSheetModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: 120,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dupBox: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.warningSoft,
    gap: spacing.xs,
  },
  dupTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.warning,
  },
  dupRow: {
    gap: 6,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
  },
  dupText: {
    fontSize: 12,
    color: colors.textPrimary,
    fontWeight: '600',
  },
});
