import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { authMiddleware, roleGuard, AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { isPanelEmailAllowed } from '../lib/panelAccess';

export const publicLicenseRouter = Router();
export const panelLicenseRouter = Router();

const DEFAULT_ENTITLEMENTS = {
  whatsappQr: true,
  messagingApi: true,
  aiAutoReply: true,
  aiTranscript: true,
  aiAnalysis: true,
  pbxIntegration: true,
  voiceAiAgent: true,
};

const DEFAULT_QUOTAS = {
  aiTokensLimit: 1_000_000,
  aiRepliesLimit: 3_000,
  transcriptMinutesLimit: 300,
  callMinutesLimit: 1_000,
  whatsappSessionsLimit: 3,
};

function generateClientKey(productCode = 'CRDENT') {
  const prefix = productCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'CRDENT';
  const a = crypto.randomBytes(4).toString('hex').toUpperCase();
  const b = crypto.randomBytes(4).toString('hex').toUpperCase();
  const c = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `${prefix}-${a}-${b}-${c}`;
}

function monthStartUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

function extractBearerKey(req: Request): string {
  const auth = String(req.headers.authorization || '').trim();
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  const fromBody = typeof req.body?.clientKey === 'string' ? req.body.clientKey.trim() : '';
  const fromHeader = String(req.headers['x-client-key'] || '').trim();
  return fromBody || fromHeader;
}

async function getMonthlyUsageSummary(licenseId: string) {
  const grouped = await prisma.clientLicenseUsage.groupBy({
    by: ['metric'],
    where: {
      licenseId,
      recordedAt: { gte: monthStartUtc() },
    },
    _sum: { quantity: true },
  });

  const totals: Record<string, number> = {
    AI_TOKENS: 0,
    AI_REPLY: 0,
    AI_ANALYSIS: 0,
    STT_MINUTES: 0,
    PBX_CALL_MINUTES: 0,
    WHATSAPP_QR_MESSAGE: 0,
  };
  for (const row of grouped) {
    totals[row.metric] = Number(row._sum.quantity || 0);
  }
  return totals;
}

// ==========================================
// PUBLIC CLIENT LICENSE API (/api/v1/licenses)
// Called by Saatci CRM and other CRDent customer instances
// ==========================================

publicLicenseRouter.post(
  '/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const clientKey = extractBearerKey(req);
    if (!clientKey) {
      return res.status(401).json({ valid: false, message: 'Client key gereklidir' });
    }

    const license = await prisma.clientLicense.findUnique({ where: { clientKey } });
    if (!license) {
      return res.status(401).json({ valid: false, status: 'INVALID', message: 'Geçersiz client key' });
    }

    const instanceUrl = String(req.body?.instanceUrl || req.headers['x-crdent-instance'] || '').trim() || null;

    let effectiveStatus = license.status.toUpperCase();
    if (license.validUntil && license.validUntil.getTime() < Date.now() && effectiveStatus === 'ACTIVE') {
      effectiveStatus = 'EXPIRED';
      await prisma.clientLicense.update({
        where: { id: license.id },
        data: { status: 'EXPIRED', lastHeartbeatAt: new Date(), ...(instanceUrl ? { lastInstanceUrl: instanceUrl } : {}) },
      });
    } else {
      await prisma.clientLicense.update({
        where: { id: license.id },
        data: { lastHeartbeatAt: new Date(), ...(instanceUrl ? { lastInstanceUrl: instanceUrl } : {}) },
      });
    }

    if (effectiveStatus === 'SUSPENDED') {
      return res.status(403).json({
        valid: false,
        status: 'SUSPENDED',
        clientName: license.clientName,
        message: 'Lisans askıya alınmış. Lütfen Okliva yöneticinizle iletişime geçin.',
      });
    }

    if (effectiveStatus === 'EXPIRED') {
      return res.status(402).json({
        valid: false,
        status: 'EXPIRED',
        clientName: license.clientName,
        validUntil: license.validUntil?.toISOString() || null,
        message: 'Lisans süresi dolmuş. Lütfen Okliva panelinden yenileyin.',
      });
    }

    const usage = await getMonthlyUsageSummary(license.id);

    res.json({
      valid: true,
      status: effectiveStatus,
      productCode: license.productCode,
      clientName: license.clientName,
      planCode: license.planCode,
      planName: license.planName,
      validUntil: license.validUntil?.toISOString() || null,
      entitlements: {
        ...DEFAULT_ENTITLEMENTS,
        ...((license.entitlements && typeof license.entitlements === 'object' ? license.entitlements : {}) as Record<
          string,
          boolean
        >),
      },
      quotas: {
        ...DEFAULT_QUOTAS,
        ...((license.quotas && typeof license.quotas === 'object' ? license.quotas : {}) as Record<string, number | null>),
      },
      usage,
    });
  })
);

