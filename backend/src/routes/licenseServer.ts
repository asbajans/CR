import crypto from 'crypto';
import QRCode from 'qrcode';
import { Router, Request, Response, NextFunction } from 'express';
import { ClientLicense } from '@prisma/client';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { authMiddleware, roleGuard, AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { isPanelEmailAllowed } from '../lib/panelAccess';
import {
  centralWaConnect,
  centralWaDisconnect,
  centralWaFetchMessages,
  centralWaSendText,
  centralWaStatus,
  forwardEvolutionWebhookToClient,
  getHubPublicStatus,
  listCentralWaSessions,
  runCentralLlm,
  runCentralTranscribe,
  saveHubSettings,
} from '../services/oklivaHub';

export const publicLicenseRouter = Router();
export const publicAiProxyRouter = Router();
export const publicWaQrProxyRouter = Router();
export const panelLicenseRouter = Router();

const DEFAULT_ENTITLEMENTS: Record<string, boolean> = {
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
};

const DEFAULT_QUOTAS: Record<string, number | null> = {
  aiTokensLimit: 1_000_000,
  aiRepliesLimit: 3_000,
  transcriptMinutesLimit: 300,
  callMinutesLimit: 1_000,
  whatsappSessionsLimit: 3,
  metaMessagesLimit: 5_000,
  metaCapiEventsLimit: 5_000,
};

function generateClientKey(productCode = 'CRDENT') {
  const prefix = productCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'CRDENT';
  const a = crypto.randomBytes(4).toString('hex').toUpperCase();
  const b = crypto.randomBytes(4).toString('hex').toUpperCase();
  const c = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `${prefix}-${a}-${b}-${c}`;
}

export function normalizeClinicCode(raw: string): string {
  const trMap: Record<string, string> = {
    ç: 'C',
    Ç: 'C',
    ğ: 'G',
    Ğ: 'G',
    ı: 'I',
    İ: 'I',
    ö: 'O',
    Ö: 'O',
    ş: 'S',
    Ş: 'S',
    ü: 'U',
    Ü: 'U',
  };
  return String(raw || '')
    .trim()
    .split('')
    .map((ch) => trMap[ch] ?? ch)
    .join('')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
}

async function generateClinicCode(clientName: string): Promise<string> {
  const baseRaw = normalizeClinicCode(clientName).replace(/-/g, '').replace(/(DIS|KLINIGI|KLINIK|DENTAL|CLINIC|ADSM|AGIZ|VE|SAGLIGI|POLIKLINIGI)+$/g, '');
  const base = (baseRaw || 'KLN').slice(0, 10);
  const directExists = await prisma.clientLicense.findUnique({ where: { clinicCode: base }, select: { id: true } });
  if (!directExists && base.length >= 3) return base;
  for (let i = 0; i < 20; i += 1) {
    const suffix = String(crypto.randomInt(10, 9999));
    const candidate = `${base.slice(0, Math.max(2, 20 - suffix.length))}${suffix}`;
    const exists = await prisma.clientLicense.findUnique({ where: { clinicCode: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  return `KLN${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function normalizeMobileApiUrl(rawUrl?: string | null): string | null {
  const cleaned = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!cleaned) return null;
  if (!/^https?:\/\//i.test(cleaned)) return null;
  return /\/api$/i.test(cleaned) ? cleaned : `${cleaned}/api`;
}

// Simple in-memory IP rate limit for clinic code lookup (30 requests / minute)
const resolveClinicHits = new Map<string, { count: number; resetAt: number }>();
function checkResolveClinicRateLimit(req: Request): boolean {
  const ip = String(req.ip || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const entry = resolveClinicHits.get(ip);
  if (!entry || now > entry.resetAt) {
    resolveClinicHits.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 30) return false;
  entry.count += 1;
  return true;
}

function monthStartUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

function extractBearerKey(req: Request): string {
  const auth = String(req.headers.authorization || '').trim();
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  const fromBody = typeof req.body?.clientKey === 'string' ? req.body.clientKey.trim() : '';
  const fromHeader = String(req.headers['x-client-key'] || '').trim();
  return fromBody || fromHeader;
}

async function getMonthlyUsageSummary(licenseId: string) {
  const grouped = await prisma.clientLicenseUsage.groupBy({
    by: ['metric'],
    where: { licenseId, recordedAt: { gte: monthStartUtc() } },
    _sum: { quantity: true },
  });
  const totals: Record<string, number> = {
    AI_TOKENS: 0,
    AI_REPLY: 0,
    AI_ANALYSIS: 0,
    STT_MINUTES: 0,
    PBX_CALL_MINUTES: 0,
    WHATSAPP_QR_MESSAGE: 0,
    META_MESSAGE: 0,
    META_CAPI_EVENT: 0,
    META_ADS_SYNC: 0,
  };
  for (const row of grouped) {
    totals[row.metric] = Number(row._sum.quantity || 0);
  }
  return totals;
}

export function mergeEntitlements(raw: unknown): Record<string, boolean> {
  return {
    ...DEFAULT_ENTITLEMENTS,
    ...((raw && typeof raw === 'object' ? raw : {}) as Record<string, boolean>),
  };
}

export function mergeQuotas(raw: unknown): Record<string, number | null> {
  return {
    ...DEFAULT_QUOTAS,
    ...((raw && typeof raw === 'object' ? raw : {}) as Record<string, number | null>),
  };
}

export async function authenticateActiveLicense(
  req: Request,
  res: Response,
  requiredFeature?: string,
  quotaCheck?: { metric: string; quotaKey: string }
): Promise<ClientLicense | null> {
  const clientKey = extractBearerKey(req);
  if (!clientKey) {
    res.status(401).json({ success: false, message: 'Lisans anahtarı (Client Key) gereklidir.' });
    return null;
  }

  const license = await prisma.clientLicense.findUnique({ where: { clientKey } });
  if (!license) {
    res.status(401).json({ success: false, message: 'Geçersiz lisans anahtarı.' });
    return null;
  }

  const instanceUrl = String(req.headers['x-crdent-instance'] || req.body?.instanceUrl || '').trim() || null;
  let status = license.status.toUpperCase();
  if (license.validUntil && license.validUntil.getTime() < Date.now() && status === 'ACTIVE') {
    status = 'EXPIRED';
    await prisma.clientLicense.update({
      where: { id: license.id },
      data: { status: 'EXPIRED', lastHeartbeatAt: new Date(), ...(instanceUrl ? { lastInstanceUrl: instanceUrl } : {}) },
    });
  } else {
    await prisma.clientLicense
      .update({
        where: { id: license.id },
        data: { lastHeartbeatAt: new Date(), ...(instanceUrl ? { lastInstanceUrl: instanceUrl } : {}) },
      })
      .catch(() => {});
  }

  if (status === 'SUSPENDED') {
    res.status(403).json({ success: false, status: 'SUSPENDED', message: 'Lisansınız askıya alınmıştır.' });
    return null;
  }
  if (status === 'EXPIRED') {
    res.status(402).json({ success: false, status: 'EXPIRED', message: 'Lisans süreniz dolmuştur.' });
    return null;
  }

  if (requiredFeature) {
    const ents = mergeEntitlements(license.entitlements);
    if (!ents[requiredFeature]) {
      res.status(403).json({
        success: false,
        message: `Bu modül (${requiredFeature}) paketinizde aktif değil.`,
      });
      return null;
    }
  }

  if (quotaCheck) {
    const quotas = mergeQuotas(license.quotas);
    const limit = quotas[quotaCheck.quotaKey];
    if (typeof limit === 'number' && limit > 0) {
      const usage = await getMonthlyUsageSummary(license.id);
      const used = usage[quotaCheck.metric] || 0;
      if (used >= limit) {
        res.status(403).json({
          success: false,
          message: `Aylık paket kotanız doldu (${used}/${limit}). Okliva yöneticinizle iletişime geçin.`,
        });
        return null;
      }
    }
  }

  return license;
}

export async function logCentralUsage(
  licenseId: string,
  metric: string,
  quantity: number,
  unit: string,
  referenceType?: string,
  referenceId?: string
) {
  if (!Number.isFinite(quantity) || quantity <= 0) return;
  await prisma.clientLicenseUsage
    .create({
      data: {
        licenseId,
        metric,
        quantity,
        unit,
        referenceType: referenceType || null,
        referenceId: referenceId || null,
      },
    })
    .catch(() => {});
}

// ==========================================
// 1) PUBLIC LICENSE VERIFY & USAGE (/api/v1/licenses)
// ==========================================

publicLicenseRouter.post(
  '/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const clientKey = extractBearerKey(req);
    if (!clientKey) return res.status(401).json({ valid: false, message: 'Lisans anahtarı gereklidir' });

    const license = await prisma.clientLicense.findUnique({ where: { clientKey } });
    if (!license) return res.status(401).json({ valid: false, status: 'INVALID', message: 'Geçersiz lisans anahtarı' });

    const instanceUrl = String(req.body?.instanceUrl || req.headers['x-crdent-instance'] || '').trim() || null;
    const requestedName = String(req.body?.clientName || '').trim();
    let effectiveStatus = license.status.toUpperCase();
    if (license.validUntil && license.validUntil.getTime() < Date.now() && effectiveStatus === 'ACTIVE') {
      effectiveStatus = 'EXPIRED';
    }

    await prisma.clientLicense.update({
      where: { id: license.id },
      data: {
        status: effectiveStatus,
        lastHeartbeatAt: new Date(),
        ...(instanceUrl ? { lastInstanceUrl: instanceUrl } : {}),
        ...(requestedName && !license.clientName ? { clientName: requestedName } : {}),
      },
    });

    if (effectiveStatus === 'SUSPENDED') {
      return res.status(403).json({ valid: false, status: 'SUSPENDED', clientName: license.clientName, message: 'Lisans askıya alınmış.' });
    }
    if (effectiveStatus === 'EXPIRED') {
      return res.status(402).json({ valid: false, status: 'EXPIRED', clientName: license.clientName, validUntil: license.validUntil?.toISOString() || null, message: 'Lisans süresi dolmuş.' });
    }

    const usage = await getMonthlyUsageSummary(license.id);
    res.json({
      valid: true,
      status: effectiveStatus,
      productCode: license.productCode,
      clinicCode: license.clinicCode || null,
      clientName: license.clientName,
      planCode: license.planCode,
      planName: license.planName,
      validUntil: license.validUntil?.toISOString() || null,
      entitlements: mergeEntitlements(license.entitlements),
      quotas: mergeQuotas(license.quotas),
      usage,
    });
  })
);

const handleResolveClinic = asyncHandler(async (req: Request, res: Response) => {
  if (!checkResolveClinicRateLimit(req)) {
    return res.status(429).json({
      valid: false,
      status: 'RATE_LIMITED',
      message: 'Çok fazla deneme yaptınız. Lütfen bir dakika sonra tekrar deneyin.',
    });
  }

  const rawCode =
    req.method === 'GET' ? String(req.query?.code || req.query?.clinicCode || '') : String(req.body?.clinicCode || req.body?.code || '');
  const clinicCode = normalizeClinicCode(rawCode);
  if (clinicCode.length < 3) {
    return res.status(400).json({
      valid: false,
      status: 'INVALID_CODE',
      message: 'Geçerli bir klinik kodu girin (en az 3 karakter).',
    });
  }

  const license = await prisma.clientLicense.findUnique({ where: { clinicCode } });
  if (!license) {
    return res.status(404).json({
      valid: false,
      status: 'NOT_FOUND',
      message: 'Klinik kodu bulunamadı.',
    });
  }

  let effectiveStatus = license.status.toUpperCase();
  if (license.validUntil && license.validUntil.getTime() < Date.now() && effectiveStatus === 'ACTIVE') {
    effectiveStatus = 'EXPIRED';
    await prisma.clientLicense
      .update({ where: { id: license.id }, data: { status: 'EXPIRED' } })
      .catch(() => {});
  }

  if (effectiveStatus === 'SUSPENDED') {
    return res.status(403).json({
      valid: false,
      status: 'SUSPENDED',
      clinicName: license.clientName,
      message: 'Bu kliniğin lisansı askıya alınmış.',
    });
  }
  if (effectiveStatus === 'EXPIRED') {
    return res.status(402).json({
      valid: false,
      status: 'EXPIRED',
      clinicName: license.clientName,
      message: 'Bu kliniğin lisans süresi dolmuş.',
    });
  }

  const entitlements = mergeEntitlements(license.entitlements);
  if (entitlements.mobileApp === false) {
    return res.status(403).json({
      valid: false,
      status: 'MODULE_DISABLED',
      clinicName: license.clientName,
      message: 'Bu klinik için mobil uygulama modülü aktif değil.',
    });
  }

  const apiBaseUrl = normalizeMobileApiUrl(license.mobileApiUrl || license.instanceUrl || license.lastInstanceUrl);
  if (!apiBaseUrl) {
    return res.status(422).json({
      valid: false,
      status: 'MISSING_URL',
      clinicName: license.clientName,
      message: 'Bu kliniğin sunucu adresi henüz tanımlanmamış.',
    });
  }

  // Never expose clientKey here!
  res.json({
    valid: true,
    clinicCode: license.clinicCode,
    clinicName: license.clientName,
    apiBaseUrl,
    status: effectiveStatus,
    planName: license.planName,
    entitlements,
  });
});

publicLicenseRouter.post('/resolve-clinic', handleResolveClinic);
publicLicenseRouter.get('/resolve-clinic', handleResolveClinic);

publicLicenseRouter.get(
  '/clinic-qr',
  asyncHandler(async (req: Request, res: Response) => {
    const rawCode = String(req.query?.code || req.query?.clinicCode || '');
    const clinicCode = normalizeClinicCode(rawCode);
    if (clinicCode.length < 3) {
      return res.status(400).json({ success: false, message: 'Geçerli bir klinik kodu girin.' });
    }
    const svg = await QRCode.toString(`okliva://clinic/${clinicCode}`, {
      type: 'svg',
      width: 260,
      margin: 2,
      color: {
        dark: '#070B14',
        light: '#FFFFFF',
      },
    });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(svg);
  })
);

publicLicenseRouter.post(
  '/usage',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res);
    if (!license) return;

    const parsed = z
      .object({
        instanceUrl: z.string().optional(),
        events: z
          .array(
            z.object({
              id: z.string().optional(),
              metric: z.string().min(1).max(64),
              quantity: z.coerce.number().min(0),
              unit: z.string().max(32).optional(),
              referenceType: z.string().max(64).nullable().optional(),
              referenceId: z.string().max(128).nullable().optional(),
              metadata: z.any().optional(),
              createdAt: z.string().optional(),
            })
          )
          .max(500),
      })
      .parse(req.body);

    let recorded = 0;
    for (const ev of parsed.events) {
      const externalEventId = ev.id ? `${license.id}:${ev.id}` : null;
      if (externalEventId) {
        const exists = await prisma.clientLicenseUsage.findUnique({ where: { externalEventId }, select: { id: true } });
        if (exists) continue;
      }
      const dt = ev.createdAt ? new Date(ev.createdAt) : new Date();
      await prisma.clientLicenseUsage.create({
        data: {
          licenseId: license.id,
          externalEventId,
          metric: ev.metric.toUpperCase(),
          quantity: ev.quantity,
          unit: ev.unit || 'count',
          referenceType: ev.referenceType || null,
          referenceId: ev.referenceId || null,
          metadata: ev.metadata ?? undefined,
          recordedAt: Number.isNaN(dt.getTime()) ? new Date() : dt,
        },
      });
      recorded += 1;
    }

    res.json({ success: true, recorded });
  })
);

