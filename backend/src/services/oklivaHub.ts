import crypto from 'crypto';
import { ClientLicense, ClientLicenseWaSession } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { decryptConfig, encryptConfig, mergeSecrets, redactConfig } from '../lib/secrets';

export type HubAiProvider = 'openrouter' | 'openai' | 'gemini' | 'anthropic';

export type HubResolvedConfig = {
  aiProvider: HubAiProvider;
  aiModel: string;
  openrouterApiKey: string;
  openaiApiKey: string;
  geminiApiKey: string;
  anthropicApiKey: string;
  whisperServerUrl: string;
  waBridgeUrl: string;
  waBridgeApiKey: string;
  waWebhookBaseUrl: string;
  metaAppId: string;
  metaAppSecret: string;
  metaVerifyToken: string;
  metaEmbeddedSignupConfigId: string;
  metaHubPublicUrl: string;
};

let hubConfigCache: { at: number; config: HubResolvedConfig } | null = null;
const HUB_CONFIG_CACHE_MS = 30_000;

export async function getHubRawConfig(bypassCache = false): Promise<HubResolvedConfig> {
  if (!bypassCache && hubConfigCache && Date.now() - hubConfigCache.at < HUB_CONFIG_CACHE_MS) {
    return hubConfigCache.config;
  }
  const row = await prisma.oklivaHubSettings.findUnique({ where: { key: 'default' } }).catch(() => null);
  const stored = row?.configEnc ? decryptConfig(row.configEnc) : {};

  const aiProvider = String(
    row?.aiProvider ||
      (stored.openrouterApiKey || process.env.OPENROUTER_API_KEY
        ? 'openrouter'
        : stored.openaiApiKey || process.env.OPENAI_API_KEY
          ? 'openai'
          : stored.geminiApiKey || process.env.GEMINI_API_KEY
            ? 'gemini'
            : stored.anthropicApiKey || process.env.ANTHROPIC_API_KEY
              ? 'anthropic'
              : 'openrouter')
  ).toLowerCase() as HubAiProvider;

  const aiModel =
    String(row?.aiModel || '').trim() ||
    (aiProvider === 'openrouter'
      ? process.env.OPENROUTER_FALLBACK_MODEL || 'openai/gpt-4o-mini'
      : aiProvider === 'openai'
        ? 'gpt-4o-mini'
        : aiProvider === 'gemini'
          ? 'gemini-2.0-flash'
          : 'claude-3-5-sonnet-latest');

  const resolved: HubResolvedConfig = {
    aiProvider,
    aiModel,
    openrouterApiKey: String(stored.openrouterApiKey || process.env.OPENROUTER_API_KEY || '').trim(),
    openaiApiKey: String(stored.openaiApiKey || process.env.OPENAI_API_KEY || '').trim(),
    geminiApiKey: String(stored.geminiApiKey || process.env.GEMINI_API_KEY || '').trim(),
    anthropicApiKey: String(stored.anthropicApiKey || process.env.ANTHROPIC_API_KEY || '').trim(),
    whisperServerUrl: String(stored.whisperServerUrl || process.env.WHISPER_SERVER_URL || '')
      .trim()
      .replace(/\/+$/, ''),
    waBridgeUrl: String(stored.waBridgeUrl || process.env.WA_BRIDGE_URL || 'http://wa-bridge:8080')
      .trim()
      .replace(/\/+$/, ''),
    waBridgeApiKey: String(stored.waBridgeApiKey || process.env.WA_BRIDGE_API_KEY || '').trim(),
    waWebhookBaseUrl: String(stored.waWebhookBaseUrl || process.env.WA_BRIDGE_WEBHOOK_BASE_URL || 'http://backend:3001')
      .trim()
      .replace(/\/+$/, ''),
    metaAppId: String(stored.metaAppId || process.env.META_HUB_APP_ID || process.env.META_APP_ID || '').trim(),
    metaAppSecret: String(stored.metaAppSecret || process.env.META_HUB_APP_SECRET || process.env.META_APP_SECRET || '').trim(),
    metaVerifyToken: String(
      stored.metaVerifyToken || process.env.META_HUB_VERIFY_TOKEN || process.env.META_VERIFY_TOKEN || 'okliva_verify_token_change_me'
    ).trim(),
    metaEmbeddedSignupConfigId: String(
      stored.metaEmbeddedSignupConfigId || process.env.META_EMBEDDED_SIGNUP_CONFIG_ID || ''
    ).trim(),
    metaHubPublicUrl: String(
      stored.metaHubPublicUrl || process.env.META_HUB_PUBLIC_URL || process.env.PUBLIC_SITE_URL || 'https://okliva.com.tr'
    )
      .trim()
      .replace(/\/+$/, ''),
  };
  hubConfigCache = { at: Date.now(), config: resolved };
  return resolved;
}

