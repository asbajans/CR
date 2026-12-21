import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { prisma } from '../lib/prisma';
import { authenticateActiveLicense, logCentralUsage, mergeEntitlements } from './licenseServer';
import {
  completeMetaHubOAuthCallback,
  completeWhatsAppEmbeddedSignup,
  createMetaHubDataset,
  diagnoseMetaHubConnection,
  disconnectMetaHub,
  fetchMetaHubAdsOverview,
  fetchMetaHubDatasets,
  getMetaHubConnectionStatus,
  mutateMetaHubAdEntity,
  selectMetaHubAssets,
  sendMetaHubCapiEvent,
  sendMetaHubMessage,
  startMetaHubOAuth,
  syncMetaHubConversations,
  syncMetaHubLeads,
} from '../services/metaHub';

export const publicMetaHubRouter = Router();

function buildReturnRedirect(baseUrl: string, params: Record<string, string>) {
  try {
    const url = new URL(baseUrl);
    if (!url.pathname || url.pathname === '/') {
      url.pathname = '/integrations';
    }
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    return url.toString();
  } catch {
    const query = new URLSearchParams(params);
    return `${baseUrl.replace(/\/+$/, '')}/integrations?${query.toString()}`;
  }
}

// 1) Central OAuth Start (requires active Client Key)
publicMetaHubRouter.post(
  '/oauth/start',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res);
    if (!license) return;

    const ents = mergeEntitlements(license.entitlements);
    if (!ents.metaMessaging && !ents.metaLeadAdsCapi && !ents.aiAdsManager) {
      return res.status(403).json({
        success: false,
        message: 'Meta Hub modülleri paketinizde aktif değil.',
      });
    }

    const body = z
      .object({
        returnUrl: z.string().url().optional(),
        includeAdsManagement: z.boolean().optional(),
      })
      .parse(req.body || {});

    const data = await startMetaHubOAuth(license, body);
    res.json({ success: true, data });
  })
);

// 2) Public OAuth Callback from Meta (fixed redirect URI on okliva.com.tr)
publicMetaHubRouter.get(
  '/oauth/callback',
  asyncHandler(async (req: Request, res: Response) => {
    const error = String(req.query.error_description || req.query.error || '').trim();
    const state = String(req.query.state || '').trim();
    const code = String(req.query.code || '').trim();

    if (error) {
      const result = await completeMetaHubOAuthCallback('', state);
      return res.redirect(buildReturnRedirect(result.returnUrl, { metaHub: 'error', message: error }));
    }

    if (!code || !state) {
      return res.status(400).send('Meta OAuth code veya state parametresi eksik.');
    }

    const result = await completeMetaHubOAuthCallback(code, state);
    return res.redirect(
      buildReturnRedirect(result.returnUrl, {
        metaHub: result.status,
        message: result.message,
      })
    );
  })
);

// 3) Select active Page / IG / Ad Account / Pixel & subscribe webhooks
publicMetaHubRouter.post(
  '/oauth/select-assets',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res);
    if (!license) return;

    const body = z
      .object({
        pageId: z.string().trim().optional(),
        pageIds: z.array(z.string().trim()).optional(),
        igAccountId: z.string().trim().nullable().optional(),
        igAccountIds: z.array(z.string().trim()).optional(),
        adAccountId: z.string().trim().nullable().optional(),
        pixelId: z.string().trim().nullable().optional(),
        autoCreateDataset: z.boolean().optional(),
      })
      .parse(req.body || {});

    const data = await selectMetaHubAssets(license, body);
    res.json({ success: true, data });
  })
);

// 4) WhatsApp Cloud API Embedded Signup completion
publicMetaHubRouter.post(
  '/whatsapp/embedded-signup',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'metaMessaging');
    if (!license) return;

    const body = z
      .object({
        code: z.string().trim().optional(),
        wabaId: z.string().trim().min(3),
        phoneNumberId: z.string().trim().min(3),
        displayPhoneNumber: z.string().trim().optional(),
      })
      .parse(req.body || {});

    const data = await completeWhatsAppEmbeddedSignup(license, body);
    res.json({ success: true, data });
  })
);

