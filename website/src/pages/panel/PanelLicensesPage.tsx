import { useEffect, useState } from 'react';
import { Copy, KeyRound, Plus, QrCode, RefreshCw, ShieldCheck, Trash2, Activity, PauseCircle, PlayCircle, Settings2 } from 'lucide-react';
import { apiErrorMessage, contentApi } from '../../lib/api';
import type { ClientLicense, ClientLicenseUsageEvent, LicenseEntitlements, LicenseQuotas } from '../../types';

const FEATURE_LABELS: Record<keyof LicenseEntitlements, string> = {
  whatsappQr: 'WhatsApp QR Köprüsü',
  messagingApi: 'Mesajlaşma API',
  metaMessaging: 'Meta Hub (WA Cloud / IG / Messenger)',
  metaLeadAdsCapi: 'Meta Lead Ads & CAPI (CRM)',
  aiAdsManager: 'AI Reklam Yönetimi',
  aiAutoReply: 'AI Otomatik Yanıt',
  aiTranscript: 'Ses Transkripti (STT)',
  aiAnalysis: 'AI Konuşma/Çağrı Analizi',
  pbxIntegration: 'Santral (Asterisk/Twilio/Zadarma)',
  voiceAiAgent: 'Sesli AI Ajan',
  mobileApp: 'Mobil Uygulama',
};

const PLAN_PRESETS: Record<
  string,
  { planName: string; entitlements: LicenseEntitlements; quotas: LicenseQuotas }
> = {
  STARTER: {
    planName: 'CRDent Başlangıç',
    entitlements: {
      whatsappQr: true,
      messagingApi: true,
      metaMessaging: true,
      metaLeadAdsCapi: false,
      aiAdsManager: false,
      aiAutoReply: false,
      aiTranscript: false,
      aiAnalysis: false,
      pbxIntegration: false,
      voiceAiAgent: false,
      mobileApp: true,
    },
    quotas: {
      aiTokensLimit: 100_000,
      aiRepliesLimit: 250,
      transcriptMinutesLimit: 0,
      callMinutesLimit: 0,
      whatsappSessionsLimit: 1,
      metaMessagesLimit: 1_000,
      metaCapiEventsLimit: 0,
    },
  },
  PRO_AI: {
    planName: 'CRDent Pro AI',
    entitlements: {
      whatsappQr: true,
      messagingApi: true,
      metaMessaging: true,
      metaLeadAdsCapi: true,
      aiAdsManager: true,
      aiAutoReply: true,
      aiTranscript: true,
      aiAnalysis: true,
      pbxIntegration: false,
      voiceAiAgent: false,
      mobileApp: true,
    },
    quotas: {
      aiTokensLimit: 1_000_000,
      aiRepliesLimit: 3_000,
      transcriptMinutesLimit: 300,
      callMinutesLimit: 0,
      whatsappSessionsLimit: 3,
      metaMessagesLimit: 5_000,
      metaCapiEventsLimit: 5_000,
    },
  },
  PRO_AI_PBX: {
    planName: 'CRDent Pro AI + Santral',
    entitlements: {
      whatsappQr: true,
      messagingApi: true,
      metaMessaging: true,
      metaLeadAdsCapi: true,
      aiAdsManager: true,
      aiAutoReply: true,
      aiTranscript: true,
      aiAnalysis: true,
      pbxIntegration: true,
      voiceAiAgent: true,
      mobileApp: true,
    },
    quotas: {
      aiTokensLimit: 3_000_000,
      aiRepliesLimit: 10_000,
      transcriptMinutesLimit: 1_000,
      callMinutesLimit: 2_000,
      whatsappSessionsLimit: 5,
      metaMessagesLimit: 10_000,
      metaCapiEventsLimit: 10_000,
    },
  },
};

const emptyForm = () => ({
  id: '',
  clientName: '',
  clinicCode: '',
  mobileApiUrl: '',
  contactEmail: '',
  contactPhone: '',
  instanceUrl: '',
  planCode: 'PRO_AI_PBX',
  planName: PLAN_PRESETS.PRO_AI_PBX.planName,
  status: 'ACTIVE' as 'ACTIVE' | 'SUSPENDED' | 'EXPIRED',
  validUntil: '',
  notes: '',
  entitlements: { ...PLAN_PRESETS.PRO_AI_PBX.entitlements },
  quotas: { ...PLAN_PRESETS.PRO_AI_PBX.quotas },
});

