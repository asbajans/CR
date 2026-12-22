import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, Search, X } from 'lucide-react-native';
import { clinicApi } from '@/api/client';
import { Input } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { LeadSummary, PatientSummary, StaffMember } from '@/types';

export function InlineToast({
  message,
  tone = 'success',
  onDismiss,
}: {
  message: string | null;
  tone?: 'success' | 'danger';
  onDismiss?: () => void;
}) {
  if (!message) return null;
  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onDismiss}
      style={[
        styles.toast,
        tone === 'danger' ? styles.toastDanger : styles.toastSuccess,
      ]}
    >
      <Text
        style={[
          styles.toastText,
          { color: tone === 'danger' ? colors.danger : colors.success },
        ]}
      >
        {message}
      </Text>
    </TouchableOpacity>
  );
}

export function PatientSearchPicker({
  value,
  onSelect,
  label,
}: {
  value: PatientSummary | null;
  onSelect: (patient: PatientSummary | null) => void;
  label?: string;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');

  const { data: patients = [], isFetching } = useQuery({
    queryKey: ['picker-patients', search],
    queryFn: async () => {
      const res = await clinicApi.get('/patients', {
        params: search.trim() ? { search: search.trim() } : {},
      });
      return (res.data?.data || []) as PatientSummary[];
    },
  });

  if (value) {
    return (
      <View>
        {label ? <Text style={styles.label}>{label}</Text> : null}
        <View style={styles.selectedCard}>
          <View style={{ flex: 1 }}>
            <Text style={typography.bodyMedium}>
              {value.name} {value.surname}
            </Text>
            <Text style={typography.caption}>
              {value.hastaNo} · {value.phone}
            </Text>
          </View>
          <TouchableOpacity onPress={() => onSelect(null)} hitSlop={8} style={styles.clearBtn}>
            <X size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <Input
        label={label || t('today.selectPatient')}
        placeholder={t('today.searchPatientPlaceholder')}
        value={search}
        onChangeText={setSearch}
        rightElement={
          isFetching ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Search size={16} color={colors.textMuted} />
          )
        }
      />
      <ScrollView style={styles.dropdown} nestedScrollEnabled>
        {patients.slice(0, 12).map((p) => (
          <TouchableOpacity
            key={p.id}
            style={styles.optionRow}
            onPress={() => onSelect(p)}
          >
            <View style={{ flex: 1 }}>
              <Text style={typography.bodyMedium} numberOfLines={1}>
                {p.name} {p.surname}
              </Text>
              <Text style={[typography.caption, { fontSize: 12 }]}>
                {p.hastaNo} · {p.phone}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
        {!isFetching && patients.length === 0 ? (
          <Text style={styles.emptyOption}>—</Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function LeadSearchPicker({
  value,
  onSelect,
  label,
}: {
  value: LeadSummary | null;
  onSelect: (lead: LeadSummary | null) => void;
  label?: string;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');

  const { data: leads = [], isFetching } = useQuery({
    queryKey: ['picker-leads', search],
    queryFn: async () => {
      const res = await clinicApi.get('/leads', {
        params: search.trim() ? { q: search.trim() } : {},
      });
      return (res.data?.data || []) as LeadSummary[];
    },
  });

  if (value) {
    return (
      <View>
        {label ? <Text style={styles.label}>{label}</Text> : null}
        <View style={styles.selectedCard}>
          <View style={{ flex: 1 }}>
            <Text style={typography.bodyMedium}>{value.name}</Text>
            <Text style={typography.caption}>
              {value.source} · {value.phone}
            </Text>
          </View>
          <TouchableOpacity onPress={() => onSelect(null)} hitSlop={8} style={styles.clearBtn}>
            <X size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <Input
        label={label || t('today.selectLead')}
        placeholder={t('today.searchLeadPlaceholder')}
        value={search}
        onChangeText={setSearch}
        rightElement={
          isFetching ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Search size={16} color={colors.textMuted} />
          )
        }
      />
      <ScrollView style={styles.dropdown} nestedScrollEnabled>
        {leads.slice(0, 12).map((l) => (
          <TouchableOpacity
            key={l.id}
            style={styles.optionRow}
            onPress={() => onSelect(l)}
          >
            <View style={{ flex: 1 }}>
              <Text style={typography.bodyMedium} numberOfLines={1}>
                {l.name}
              </Text>
              <Text style={[typography.caption, { fontSize: 12 }]}>
                {l.source} · {l.phone}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
        {!isFetching && leads.length === 0 ? (
          <Text style={styles.emptyOption}>—</Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function StaffPicker({
  appointmentType,
  value,
  onChange,
}: {
  appointmentType: 'MEETING' | 'EXAMINATION' | 'TREATMENT';
  value: string;
  onChange: (userId: string) => void;
}) {
  const { t } = useTranslation();
  const { data: staff = [] } = useQuery({
    queryKey: ['staff-list'],
    queryFn: async () => (await clinicApi.get('/users/staff')).data.data as StaffMember[],
    staleTime: 60_000,
  });

  const requiredRole = appointmentType === 'MEETING' ? 'SALES' : 'DENTIST';
  const filtered = staff.filter((m) => m.role === requiredRole);

  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{t('today.selectStaff')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.staffRow}>
        <TouchableOpacity
          onPress={() => onChange('')}
          style={[styles.staffChip, !value && styles.staffChipActive]}
        >
          <Text style={[styles.staffText, !value && styles.staffTextActive]}>
            {t('today.unassigned')}
          </Text>
        </TouchableOpacity>
        {filtered.map((member) => {
          const active = value === member.id;
          return (
            <TouchableOpacity
              key={member.id}
              onPress={() => onChange(member.id)}
              style={[styles.staffChip, active && styles.staffChipActive]}
            >
              {active ? <Check size={13} color={colors.textOnAccent} /> : null}
              <Text style={[styles.staffText, active && styles.staffTextActive]}>
                {member.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    marginBottom: spacing.sm,
  },
  toastSuccess: {
    backgroundColor: colors.successSoft,
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  toastDanger: {
    backgroundColor: colors.dangerSoft,
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  toastText: {
    fontSize: 13,
    fontWeight: '600',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 6,
  },
  selectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.accent,
    padding: spacing.md,
    gap: spacing.sm,
  },
  clearBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropdown: {
    maxHeight: 150,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  emptyOption: {
    textAlign: 'center',
    color: colors.textMuted,
    paddingVertical: spacing.md,
    fontSize: 13,
  },
  staffRow: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  staffChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  staffChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  staffText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  staffTextActive: {
    color: colors.textOnAccent,
  },
});