// 5) Connection status (never returns raw access tokens)
publicMetaHubRouter.get(
  '/status',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res);
    if (!license) return;

    const data = await getMetaHubConnectionStatus(license);
    res.json({ success: true, data });
  })
);

// 6) Disconnect selected scope or all
publicMetaHubRouter.post(
  '/disconnect',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res);
    if (!license) return;

    const body = z
      .object({
        scope: z.enum(['all', 'whatsapp', 'page', 'ads']).default('all'),
      })
      .parse(req.body || {});

    const data = await disconnectMetaHub(license, body.scope);
    res.json({ success: true, data });
  })
);

// 7) Outbound Messaging Proxy (WhatsApp Cloud, Instagram DM, Messenger)
publicMetaHubRouter.post(
  '/messages/send',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'metaMessaging', {
      metric: 'META_MESSAGE',
      quotaKey: 'metaMessagesLimit',
    });
    if (!license) return;

    const body = z
      .object({
        channel: z.enum(['WHATSAPP', 'INSTAGRAM_DM', 'MESSENGER']),
        to: z.string().trim().min(3),
        channelExternalId: z.string().trim().optional(),
        text: z.string().max(4000).optional(),
        template: z
          .object({
            name: z.string().min(1),
            language: z.object({ code: z.string().min(2) }).optional(),
            components: z.array(z.any()).optional(),
          })
          .optional(),
      })
      .parse(req.body || {});

    const data = await sendMetaHubMessage(license, body);
    await logCentralUsage(license.id, 'META_MESSAGE', 1, 'message', body.channel, data.externalId || undefined);
    res.json({ success: true, data });
  })
);

// 8) Conversions API for CRM Proxy
publicMetaHubRouter.post(
  '/capi/event',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'metaLeadAdsCapi', {
      metric: 'META_CAPI_EVENT',
      quotaKey: 'metaCapiEventsLimit',
    });
    if (!license) return;

    const body = z
      .object({
        eventName: z.string().trim().min(1).max(80),
        eventTime: z.number().int().optional(),
        eventId: z.string().trim().max(128).optional(),
        leadEventSource: z.string().trim().max(80).optional(),
        testEventCode: z.string().trim().max(80).optional(),
        value: z.coerce.number().optional(),
        currency: z.string().trim().max(10).optional(),
        customData: z.record(z.any()).optional(),
        userData: z
          .object({
            email: z.string().nullable().optional(),
            phone: z.string().nullable().optional(),
            firstName: z.string().nullable().optional(),
            lastName: z.string().nullable().optional(),
            leadId: z.string().nullable().optional(),
            externalId: z.string().nullable().optional(),
          })
          .default({}),
      })
      .parse(req.body || {});

    const data = await sendMetaHubCapiEvent(license, body);
    await logCentralUsage(license.id, 'META_CAPI_EVENT', 1, 'event', body.eventName, body.eventId);
    res.json({ success: true, data });
  })
);

// 9) Fallback Lead Ads Sync (90-day Meta retention safety net)
publicMetaHubRouter.post(
  '/leads/sync',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'metaLeadAdsCapi');
    if (!license) return;

    const body = z
      .object({
        since: z.string().optional(),
        limit: z.coerce.number().int().min(10).max(200).optional(),
      })
      .parse(req.body || {});

    const data = await syncMetaHubLeads(license, body);
    res.json({ success: true, data });
  })
);

// 10) Ads Overview (Wave 1: ads_read)
publicMetaHubRouter.get(
  '/ads/overview',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'aiAdsManager');
    if (!license) return;

    const datePreset = typeof req.query.datePreset === 'string' ? req.query.datePreset : undefined;
    const since = typeof req.query.since === 'string' ? req.query.since : undefined;
    const until = typeof req.query.until === 'string' ? req.query.until : undefined;

    const data = await fetchMetaHubAdsOverview(license, { datePreset, since, until });
    await logCentralUsage(license.id, 'META_ADS_SYNC', 1, 'sync', 'MetaAds');
    res.json({ success: true, data });
  })
);

