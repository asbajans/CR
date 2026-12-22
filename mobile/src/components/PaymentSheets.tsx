import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { BottomSheetModal, Button, Input, Pill } from '@/components/ui';
import { InlineToast, PatientSearchPicker } from '@/components/Pickers';
import { formatMoney, hapticSuccess } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import {
  CashRegisterSummary,
  InvoiceRecord,
  PatientSummary,
  PaymentMethodItem,
  TreatmentPlanDetail,
} from '@/types';

export function CollectSheet({
  visible,
  onClose,
  invoice,
  patient,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  invoice?: InvoiceRecord | null;
  patient?: { id: string; name: string; surname: string; hastaNo?: string } | null;
  onSaved?: (msg: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [selectedPatient, setSelectedPatient] = useState<PatientSummary | null>(null);
  const [amount, setAmount] = useState('');
  const [methodId, setMethodId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: methods = [] } = useQuery({
    queryKey: ['payment-methods'],
    enabled: visible,
    queryFn: async () =>
      ((await clinicApi.get('/collections/payment-methods')).data.data as PaymentMethodItem[]).filter(
        (m) => m.isActive
      ),
  });

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setNotes('');
    if (invoice) {
      const rem = Math.max(0, Number(invoice.amount || 0) - Number(invoice.paidAmount || 0));
      setAmount(rem > 0 ? String(rem) : '');
    } else {
      setAmount('');
    }
    if (patient) {
      setSelectedPatient({
        id: patient.id,
        hastaNo: patient.hastaNo || '',
        name: patient.name,
        surname: patient.surname,
        phone: '',
      });
    } else if (invoice?.plan?.patient) {
      setSelectedPatient({
        id: invoice.plan.patient.id,
        hastaNo: invoice.plan.patient.hastaNo,
        name: invoice.plan.patient.name,
        surname: invoice.plan.patient.surname,
        phone: '',
      });
    } else {
      setSelectedPatient(null);
    }
    if (methods.length > 0) {
      setMethodId((prev) => prev || methods[0].id);
    }
  }, [visible, invoice, patient, methods]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      const num = Number(amount.replace(',', '.'));
      if (!Number.isFinite(num) || num <= 0) throw new Error(t('payments.amountInvalid'));
      if (!methodId) throw new Error(t('payments.methodRequired'));
      const targetPatientId = invoice?.plan?.patientId || selectedPatient?.id;
      if (!invoice?.id && !targetPatientId) throw new Error(t('today.requiredTarget'));

      await clinicApi.post('/collections', {
        invoiceId: invoice?.id || undefined,
        patientId: targetPatientId || undefined,
        amount: num,
        methodId,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['collections'] });
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['my-register'] });
      void queryClient.invalidateQueries({ queryKey: ['cash-registers'] });
      void queryClient.invalidateQueries({ queryKey: ['patient-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
      onSaved?.(t('payments.collectedOk'));
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err, t('common.error'))),
  });

  return (
    <BottomSheetModal visible={visible} onClose={onClose} title={t('payments.collect')}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <InlineToast message={error} tone="danger" onDismiss={() => setError(null)} />

        {invoice ? (
          <View style={styles.summaryBox}>
            <Text style={typography.caption}>{invoice.invoiceNo || 'Fatura'}</Text>
            <Text style={typography.bodyMedium}>
              {invoice.plan?.patient
                ? `${invoice.plan.patient.name} ${invoice.plan.patient.surname}`
                : '-'}
            </Text>
            <Text style={[typography.caption, { color: colors.accent, marginTop: 2 }]}>
              {t('payments.remaining')}:{' '}
              {formatMoney(Math.max(0, Number(invoice.amount) - Number(invoice.paidAmount)), invoice.currency || 'TRY')}
            </Text>
          </View>
        ) : (
          <PatientSearchPicker value={selectedPatient} onSelect={setSelectedPatient} />
        )}

        <Input
          label={`${t('payments.amount')} *`}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0.00"
          style={{ fontSize: 20, fontWeight: '700' }}
        />

        <View style={{ gap: 6 }}>
          <Text style={styles.label}>{t('payments.method')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            {methods.map((m) => (
              <Pill key={m.id} label={m.name} active={methodId === m.id} onPress={() => setMethodId(m.id)} />
            ))}
          </ScrollView>
        </View>

        <Input
          label={t('payments.note')}
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{ minHeight: 56, textAlignVertical: 'top' }}
        />

        <Button
          title={t('payments.collect')}
          loading={submitMutation.isPending}
          onPress={() => submitMutation.mutate()}
        />
      </ScrollView>
    </BottomSheetModal>
  );
}