publicLicenseRouter.post(
  '/usage',
  asyncHandler(async (req: Request, res: Response) => {
    const clientKey = extractBearerKey(req);
    if (!clientKey) {
      return res.status(401).json({ success: false, message: 'Client key gereklidir' });
    }

    const license = await prisma.clientLicense.findUnique({ where: { clientKey } });
    if (!license) {
      return res.status(401).json({ success: false, message: 'Geçersiz client key' });
    }

    const bodySchema = z.object({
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
    });

    const parsed = bodySchema.parse(req.body);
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

    await prisma.clientLicense.update({
      where: { id: license.id },
      data: {
        lastHeartbeatAt: new Date(),
        ...(parsed.instanceUrl ? { lastInstanceUrl: parsed.instanceUrl } : {}),
      },
    });

    res.json({ success: true, recorded });
  })
);

// ==========================================
// OKLIVA PANEL ADMIN API (/api/content/licenses)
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

const licensePayloadSchema = z.object({
  clientName: z.string().trim().min(2).max(200),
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
    })
    .optional(),
});

panelLicenseRouter.get(
  '/',
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    const licenses = await prisma.clientLicense.findMany({
      orderBy: { createdAt: 'desc' },
    });

    const enriched = await Promise.all(
      licenses.map(async (lic) => ({
        ...lic,
        entitlements: {
          ...DEFAULT_ENTITLEMENTS,
          ...((lic.entitlements && typeof lic.entitlements === 'object' ? lic.entitlements : {}) as Record<string, boolean>),
        },
        quotas: {
          ...DEFAULT_QUOTAS,
          ...((lic.quotas && typeof lic.quotas === 'object' ? lic.quotas : {}) as Record<string, number | null>),
        },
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
    const created = await prisma.clientLicense.create({
      data: {
        clientKey: generateClientKey(data.productCode),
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
  })
);

panelLicenseRouter.put(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.clientLicense.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Lisans bulunamadı' });

    const data = licensePayloadSchema.partial().parse(req.body);
    const validUntil =
      data.validUntil === undefined
        ? existing.validUntil
        : data.validUntil
          ? new Date(data.validUntil)
          : null;

    const updated = await prisma.clientLicense.update({
      where: { id: existing.id },
      data: {
        ...(data.clientName !== undefined ? { clientName: data.clientName } : {}),
        ...(data.productCode !== undefined ? { productCode: data.productCode.toUpperCase() } : {}),
        ...(data.contactEmail !== undefined ? { contactEmail: data.contactEmail || null } : {}),
        ...(data.contactPhone !== undefined ? { contactPhone: data.contactPhone || null } : {}),
        ...(data.instanceUrl !== undefined ? { instanceUrl: data.instanceUrl || null } : {}),
        ...(data.planCode !== undefined ? { planCode: data.planCode } : {}),
        ...(data.planName !== undefined ? { planName: data.planName } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        validUntil: validUntil && !Number.isNaN(validUntil.getTime()) ? validUntil : null,
        ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
        ...(data.entitlements
          ? {
              entitlements: {
                ...DEFAULT_ENTITLEMENTS,
                ...((existing.entitlements as Record<string, boolean>) || {}),
                ...data.entitlements,
              },
            }
          : {}),
        ...(data.quotas
          ? {
              quotas: {
                ...DEFAULT_QUOTAS,
                ...((existing.quotas as Record<string, number | null>) || {}),
                ...data.quotas,
              },
            }
          : {}),
      },
    });

    res.json({
      success: true,
      data: { ...updated, monthlyUsage: await getMonthlyUsageSummary(updated.id) },
    });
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