export async function getHubPublicStatus() {
  const cfg = await getHubRawConfig(true);
  const row = await prisma.oklivaHubSettings.findUnique({ where: { key: 'default' } }).catch(() => null);
  const stored = row?.configEnc ? decryptConfig(row.configEnc) : {};
  const waBridgeOnline = await checkCentralWaBridgeHealth(cfg);

  return {
    aiProvider: cfg.aiProvider,
    aiModel: cfg.aiModel,
    aiConfigured: Boolean(
      cfg.openrouterApiKey || cfg.openaiApiKey || cfg.geminiApiKey || cfg.anthropicApiKey
    ),
    whisperConfigured: Boolean(cfg.whisperServerUrl || cfg.openaiApiKey),
    waBridgeOnline,
    metaConfigured: Boolean(cfg.metaAppId && cfg.metaAppSecret),
    metaEmbeddedSignupConfigured: Boolean(cfg.metaAppId && cfg.metaAppSecret && cfg.metaEmbeddedSignupConfigId),
    metaWebhookUrl: `${cfg.metaHubPublicUrl}/api/webhooks/meta`,
    metaOAuthRedirectUri: `${cfg.metaHubPublicUrl}/api/v1/meta/oauth/callback`,
    config: redactConfig({
      openrouterApiKey: stored.openrouterApiKey || (process.env.OPENROUTER_API_KEY ? 'env-set' : ''),
      openaiApiKey: stored.openaiApiKey || (process.env.OPENAI_API_KEY ? 'env-set' : ''),
      geminiApiKey: stored.geminiApiKey || (process.env.GEMINI_API_KEY ? 'env-set' : ''),
      anthropicApiKey: stored.anthropicApiKey || (process.env.ANTHROPIC_API_KEY ? 'env-set' : ''),
      whisperServerUrl: cfg.whisperServerUrl,
      waBridgeUrl: cfg.waBridgeUrl,
      waBridgeApiKey: stored.waBridgeApiKey || (process.env.WA_BRIDGE_API_KEY ? 'env-set' : ''),
      metaAppId: cfg.metaAppId,
      metaAppSecret: stored.metaAppSecret || (process.env.META_HUB_APP_SECRET || process.env.META_APP_SECRET ? 'env-set' : ''),
      metaVerifyToken:
        stored.metaVerifyToken || (process.env.META_HUB_VERIFY_TOKEN || process.env.META_VERIFY_TOKEN ? 'env-set' : ''),
      metaEmbeddedSignupConfigId: cfg.metaEmbeddedSignupConfigId,
      metaHubPublicUrl: cfg.metaHubPublicUrl,
    }),
  };
}

export async function saveHubSettings(input: {
  aiProvider?: string;
  aiModel?: string;
  config?: Record<string, any>;
}) {
  const existing = await prisma.oklivaHubSettings.findUnique({ where: { key: 'default' } }).catch(() => null);
  const existingCfg = existing?.configEnc ? decryptConfig(existing.configEnc) : {};
  const incomingClean: Record<string, any> = {};
  for (const [k, v] of Object.entries(input.config || {})) {
    if (v === 'env-set') continue;
    incomingClean[k] = v;
  }
  const merged = mergeSecrets(existingCfg, incomingClean);

  await prisma.oklivaHubSettings.upsert({
    where: { key: 'default' },
    create: {
      key: 'default',
      aiProvider: (input.aiProvider || 'openrouter').toLowerCase(),
      aiModel: input.aiModel || 'openai/gpt-4o-mini',
      configEnc: encryptConfig(merged),
    },
    update: {
      ...(input.aiProvider ? { aiProvider: input.aiProvider.toLowerCase() } : {}),
      ...(input.aiModel !== undefined ? { aiModel: input.aiModel } : {}),
      configEnc: encryptConfig(merged),
    },
  });

  hubConfigCache = null;
  return getHubPublicStatus();
}