export function CreateInvoiceSheet({
  plan,
  onClose,
  onSaved,
}: {
  plan: TreatmentPlanDetail | null;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!plan) return;
    setDueDate('');
    setDescription('');
    setError(null);
  }, [plan]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!plan) return;
      const net = Math.max(0, Number(plan.totalPrice || 0) - Number(plan.discount || 0));
      const dueIso =
        dueDate.trim() && /^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim())
          ? new Date(`${dueDate.trim()}T23:59:59+03:00`).toISOString()
          : undefined;
      await clinicApi.post('/invoices', {
        planId: plan.id,
        amount: String(net),
        discount: String(plan.discount || 0),
        grandTotal: String(net),
        currency: plan.currency || 'TRY',
        description: description.trim() || undefined,
        dueDate: dueIso,
        items: (plan.items || []).map((it) => ({
          serviceId: it.serviceId || undefined,
          tariffItemId: it.tariffItemId || undefined,
          code: it.code || undefined,
          description: it.treatment,
          quantity: it.quantity || 1,
          unitPrice: Number(it.price || 0),
          vatRate: Number(it.vatRate || 0),
        })),
      });
    },
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['approved-plans-for-invoice'] });
      void queryClient.invalidateQueries({ queryKey: ['patient-detail'] });
      onSaved?.(t('payments.invoiceCreated'));
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err, t('common.error'))),
  });

  if (!plan) return null;
  const net = Math.max(0, Number(plan.totalPrice || 0) - Number(plan.discount || 0));

  return (
    <BottomSheetModal visible={Boolean(plan)} onClose={onClose} title={t('payments.createInvoice')}>
      <View style={styles.content}>
        <InlineToast message={error} tone="danger" onDismiss={() => setError(null)} />
        <View style={styles.summaryBox}>
          <Text style={typography.bodyMedium}>
            {plan.patient ? `${plan.patient.name} ${plan.patient.surname}` : '-'}
          </Text>
          <Text style={[typography.title, { color: colors.accent, marginTop: 4 }]}>
            {formatMoney(net, plan.currency || 'TRY')}
          </Text>
          <Text style={typography.caption}>{(plan.items || []).length} kalem</Text>
        </View>

        <Input
          label={t('payments.dueDate')}
          value={dueDate}
          onChangeText={setDueDate}
          placeholder="2026-12-31"
        />
        <Input
          label={t('payments.description')}
          value={description}
          onChangeText={setDescription}
          multiline
        />

        <Button
          title={t('payments.createInvoice')}
          loading={submitMutation.isPending}
          onPress={() => submitMutation.mutate()}
        />
      </View>
    </BottomSheetModal>
  );
}

export function HandoverSheet({
  visible,
  onClose,
  myBalance,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  myBalance: number;
  onSaved?: (msg: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);

  const [toUserId, setToUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: registers = [] } = useQuery({
    queryKey: ['cash-registers'],
    enabled: visible,
    queryFn: async () => (await clinicApi.get('/collections/registers')).data.data as CashRegisterSummary[],
  });

  const recipients = registers.filter((r) => r.userId !== userId);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setAmount(myBalance > 0 ? String(myBalance) : '');
    setNote('');
    if (recipients.length > 0) setToUserId((prev) => prev || recipients[0].userId);
  }, [visible, myBalance, registers.length]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!toUserId) throw new Error(t('payments.recipientRequired'));
      const num = Number(amount.replace(',', '.'));
      if (!Number.isFinite(num) || num <= 0) throw new Error(t('payments.amountInvalid'));
      await clinicApi.post('/collections/handovers', {
        toUserId,
        amount: num,
        note: note.trim() || undefined,
      });
    },
    onSuccess: () => {
      hapticSuccess();
      void queryClient.invalidateQueries({ queryKey: ['handovers'] });
      void queryClient.invalidateQueries({ queryKey: ['my-register'] });
      void queryClient.invalidateQueries({ queryKey: ['cash-registers'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
      onSaved?.(t('payments.handoverCreated'));
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err, t('common.error'))),
  });

  return (
    <BottomSheetModal visible={visible} onClose={onClose} title={t('payments.newHandover')}>
      <View style={styles.content}>
        <InlineToast message={error} tone="danger" onDismiss={() => setError(null)} />
        <Text style={typography.caption}>
          {t('payments.myBalance')}: <Text style={{ color: colors.success, fontWeight: '700' }}>{formatMoney(myBalance)}</Text>
        </Text>
        <View style={{ gap: 6 }}>
          <Text style={styles.label}>{t('payments.recipient')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            {recipients.map((r) => (
              <Pill key={r.userId} label={r.name} active={toUserId === r.userId} onPress={() => setToUserId(r.userId)} />
            ))}
          </ScrollView>
        </View>
        <Input
          label={`${t('payments.amount')} *`}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
        />
        <Input label={t('payments.note')} value={note} onChangeText={setNote} />
        <Button
          title={t('payments.newHandover')}
          loading={submitMutation.isPending}
          onPress={() => submitMutation.mutate()}
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  pills: {
    gap: spacing.sm,
  },
  summaryBox: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.md,
  },
});
