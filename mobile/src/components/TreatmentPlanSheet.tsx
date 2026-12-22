import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Minus, Plus, Search, Trash2 } from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { BottomSheetModal, Button, Card, Input, Pill } from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { formatMoney, hapticSuccess } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { CatalogService, TreatmentPlanDetail } from '@/types';

type EditableItem = {
  toothNo: string;
  serviceId?: string;
  treatment: string;
  price: string;
  quantity: number;
  vatRate: number;
};

const CURRENCIES = ['TRY', 'EUR', 'USD'] as const;

export function TreatmentPlanSheet({
  visible,
  onClose,
  patientId,
  editingPlan,
  initialToothNo,
  initialService,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  patientId: string;
  editingPlan?: TreatmentPlanDetail | null;
  initialToothNo?: string;
  initialService?: CatalogService | null;
  onSaved?: (msg: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [doctorId, setDoctorId] = useState('');
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>('TRY');
  const [discount, setDiscount] = useState('0');
  const [paymentNote, setPaymentNote] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<EditableItem[]>([]);
  const [serviceSearch, setServiceSearch] = useState('');
  const [toothInput, setToothInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: doctors = [] } = useQuery({
    queryKey: ['catalog-dentists'],
    enabled: visible,
    queryFn: async () => (await clinicApi.get('/catalog/dentists')).data.data as Array<{ id: string; name: string }>,
  });

  const { data: services = [] } = useQuery({
    queryKey: ['catalog-services'],
    enabled: visible,
    queryFn: async () => (await clinicApi.get('/catalog/services')).data.data as CatalogService[],
  });

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setServiceSearch('');
    setToothInput(initialToothNo || '');
    if (editingPlan) {
      setDoctorId(editingPlan.doctorId || editingPlan.doctor?.id || '');
      setCurrency((editingPlan.currency as any) || 'TRY');
      setDiscount(String(editingPlan.discount || 0));
      setPaymentNote(editingPlan.paymentPlan?.note || '');
      setNotes(editingPlan.notes || '');
      setItems(
        (editingPlan.items || []).map((it) => ({
          toothNo: it.toothNo || '',
          serviceId: it.serviceId || undefined,
          treatment: it.treatment,
          price: String(it.price),
          quantity: it.quantity || 1,
          vatRate: Number(it.vatRate || 0),
        }))
      );
    } else {
      setDoctorId('');
      setCurrency('TRY');
      setDiscount('0');
      setPaymentNote('');
      setNotes('');
      setItems(
        initialService
          ? [
              {
                toothNo: initialToothNo || '',
                serviceId: initialService.id,
                treatment: initialService.name,
                price: String(initialService.price),
                quantity: 1,
                vatRate: Number(initialService.vatRate || 0),
              },
            ]
          : []
      );
    }
  }, [visible, editingPlan, initialToothNo, initialService]);

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return services.slice(0, 10);
    return services
      .filter((s) => s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q))
      .slice(0, 12);
  }, [services, serviceSearch]);

  const subtotal = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.price) || 0) * (it.quantity || 1), 0),
    [items]
  );
  const grandTotal = Math.max(0, subtotal - (Number(discount) || 0));

  const addService = (svc: CatalogService) => {
    setItems((prev) => [
      ...prev,
      {
        toothNo: toothInput.trim(),
        serviceId: svc.id,
        treatment: svc.name,
        price: String(svc.price),
        quantity: 1,
        vatRate: Number(svc.vatRate || 0),
      },
    ]);
  };

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['patient-detail', patientId] });
    void queryClient.invalidateQueries({ queryKey: ['clinical-patient', patientId] });
    void queryClient.invalidateQueries({ queryKey: ['treatment-plans'] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (items.length === 0) throw new Error(t('plans.itemsRequired'));
      const payload = {
        doctorId: doctorId || undefined,
        totalPrice: String(subtotal),
        discount: String(Number(discount) || 0),
        subtotal: String(subtotal),
        grandTotal: String(grandTotal),
        currency,
        notes: notes.trim() || undefined,
        paymentPlan: paymentNote.trim() ? { note: paymentNote.trim() } : undefined,
        items: items.map((it, idx) => ({
          toothNo: it.toothNo.trim() || undefined,
          serviceId: it.serviceId || undefined,
          treatment: it.treatment.trim(),
          price: String(Number(it.price) || 0),
          quantity: Math.max(1, it.quantity || 1),
          vatRate: it.vatRate || 0,
          stepOrder: idx + 1,
        })),
      };

      if (editingPlan) {
        await clinicApi.patch(`/treatment/${editingPlan.id}`, payload);
      } else {
        await clinicApi.post('/treatment', { ...payload, patientId });
      }
    },
    onSuccess: () => {
      hapticSuccess();
      invalidate();
      onSaved?.(t('plans.saved'));
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err, t('common.error'))),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!editingPlan) return;
      await clinicApi.delete(`/treatment/${editingPlan.id}`);
    },
    onSuccess: () => {
      hapticSuccess();
      invalidate();
      onSaved?.(t('plans.deleted'));
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err, t('common.error'))),
  });

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title={editingPlan ? t('plans.editPlan') : t('plans.newPlan')}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <InlineToast message={error} tone="danger" onDismiss={() => setError(null)} />

        {/* Doctor & Currency */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
          {CURRENCIES.map((cur) => (
            <Pill key={cur} label={cur} active={currency === cur} onPress={() => setCurrency(cur)} />
          ))}
        </ScrollView>

        {doctors.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>{t('plans.doctor')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
              <Pill label={t('today.unassigned')} active={!doctorId} onPress={() => setDoctorId('')} />
              {doctors.map((d) => (
                <Pill key={d.id} label={d.name} active={doctorId === d.id} onPress={() => setDoctorId(d.id)} />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Catalog picker */}
        <Card style={{ gap: spacing.sm, padding: spacing.md }}>
          <Text style={typography.label}>{t('plans.addService')}</Text>
          <View style={styles.twoCol}>
            <Input
              placeholder={t('plans.toothNo')}
              value={toothInput}
              onChangeText={setToothInput}
              keyboardType="number-pad"
              containerStyle={{ width: 88 }}
            />
            <Input
              placeholder={t('plans.searchService')}
              value={serviceSearch}
              onChangeText={setServiceSearch}
              containerStyle={{ flex: 1 }}
              rightElement={<Search size={15} color={colors.textMuted} />}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            {filteredServices.map((svc) => (
              <TouchableOpacity
                key={svc.id}
                onPress={() => addService(svc)}
                style={styles.svcChip}
              >
                <Text style={styles.svcName} numberOfLines={1}>{svc.name}</Text>
                <Text style={styles.svcPrice}>{formatMoney(svc.price, currency)}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </Card>

        {/* Items list */}
        <View style={{ gap: spacing.xs }}>
          {items.map((it, idx) => (
            <View key={`${it.treatment}-${idx}`} style={styles.itemRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {it.toothNo ? (
                    <Text style={styles.toothBadge}>{it.toothNo}</Text>
                  ) : null}
                  <Text style={typography.bodyMedium} numberOfLines={1}>{it.treatment}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, quantity: Math.max(1, row.quantity - 1) } : row
                        )
                      )
                    }
                  >
                    <Minus size={13} color={colors.textPrimary} />
                  </TouchableOpacity>
                  <Text style={typography.bodyMedium}>{it.quantity}</Text>
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() =>
                      setItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, quantity: row.quantity + 1 } : row))
                      )
                    }
                  >
                    <Plus size={13} color={colors.textPrimary} />
                  </TouchableOpacity>
                  <Text style={[typography.caption, { marginLeft: 6, color: colors.accent }]}>
                    {formatMoney(Number(it.price) * it.quantity, currency)}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                hitSlop={8}
              >
                <Trash2 size={17} color={colors.danger} />
              </TouchableOpacity>
            </View>
          ))}
        </View>

        <View style={styles.twoCol}>
          <Input
            label={t('plans.discount')}
            value={discount}
            onChangeText={setDiscount}
            keyboardType="decimal-pad"
            containerStyle={{ width: 130 }}
          />
          <Input
            label={t('plans.paymentNote')}
            value={paymentNote}
            onChangeText={setPaymentNote}
            placeholder="3 taksit..."
            containerStyle={{ flex: 1 }}
          />
        </View>

        <Input
          label={t('plans.planNotes')}
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{ minHeight: 56, textAlignVertical: 'top' }}
        />

        <View style={styles.totalsBox}>
          <Text style={typography.caption}>
            {t('plans.subtotal')}: {formatMoney(subtotal, currency)}
          </Text>
          <Text style={typography.title}>
            {t('plans.total')}: {formatMoney(grandTotal, currency)}
          </Text>
        </View>

        <Button
          title={t('common.save')}
          loading={saveMutation.isPending}
          onPress={() => saveMutation.mutate()}
        />

        {editingPlan && editingPlan.status === 'DRAFT' ? (
          <Button
            title={t('plans.delete')}
            variant="danger"
            loading={deleteMutation.isPending}
            onPress={() => deleteMutation.mutate()}
          />
        ) : null}
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  pills: {
    gap: spacing.sm,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  svcChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 112,
  },
  svcName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  svcPrice: {
    fontSize: 12,
    color: colors.accent,
    marginTop: 2,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  toothBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.accent,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  qtyBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalsBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.md,
    alignItems: 'flex-end',
    gap: 2,
  },
});