// ==========================================
// 2) CENTRAL AI PROXY (/api/v1/ai) — Clients never hold AI API keys!
// ==========================================

publicAiProxyRouter.post(
  '/chat',
  asyncHandler(async (req: Request, res: Response) => {
    const body = z
      .object({
        feature: z.enum(['aiAutoReply', 'aiAnalysis']).default('aiAutoReply'),
        messages: z
          .array(z.object({ role: z.enum(['system', 'user', 'assistant']), content: z.string() }))
          .min(1),
        jsonMode: z.boolean().optional(),
        maxTokens: z.number().int().min(50).max(2000).optional(),
        referenceType: z.string().optional(),
        referenceId: z.string().optional(),
      })
      .parse(req.body);

    const quotaCheck =
      body.feature === 'aiAutoReply'
        ? { metric: 'AI_REPLY', quotaKey: 'aiRepliesLimit' }
        : { metric: 'AI_TOKENS', quotaKey: 'aiTokensLimit' };

    const license = await authenticateActiveLicense(req, res, body.feature, quotaCheck);
    if (!license) return;

    const result = await runCentralLlm({
      messages: body.messages,
      jsonMode: body.jsonMode,
      maxTokens: body.maxTokens,
    });

    await Promise.all([
      logCentralUsage(
        license.id,
        body.feature === 'aiAutoReply' ? 'AI_REPLY' : 'AI_ANALYSIS',
        1,
        'count',
        body.referenceType,
        body.referenceId
      ),
      logCentralUsage(license.id, 'AI_TOKENS', result.tokensUsed, 'tokens', body.referenceType, body.referenceId),
    ]);

    res.json({
      success: true,
      data: {
        text: result.text,
        tokensUsed: result.tokensUsed,
      },
    });
  })
);