// ==========================================
// CENTRAL AI EXECUTION (OpenRouter / OpenAI / Gemini / Anthropic + Whisper)
// ==========================================

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export async function runCentralLlm(params: {
  messages: ChatMessage[];
  jsonMode?: boolean;
  maxTokens?: number;
}): Promise<{ text: string; tokensUsed: number; provider: string; model: string }> {
  const cfg = await getHubRawConfig();
  const maxTokens = params.maxTokens ?? 700;

  // Pick configured provider (with graceful fallback to any configured key)
  let provider = cfg.aiProvider;
  let apiKey =
    provider === 'openrouter'
      ? cfg.openrouterApiKey
      : provider === 'openai'
        ? cfg.openaiApiKey
        : provider === 'gemini'
          ? cfg.geminiApiKey
          : cfg.anthropicApiKey;
  let model = cfg.aiModel;

  if (!apiKey) {
    if (cfg.openrouterApiKey) {
      provider = 'openrouter';
      apiKey = cfg.openrouterApiKey;
      model = process.env.OPENROUTER_FALLBACK_MODEL || 'openai/gpt-4o-mini';
    } else if (cfg.openaiApiKey) {
      provider = 'openai';
      apiKey = cfg.openaiApiKey;
      model = 'gpt-4o-mini';
    } else if (cfg.geminiApiKey) {
      provider = 'gemini';
      apiKey = cfg.geminiApiKey;
      model = 'gemini-2.0-flash';
    } else if (cfg.anthropicApiKey) {
      provider = 'anthropic';
      apiKey = cfg.anthropicApiKey;
      model = 'claude-3-5-sonnet-latest';
    }
  }

  if (!apiKey) {
    const err = new Error('Okliva merkezi AI API anahtarı henüz tanımlanmadı. Okliva Panel → Lisanslar ekranından girin.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  if (provider === 'openrouter' || provider === 'openai') {
    const baseUrl =
      provider === 'openrouter'
        ? (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, '')
        : 'https://api.openai.com/v1';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };
    if (provider === 'openrouter') {
      headers['HTTP-Referer'] = process.env.OPENROUTER_SITE_URL || 'https://okliva.com.tr';
      headers['X-Title'] = process.env.OPENROUTER_APP_NAME || 'Okliva';
    }
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: params.messages,
        max_tokens: maxTokens,
        temperature: params.jsonMode ? 0.2 : 0.6,
        ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Okliva AI (${provider} ${res.status}): ${data?.error?.message || 'Yanıt üretilemedi'}`);
    }
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    const tokensUsed = Number(data?.usage?.total_tokens || Math.ceil(text.length / 3));
    return { text, tokensUsed, provider, model };
  }

  if (provider === 'gemini') {
    const systemMsg = params.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const contents = params.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
        contents: contents.length ? contents : [{ role: 'user', parts: [{ text: 'Merhaba' }] }],
        generationConfig: {
          maxOutputTokens: maxTokens,
          temperature: params.jsonMode ? 0.2 : 0.6,
          ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Okliva AI (gemini ${res.status}): ${data?.error?.message || 'Yanıt üretilemedi'}`);
    }
    const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    const tokensUsed = Number(data?.usageMetadata?.totalTokenCount || Math.ceil(text.length / 3));
    return { text, tokensUsed, provider, model };
  }

  // Anthropic
  const systemMsg = params.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const msgs = params.messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      system: systemMsg,
      messages: msgs.length ? msgs : [{ role: 'user', content: 'Merhaba' }],
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Okliva AI (anthropic ${res.status}): ${data?.error?.message || 'Yanıt üretilemedi'}`);
  }
  const text = String(data?.content?.[0]?.text || '').trim();
  const tokensUsed = Number((data?.usage?.input_tokens || 0) + (data?.usage?.output_tokens || 0) || Math.ceil(text.length / 3));
  return { text, tokensUsed, provider, model };
}

export async function runCentralTranscribe(params: {
  recordingUrl: string;
  language?: string;
}): Promise<{ transcriptText: string; segments: unknown[] }> {
  const cfg = await getHubRawConfig();
  const audioRes = await fetch(params.recordingUrl);
  if (!audioRes.ok) throw new Error(`Ses kaydı indirilemedi (${audioRes.status})`);

  const audioBuffer = await audioRes.arrayBuffer();
  const contentType = audioRes.headers.get('content-type') || 'audio/mpeg';
  const ext = contentType.includes('wav') ? 'wav' : contentType.includes('ogg') ? 'ogg' : 'mp3';
  const lang = params.language || 'tr';

  if (cfg.whisperServerUrl) {
    const form = new FormData();
    form.append('audio_file', new Blob([audioBuffer], { type: contentType }), `call.${ext}`);
    const sttRes = await fetch(`${cfg.whisperServerUrl}/asr?output=json&language=${encodeURIComponent(lang)}`, {
      method: 'POST',
      body: form,
    });
    const data: any = await sttRes.json().catch(() => ({}));
    if (!sttRes.ok) throw new Error(`Okliva Whisper hatası (${sttRes.status})`);
    return {
      transcriptText: String(data?.text || '').trim(),
      segments: Array.isArray(data?.segments) ? data.segments : [],
    };
  }

  if (cfg.openaiApiKey) {
    const form = new FormData();
    form.append('file', new Blob([audioBuffer], { type: contentType }), `call.${ext}`);
    form.append('model', 'whisper-1');
    form.append('language', lang);
    form.append('response_format', 'verbose_json');
    const sttRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.openaiApiKey}` },
      body: form,
    });
    const data: any = await sttRes.json().catch(() => ({}));
    if (!sttRes.ok) throw new Error(`Okliva OpenAI Whisper hatası (${sttRes.status}): ${data?.error?.message || ''}`);
    return {
      transcriptText: String(data?.text || '').trim(),
      segments: Array.isArray(data?.segments) ? data.segments : [],
    };
  }

  const err = new Error('Okliva tarafında Whisper sunucusu veya OpenAI API anahtarı tanımlı değil.');
  (err as Error & { statusCode?: number }).statusCode = 503;
  throw err;
}