export default function PanelLicensesPage() {
  const [licenses, setLicenses] = useState<ClientLicense[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [hubStatus, setHubStatus] = useState<any>(null);
  const [hubSaving, setHubSaving] = useState(false);
  const [hubForm, setHubForm] = useState({
    aiProvider: 'openrouter',
    aiModel: 'openai/gpt-4o-mini',
    openrouterApiKey: '',
    openaiApiKey: '',
    geminiApiKey: '',
    anthropicApiKey: '',
    whisperServerUrl: '',
    metaAppId: '',
    metaAppSecret: '',
    metaVerifyToken: '',
    metaEmbeddedSignupConfigId: '',
    metaHubPublicUrl: 'https://okliva.com.tr',
  });
  const [form, setForm] = useState(emptyForm);
  const [qrModal, setQrModal] = useState<{ clinicName: string; clinicCode: string } | null>(null);
  const [editingCodeId, setEditingCodeId] = useState<string | null>(null);
  const [inlineCodeDraft, setInlineCodeDraft] = useState('');
  const [codeSavingId, setCodeSavingId] = useState<string | null>(null);
  const [qrLimitDrafts, setQrLimitDrafts] = useState<Record<string, string>>({});
  const [qrLimitSavingId, setQrLimitSavingId] = useState<string | null>(null);
  const [usageModal, setUsageModal] = useState<{
    license: ClientLicense | null;
    events: ClientLicenseUsageEvent[];
    loading: boolean;
  }>({ license: null, events: [], loading: false });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [data, hub] = await Promise.all([contentApi.licenses(), contentApi.hubSettings().catch(() => null)]);
      setLicenses(data);
      if (hub) {
        setHubStatus(hub);
        setHubForm({
          aiProvider: hub.aiProvider || 'openrouter',
          aiModel: hub.aiModel || 'openai/gpt-4o-mini',
          openrouterApiKey: hub.config?.openrouterApiKey || '',
          openaiApiKey: hub.config?.openaiApiKey || '',
          geminiApiKey: hub.config?.geminiApiKey || '',
          anthropicApiKey: hub.config?.anthropicApiKey || '',
          whisperServerUrl: hub.config?.whisperServerUrl || '',
          metaAppId: hub.config?.metaAppId || '',
          metaAppSecret: hub.config?.metaAppSecret || '',
          metaVerifyToken: hub.config?.metaVerifyToken || '',
          metaEmbeddedSignupConfigId: hub.config?.metaEmbeddedSignupConfigId || '',
          metaHubPublicUrl: hub.config?.metaHubPublicUrl || 'https://okliva.com.tr',
        });
      }
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const saveHub = async (e: React.FormEvent) => {
    e.preventDefault();
    setHubSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await contentApi.hubSettingsUpdate({
        aiProvider: hubForm.aiProvider,
        aiModel: hubForm.aiModel.trim(),
        config: {
          openrouterApiKey: hubForm.openrouterApiKey.trim(),
          openaiApiKey: hubForm.openaiApiKey.trim(),
          geminiApiKey: hubForm.geminiApiKey.trim(),
          anthropicApiKey: hubForm.anthropicApiKey.trim(),
          whisperServerUrl: hubForm.whisperServerUrl.trim(),
          metaAppId: hubForm.metaAppId.trim(),
          metaAppSecret: hubForm.metaAppSecret.trim(),
          metaVerifyToken: hubForm.metaVerifyToken.trim(),
          metaEmbeddedSignupConfigId: hubForm.metaEmbeddedSignupConfigId.trim(),
          metaHubPublicUrl: hubForm.metaHubPublicUrl.trim() || 'https://okliva.com.tr',
        },
      });
      setHubStatus(updated);
      setNotice('Merkezi AI, Meta Hub ve servis anahtarları kaydedildi. Tüm klinikler anında bu altyapıyı kullanacaktır.');
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setHubSaving(false);
    }
  };

  const toggleModule = async (lic: ClientLicense, featureKey: keyof LicenseEntitlements) => {
    try {
      await contentApi.licenseUpdate(lic.id, {
        entitlements: { ...lic.entitlements, [featureKey]: !lic.entitlements[featureKey] },
      });
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const saveInlineClinicCode = async (lic: ClientLicense, autoGenerate = false) => {
    const trimmed = inlineCodeDraft.trim().toUpperCase();
    if (!autoGenerate && trimmed.length < 3) {
      setError('Klinik kodu en az 3 karakter olmalıdır.');
      return;
    }
    setCodeSavingId(lic.id);
    setError('');
    setNotice('');
    try {
      const updated = await contentApi.licenseUpdate(
        lic.id,
        autoGenerate ? { autoGenerateClinicCode: true } : { clinicCode: trimmed }
      );
      setEditingCodeId(null);
      setInlineCodeDraft('');
      setNotice(
        `${lic.clientName} için Mobil Klinik Kodu atandı: ${updated.clinicCode || trimmed}`
      );
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setCodeSavingId(null);
    }
  };

  const saveInlineQrLimit = async (lic: ClientLicense) => {
    const raw = qrLimitDrafts[lic.id] ?? String(lic.quotas.whatsappSessionsLimit ?? 1);
    const parsed = Math.floor(Number(raw));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 50) {
      setError('WhatsApp QR hat limiti 0 ile 50 arasında olmalıdır.');
      return;
    }
    setQrLimitSavingId(lic.id);
    setError('');
    setNotice('');
    try {
      await contentApi.licenseUpdate(lic.id, {
        quotas: { ...lic.quotas, whatsappSessionsLimit: parsed },
      });
      setNotice(`${lic.clientName} için WhatsApp QR hat limiti güncellendi: ${parsed}`);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setQrLimitSavingId(null);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const applyPreset = (code: string) => {
    const preset = PLAN_PRESETS[code];
    if (!preset) return;
    setForm((prev) => ({
      ...prev,
      planCode: code,
      planName: preset.planName,
      entitlements: { ...preset.entitlements },
      quotas: { ...preset.quotas },
    }));
  };

  const openNew = () => {
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (lic: ClientLicense) => {
    setForm({
      id: lic.id,
      clientName: lic.clientName,
      clinicCode: lic.clinicCode || '',
      mobileApiUrl: lic.mobileApiUrl || '',
      contactEmail: lic.contactEmail || '',
      contactPhone: lic.contactPhone || '',
      instanceUrl: lic.instanceUrl || lic.lastInstanceUrl || '',
      planCode: lic.planCode,
      planName: lic.planName,
      status: lic.status,
      validUntil: lic.validUntil ? lic.validUntil.slice(0, 10) : '',
      notes: lic.notes || '',
      entitlements: { ...lic.entitlements },
      quotas: { ...lic.quotas },
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        clientName: form.clientName.trim(),
        clinicCode: form.clinicCode.trim().toUpperCase() || null,
        mobileApiUrl: form.mobileApiUrl.trim() || null,
        contactEmail: form.contactEmail.trim() || null,
        contactPhone: form.contactPhone.trim() || null,
        instanceUrl: form.instanceUrl.trim() || null,
        planCode: form.planCode,
        planName: form.planName.trim(),
        status: form.status,
        validUntil: form.validUntil ? new Date(`${form.validUntil}T23:59:59Z`).toISOString() : null,
        notes: form.notes.trim() || null,
        entitlements: form.entitlements,
        quotas: form.quotas,
      };
      if (form.id) {
        await contentApi.licenseUpdate(form.id, payload);
        setNotice('Müşteri lisansı ve paket limitleri güncellendi.');
      } else {
        await contentApi.licenseCreate({ ...payload, contactEmail: form.contactEmail.trim() || undefined, contactPhone: form.contactPhone.trim() || undefined, instanceUrl: form.instanceUrl.trim() || undefined, notes: form.notes.trim() || undefined });
        setNotice('Yeni CRDent müşteri lisansı ve Client Key oluşturuldu.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const copyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setNotice('Client Key panoya kopyalandı.');
    } catch {
      setNotice(`Client Key: ${key}`);
    }
  };

  const toggleSuspend = async (lic: ClientLicense) => {
    const nextStatus = lic.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await contentApi.licenseUpdate(lic.id, { status: nextStatus });
      setNotice(`${lic.clientName} lisans durumu ${nextStatus} olarak güncellendi.`);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const rotateKey = async (lic: ClientLicense) => {
    if (!window.confirm(`${lic.clientName} için yeni Client Key üretilsin mi? Eski anahtar hemen geçersiz olur.`)) return;
    try {
      await contentApi.licenseRotateKey(lic.id);
      setNotice('Yeni Client Key üretildi.');
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const removeLicense = async (lic: ClientLicense) => {
    if (!window.confirm(`${lic.clientName} lisansı kalıcı olarak silinsin mi?`)) return;
    try {
      await contentApi.licenseDelete(lic.id);
      setNotice('Lisans silindi.');
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const openUsage = async (lic: ClientLicense) => {
    setUsageModal({ license: lic, events: [], loading: true });
    try {
      const data = await contentApi.licenseUsage(lic.id);
      setUsageModal({ license: lic, events: data.events, loading: false });
    } catch (err) {
      setError(apiErrorMessage(err));
      setUsageModal({ license: null, events: [], loading: false });
    }
  };

  const activeCount = licenses.filter((l) => l.status === 'ACTIVE').length;
  const totalAiReplies = licenses.reduce((acc, l) => acc + (l.monthlyUsage?.AI_REPLY || 0), 0);
  const totalCallMin = licenses.reduce((acc, l) => acc + (l.monthlyUsage?.PBX_CALL_MINUTES || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">CRDent Lisanslar & Client Key Yönetimi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Her klinik kurulumu için benzersiz Client Key üretin; AI, transkript, santral ve WhatsApp QR paketlerini buradan yönetin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setHubOpen((v) => !v)} className="btn-secondary !px-4 !py-2 text-xs">
            <Settings2 className="h-3.5 w-3.5" /> Merkezi AI, Meta Hub & Servis Keyleri
          </button>
          <button type="button" onClick={load} className="btn-secondary !px-4 !py-2 text-xs">
            <RefreshCw className="h-3.5 w-3.5" /> Yenile
          </button>
          <button type="button" onClick={openNew} className="btn-primary !px-4 !py-2 text-xs">
            <Plus className="h-4 w-4" /> Yeni Müşteri Lisansı
          </button>
        </div>
      </div>

      {hubStatus && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-xs">
          <span className="font-semibold">Merkezi Altyapı Durumu:</span>
          <span className={`rounded-full px-2.5 py-0.5 font-medium ${hubStatus.aiConfigured ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
            AI ({hubStatus.aiProvider} / {hubStatus.aiModel}): {hubStatus.aiConfigured ? 'Aktif' : 'API Key Eksik'}
          </span>
          <span className={`rounded-full px-2.5 py-0.5 font-medium ${hubStatus.waBridgeOnline ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
            WhatsApp QR Sunucusu: {hubStatus.waBridgeOnline ? 'Çevrimiçi' : 'Başlatılıyor / Çevrimdışı'}
          </span>
          <span className={`rounded-full px-2.5 py-0.5 font-medium ${hubStatus.whisperConfigured ? 'bg-emerald-500/15 text-emerald-500' : 'bg-secondary text-muted-foreground'}`}>
            Transkript (Whisper): {hubStatus.whisperConfigured ? 'Hazır' : 'OpenAI Key / Whisper URL Gerekli'}
          </span>
          <span className={`rounded-full px-2.5 py-0.5 font-medium ${hubStatus.metaConfigured ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
            Meta Hub: {hubStatus.metaConfigured ? 'Hazır' : 'App ID & Secret Eksik'}
          </span>
        </div>
      )}

      {hubOpen && (
        <form onSubmit={saveHub} className="rounded-2xl border border-primary/30 bg-card p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold">Merkezi AI, Transkript & Meta Hub Ayarları (Sadece Okliva)</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Tüm klinik kurulumları (Saatçi vb.) bu anahtarları ve tek Meta App'i Okliva üzerinden kendi Client Key'leriyle kullanır; müşteriler API key veya App Secret görmez.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="text-xs text-muted-foreground">Aktif AI Sağlayıcı</label>
              <select
                value={hubForm.aiProvider}
                onChange={(e) => setHubForm({ ...hubForm, aiProvider: e.target.value })}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="openrouter">OpenRouter</option>
                <option value="openai">OpenAI</option>
                <option value="gemini">Google Gemini</option>
                <option value="anthropic">Anthropic Claude</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Varsayılan AI Modeli</label>
              <input
                value={hubForm.aiModel}
                onChange={(e) => setHubForm({ ...hubForm, aiModel: e.target.value })}
                placeholder="openai/gpt-4o-mini"
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Whisper STT URL (opsiyonel)</label>
              <input
                value={hubForm.whisperServerUrl}
                onChange={(e) => setHubForm({ ...hubForm, whisperServerUrl: e.target.value })}
                placeholder="http://whisper-server:9000"
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">OpenRouter API Key</label>
              <input
                type="password"
                value={hubForm.openrouterApiKey}
                onChange={(e) => setHubForm({ ...hubForm, openrouterApiKey: e.target.value })}
                placeholder="sk-or-v1-..."
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">OpenAI API Key (Chat & Whisper)</label>
              <input
                type="password"
                value={hubForm.openaiApiKey}
                onChange={(e) => setHubForm({ ...hubForm, openaiApiKey: e.target.value })}
                placeholder="sk-..."
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Gemini API Key</label>
              <input
                type="password"
                value={hubForm.geminiApiKey}
                onChange={(e) => setHubForm({ ...hubForm, geminiApiKey: e.target.value })}
                placeholder="AIza..."
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="border-t border-border pt-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold">Merkezi Meta Hub (WhatsApp Cloud, Instagram DM, Messenger, Lead Ads, CAPI & Ads)</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Tech Provider Business Portfolio altındaki tek Okliva Meta Uygulamasının bilgileri.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="text-xs text-muted-foreground">Meta App ID</label>
                <input
                  value={hubForm.metaAppId}
                  onChange={(e) => setHubForm({ ...hubForm, metaAppId: e.target.value })}
                  placeholder="123456789012345"
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Meta App Secret</label>
                <input
                  type="password"
                  value={hubForm.metaAppSecret}
                  onChange={(e) => setHubForm({ ...hubForm, metaAppSecret: e.target.value })}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Webhook Verify Token</label>
                <input
                  type="password"
                  value={hubForm.metaVerifyToken}
                  onChange={(e) => setHubForm({ ...hubForm, metaVerifyToken: e.target.value })}
                  placeholder="Tahmin edilemeyen uzun bir token"
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">WhatsApp Embedded Signup Config ID</label>
                <input
                  value={hubForm.metaEmbeddedSignupConfigId}
                  onChange={(e) => setHubForm({ ...hubForm, metaEmbeddedSignupConfigId: e.target.value })}
                  placeholder="Embedded Signup configuration_id"
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-muted-foreground">Hub Public URL (OAuth & Webhook kökü)</label>
                <input
                  value={hubForm.metaHubPublicUrl}
                  onChange={(e) => setHubForm({ ...hubForm, metaHubPublicUrl: e.target.value })}
                  placeholder="https://okliva.com.tr"
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>
            {hubStatus && (
              <div className="grid gap-2 sm:grid-cols-2 rounded-xl bg-secondary/50 p-3 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Sabit Webhook URL:</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <code className="truncate font-mono text-foreground">{hubStatus.metaWebhookUrl}</code>
                    <button
                      type="button"
                      onClick={() => copyKey(hubStatus.metaWebhookUrl)}
                      className="rounded border border-border p-1 hover:bg-background"
                      title="Kopyala"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Sabit OAuth Redirect URI:</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <code className="truncate font-mono text-foreground">{hubStatus.metaOAuthRedirectUri}</code>
                    <button
                      type="button"
                      onClick={() => copyKey(hubStatus.metaOAuthRedirectUri)}
                      className="rounded border border-border p-1 hover:bg-background"
                      title="Kopyala"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setHubOpen(false)} className="btn-secondary !px-4 !py-2 text-xs">
              Kapat
            </button>
            <button type="submit" disabled={hubSaving} className="btn-primary !px-5 !py-2 text-xs">
              {hubSaving ? 'Kaydediliyor...' : 'Merkezi Ayarları Kaydet'}
            </button>
          </div>
        </form>
      )}

      {error && <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}
      {notice && <div className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-primary">{notice}</div>}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Aktif Müşteri Lisansı</div>
          <div className="mt-2 text-3xl font-bold">
            {activeCount} <span className="text-sm font-normal text-muted-foreground">/ {licenses.length}</span>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Aylık Toplam AI Yanıt</div>
          <div className="mt-2 text-3xl font-bold text-primary">{totalAiReplies}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Aylık Toplam Santral (dk)</div>
          <div className="mt-2 text-3xl font-bold">{totalCallMin.toFixed(1)}</div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Lisanslar yükleniyor...
        </div>
      ) : licenses.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <KeyRound className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Henüz tanımlı müşteri lisansı yok.</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Örneğin Saatçi Diş Kliniği için yeni bir Client Key oluşturup Saatçi CRM → Ayarlar → CRDent / Okliva Lisans ekranına yapıştırabilirsiniz.
          </p>
          <button type="button" onClick={openNew} className="btn-primary mt-4 !px-5 !py-2.5 text-xs">
            <Plus className="h-4 w-4" /> İlk Lisansı Oluştur
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {licenses.map((lic) => (
            <div key={lic.id} className="rounded-2xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold">{lic.clientName}</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        lic.status === 'ACTIVE'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : lic.status === 'SUSPENDED'
                            ? 'bg-amber-500/15 text-amber-500'
                            : 'bg-destructive/15 text-destructive'
                      }`}
                    >
                      {lic.status}
                    </span>
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-muted-foreground">
                      {lic.planName}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <code className="rounded-lg bg-secondary px-2.5 py-1 font-mono text-foreground">{lic.clientKey}</code>
                    <button
                      type="button"
                      onClick={() => copyKey(lic.clientKey)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 hover:bg-secondary"
                    >
                      <Copy className="h-3.5 w-3.5" /> Kopyala
                    </button>
                    {(lic.lastInstanceUrl || lic.instanceUrl) && (
                      <span>· Kurulum: {lic.lastInstanceUrl || lic.instanceUrl}</span>
                    )}
                    {lic.lastHeartbeatAt && (
                      <span>· Son Bağlantı: {new Date(lic.lastHeartbeatAt).toLocaleString('tr-TR')}</span>
                    )}
                  </div>

                  {/* Direct Mobil Klinik Kodu assignment bar */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs">
                    <span className="font-semibold text-foreground">Mobil Klinik Kodu:</span>
                    {lic.clinicCode && editingCodeId !== lic.id ? (
                      <>
                        <code className="rounded-lg bg-primary/15 px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-primary">
                          {lic.clinicCode}
                        </code>
                        <button
                          type="button"
                          onClick={() => setQrModal({ clinicName: lic.clientName, clinicCode: lic.clinicCode! })}
                          className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/15 px-2.5 py-1 font-semibold text-primary hover:bg-primary/25"
                        >
                          <QrCode className="h-3.5 w-3.5" /> QR Göster
                        </button>
                        <button
                          type="button"
                          onClick={() => copyKey(lic.clinicCode!)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2 py-1 hover:bg-secondary"
                        >
                          <Copy className="h-3 w-3" /> Kopyala
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCodeId(lic.id);
                            setInlineCodeDraft(lic.clinicCode || '');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2 py-1 hover:bg-secondary"
                        >
                          Değiştir
                        </button>
                      </>
                    ) : (
                      <>
                        {!lic.clinicCode && (
                          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-medium text-amber-500">
                            Atanmadı
                          </span>
                        )}
                        <input
                          value={editingCodeId === lic.id ? inlineCodeDraft : ''}
                          onFocus={() => {
                            if (editingCodeId !== lic.id) {
                              setEditingCodeId(lic.id);
                              setInlineCodeDraft(lic.clinicCode || '');
                            }
                          }}
                          onChange={(e) => {
                            setEditingCodeId(lic.id);
                            setInlineCodeDraft(e.target.value.toUpperCase());
                          }}
                          placeholder="Örn. SAATCI"
                          maxLength={20}
                          className="w-36 rounded-lg border border-border bg-background px-2.5 py-1 font-mono text-xs uppercase text-foreground"
                        />
                        <button
                          type="button"
                          disabled={codeSavingId === lic.id}
                          onClick={() => saveInlineClinicCode(lic, false)}
                          className="rounded-lg bg-primary px-2.5 py-1 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                        >
                          {codeSavingId === lic.id ? '...' : 'Kodu Kaydet'}
                        </button>
                        <button
                          type="button"
                          disabled={codeSavingId === lic.id}
                          onClick={() => saveInlineClinicCode(lic, true)}
                          className="rounded-lg border border-primary/40 bg-background px-2.5 py-1 font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
                        >
                          Otomatik Üret
                        </button>
                        {lic.clinicCode && editingCodeId === lic.id && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCodeId(null);
                              setInlineCodeDraft('');
                            }}
                            className="rounded-lg border border-border px-2 py-1 hover:bg-secondary"
                          >
                            İptal
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Direct WhatsApp QR Line Limit control (Okliva Hub) */}
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-xs">
                    <span className="font-semibold text-foreground">WhatsApp QR Hat Limiti:</span>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                      Aktif: {lic.waSessions?.length ?? 0} / {lic.quotas.whatsappSessionsLimit ?? '∞'}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={qrLimitDrafts[lic.id] ?? String(lic.quotas.whatsappSessionsLimit ?? 1)}
                      onChange={(e) => setQrLimitDrafts((prev) => ({ ...prev, [lic.id]: e.target.value }))}
                      className="w-20 rounded-lg border border-border bg-background px-2 py-1 font-mono text-xs text-foreground"
                    />
                    <button
                      type="button"
                      disabled={qrLimitSavingId === lic.id}
                      onClick={() => void saveInlineQrLimit(lic)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {qrLimitSavingId === lic.id ? '...' : 'Limiti Kaydet'}
                    </button>
                    {lic.waSessions && lic.waSessions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {lic.waSessions.map((s) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground"
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                s.sessionStatus === 'CONNECTED'
                                  ? 'bg-emerald-500'
                                  : s.sessionStatus === 'QR_READY'
                                    ? 'bg-amber-500'
                                    : 'bg-slate-400'
                              }`}
                            />
                            {s.label || s.slotKey}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => openUsage(lic)} className="btn-secondary !px-3 !py-1.5 text-xs">
                    <Activity className="h-3.5 w-3.5" /> Kullanım
                  </button>
                  <button type="button" onClick={() => openEdit(lic)} className="btn-secondary !px-3 !py-1.5 text-xs">
                    <ShieldCheck className="h-3.5 w-3.5" /> Paket / Düzenle
                  </button>
                  <button type="button" onClick={() => toggleSuspend(lic)} className="btn-secondary !px-3 !py-1.5 text-xs">
                    {lic.status === 'ACTIVE' ? (
                      <>
                        <PauseCircle className="h-3.5 w-3.5" /> Askıya Al
                      </>
                    ) : (
                      <>
                        <PlayCircle className="h-3.5 w-3.5" /> Aktifleştir
                      </>
                    )}
                  </button>
                  <button type="button" onClick={() => rotateKey(lic)} className="btn-secondary !px-3 !py-1.5 text-xs">
                    <KeyRound className="h-3.5 w-3.5" /> Key Yenile
                  </button>
                  <button
                    type="button"
                    onClick={() => removeLicense(lic)}
                    className="inline-flex items-center gap-1 rounded-xl border border-destructive/40 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
                {[
                  { label: 'AI Token', used: lic.monthlyUsage?.AI_TOKENS || 0, limit: lic.quotas?.aiTokensLimit },
                  { label: 'AI Yanıt', used: lic.monthlyUsage?.AI_REPLY || 0, limit: lic.quotas?.aiRepliesLimit },
                  { label: 'STT (dk)', used: lic.monthlyUsage?.STT_MINUTES || 0, limit: lic.quotas?.transcriptMinutesLimit },
                  { label: 'Santral (dk)', used: lic.monthlyUsage?.PBX_CALL_MINUTES || 0, limit: lic.quotas?.callMinutesLimit },
                  { label: 'WA QR Mesaj', used: lic.monthlyUsage?.WHATSAPP_QR_MESSAGE || 0, limit: null },
                  { label: 'Meta Mesaj', used: lic.monthlyUsage?.META_MESSAGE || 0, limit: lic.quotas?.metaMessagesLimit },
                  { label: 'CAPI Olay', used: lic.monthlyUsage?.META_CAPI_EVENT || 0, limit: lic.quotas?.metaCapiEventsLimit },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl bg-secondary/50 p-3 text-xs">
                    <div className="text-muted-foreground">{m.label}</div>
                    <div className="mt-1 font-semibold">
                      {Number(m.used).toLocaleString('tr-TR')}
                      {m.limit ? ` / ${Number(m.limit).toLocaleString('tr-TR')}` : ''}
                    </div>
                  </div>
                ))}
              </div>

              {lic.metaConnection && lic.metaConnection.status !== 'DISCONNECTED' && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-muted-foreground mr-1">Bağlı Meta Kanalları:</span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-medium ${
                      lic.metaConnection.phoneNumberId
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-secondary text-muted-foreground'
                    }`}
                  >
                    WA Cloud {lic.metaConnection.displayPhoneNumber ? `(${lic.metaConnection.displayPhoneNumber})` : lic.metaConnection.phoneNumberId ? '✓' : '—'}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-medium ${
                      lic.metaConnection.pageId
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-secondary text-muted-foreground'
                    }`}
                  >
                    Messenger / Lead Ads {lic.metaConnection.pageName ? `(${lic.metaConnection.pageName})` : lic.metaConnection.pageId ? '✓' : '—'}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-medium ${
                      lic.metaConnection.igAccountId
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-secondary text-muted-foreground'
                    }`}
                  >
                    IG DM {lic.metaConnection.igUsername ? `(@${lic.metaConnection.igUsername})` : lic.metaConnection.igAccountId ? '✓' : '—'}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-medium ${
                      lic.metaConnection.pixelId
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-secondary text-muted-foreground'
                    }`}
                  >
                    CAPI Pixel {lic.metaConnection.pixelId ? '✓' : '—'}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-medium ${
                      lic.metaConnection.adAccountId
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-secondary text-muted-foreground'
                    }`}
                  >
                    Ads {lic.metaConnection.adAccountName ? `(${lic.metaConnection.adAccountName})` : lic.metaConnection.adAccountId ? '✓' : '—'}
                  </span>
                  {lic.metaConnection.lastWebhookAt && (
                    <span className="text-muted-foreground">
                      · Son Webhook: {new Date(lic.metaConnection.lastWebhookAt).toLocaleString('tr-TR')}
                    </span>
                  )}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground mr-1">Modüller (tıkla aç/kapa):</span>
                {(Object.keys(FEATURE_LABELS) as Array<keyof LicenseEntitlements>).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleModule(lic, key)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                      lic.entitlements?.[key]
                        ? 'bg-primary/15 text-primary hover:bg-primary/25'
                        : 'bg-secondary text-muted-foreground line-through hover:bg-secondary/80'
                    }`}
                  >
                    {FEATURE_LABELS[key]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-xl my-8">
            <h2 className="text-lg font-bold">{form.id ? 'Müşteri Lisansını Düzenle' : 'Yeni CRDent Müşteri Lisansı'}</h2>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Klinik / Müşteri Adı *</label>
                  <input
                    required
                    value={form.clientName}
                    onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                    placeholder="Saatçi Diş Kliniği"
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Mobil Klinik Kodu (boş = otomatik)
                  </label>
                  <input
                    value={form.clinicCode}
                    onChange={(e) => setForm({ ...form, clinicCode: e.target.value.toUpperCase() })}
                    placeholder="SAATCI"
                    maxLength={20}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Kurulum URL</label>
                  <input
                    value={form.instanceUrl}
                    onChange={(e) => setForm({ ...form, instanceUrl: e.target.value })}
                    placeholder="https://saatci.asb.web.tr"
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Mobil API URL (opsiyonel)
                  </label>
                  <input
                    value={form.mobileApiUrl}
                    onChange={(e) => setForm({ ...form, mobileApiUrl: e.target.value })}
                    placeholder="Boşsa Kurulum URL/api kullanılır"
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Hazır Paket Şablonu</label>
                  <select
                    value={form.planCode}
                    onChange={(e) => applyPreset(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  >
                    <option value="STARTER">Başlangıç (Sadece Mesajlaşma / WA QR)</option>
                    <option value="PRO_AI">Pro AI (Mesajlaşma + AI Yanıt & Analiz + STT)</option>
                    <option value="PRO_AI_PBX">Pro AI + Santral (Tüm Modüller)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Durum</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  >
                    <option value="ACTIVE">ACTIVE (Aktif)</option>
                    <option value="SUSPENDED">SUSPENDED (Askıda)</option>
                    <option value="EXPIRED">EXPIRED (Süresi Dolmuş)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Paket Adı</label>
                  <input
                    value={form.planName}
                    onChange={(e) => setForm({ ...form, planName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Geçerlilik Tarihi (opsiyonel)</label>
                  <input
                    type="date"
                    value={form.validUntil}
                    onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Modül Yetkileri</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(FEATURE_LABELS) as Array<keyof LicenseEntitlements>).map((key) => (
                    <label key={key} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(form.entitlements[key])}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            entitlements: { ...form.entitlements, [key]: e.target.checked },
                          })
                        }
                      />
                      {FEATURE_LABELS[key]}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  Aylık Kullanım Kotaları (boş = sınırsız)
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="text-xs text-muted-foreground">AI Token Limiti</label>
                    <input
                      type="number"
                      value={form.quotas.aiTokensLimit ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          quotas: { ...form.quotas, aiTokensLimit: e.target.value ? Number(e.target.value) : null },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">AI Yanıt Limiti</label>
                    <input
                      type="number"
                      value={form.quotas.aiRepliesLimit ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          quotas: { ...form.quotas, aiRepliesLimit: e.target.value ? Number(e.target.value) : null },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Transkript (dk)</label>
                    <input
                      type="number"
                      value={form.quotas.transcriptMinutesLimit ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          quotas: {
                            ...form.quotas,
                            transcriptMinutesLimit: e.target.value ? Number(e.target.value) : null,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Santral Çağrı (dk)</label>
                    <input
                      type="number"
                      value={form.quotas.callMinutesLimit ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          quotas: { ...form.quotas, callMinutesLimit: e.target.value ? Number(e.target.value) : null },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">WA QR Hat Sayısı Limiti (Okliva Hub)</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={form.quotas.whatsappSessionsLimit ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          quotas: {
                            ...form.quotas,
                            whatsappSessionsLimit: e.target.value ? Number(e.target.value) : null,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Meta Hub Mesaj Limiti</label>
                    <input
                      type="number"
                      value={form.quotas.metaMessagesLimit ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          quotas: {
                            ...form.quotas,
                            metaMessagesLimit: e.target.value ? Number(e.target.value) : null,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Meta CAPI Olay Limiti</label>
                    <input
                      type="number"
                      value={form.quotas.metaCapiEventsLimit ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          quotas: {
                            ...form.quotas,
                            metaCapiEventsLimit: e.target.value ? Number(e.target.value) : null,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary !px-4 !py-2 text-xs">
                  Vazgeç
                </button>
                <button type="submit" disabled={saving} className="btn-primary !px-5 !py-2 text-xs">
                  {saving ? 'Kaydediliyor...' : form.id ? 'Güncelle' : 'Client Key Oluştur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-xl">
            <h2 className="text-lg font-bold">{qrModal.clinicName}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Okliva mobil uygulamasında &quot;QR Kod Okut&quot; seçeneğiyle tarayın.
            </p>
            <img
              src={`/api/v1/licenses/clinic-qr?code=${encodeURIComponent(qrModal.clinicCode)}`}
              alt={`Klinik QR ${qrModal.clinicCode}`}
              className="mx-auto mt-4 h-64 w-64 rounded-2xl border border-border bg-white p-3"
            />
            <div className="mt-4 rounded-xl bg-secondary px-4 py-2 font-mono text-lg font-bold tracking-widest text-foreground">
              {qrModal.clinicCode}
            </div>
            <div className="mt-2 text-[11px] text-muted-foreground break-all">
              okliva://clinic/{qrModal.clinicCode}
            </div>
            <div className="mt-5 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => copyKey(`okliva://clinic/${qrModal.clinicCode}`)}
                className="btn-secondary !px-4 !py-2 text-xs"
              >
                <Copy className="h-3.5 w-3.5" /> Linki Kopyala
              </button>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="btn-primary !px-5 !py-2 text-xs"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {usageModal.license && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{usageModal.license.clientName} — Kullanım Logları</h2>
              <button
                type="button"
                onClick={() => setUsageModal({ license: null, events: [], loading: false })}
                className="btn-secondary !px-3 !py-1 text-xs"
              >
                Kapat
              </button>
            </div>
            <div className="mt-4 max-h-96 overflow-y-auto">
              {usageModal.loading ? (
                <p className="text-sm text-muted-foreground">Yükleniyor...</p>
              ) : usageModal.events.length === 0 ? (
                <p className="text-sm text-muted-foreground">Henüz bu kurulumdan gelen kullanım olayı yok.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3">Tarih</th>
                      <th className="py-2 pr-3">Metrik</th>
                      <th className="py-2 pr-3">Miktar</th>
                      <th className="py-2">Referans</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {usageModal.events.map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2 pr-3 text-muted-foreground">{new Date(ev.recordedAt).toLocaleString('tr-TR')}</td>
                        <td className="py-2 pr-3 font-medium">{ev.metric}</td>
                        <td className="py-2 pr-3">
                          {ev.quantity} {ev.unit}
                        </td>
                        <td className="py-2 text-muted-foreground">{ev.referenceType || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