publicAiProxyRouter.post(
  '/transcribe',
  asyncHandler(async (req: Request, res: Response) => {
    const body = z
      .object({
        recordingUrl: z.string().url(),
        language: z.string().max(10).optional(),
        durationSec: z.number().min(0).optional(),
        referenceId: z.string().optional(),
      })
      .parse(req.body);

    const license = await authenticateActiveLicense(req, res, 'aiTranscript', {
      metric: 'STT_MINUTES',
      quotaKey: 'transcriptMinutesLimit',
    });
    if (!license) return;

    const result = await runCentralTranscribe({
      recordingUrl: body.recordingUrl,
      language: body.language,
    });

    const durationMinutes = Math.max(0.5, Number(((body.durationSec || 60) / 60).toFixed(2)));
    await logCentralUsage(license.id, 'STT_MINUTES', durationMinutes, 'minutes', 'CallLog', body.referenceId);

    res.json({
      success: true,
      data: { ...result, durationMinutes },
    });
  })
);

// ==========================================
// 3) CENTRAL WHATSAPP QR PROXY (/api/v1/whatsapp-qr) — Managed inside Okliva!
// ==========================================

publicWaQrProxyRouter.get(
  '/sessions',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'whatsappQr');
    if (!license) return;
    const sessions = await listCentralWaSessions(license);
    res.json({ success: true, data: sessions });
  })
);