// ==========================================
// CENTRAL MULTI-TENANT WHATSAPP QR BRIDGE (Evolution API in Okliva)
// ==========================================

async function waReq<T = any>(cfg: HubResolvedConfig, method: string, path: string, body?: unknown, timeoutMs = 15000): Promise<T> {
  const url = `${cfg.waBridgeUrl}/${path.replace(/^\/+/, '')}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.waBridgeApiKey) headers.apikey = cfg.waBridgeApiKey;
    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let data: any = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      throw new Error(`WA Bridge (${res.status}): ${data?.message || data?.error || text.slice(0, 200)}`);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkCentralWaBridgeHealth(cfg?: HubResolvedConfig): Promise<boolean> {
  const resolved = cfg || (await getHubRawConfig());
  try {
    await waReq(resolved, 'GET', 'instance/fetchInstances', undefined, 4000);
    return true;
  } catch {
    return false;
  }
}

function findStr(obj: any, keys: string[]): string | null {
  if (!obj) return null;
  if (typeof obj === 'string') return obj;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const f = findStr(item, keys);
      if (f) return f;
    }
    return null;
  }
  if (typeof obj === 'object') {
    for (const key of keys) {
      if (typeof obj[key] === 'string' && obj[key].trim()) return obj[key].trim();
    }
    for (const v of Object.values(obj)) {
      const f = findStr(v, keys);
      if (f) return f;
    }
  }
  return null;
}

function mapState(raw?: string | null): 'CONNECTED' | 'QR_READY' | 'CONNECTING' | 'DISCONNECTED' | 'IDLE' {
  const s = String(raw || '').toLowerCase();
  if (s.includes('open') || s.includes('connected') || s.includes('online')) return 'CONNECTED';
  if (s.includes('qr')) return 'QR_READY';
  if (s.includes('connect') || s.includes('sync') || s.includes('init')) return 'CONNECTING';
  if (s.includes('close') || s.includes('logout') || s.includes('disconnect')) return 'DISCONNECTED';
  return 'IDLE';
}

function buildQrUrl(qrCode?: string | null, qrBase64?: string | null): string | null {
  if (qrBase64) return qrBase64.startsWith('data:image') ? qrBase64 : `data:image/png;base64,${qrBase64}`;
  if (qrCode) {
    if (qrCode.startsWith('data:image')) return qrCode;
    return `https://quickchart.io/qr?size=280&text=${encodeURIComponent(qrCode)}`;
  }
  return null;
}

