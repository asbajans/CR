import React, { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  CheckSquare,
  Edit3,
  FileText,
  MessageCircle,
  Phone,
  Plus,
  Share2,
  Square,
} from 'lucide-react-native';
import { apiErrorMessage, clinicApi } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { useVoipStore } from '@/store/voipStore';
import {
  Avatar,
  Badge,
  BottomSheetModal,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingView,
  Pill,
  Screen,
} from '@/components/ui';
import { InlineToast } from '@/components/Pickers';
import { DentalChartFDI } from '@/components/DentalChartFDI';
import { TreatmentPlanSheet } from '@/components/TreatmentPlanSheet';
import { AppointmentFormSheet } from '@/components/AppointmentSheets';
import { CollectSheet } from '@/components/PaymentSheets';
import { shareTreatmentPlanPdf } from '@/utils/planPdf';
import { formatDateShort, formatMoney, formatTimeTR, hapticSuccess, istanbulDateKey } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import {
  CatalogService,
  PatientDetail,
  ToothCondition,
  TreatmentPlanDetail,
} from '@/types';

const CONDITIONS: ToothCondition[] = [
  'healthy',
  'caries',
  'filled',
  'root_canal',
  'crown',
  'implant',
  'missing',
  'extraction',
  'fracture',
];

function computeAge(birthDate?: string | null): number | null {
  if (!birthDate) return null;
  const dt = new Date(birthDate);
  if (Number.isNaN(dt.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - dt.getTime()) / (365.25 * 86400_000)));
}