publicWaQrProxyRouter.post(
  '/connect',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'whatsappQr');
    if (!license) return;
    const forceReset = Boolean(req.body?.forceReset);
    const sessionKey = req.body?.sessionKey ? String(req.body.sessionKey) : undefined;
    const label = req.body?.label ? String(req.body.label) : undefined;
    const data = await centralWaConnect(license, forceReset, { sessionKey, label });
    res.json({ success: true, data });
  })
);

publicWaQrProxyRouter.get(
  '/status',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'whatsappQr');
    if (!license) return;
    const sessionKey = req.query.sessionKey ? String(req.query.sessionKey) : undefined;
    const data = await centralWaStatus(license, sessionKey);
    res.json({ success: true, data });
  })
);

publicWaQrProxyRouter.post(
  '/disconnect',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'whatsappQr');
    if (!license) return;
    const sessionKey = req.body?.sessionKey ? String(req.body.sessionKey) : undefined;
    const deleteInstance = Boolean(req.body?.deleteInstance);
    await centralWaDisconnect(license, sessionKey, deleteInstance);
    res.json({ success: true, data: { disconnected: true } });
  })
);

publicWaQrProxyRouter.post(
  '/send',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'whatsappQr');
    if (!license) return;
    const body = z
      .object({
        to: z.string().min(5),
        text: z.string().min(1).max(4000),
        sessionKey: z.string().optional(),
      })
      .parse(req.body);
    const sent = await centralWaSendText(license, body.to, body.text, body.sessionKey);
    await logCentralUsage(license.id, 'WHATSAPP_QR_MESSAGE', 1, 'message', 'WhatsAppQR');
    res.json({ success: true, data: sent });
  })
);

