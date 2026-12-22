import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, Check, CreditCard, Plus, Receipt, X } from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { Badge, Button, Card, EmptyState, Pill, Screen, SectionHeader } from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { CollectSheet, CreateInvoiceSheet, HandoverSheet } from '@/components/PaymentSheets';
import { formatDateShort, formatMoney, hapticSuccess } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import {
  CashHandoverRecord,
  CashRegisterInfo,
  CollectionRecord,
  InvoiceRecord,
  PaymentMethodItem,
  TreatmentPlanDetail,
} from '@/types';

type TabKey = 'invoices' | 'collections' | 'handovers';

export default function PaymentsScreen() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const allowed = ['ADMIN', 'BANKO'].includes(user?.role || '');

  const [tab, setTab] = useState<TabKey>('invoices');
  const [methodFilter, setMethodFilter] = useState('');
  const [collectOpen, setCollectOpen] = useState(false);
  const [collectInvoice, setCollectInvoice] = useState<InvoiceRecord | null>(null);
  const [invoicePlan, setInvoicePlan] = useState<TreatmentPlanDetail | null>(null);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'danger' } | null>(null);

  const showToast = (msg: string, tone: 'success' | 'danger' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((prev) => (prev?.msg === msg ? null : prev)), 3200);
  };

  const { data: registerInfo, refetch: refetchReg } = useQuery({
    queryKey: ['my-register'],
    enabled: allowed,
    queryFn: async () => (await clinicApi.get('/collections/my-register')).data.data as CashRegisterInfo,
  });

  const { data: invoices = [], isRefetching, refetch: refetchInvoices } = useQuery({
    queryKey: ['invoices'],
    enabled: allowed,
    queryFn: async () => (await clinicApi.get('/invoices')).data.data as InvoiceRecord[],
  });

  const { data: approvedPlans = [], refetch: refetchPlans } = useQuery({
    queryKey: ['approved-plans-for-invoice'],
    enabled: allowed,
    queryFn: async () => (await clinicApi.get('/treatment?status=APPROVED')).data.data as TreatmentPlanDetail[],
  });

  const { data: methods = [] } = useQuery({
    queryKey: ['payment-methods'],
    enabled: allowed,
    queryFn: async () => (await clinicApi.get('/collections/payment-methods')).data.data as PaymentMethodItem[],
  });

  const { data: collections = [], refetch: refetchCollections } = useQuery({
    queryKey: ['collections', methodFilter],
    enabled: allowed,
    queryFn: async () =>
      (
        await clinicApi.get('/collections', {
          params: methodFilter ? { methodId: methodFilter } : {},
        })
      ).data.data as CollectionRecord[],
  });

  const { data: handovers = [], refetch: refetchHandovers } = useQuery({
    queryKey: ['handovers'],
    enabled: allowed,
    queryFn: async () => (await clinicApi.get('/collections/handovers')).data.data as CashHandoverRecord[],
  });

  const handoverActionMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'approve' | 'reject' }) => {
      await clinicApi.patch(`/collections/handovers/${id}/${action}`);
    },
    onSuccess: () => {
      hapticSuccess();
      showToast(t('payments.handoverUpdated'), 'success');
      void queryClient.invalidateQueries({ queryKey: ['handovers'] });
      void queryClient.invalidateQueries({ queryKey: ['my-register'] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-today-badges'] });
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const plansWithoutInvoice = useMemo(
    () => approvedPlans.filter((p) => !p.invoices || p.invoices.length === 0),
    [approvedPlans]
  );

  const sortedInvoices = useMemo(() => {
    const order = { OVERDUE: 0, UNPAID: 1, PARTIAL: 2, PAID: 3 };
    return [...invoices].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
  }, [invoices]);

  const myBalance = Number(registerInfo?.register?.balance || 0);
  const todayCollected = Number(registerInfo?.todayTotal || 0);
  const pendingHandoversCount = handovers.filter((h) => h.status === 'PENDING').length;

  const refreshAll = async () => {
    await Promise.all([refetchReg(), refetchInvoices(), refetchPlans(), refetchCollections(), refetchHandovers()]);
  };

  if (!allowed) {
    return (
      <Screen style={styles.screen}>
        <EmptyState
          icon={<CreditCard size={24} color={colors.danger} />}
          title={t('payments.title')}
          subtitle={t('payments.restricted')}
        />
      </Screen>
    );
  }

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refreshAll()} tintColor={colors.accent} />
        }
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={typography.caption}>{t('payments.subtitle')}</Text>
            <Text style={typography.titleLg}>{t('payments.title')}</Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setCollectInvoice(null);
              setCollectOpen(true);
            }}
            style={styles.addBtn}
            hitSlop={8}
          >
            <Plus size={20} color={colors.textOnAccent} strokeWidth={2.6} />
          </TouchableOpacity>
        </View>

        <InlineToast
          message={toast?.msg || null}
          tone={toast?.tone || 'success'}
          onDismiss={() => setToast(null)}
        />

        {/* Cash summary cards */}
        <View style={styles.summaryRow}>
          <Card style={styles.summaryCard}>
            <Text style={[styles.summaryVal, { color: colors.success }]} numberOfLines={1}>
              {formatMoney(myBalance)}
            </Text>
            <Text style={styles.summaryLbl}>{t('payments.myBalance')}</Text>
          </Card>
          <Card style={styles.summaryCard}>
            <Text style={[styles.summaryVal, { color: colors.accent }]} numberOfLines={1}>
              {formatMoney(todayCollected)}
            </Text>
            <Text style={styles.summaryLbl}>{t('payments.todayCollected')}</Text>
          </Card>
          <Card style={[styles.summaryCard, { flex: 0.75 }]}>
            <Text style={[styles.summaryVal, { color: pendingHandoversCount > 0 ? colors.warning : colors.textPrimary }]}>
              {pendingHandoversCount}
            </Text>
            <Text style={styles.summaryLbl}>{t('payments.pendingHandovers')}</Text>
          </Card>
        </View>

        {/* Segment */}
        <View style={styles.segmentWrap}>
          {(['invoices', 'collections', 'handovers'] as TabKey[]).map((key) => (
            <TouchableOpacity
              key={key}
              onPress={() => setTab(key)}
              style={[styles.segmentBtn, tab === key && styles.segmentBtnActive]}
            >
              <Text style={[styles.segmentText, tab === key && styles.segmentTextActive]}>
                {key === 'invoices'
                  ? t('payments.tabInvoices')
                  : key === 'collections'
                    ? t('payments.tabCollections')
                    : t('payments.tabHandovers')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* TAB 1: Invoices & Approved Plans */}
        {tab === 'invoices' ? (
          <View style={{ gap: spacing.md }}>
            {plansWithoutInvoice.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader title={t('payments.approvedNoInvoice')} />
                {plansWithoutInvoice.map((plan) => {
                  const net = Math.max(0, Number(plan.totalPrice || 0) - Number(plan.discount || 0));
                  return (
                    <Card key={plan.id} style={styles.rowCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={typography.bodyMedium}>
                          {plan.patient ? `${plan.patient.name} ${plan.patient.surname}` : '-'}
                        </Text>
                        <Text style={[typography.caption, { color: colors.accent }]}>
                          {formatMoney(net, plan.currency || 'TRY')} · {(plan.items || []).length} kalem
                        </Text>
                      </View>
                      <Button
                        title={t('payments.createInvoice')}
                        compact
                        onPress={() => setInvoicePlan(plan)}
                      />
                    </Card>
                  );
                })}
              </View>
            ) : null}

            <SectionHeader title={t('payments.tabInvoices')} />
            {sortedInvoices.length === 0 ? (
              <EmptyState icon={<Receipt size={24} color={colors.accent} />} title={t('payments.emptyInvoices')} />
            ) : (
              sortedInvoices.map((inv) => {
                const rem = Math.max(0, Number(inv.amount || 0) - Number(inv.paidAmount || 0));
                const isPaid = inv.status === 'PAID';
                return (
                  <Card key={inv.id} style={styles.rowCard}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={typography.bodyMedium} numberOfLines={1}>
                          {inv.plan?.patient ? `${inv.plan.patient.name} ${inv.plan.patient.surname}` : '-'}
                        </Text>
                        <Badge
                          label={t(`payments.invoiceStatuses.${inv.status}`)}
                          tone={isPaid ? 'success' : inv.status === 'PARTIAL' ? 'warning' : 'danger'}
                        />
                      </View>
                      <Text style={typography.caption}>
                        {inv.invoiceNo || '-'} · {formatMoney(inv.paidAmount, inv.currency || 'TRY')} /{' '}
                        {formatMoney(inv.amount, inv.currency || 'TRY')}
                      </Text>
                    </View>
                    {!isPaid && rem > 0 ? (
                      <Button
                        title={t('payments.collect')}
                        compact
                        onPress={() => {
                          setCollectInvoice(inv);
                          setCollectOpen(true);
                        }}
                      />
                    ) : null}
                  </Card>
                );
              })
            )}
          </View>
        ) : null}

        {/* TAB 2: Collections */}
        {tab === 'collections' ? (
          <View style={{ gap: spacing.md }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
              <Pill label={t('inbox.all')} active={!methodFilter} onPress={() => setMethodFilter('')} />
              {methods.map((m) => (
                <Pill
                  key={m.id}
                  label={m.name}
                  active={methodFilter === m.id}
                  onPress={() => setMethodFilter(m.id)}
                />
              ))}
            </ScrollView>

            {collections.length === 0 ? (
              <EmptyState
                icon={<CreditCard size={24} color={colors.accent} />}
                title={t('payments.emptyCollections')}
                actionLabel={t('payments.collect')}
                onAction={() => {
                  setCollectInvoice(null);
                  setCollectOpen(true);
                }}
              />
            ) : (
              collections.map((c) => (
                <Card key={c.id} style={styles.rowCard}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={typography.bodyMedium}>
                      {c.patient ? `${c.patient.name} ${c.patient.surname}` : '-'}
                    </Text>
                    <Text style={typography.caption}>
                      {c.method?.name || '-'} · {formatDateShort(c.createdAt, i18n.language)}
                      {c.collectedBy?.name ? ` · ${c.collectedBy.name}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.colAmount}>{formatMoney(c.amount)}</Text>
                </Card>
              ))
            )}
          </View>
        ) : null}

        {/* TAB 3: Cash Handovers */}
        {tab === 'handovers' ? (
          <View style={{ gap: spacing.md }}>
            <Button
              title={t('payments.newHandover')}
              disabled={myBalance <= 0}
              icon={<ArrowLeftRight size={16} color={colors.textOnAccent} />}
              onPress={() => setHandoverOpen(true)}
            />
            {handovers.length === 0 ? (
              <EmptyState icon={<ArrowLeftRight size={24} color={colors.accent} />} title={t('payments.emptyHandovers')} />
            ) : (
              handovers.map((h) => {
                const canRespond =
                  h.status === 'PENDING' && (h.toUserId === user?.id || user?.role === 'ADMIN');
                return (
                  <Card key={h.id} style={{ gap: spacing.sm }}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={typography.bodyMedium}>
                          {h.fromUser?.name || '-'} → {h.toUser?.name || '-'}
                        </Text>
                        <Text style={typography.caption}>
                          {formatDateShort(h.createdAt, i18n.language)}
                          {h.note ? ` · ${h.note}` : ''}
                        </Text>
                      </View>
                      <Text style={typography.heading}>{formatMoney(h.amount)}</Text>
                    </View>
                    <View style={styles.rowBetween}>
                      <Badge
                        label={t(`payments.handoverStatuses.${h.status}`)}
                        tone={
                          h.status === 'APPROVED'
                            ? 'success'
                            : h.status === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                        }
                      />
                      {canRespond ? (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TouchableOpacity
                            onPress={() => handoverActionMutation.mutate({ id: h.id, action: 'reject' })}
                            style={styles.rejectBtn}
                          >
                            <X size={16} color={colors.danger} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => handoverActionMutation.mutate({ id: h.id, action: 'approve' })}
                            style={styles.approveBtn}
                          >
                            <Check size={16} color={colors.textOnAccent} />
                          </TouchableOpacity>
                        </View>
                      ) : null}
                    </View>
                  </Card>
                );
              })
            )}
          </View>
        ) : null}
      </ScrollView>

      <CollectSheet
        visible={collectOpen}
        onClose={() => {
          setCollectOpen(false);
          setCollectInvoice(null);
        }}
        invoice={collectInvoice}
        onSaved={(msg) => showToast(msg, 'success')}
      />

      <CreateInvoiceSheet
        plan={invoicePlan}
        onClose={() => setInvoicePlan(null)}
        onSaved={(msg) => showToast(msg, 'success')}
      />

      <HandoverSheet
        visible={handoverOpen}
        onClose={() => setHandoverOpen(false)}
        myBalance={myBalance}
        onSaved={(msg) => showToast(msg, 'success')}
      />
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
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  summaryCard: {
    flex: 1,
    padding: spacing.md,
    alignItems: 'center',
  },
  summaryVal: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  summaryLbl: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.accent,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.textOnAccent,
  },
  pills: { gap: spacing.sm },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    padding: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  colAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.success,
  },
  approveBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