export default function PatientDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const clinic = useAuthStore((s) => s.clinic);
  const startCall = useVoipStore((s) => s.startCall);

  const role = user?.role || 'CALL_CENTER';
  const canSeeClinical = ['ADMIN', 'DENTIST'].includes(role);
  const canManagePlans = ['ADMIN', 'SALES', 'DENTIST', 'BANKO'].includes(role);
  const canCollect = ['ADMIN', 'BANKO'].includes(role);

  const defaultTab = canSeeClinical ? 'clinical' : canManagePlans ? 'plans' : 'visits';
  const [activeTab, setActiveTab] = useState<'clinical' | 'plans' | 'visits'>(defaultTab);
  const [selectedTooth, setSelectedTooth] = useState('46');
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'danger' } | null>(null);

  // Modals
  const [planSheetOpen, setPlanSheetOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<TreatmentPlanDetail | null>(null);
  const [planInitialService, setPlanInitialService] = useState<CatalogService | null>(null);
  const [apptOpen, setApptOpen] = useState(false);
  const [collectOpen, setCollectOpen] = useState(false);
  const [editPatientOpen, setEditPatientOpen] = useState(false);
  const [patientForm, setPatientForm] = useState({ name: '', surname: '', phone: '', email: '', address: '' });

  // Clinical forms
  const [medicalForm, setMedicalForm] = useState({ allergies: '', chronicDiseases: '', medications: '', notes: '' });
  const [diagTitle, setDiagTitle] = useState('');
  const [clinNote, setClinNote] = useState('');
  const [rxDrug, setRxDrug] = useState('');
  const [rxDose, setRxDose] = useState('');

  const showToast = (msg: string, tone: 'success' | 'danger' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((prev) => (prev?.msg === msg ? null : prev)), 3200);
  };

  const { data: patient, isLoading } = useQuery({
    queryKey: ['patient-detail', id, canSeeClinical],
    enabled: Boolean(id),
    queryFn: async () => {
      const endpoint = canSeeClinical ? `/clinical/patients/${id}` : `/patients/${id}`;
      return (await clinicApi.get(endpoint)).data.data as PatientDetail;
    },
  });

  const { data: services = [] } = useQuery({
    queryKey: ['catalog-services'],
    enabled: canSeeClinical,
    queryFn: async () => (await clinicApi.get('/catalog/services')).data.data as CatalogService[],
  });

  useEffect(() => {
    if (!patient?.medicalRecord) return;
    setMedicalForm({
      allergies: patient.medicalRecord.allergies || '',
      chronicDiseases: patient.medicalRecord.chronicDiseases || '',
      medications: patient.medicalRecord.medications || '',
      notes: patient.medicalRecord.notes || '',
    });
  }, [patient?.medicalRecord]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['patient-detail', id, canSeeClinical] });
    void queryClient.invalidateQueries({ queryKey: ['patients'] });
  };

  const balanceDue = useMemo(() => {
    const direct = Number(patient?.balance || 0);
    if (direct > 0) return direct;
    const plans = patient?.treatmentPlans || [];
    let unpaid = 0;
    for (const plan of plans) {
      for (const inv of plan.invoices || []) {
        unpaid += Math.max(0, Number(inv.amount || 0) - Number(inv.paidAmount || 0));
      }
    }
    return unpaid;
  }, [patient]);

  const toothFindingMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of patient?.toothFindings || []) {
      map.set(String(f.toothNo), f.condition);
    }
    return map;
  }, [patient?.toothFindings]);

  const updateToothCondition = useMutation({
    mutationFn: async (condition: ToothCondition) => {
      const existing = (patient?.toothFindings || []).filter((f) => String(f.toothNo) !== selectedTooth);
      const nextFindings =
        condition === 'healthy'
          ? existing
          : [...existing, { toothNo: selectedTooth, condition }];
      await clinicApi.put(`/clinical/patients/${id}/tooth-findings`, {
        findings: nextFindings.map((f) => ({
          toothNo: String(f.toothNo),
          condition: f.condition,
          surfaces: f.surfaces || null,
          notes: f.notes || null,
        })),
      });
    },
    onSuccess: () => {
      hapticSuccess();
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const saveMedicalMutation = useMutation({
    mutationFn: async () => {
      await clinicApi.put(`/clinical/patients/${id}/medical-record`, medicalForm);
    },
    onSuccess: () => {
      hapticSuccess();
      showToast(t('clinical.saved'), 'success');
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const addDiagMutation = useMutation({
    mutationFn: async () => {
      if (!diagTitle.trim()) return;
      await clinicApi.post(`/clinical/patients/${id}/diagnoses`, {
        toothNo: selectedTooth,
        title: diagTitle.trim(),
      });
    },
    onSuccess: () => {
      setDiagTitle('');
      hapticSuccess();
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const addNoteMutation = useMutation({
    mutationFn: async () => {
      if (!clinNote.trim()) return;
      await clinicApi.post(`/clinical/patients/${id}/notes`, {
        type: 'NOTE',
        content: clinNote.trim(),
      });
    },
    onSuccess: () => {
      setClinNote('');
      hapticSuccess();
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const addRxMutation = useMutation({
    mutationFn: async () => {
      if (!rxDrug.trim()) return;
      await clinicApi.post(`/clinical/patients/${id}/prescriptions`, {
        items: [{ name: rxDrug.trim(), dosage: rxDose.trim() || undefined }],
      });
    },
    onSuccess: () => {
      setRxDrug('');
      setRxDose('');
      hapticSuccess();
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const planStatusMutation = useMutation({
    mutationFn: async ({ planId, status }: { planId: string; status: string }) => {
      if (status === 'APPROVED') {
        await clinicApi.patch(`/treatment/${planId}/approve`);
      } else {
        await clinicApi.patch(`/treatment/${planId}/status`, { status });
      }
    },
    onSuccess: () => {
      hapticSuccess();
      showToast(t('plans.approved'), 'success');
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const toggleItemMutation = useMutation({
    mutationFn: async ({ planId, itemId, isCompleted }: { planId: string; itemId: string; isCompleted: boolean }) => {
      await clinicApi.patch(`/treatment/${planId}/items/${itemId}/toggle`, { isCompleted });
    },
    onSuccess: () => {
      hapticSuccess();
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const sendPlanWaMutation = useMutation({
    mutationFn: async (planId: string) => {
      return (await clinicApi.post(`/treatment/${planId}/send-whatsapp`, {})).data.data as { status: 'SENT' | 'QUEUED' };
    },
    onSuccess: (res) => {
      hapticSuccess();
      showToast(res?.status === 'QUEUED' ? t('plans.waQueued') : t('plans.waSent'), 'success');
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const sendApptWaMutation = useMutation({
    mutationFn: async (apptId: string) => {
      return (await clinicApi.post(`/appointments/${apptId}/send-whatsapp`, { mode: 'reminder' })).data.data as {
        status: 'SENT' | 'QUEUED';
      };
    },
    onSuccess: (res) => {
      hapticSuccess();
      showToast(res?.status === 'QUEUED' ? t('plans.waQueued') : t('plans.waSent'), 'success');
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  const updatePatientMutation = useMutation({
    mutationFn: async () => {
      await clinicApi.put(`/patients/${id}`, {
        name: patientForm.name.trim(),
        surname: patientForm.surname.trim(),
        phone: patientForm.phone.trim(),
        email: patientForm.email.trim() || '',
        address: patientForm.address.trim() || undefined,
      });
    },
    onSuccess: () => {
      hapticSuccess();
      setEditPatientOpen(false);
      showToast(t('patients.updated'), 'success');
      invalidate();
    },
    onError: (err) => showToast(apiErrorMessage(err, t('common.error')), 'danger'),
  });

  if (isLoading || !patient) {
    return <LoadingView />;
  }

  const fullName = `${patient.name} ${patient.surname}`.trim();
  const age = computeAge(patient.birthDate);
  const waDigits = patient.phone.replace(/\D/g, '');
  const selectedCondition = toothFindingMap.get(selectedTooth) || 'healthy';
  const allergies = patient.medicalRecord?.allergies?.trim();

  return (
    <Screen style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn} hitSlop={8}>
          <ArrowLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={typography.caption}>{patient.hastaNo}</Text>
        <TouchableOpacity
          onPress={() => {
            setPatientForm({
              name: patient.name,
              surname: patient.surname,
              phone: patient.phone,
              email: patient.email || '',
              address: patient.address || '',
            });
            setEditPatientOpen(true);
          }}
          style={styles.iconBtn}
          hitSlop={8}
        >
          <Edit3 size={17} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <InlineToast
          message={toast?.msg || null}
          tone={toast?.tone || 'success'}
          onDismiss={() => setToast(null)}
        />

        {/* Hero Profile (Lovable Screen 3 style) */}
        <View style={styles.profileRow}>
          <Avatar name={fullName} size={60} />
          <View style={{ flex: 1 }}>
            <Text style={typography.titleLg} numberOfLines={1}>{fullName}</Text>
            <Text style={typography.caption}>
              {age !== null ? `${age} ${t('patients.years')} · ` : ''}
              {patient.phone}
            </Text>
          </View>
        </View>

        <View style={styles.heroActions}>
          <Button
            title={t('patients.call')}
            variant="secondary"
            compact
            icon={<Phone size={16} color={colors.accent} />}
            onPress={() => void startCall({ number: patient.phone, name: fullName, patientId: patient.id })}
            style={{ flex: 1 }}
          />
          <Button
            title={t('patients.whatsapp')}
            variant="secondary"
            compact
            icon={<MessageCircle size={16} color={colors.channels.WHATSAPP} />}
            onPress={() => void Linking.openURL(`https://wa.me/${waDigits}`)}
            style={{ flex: 1 }}
          />
        </View>

        {/* Balance Due strip */}
        {canCollect || balanceDue > 0 ? (
          <View style={styles.balanceStrip}>
            <View>
              <Text style={typography.caption}>{t('patients.balanceDue')}</Text>
              <Text style={styles.balanceValue}>{formatMoney(balanceDue)}</Text>
            </View>
            {canCollect ? (
              <Button
                title={t('patients.collect')}
                compact
                onPress={() => setCollectOpen(true)}
              />
            ) : null}
          </View>
        ) : null}

        {/* Allergy Alert */}
        {canSeeClinical && allergies ? (
          <View style={styles.allergyBox}>
            <AlertTriangle size={16} color={colors.danger} />
            <Text style={styles.allergyText}>
              {t('patients.allergyAlert')}: {allergies}
            </Text>
          </View>
        ) : null}

        {/* Inner tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
          {canSeeClinical ? (
            <Pill
              label={t('patients.tabClinical')}
              active={activeTab === 'clinical'}
              onPress={() => setActiveTab('clinical')}
            />
          ) : null}
          {canManagePlans ? (
            <Pill
              label={t('patients.tabPlans')}
              active={activeTab === 'plans'}
              onPress={() => setActiveTab('plans')}
            />
          ) : null}
          <Pill
            label={t('patients.tabVisits')}
            active={activeTab === 'visits'}
            onPress={() => setActiveTab('visits')}
          />
        </ScrollView>

        {/* TAB 1: Clinical & Dental Chart (ADMIN / DENTIST only) */}
        {activeTab === 'clinical' && canSeeClinical ? (
          <View style={{ gap: spacing.lg }}>
            <DentalChartFDI
              findings={patient.toothFindings || []}
              selectedTooth={selectedTooth}
              onSelectTooth={setSelectedTooth}
            />

            <Card style={{ gap: spacing.sm }}>
              <View style={styles.rowBetween}>
                <Text style={typography.title}>
                  {t('clinical.tooth')} {selectedTooth}{' '}
                  <Text style={[typography.body, { color: colors.textSecondary }]}>
                    {t(`clinical.conditions.${selectedCondition}`)}
                  </Text>
                </Text>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
                {CONDITIONS.map((cond) => (
                  <Pill
                    key={cond}
                    label={t(`clinical.conditions.${cond}`)}
                    active={selectedCondition === cond}
                    onPress={() => updateToothCondition.mutate(cond)}
                  />
                ))}
              </ScrollView>

              {/* Quick catalog cards (Lovable style) */}
              {services.length > 0 ? (
                <>
                  <Text style={[typography.label, { marginTop: spacing.xs }]}>
                    {t('clinical.quickAddPlan')}
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
                    {services.slice(0, 8).map((svc) => (
                      <TouchableOpacity
                        key={svc.id}
                        style={styles.quickSvcCard}
                        onPress={() => {
                          setEditingPlan(null);
                          setPlanInitialService(svc);
                          setPlanSheetOpen(true);
                        }}
                      >
                        <Text style={styles.quickSvcName} numberOfLines={1}>{svc.name}</Text>
                        <Text style={styles.quickSvcPrice}>{formatMoney(svc.price)}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              ) : null}
            </Card>

            {/* Medical Record */}
            <Card style={{ gap: spacing.sm }}>
              <Text style={typography.label}>{t('clinical.medicalRecord')}</Text>
              <Input
                label={t('clinical.allergies')}
                value={medicalForm.allergies}
                onChangeText={(v) => setMedicalForm({ ...medicalForm, allergies: v })}
              />
              <Input
                label={t('clinical.chronicDiseases')}
                value={medicalForm.chronicDiseases}
                onChangeText={(v) => setMedicalForm({ ...medicalForm, chronicDiseases: v })}
              />
              <Input
                label={t('clinical.medications')}
                value={medicalForm.medications}
                onChangeText={(v) => setMedicalForm({ ...medicalForm, medications: v })}
              />
              <Input
                label={t('clinical.medicalNotes')}
                value={medicalForm.notes}
                onChangeText={(v) => setMedicalForm({ ...medicalForm, notes: v })}
                multiline
              />
              <Button
                title={t('common.save')}
                compact
                loading={saveMedicalMutation.isPending}
                onPress={() => saveMedicalMutation.mutate()}
              />
            </Card>

            {/* Diagnoses */}
            <Card style={{ gap: spacing.sm }}>
              <Text style={typography.label}>{t('clinical.diagnoses')}</Text>
              <View style={styles.inlineRow}>
                <Input
                  placeholder={t('clinical.diagnosisTitle')}
                  value={diagTitle}
                  onChangeText={setDiagTitle}
                  containerStyle={{ flex: 1 }}
                />
                <Button title="+" compact onPress={() => addDiagMutation.mutate()} />
              </View>
              {(patient.diagnoses || []).map((d) => (
                <View key={d.id} style={styles.subItem}>
                  <Text style={typography.bodyMedium}>
                    {d.toothNo ? `[${d.toothNo}] ` : ''}
                    {d.title}
                  </Text>
                  <Text style={typography.caption}>{formatDateShort(d.diagnosedAt, i18n.language)}</Text>
                </View>
              ))}
            </Card>

            {/* Prescriptions */}
            <Card style={{ gap: spacing.sm }}>
              <Text style={typography.label}>{t('clinical.prescriptions')}</Text>
              <Input
                placeholder={t('clinical.drugName')}
                value={rxDrug}
                onChangeText={setRxDrug}
              />
              <View style={styles.inlineRow}>
                <Input
                  placeholder={t('clinical.dosage')}
                  value={rxDose}
                  onChangeText={setRxDose}
                  containerStyle={{ flex: 1 }}
                />
                <Button title="+" compact onPress={() => addRxMutation.mutate()} />
              </View>
              {(patient.prescriptions || []).map((rx) => (
                <View key={rx.id} style={styles.subItem}>
                  <Text style={typography.bodyMedium}>
                    {(rx.items || []).map((i) => `${i.name}${i.dosage ? ` (${i.dosage})` : ''}`).join(', ')}
                  </Text>
                  <Text style={typography.caption}>{formatDateShort(rx.issuedAt, i18n.language)}</Text>
                </View>
              ))}
            </Card>

            {/* Clinical Notes */}
            <Card style={{ gap: spacing.sm }}>
              <Text style={typography.label}>{t('clinical.notes')}</Text>
              <View style={styles.inlineRow}>
                <Input
                  placeholder={t('leads.notePlaceholder')}
                  value={clinNote}
                  onChangeText={setClinNote}
                  containerStyle={{ flex: 1 }}
                />
                <Button title="+" compact onPress={() => addNoteMutation.mutate()} />
              </View>
              {(patient.clinicalNotes || []).map((n) => (
                <View key={n.id} style={styles.subItem}>
                  <Text style={styles.noteText}>{n.content}</Text>
                  <Text style={typography.caption}>
                    {n.doctor?.name || '-'} · {formatDateShort(n.createdAt, i18n.language)}
                  </Text>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        {/* TAB 2: Treatment Plans */}
        {activeTab === 'plans' && canManagePlans ? (
          <View style={{ gap: spacing.md }}>
            <Button
              title={t('plans.newPlan')}
              icon={<Plus size={16} color={colors.textOnAccent} />}
              onPress={() => {
                setEditingPlan(null);
                setPlanInitialService(null);
                setPlanSheetOpen(true);
              }}
            />
            {(() => {
              const allItems = (patient.treatmentPlans || []).flatMap((p) => p.items || []);
              if (allItems.length === 0) return null;
              const done = allItems.filter((i) => i.isCompleted).length;
              const remaining = allItems.length - done;
              const pct = Math.round((done / allItems.length) * 100);
              return (
                <Card style={{ gap: spacing.xs }}>
                  <Text style={typography.caption}>
                    {t('plans.progressSummary', { done, remaining, pct })}
                  </Text>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${pct}%` }]} />
                  </View>
                </Card>
              );
            })()}
            {(patient.treatmentPlans || []).length === 0 ? (
              <EmptyState icon={<FileText size={24} color={colors.accent} />} title={t('plans.empty')} />
            ) : (
              (patient.treatmentPlans || []).map((plan) => {
                const net = Math.max(0, Number(plan.totalPrice || 0) - Number(plan.discount || 0));
                const planItems = plan.items || [];
                const planDone = planItems.filter((i) => i.isCompleted).length;
                return (
                  <Card key={plan.id} style={{ gap: spacing.sm }}>
                    <View style={styles.rowBetween}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Badge
                          label={t(`plans.statuses.${plan.status}`)}
                          tone={
                            plan.status === 'APPROVED' || plan.status === 'COMPLETED'
                              ? 'success'
                              : plan.status === 'IN_PROGRESS'
                                ? 'accent'
                                : 'warning'
                          }
                        />
                        {planItems.length > 0 ? (
                          <Badge
                            label={`${planDone}/${planItems.length}`}
                            tone={planDone === planItems.length ? 'success' : 'neutral'}
                          />
                        ) : null}
                      </View>
                      <Text style={typography.title}>{formatMoney(net, plan.currency || 'TRY')}</Text>
                    </View>

                    {planItems.map((it, idx) => {
                      const canToggle = Boolean(it.id);
                      const checked = Boolean(it.isCompleted);
                      return (
                        <TouchableOpacity
                          key={it.id || idx}
                          disabled={!canToggle || toggleItemMutation.isPending}
                          onPress={() => {
                            if (!it.id) return;
                            toggleItemMutation.mutate({
                              planId: plan.id,
                              itemId: it.id,
                              isCompleted: !checked,
                            });
                          }}
                          style={styles.planItemRow}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            {checked ? (
                              <CheckSquare size={16} color={colors.success} />
                            ) : (
                              <Square size={16} color={colors.textMuted} />
                            )}
                            {it.toothNo ? <Text style={styles.toothChip}>{it.toothNo}</Text> : null}
                            <Text
                              style={[
                                typography.bodyMedium,
                                checked && { textDecorationLine: 'line-through', color: colors.textMuted },
                              ]}
                              numberOfLines={1}
                            >
                              {it.treatment}
                            </Text>
                          </View>
                          <Text style={typography.caption}>
                            {formatMoney(Number(it.price) * it.quantity, plan.currency || 'TRY')}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}

                    <View style={styles.planActions}>
                      {plan.status === 'DRAFT' ? (
                        <>
                          <Button
                            title={t('plans.editPlan')}
                            variant="secondary"
                            compact
                            onPress={() => {
                              setEditingPlan(plan);
                              setPlanInitialService(null);
                              setPlanSheetOpen(true);
                            }}
                            style={{ flex: 1 }}
                          />
                          <Button
                            title={t('plans.approve')}
                            compact
                            onPress={() => planStatusMutation.mutate({ planId: plan.id, status: 'APPROVED' })}
                            style={{ flex: 1 }}
                          />
                        </>
                      ) : plan.status === 'APPROVED' ? (
                        <Button
                          title={t('plans.start')}
                          compact
                          onPress={() => planStatusMutation.mutate({ planId: plan.id, status: 'IN_PROGRESS' })}
                          style={{ flex: 1 }}
                        />
                      ) : plan.status === 'IN_PROGRESS' ? (
                        <Button
                          title={t('plans.complete')}
                          compact
                          onPress={() => planStatusMutation.mutate({ planId: plan.id, status: 'COMPLETED' })}
                          style={{ flex: 1 }}
                        />
                      ) : null}

                      <TouchableOpacity
                        disabled={sendPlanWaMutation.isPending}
                        onPress={() => sendPlanWaMutation.mutate(plan.id)}
                        style={styles.waBtn}
                      >
                        <MessageCircle size={16} color={colors.channels.WHATSAPP} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() =>
                          void shareTreatmentPlanPdf(
                            { ...plan, patient: { id: patient.id, hastaNo: patient.hastaNo, name: patient.name, surname: patient.surname, phone: patient.phone } },
                            clinic?.clinicName
                          )
                        }
                        style={styles.pdfBtn}
                      >
                        <Share2 size={16} color={colors.accent} />
                      </TouchableOpacity>
                    </View>
                  </Card>
                );
              })
            )}
          </View>
        ) : null}

        {/* TAB 3: Appointments & Visits */}
        {activeTab === 'visits' ? (
          <View style={{ gap: spacing.md }}>
            {role !== 'DENTIST' ? (
              <Button
                title={t('inbox.bookAppointment')}
                icon={<CalendarPlus size={16} color={colors.textOnAccent} />}
                onPress={() => setApptOpen(true)}
              />
            ) : null}
            {(patient.appointments || []).map((a) => (
              <Card key={a.id} style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={typography.bodyMedium}>
                    {formatDateShort(a.appointmentDate, i18n.language)} · {formatTimeTR(a.appointmentDate)}
                  </Text>
                  <Text style={typography.caption}>
                    {a.randevuNo} {a.user?.name ? `· ${a.user.name}` : ''}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Badge label={t(`statuses.${a.status}`)} tone="accent" />
                  <TouchableOpacity
                    disabled={sendApptWaMutation.isPending}
                    onPress={() => sendApptWaMutation.mutate(a.id)}
                    style={styles.waBtn}
                  >
                    <MessageCircle size={15} color={colors.channels.WHATSAPP} />
                  </TouchableOpacity>
                </View>
              </Card>
            ))}

            {(patient.submissions || []).length > 0 ? (
              <Card style={{ gap: spacing.sm }}>
                <Text style={typography.label}>
                  {t('patients.submissionsTitle')} ({patient.submissions!.length})
                </Text>
                {patient.submissions!.map((sub) => (
                  <View key={sub.id} style={styles.subItem}>
                    <View style={styles.rowBetween}>
                      <Badge label={sub.source} tone="accent" />
                      <Text style={typography.caption}>{formatDateShort(sub.submittedAt, i18n.language)}</Text>
                    </View>
                    {sub.campaign?.name ? (
                      <Text style={typography.caption}>{sub.campaign.name}</Text>
                    ) : null}
                    {sub.description ? <Text style={styles.noteText}>{sub.description}</Text> : null}
                  </View>
                ))}
              </Card>
            ) : (patient.leads || []).length > 0 ? (
              <Card style={{ gap: spacing.sm }}>
                <Text style={typography.label}>
                  {t('patients.submissionsTitle')} ({patient.leads!.length})
                </Text>
                {patient.leads!.map((l) => (
                  <View key={l.id} style={styles.subItem}>
                    <View style={styles.rowBetween}>
                      <Badge label={l.source} tone="neutral" />
                      <Text style={typography.caption}>{formatDateShort(l.createdAt, i18n.language)}</Text>
                    </View>
                    {l.campaign?.name ? <Text style={typography.caption}>{l.campaign.name}</Text> : null}
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <TreatmentPlanSheet
        visible={planSheetOpen}
        onClose={() => {
          setPlanSheetOpen(false);
          setEditingPlan(null);
          setPlanInitialService(null);
        }}
        patientId={patient.id}
        editingPlan={editingPlan}
        initialToothNo={selectedTooth}
        initialService={planInitialService}
        onSaved={(msg) => showToast(msg, 'success')}
      />

      <AppointmentFormSheet
        visible={apptOpen}
        onClose={() => setApptOpen(false)}
        defaultDateKey={istanbulDateKey()}
        onSaved={(msg) => {
          showToast(msg, 'success');
          invalidate();
        }}
      />

      <CollectSheet
        visible={collectOpen}
        onClose={() => setCollectOpen(false)}
        patient={{ id: patient.id, name: patient.name, surname: patient.surname, hastaNo: patient.hastaNo }}
        onSaved={(msg) => {
          showToast(msg, 'success');
          invalidate();
        }}
      />

      <BottomSheetModal
        visible={editPatientOpen}
        onClose={() => setEditPatientOpen(false)}
        title={t('patients.editPatient')}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <Input label={t('visits.firstName')} value={patientForm.name} onChangeText={(v) => setPatientForm({ ...patientForm, name: v })} />
          <Input label={t('visits.lastName')} value={patientForm.surname} onChangeText={(v) => setPatientForm({ ...patientForm, surname: v })} />
          <Input label={t('visits.phone')} value={patientForm.phone} onChangeText={(v) => setPatientForm({ ...patientForm, phone: v })} keyboardType="phone-pad" />
          <Input label={t('visits.emailOptional')} value={patientForm.email} onChangeText={(v) => setPatientForm({ ...patientForm, email: v })} autoCapitalize="none" />
          <Input label={t('patients.address')} value={patientForm.address} onChangeText={(v) => setPatientForm({ ...patientForm, address: v })} multiline />
          <Button
            title={t('common.save')}
            loading={updatePatientMutation.isPending}
            onPress={() => updatePatientMutation.mutate()}
          />
        </ScrollView>
      </BottomSheetModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: 56,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  heroActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  balanceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  balanceValue: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 2,
  },
  allergyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  allergyText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: colors.danger,
  },
  pills: { gap: spacing.sm },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  quickSvcCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 112,
  },
  quickSvcName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  quickSvcPrice: {
    fontSize: 12,
    color: colors.accent,
    marginTop: 3,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  subItem: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  noteText: {
    fontSize: 14,
    color: colors.textPrimary,
    lineHeight: 20,
  },
  planItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  toothChip: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.accent,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  planActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  pdfBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.cardElevated,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.success,
    borderRadius: 4,
  },
});