publicWaQrProxyRouter.post(
  '/messages',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'whatsappQr');
    if (!license) return;
    const limit = Math.min(150, Math.max(10, Number(req.body?.limit || 80)));
    const sessionKey = req.body?.sessionKey ? String(req.body.sessionKey) : undefined;
    const data = await centralWaFetchMessages(license, limit, sessionKey);
    res.json({ success: true, data });
  })
);

// Internal webhook from Okliva's Evolution API → routes to the right clinic's CRM!
publicWaQrProxyRouter.post('/evolution-webhook', (req: Request, res: Response) => {
  res.sendStatus(200);
  void forwardEvolutionWebhookToClient(req.body).catch((err) =>
    console.warn('[okliva-hub] evolution webhook error:', err)
  );
});

// ==========================================
// 4) OKLIVA PANEL ADMIN API (/api/content/licenses)
// ==========================================

function panelAccessGuard(req: AuthRequest, res: Response, next: NextFunction) {
  if (!isPanelEmailAllowed(req.user?.email || '')) {
    return res.status(403).json({ success: false, message: 'Bu hesap Okliva paneline yetkili değil' });
  }
  next();
}

panelLicenseRouter.use(authMiddleware);
panelLicenseRouter.use(roleGuard('ADMIN'));
panelLicenseRouter.use(panelAccessGuard);