const qrMemoryCache = new Map<string, { qrCode: string | null; qrImageUrl: string | null; updatedAt: number }>();

export async function ensureInstanceNameForLicense(license: ClientLicense): Promise<string> {
  if (license.waInstanceName) return license.waInstanceName;
  const instanceName = `okliva_${license.id.replace(/-/g, '').slice(0, 12)}`;
  await prisma.clientLicense.updateMany({
    where: { id: license.id, waInstanceName: null },
    data: { waInstanceName: instanceName },
  });
  return instanceName;
}

export function getWaQrLinesLimit(license: ClientLicense): number {
  const q = (license.quotas as Record<string, any> | null) || {};
  const raw = q.whatsappSessionsLimit ?? q.maxWaQrLines;
  if (raw === null || raw === undefined || raw === '') return 3;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 3;
}

export async function resolveWaSessionForLicense(
  license: ClientLicense,
  opts?: { sessionKey?: string | null; label?: string | null; createIfMissing?: boolean }
): Promise<{ instanceName: string; sessionRow: ClientLicenseWaSession | null; isPrimary: boolean }> {
  const rawKey = (opts?.sessionKey || '').trim();
  const isLegacyPrimary = !rawKey || rawKey === 'okliva_whatsapp_qr' || rawKey === license.waInstanceName;
  const maxLines = getWaQrLinesLimit(license);

  if (isLegacyPrimary) {
    if (opts?.createIfMissing && maxLines <= 0) {
      const err = new Error('Bu lisans için QR WhatsApp hat limiti 0 olarak ayarlanmış. Okliva Hub lisans panelinden artırın.');
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }
    const instanceName = await ensureInstanceNameForLicense(license);
    const slotKey = rawKey || 'okliva_whatsapp_qr';
    const sessionRow = await prisma.clientLicenseWaSession
      .upsert({
        where: { instanceName },
        create: {
          licenseId: license.id,
          slotKey,
          instanceName,
          label: opts?.label?.trim() || 'Ana WhatsApp (QR)',
          phoneNumber: license.waPhoneNumber || null,
          sessionStatus: license.waSessionStatus || 'IDLE',
        },
        update: {
          ...(opts?.label?.trim() ? { label: opts.label.trim() } : {}),
        },
      })
      .catch(() => null);
    return { instanceName, sessionRow, isPrimary: true };
  }

  const existing = await prisma.clientLicenseWaSession.findFirst({
    where: {
      licenseId: license.id,
      OR: [{ slotKey: rawKey }, { instanceName: rawKey }],
    },
  });
  if (existing) {
    if (opts?.label?.trim() && opts.label.trim() !== existing.label) {
      const updated = await prisma.clientLicenseWaSession
        .update({
          where: { id: existing.id },
          data: { label: opts.label.trim() },
        })
        .catch(() => existing);
      return { instanceName: updated.instanceName, sessionRow: updated, isPrimary: false };
    }
    return { instanceName: existing.instanceName, sessionRow: existing, isPrimary: false };
  }

  if (opts?.createIfMissing) {
    if (maxLines <= 0) {
      const err = new Error('Bu lisans için QR WhatsApp hat limiti 0 olarak ayarlanmış. Okliva Hub lisans panelinden artırın.');
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }
    const currentCount = await prisma.clientLicenseWaSession.count({ where: { licenseId: license.id } });
    if (currentCount >= maxLines) {
      const err = new Error(
        `Okliva Hub lisans limitinize ulaştınız: en fazla ${maxLines} adet QR WhatsApp hattı bağlayabilirsiniz.`
      );
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }
    const slug = rawKey.toLowerCase().replace(/[^a-z0-9]/g, '').slice(-10) || crypto.randomBytes(4).toString('hex');
    const instanceName = `okliva_${license.id.replace(/-/g, '').slice(0, 10)}_${slug}`;
    const created = await prisma.clientLicenseWaSession.create({
      data: {
        licenseId: license.id,
        slotKey: rawKey,
        instanceName,
        label: opts?.label?.trim() || rawKey,
        sessionStatus: 'IDLE',
      },
    });
    return { instanceName: created.instanceName, sessionRow: created, isPrimary: false };
  }

  return { instanceName: rawKey, sessionRow: null, isPrimary: false };
}