// 11) Ads Mutate (Wave 2: ads_management)
publicMetaHubRouter.post(
  '/ads/mutate',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'aiAdsManager');
    if (!license) return;

    const body = z
      .object({
        entityId: z.string().trim().min(3),
        entityType: z.enum(['campaign', 'adset', 'ad']),
        status: z.enum(['ACTIVE', 'PAUSED']).optional(),
        dailyBudgetCents: z.coerce.number().int().positive().optional(),
      })
      .parse(req.body || {});

    const data = await mutateMetaHubAdEntity(license, body);
    await logCentralUsage(license.id, 'META_ADS_SYNC', 1, 'mutate', body.entityType, body.entityId);
    res.json({ success: true, data });
  })
);

// 12) Webhook delivery audit log for this clinic
publicMetaHubRouter.get(
  '/webhooks/deliveries',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res);
    if (!license) return;

    const limit = Math.min(100, Math.max(5, Number(req.query.limit || 30)));
    const rows = await prisma.clientMetaWebhookDelivery.findMany({
      where: { licenseId: license.id },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        objectType: true,
        assetId: true,
        targetUrl: true,
        status: true,
        httpStatus: true,
        error: true,
        createdAt: true,
      },
    });
    res.json({ success: true, data: rows });
  })
);

// 13) Live Datasets / Pixels discovery for selected ad account & portfolios
publicMetaHubRouter.get(
  '/datasets',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res);
    if (!license) return;

    const adAccountId = typeof req.query.adAccountId === 'string' ? req.query.adAccountId : undefined;
    const data = await fetchMetaHubDatasets(license, adAccountId);
    res.json({ success: true, data });
  })
);

// 14) Create a new CRM Dataset (Pixel) under selected ad account
publicMetaHubRouter.post(
  '/datasets/create',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'metaLeadAdsCapi');
    if (!license) return;

    const body = z
      .object({
        adAccountId: z.string().trim().nullable().optional(),
        name: z.string().trim().max(120).optional(),
      })
      .parse(req.body || {});

    const data = await createMetaHubDataset(license, body);
    res.json({ success: true, data });
  })
);

// 15) Live Diagnostics (token, page subscription, IG access, conversations, dataset, webhook)
publicMetaHubRouter.get(
  '/diagnose',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res);
    if (!license) return;

    const data = await diagnoseMetaHubConnection(license);
    res.json({ success: true, data });
  })
);

// 16) Pull recent Instagram / Messenger conversations manually (verify & backfill)
publicMetaHubRouter.post(
  '/messages/sync',
  asyncHandler(async (req: Request, res: Response) => {
    const license = await authenticateActiveLicense(req, res, 'metaMessaging');
    if (!license) return;

    const body = z
      .object({
        platform: z.enum(['instagram', 'messenger', 'all']).default('all'),
        limit: z.coerce.number().int().min(3).max(25).optional(),
      })
      .parse(req.body || {});

    const data = await syncMetaHubConversations(license, body);
    res.json({ success: true, data });
  })
);

// 17) Meta Data Deletion Callback (required for App Review)
publicMetaHubRouter.post(
  '/data-deletion',
  asyncHandler(async (req: Request, res: Response) => {
    const confirmationCode = `OKL-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const publicBase = (process.env.META_HUB_PUBLIC_URL || process.env.PUBLIC_APP_URL || 'https://okliva.com.tr')
      .trim()
      .replace(/\/+$/, '');
    const statusUrl = `${publicBase}/veri-silme?code=${encodeURIComponent(confirmationCode)}`;
    console.log(`[meta-hub] data-deletion request received code=${confirmationCode} hasSignedRequest=${Boolean(req.body?.signed_request)}`);
    res.json({
      url: statusUrl,
      confirmation_code: confirmationCode,
    });
  })
);