panelLicenseRouter.get(
  '/hub-settings',
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    const status = await getHubPublicStatus();
    res.json({ success: true, data: status });
  })
);

panelLicenseRouter.put(
  '/hub-settings',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = z
      .object({
        aiProvider: z.enum(['openrouter', 'openai', 'gemini', 'anthropic']).optional(),
        aiModel: z.string().trim().max(120).optional(),
        config: z.record(z.any()).optional(),
      })
      .parse(req.body);
    const updated = await saveHubSettings(data);
    res.json({ success: true, data: updated });
  })
);

const licensePayloadSchema = z.object({
  clientName: z.string().trim().min(2).max(200),
  clinicCode: z.string().trim().max(24).nullable().optional(),
  autoGenerateClinicCode: z.boolean().optional(),
  mobileApiUrl: z.string().trim().max(300).nullable().optional(),
  productCode: z.string().trim().min(2).max(40).default('CRDENT'),
  contactEmail: z.string().trim().email().nullable().optional().or(z.literal('')),
  contactPhone: z.string().trim().max(40).nullable().optional(),
  instanceUrl: z.string().trim().max(300).nullable().optional(),
  planCode: z.string().trim().max(60).default('PRO_AI_PBX'),
  planName: z.string().trim().max(120).default('CRDent Pro AI + Santral'),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'EXPIRED']).default('ACTIVE'),
  validUntil: z.string().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  entitlements: z.record(z.boolean()).optional(),
  quotas: z
    .object({
      aiTokensLimit: z.coerce.number().int().min(0).nullable().optional(),
      aiRepliesLimit: z.coerce.number().int().min(0).nullable().optional(),
      transcriptMinutesLimit: z.coerce.number().int().min(0).nullable().optional(),
      callMinutesLimit: z.coerce.number().int().min(0).nullable().optional(),
      whatsappSessionsLimit: z.coerce.number().int().min(0).nullable().optional(),
      metaMessagesLimit: z.coerce.number().int().min(0).nullable().optional(),
      metaCapiEventsLimit: z.coerce.number().int().min(0).nullable().optional(),
    })
    .optional(),
});

panelLicenseRouter.get(
  '/',
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    const licenses = await prisma.clientLicense.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        metaConnection: {
          select: {
            status: true,
            pageId: true,
            pageName: true,
            igAccountId: true,
            igUsername: true,
            wabaId: true,
            phoneNumberId: true,
            displayPhoneNumber: true,
            adAccountId: true,
            adAccountName: true,
            pixelId: true,
            pixelName: true,
            scopes: true,
            tokenExpiresAt: true,
            lastWebhookAt: true,
            lastError: true,
          },
        },
        waSessions: {
          select: {
            id: true,
            slotKey: true,
            instanceName: true,
            label: true,
            phoneNumber: true,
            sessionStatus: true,
            lastConnectedAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    const enriched = await Promise.all(
      licenses.map(async (lic) => ({
        ...lic,
        entitlements: mergeEntitlements(lic.entitlements),
        quotas: mergeQuotas(lic.quotas),
        monthlyUsage: await getMonthlyUsageSummary(lic.id),
      }))
    );
    res.json({ success: true, data: enriched });
  })
);