export async function listCentralWaSessions(license: ClientLicense) {
  return prisma.clientLicenseWaSession.findMany({
    where: { licenseId: license.id },
    orderBy: { createdAt: 'asc' },
  });
}

async function syncWaSessionDbStatus(
  license: ClientLicense,
  resolved: { instanceName: string; sessionRow: ClientLicenseWaSession | null; isPrimary: boolean },
  status: string
) {
  if (resolved.sessionRow) {
    await prisma.clientLicenseWaSession
      .update({
        where: { id: resolved.sessionRow.id },
        data: {
          sessionStatus: status,
          ...(status === 'CONNECTED' ? { lastConnectedAt: new Date() } : {}),
        },
      })
      .catch(() => {});
  }
  if (resolved.isPrimary && status !== license.waSessionStatus) {
    await prisma.clientLicense
      .update({ where: { id: license.id }, data: { waSessionStatus: status } })
      .catch(() => {});
  }
}

export async function centralWaConnect(
  license: ClientLicense,
  forceReset = false,
  opts?: { sessionKey?: string; label?: string }
) {
  const cfg = await getHubRawConfig();
  const resolved = await resolveWaSessionForLicense(license, {
    sessionKey: opts?.sessionKey,
    label: opts?.label,
    createIfMissing: true,
  });
  const instanceName = resolved.instanceName;
  const webhookUrl = `${cfg.waWebhookBaseUrl}/api/v1/whatsapp-qr/evolution-webhook`;

  if (!forceReset) {
    try {
      const st = await waReq(cfg, 'GET', `instance/connectionState/${encodeURIComponent(instanceName)}`, undefined, 4000);
      if (mapState(findStr(st, ['state', 'status', 'connectionStatus'])) === 'CONNECTED') {
        qrMemoryCache.delete(instanceName);
        await syncWaSessionDbStatus(license, resolved, 'CONNECTED');
        return {
          sessionId: instanceName,
          status: 'CONNECTED',
          qrCode: null,
          qrImageUrl: null,
          bridgeOnline: true,
        };
      }
    } catch {
      // create/connect below
    }
  } else {
    qrMemoryCache.delete(instanceName);
    await waReq(cfg, 'DELETE', `instance/delete/${encodeURIComponent(instanceName)}`, undefined, 6000).catch(() => {});
    await new Promise((r) => setTimeout(r, 400));
  }

  let qrCode: string | null = null;
  let qrBase64: string | null = null;
  let status: 'CONNECTED' | 'QR_READY' | 'CONNECTING' | 'DISCONNECTED' | 'IDLE' = 'CONNECTING';

  try {
    const createResp = await waReq(
      cfg,
      'POST',
      'instance/create',
      {
        instanceName,
        integration: 'WHATSAPP-BAILEYS',
        qrcode: true,
        syncFullHistory: false,
        groupsIgnore: true,
      },
      12000
    );
    qrCode = findStr(createResp, ['code', 'qrcode', 'qr', 'qrCode']);
    qrBase64 = findStr(createResp, ['base64', 'qrBase64', 'qrcodeBase64']);
    if (qrBase64 || qrCode) {
      status = 'QR_READY';
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/already|exist|in use|403|409/i.test(msg)) {
      throw err;
    }
  }

  // Configure webhook in background so connect returns fast
  void waReq(
    cfg,
    'POST',
    `webhook/set/${encodeURIComponent(instanceName)}`,
    {
      webhook: {
        enabled: true,
        url: webhookUrl,
        byEvents: false,
        base64: false,
        events: ['MESSAGES_UPSERT', 'MESSAGES_UPDATE', 'CONNECTION_UPDATE', 'QRCODE_UPDATED'],
      },
    },
    8000
  ).catch(() => {});

  if (status !== 'QR_READY') {
    for (let i = 0; i < 5; i += 1) {
      const cached = qrMemoryCache.get(instanceName);
      if (cached && Date.now() - cached.updatedAt < 60_000 && (cached.qrImageUrl || cached.qrCode)) {
        qrCode = cached.qrCode;
        qrBase64 = cached.qrImageUrl;
        status = 'QR_READY';
        break;
      }
      try {
        const resp = await waReq(cfg, 'GET', `instance/connect/${encodeURIComponent(instanceName)}`, undefined, 5000);
        qrCode = findStr(resp, ['code', 'qrcode', 'qr', 'qrCode']);
        qrBase64 = findStr(resp, ['base64', 'qrBase64', 'qrcodeBase64']);
        const mapped = mapState(findStr(resp, ['state', 'status', 'connectionStatus']));
        if (mapped === 'CONNECTED') {
          status = 'CONNECTED';
          break;
        }
        if (qrBase64 || qrCode) {
          status = 'QR_READY';
          break;
        }
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  const qrImageUrl = status === 'CONNECTED' ? null : buildQrUrl(qrCode, qrBase64);
  if (qrImageUrl || qrCode) {
    qrMemoryCache.set(instanceName, { qrCode, qrImageUrl, updatedAt: Date.now() });
  }

  await syncWaSessionDbStatus(license, resolved, status);

  return {
    sessionId: instanceName,
    status,
    qrCode: status === 'CONNECTED' ? null : qrCode,
    qrImageUrl,
    bridgeOnline: true,
  };
}

export async function centralWaStatus(license: ClientLicense, sessionKey?: string) {
  const cfg = await getHubRawConfig();
  const resolved = await resolveWaSessionForLicense(license, { sessionKey });
  const instanceName = resolved.instanceName;
  const cached = qrMemoryCache.get(instanceName);
  const freshCached = cached && Date.now() - cached.updatedAt < 90_000 ? cached : null;
  try {
    const resp = await waReq(cfg, 'GET', `instance/connectionState/${encodeURIComponent(instanceName)}`, undefined, 4000);
    let status = mapState(findStr(resp, ['state', 'status', 'connectionStatus']));
    if (status === 'CONNECTED') {
      qrMemoryCache.delete(instanceName);
    } else if (freshCached?.qrImageUrl) {
      status = 'QR_READY';
    }
    await syncWaSessionDbStatus(license, resolved, status);
    return {
      sessionId: instanceName,
      status,
      qrCode: status === 'CONNECTED' ? null : freshCached?.qrCode || null,
      qrImageUrl: status === 'CONNECTED' ? null : freshCached?.qrImageUrl || null,
      bridgeOnline: true,
    };
  } catch {
    return {
      sessionId: instanceName,
      status: freshCached?.qrImageUrl
        ? 'QR_READY'
        : resolved.sessionRow?.sessionStatus || (resolved.isPrimary ? license.waSessionStatus : 'IDLE') || 'IDLE',
      qrCode: freshCached?.qrCode || null,
      qrImageUrl: freshCached?.qrImageUrl || null,
      bridgeOnline: false,
    };
  }
}

export async function centralWaDisconnect(
  license: ClientLicense,
  sessionKey?: string,
  deleteInstance = false
) {
  const cfg = await getHubRawConfig();
  const resolved = await resolveWaSessionForLicense(license, { sessionKey });
  const instanceName = resolved.instanceName;
  qrMemoryCache.delete(instanceName);
  await waReq(cfg, 'DELETE', `instance/logout/${encodeURIComponent(instanceName)}`, undefined, 8000).catch(async () => {
    await waReq(cfg, 'POST', `instance/logout/${encodeURIComponent(instanceName)}`, undefined, 8000).catch(() => {});
  });
  if (deleteInstance) {
    await waReq(cfg, 'DELETE', `instance/delete/${encodeURIComponent(instanceName)}`, undefined, 8000).catch(() => {});
    if (resolved.sessionRow && !resolved.isPrimary) {
      await prisma.clientLicenseWaSession.delete({ where: { id: resolved.sessionRow.id } }).catch(() => {});
    } else {
      await syncWaSessionDbStatus(license, resolved, 'DISCONNECTED');
    }
    return;
  }
  await syncWaSessionDbStatus(license, resolved, 'DISCONNECTED');
}

export async function centralWaSendText(
  license: ClientLicense,
  to: string,
  text: string,
  sessionKey?: string
) {
  const cfg = await getHubRawConfig();
  const resolved = await resolveWaSessionForLicense(license, { sessionKey });
  const instanceName = resolved.instanceName;
  const number = to.replace(/@.*/, '').replace(/\D/g, '');
  const resp = await waReq<any>(cfg, 'POST', `message/sendText/${encodeURIComponent(instanceName)}`, {
    number,
    text,
    delay: 600,
  });
  return {
    externalId: resp?.key?.id || resp?.id || resp?.messageId || null,
    response: resp,
  };
}

export async function centralWaFetchMessages(
  license: ClientLicense,
  limit = 80,
  sessionKey?: string
) {
  const cfg = await getHubRawConfig();
  const resolved = await resolveWaSessionForLicense(license, { sessionKey });
  const instanceName = resolved.instanceName;
  const data = await waReq<any>(cfg, 'POST', `chat/findMessages/${encodeURIComponent(instanceName)}`, {
    where: {},
    page: 1,
    offset: limit,
  });
  return {
    instanceName,
    records: Array.isArray(data?.messages?.records)
      ? data.messages.records
      : Array.isArray(data?.records)
        ? data.records
        : Array.isArray(data)
          ? data
          : [],
  };
}

export async function forwardEvolutionWebhookToClient(body: any) {
  const instanceName = String(body?.instance || body?.data?.instance || body?.instanceName || '').trim();
  if (!instanceName) return;

  const sessionRow = await prisma.clientLicenseWaSession.findUnique({
    where: { instanceName },
    include: { license: true },
  });
  const license =
    sessionRow?.license || (await prisma.clientLicense.findUnique({ where: { waInstanceName: instanceName } }));
  if (!license) return;

  const isPrimary = license.waInstanceName === instanceName;
  const ev = String(body?.event || body?.eventType || '').toLowerCase();
  if (ev.includes('qrcode')) {
    const qrBase64 = findStr(body?.data || body, ['base64', 'qrBase64']);
    const qrCode = findStr(body?.data || body, ['code', 'qrcode', 'qr']);
    const qrImageUrl = buildQrUrl(qrCode, qrBase64);
    if (qrImageUrl || qrCode) {
      qrMemoryCache.set(instanceName, { qrCode, qrImageUrl, updatedAt: Date.now() });
      await syncWaSessionDbStatus(license, { instanceName, sessionRow, isPrimary }, 'QR_READY');
    }
  }
  if (ev.includes('connection')) {
    const status = mapState(findStr(body?.data || body, ['state', 'status', 'connectionStatus']));
    if (status === 'CONNECTED') qrMemoryCache.delete(instanceName);
    await syncWaSessionDbStatus(license, { instanceName, sessionRow, isPrimary }, status);
  }

  const targetBase = (license.lastInstanceUrl || license.instanceUrl || '').trim().replace(/\/+$/, '');
  if (!targetBase) return;

  try {
    await fetch(`${targetBase}/api/webhooks/whatsapp-qr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-okliva-client-key': license.clientKey,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.warn(`[okliva-hub] webhook iletilemedi (${targetBase}):`, err instanceof Error ? err.message : String(err));
  }
}