panelLicenseRouter.post(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = licensePayloadSchema.parse(req.body);
    const validUntil = data.validUntil ? new Date(data.validUntil) : null;
    const requestedCode = data.clinicCode ? normalizeClinicCode(data.clinicCode) : '';
    if (data.clinicCode && requestedCode.length < 3) {
      return res.status(400).json({ success: false, message: 'Klinik kodu en az 3 karakter olmalıdır (harf/rakam).' });
    }
    const clinicCode = requestedCode || (await generateClinicCode(data.clientName));
    try {
      const created = await prisma.clientLicense.create({
        data: {
          clientKey: generateClientKey(data.productCode),
          clinicCode,
          mobileApiUrl: data.mobileApiUrl?.trim() || null,
          productCode: data.productCode.toUpperCase(),
          clientName: data.clientName,
          contactEmail: data.contactEmail || null,
          contactPhone: data.contactPhone || null,
          instanceUrl: data.instanceUrl || null,
          planCode: data.planCode,
          planName: data.planName,
          status: data.status,
          validUntil: validUntil && !Number.isNaN(validUntil.getTime()) ? validUntil : null,
          notes: data.notes || null,
          entitlements: { ...DEFAULT_ENTITLEMENTS, ...(data.entitlements || {}) },
          quotas: { ...DEFAULT_QUOTAS, ...(data.quotas || {}) },
        },
      });
      res.status(201).json({
        success: true,
        data: { ...created, monthlyUsage: await getMonthlyUsageSummary(created.id) },
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ success: false, message: 'Bu klinik kodu başka bir lisans tarafından kullanılıyor.' });
      }
      throw error;
    }
  })
);

panelLicenseRouter.put(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.clientLicense.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Lisans bulunamadı' });

    const data = licensePayloadSchema.partial().parse(req.body);
    const validUntil =
      data.validUntil === undefined ? existing.validUntil : data.validUntil ? new Date(data.validUntil) : null;

    let nextClinicCode: string | null | undefined = undefined;
    if (data.autoGenerateClinicCode) {
      nextClinicCode = await generateClinicCode(data.clientName || existing.clientName);
    } else if (data.clinicCode !== undefined) {
      const normalized = data.clinicCode ? normalizeClinicCode(data.clinicCode) : '';
      if (data.clinicCode && normalized.length < 3) {
        return res.status(400).json({ success: false, message: 'Klinik kodu en az 3 karakter olmalıdır (harf/rakam).' });
      }
      nextClinicCode = normalized || null;
    }

    try {
      const updated = await prisma.clientLicense.update({
        where: { id: existing.id },
        data: {
          ...(data.clientName !== undefined ? { clientName: data.clientName } : {}),
          ...(nextClinicCode !== undefined ? { clinicCode: nextClinicCode } : {}),
          ...(data.mobileApiUrl !== undefined ? { mobileApiUrl: data.mobileApiUrl?.trim() || null } : {}),
          ...(data.productCode !== undefined ? { productCode: data.productCode.toUpperCase() } : {}),
          ...(data.contactEmail !== undefined ? { contactEmail: data.contactEmail || null } : {}),
          ...(data.contactPhone !== undefined ? { contactPhone: data.contactPhone || null } : {}),
          ...(data.instanceUrl !== undefined ? { instanceUrl: data.instanceUrl || null } : {}),
          ...(data.planCode !== undefined ? { planCode: data.planCode } : {}),
          ...(data.planName !== undefined ? { planName: data.planName } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          validUntil: validUntil && !Number.isNaN(validUntil.getTime()) ? validUntil : null,
          ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
          ...(data.entitlements ? { entitlements: { ...mergeEntitlements(existing.entitlements), ...data.entitlements } } : {}),
          ...(data.quotas ? { quotas: { ...mergeQuotas(existing.quotas), ...data.quotas } } : {}),
        },
      });

      res.json({
        success: true,
        data: { ...updated, monthlyUsage: await getMonthlyUsageSummary(updated.id) },
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ success: false, message: 'Bu klinik kodu başka bir lisans tarafından kullanılıyor.' });
      }
      throw error;
    }
  })
);

panelLicenseRouter.post(
  '/:id/rotate-key',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.clientLicense.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Lisans bulunamadı' });
    const updated = await prisma.clientLicense.update({
      where: { id: existing.id },
      data: { clientKey: generateClientKey(existing.productCode) },
    });
    res.json({ success: true, data: updated });
  })
);

panelLicenseRouter.get(
  '/:id/usage',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 50)));
    const [events, monthlyUsage] = await Promise.all([
      prisma.clientLicenseUsage.findMany({
        where: { licenseId: req.params.id },
        orderBy: { recordedAt: 'desc' },
        take: limit,
      }),
      getMonthlyUsageSummary(req.params.id),
    ]);
    res.json({ success: true, data: { monthlyUsage, events } });
  })
);

panelLicenseRouter.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    await prisma.clientLicense.delete({ where: { id: req.params.id } });
    res.json({ success: true, data: { deleted: true } });
  })
);
