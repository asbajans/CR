import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { asyncHandler } from '../middleware/asyncHandler';
import { authMiddleware, roleGuard, AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { generateMarketingContent, getAiConfig, slugify } from '../lib/ai';
import {
  addBlogTopics,
  generateBlogTopic,
  getBlogAutomation,
  tickBlogAutomation,
  updateBlogAutomation,
} from '../lib/blogAutomation';
import { isPanelEmailAllowed } from '../lib/panelAccess';

const publicRouter = Router();
const adminRouter = Router();

function panelAccessGuard(req: AuthRequest, res: Response, next: NextFunction) {
  if (!isPanelEmailAllowed(req.user?.email || '')) {
    return res.status(403).json({ success: false, message: 'Bu hesap içerik paneline yetkili değil' });
  }
  next();
}

adminRouter.use(authMiddleware);
adminRouter.use(roleGuard('ADMIN'));
adminRouter.use(panelAccessGuard);

const tagSchema = z.union([z.array(z.string()), z.string()]);

function normalizeTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 20);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  return [];
}

function isFlagEnabled(name: string) {
  const raw = String(process.env[name] || '')
    .trim()
    .toLowerCase();
  return ['1', 'true', 'yes', 'on'].includes(raw);
}

function normalizeUrl(value?: string | null) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

const DEMO_ACCOUNTS = [
  { email: 'admin@crdent.com', label: 'Yönetici' },
  { email: 'doktor@crdent.com', label: 'Doktor' },
  { email: 'doktor2@crdent.com', label: 'Doktor' },
  { email: 'cagri@crdent.com', label: 'Çağrı Merkezi' },
  { email: 'satis@crdent.com', label: 'Satış Danışmanı' },
  { email: 'banko@crdent.com', label: 'Banko' },
];

const blogSchema = z.object({
  title: z.string().trim().min(3),
  slug: z.string().trim().optional(),
  excerpt: z.string().trim().optional().nullable(),
  content: z.string().min(1),
  coverImageUrl: z.string().trim().optional().nullable(),
  status: z.enum(['DRAFT', 'PUBLISHED']).optional(),
  authorName: z.string().trim().optional().nullable(),
  tags: tagSchema.optional(),
  metaTitle: z.string().trim().optional().nullable(),
  metaDescription: z.string().trim().optional().nullable(),
  aiGenerated: z.boolean().optional(),
});

const bulkBlogSchema = z.object({
  posts: z.array(blogSchema).min(1).max(50),
});

const blogAutomationSchema = z.object({
  enabled: z.boolean().optional(),
  intervalDays: z.coerce.number().int().min(1).max(365).optional(),
});

const blogTopicsSchema = z.object({
  topics: z
    .array(
      z.object({
        topic: z.string().trim().min(4).max(200),
        keywords: z.string().trim().max(400).optional(),
      })
    )
    .min(1)
    .max(50),
});

const referenceSchema = z.object({
  name: z.string().trim().optional().nullable(),
  title: z.string().trim().optional().nullable(),
  company: z.string().trim().optional().nullable(),
  quote: z.string().trim().optional().nullable(),
  url: z.string().trim().optional().nullable(),
  imageUrl: z.string().trim().optional().nullable(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  isPublished: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

const testimonialSchema = z.object({
  name: z.string().trim().min(2),
  title: z.string().trim().optional().nullable(),
  clinic: z.string().trim().optional().nullable(),
  content: z.string().trim().min(10),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  avatarUrl: z.string().trim().optional().nullable(),
  reviewedAt: z.coerce.date().optional(),
  isPublished: z.boolean().optional(),
});

async function ensureUniqueSlug(base: string, excludeId?: string) {
  const cleanBase = slugify(base) || 'icerik';
  let candidate = cleanBase;
  let counter = 2;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await prisma.blogPost.findUnique({ where: { slug: candidate } });
    if (!existing || existing.id === excludeId) return candidate;
    candidate = `${cleanBase}-${counter}`;
    counter += 1;
  }
}

function requestMeta(req: Request) {
  return {
    ip: req.ip || req.headers['x-forwarded-for']?.toString() || null,
    userAgent: req.headers['user-agent'] || null,
    path: req.path,
    method: req.method,
  };
}

function auditInput(req: AuthRequest) {
  return {
    userId: req.user?.id || null,
    userEmail: req.user?.email || null,
    role: req.user?.role || null,
    ...requestMeta(req),
  };
}

// ---------- Public routes ----------

publicRouter.get(
  '/blog',
  asyncHandler(async (req: Request, res: Response) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 12));
    const q = String(req.query.q || '').trim();
    const tag = String(req.query.tag || '').trim();

    const where: Record<string, unknown> = { status: 'PUBLISHED' };
    if (q) {
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { excerpt: { contains: q, mode: 'insensitive' } },
        { content: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (tag) {
      where.tags = { has: tag };
    }

    const [items, total] = await Promise.all([
      prisma.blogPost.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          slug: true,
          title: true,
          excerpt: true,
          coverImageUrl: true,
          authorName: true,
          tags: true,
          publishedAt: true,
        },
      }),
      prisma.blogPost.count({ where }),
    ]);

    res.json({
      success: true,
      data: items,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
  })
);

publicRouter.get(
  '/blog/:slug',
  asyncHandler(async (req: Request, res: Response) => {
    const post = await prisma.blogPost.findFirst({
      where: { slug: req.params.slug, status: 'PUBLISHED' },
    });
    if (!post) {
      return res.status(404).json({ success: false, message: 'Yazı bulunamadı' });
    }

    const related = await prisma.blogPost.findMany({
      where: {
        status: 'PUBLISHED',
        id: { not: post.id },
        ...(post.tags.length ? { tags: { hasSome: post.tags } } : {}),
      },
      orderBy: { publishedAt: 'desc' },
      take: 3,
      select: { id: true, slug: true, title: true, excerpt: true, coverImageUrl: true, publishedAt: true, tags: true },
    });

    res.json({ success: true, data: { ...post, related } });
  })
);

publicRouter.get(
  '/references',
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await prisma.reference.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: items });
  })
);

publicRouter.get(
  '/testimonials',
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await prisma.testimonial.findMany({
      where: { isPublished: true },
      orderBy: [{ reviewedAt: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: items });
  })
);

const demoEnterSchema = z.object({
  name: z.string().trim().min(2, 'Ad soyad en az 2 karakter olmalıdır').max(120),
  email: z.string().trim().email('Geçerli bir e-posta adresi girin').max(180),
  phone: z.string().trim().min(7, 'Geçerli bir telefon numarası girin').max(30),
  clinicName: z.string().trim().max(120).optional().nullable(),
  role: z.enum(['ADMIN', 'DENTIST', 'CALL_CENTER', 'SALES', 'BANKO']).default('ADMIN'),
});

const DEMO_ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Yönetici',
  CALL_CENTER: 'Çağrı Merkezi',
  SALES: 'Satış Danışmanı',
  BANKO: 'Banko / Tahsilat',
  DENTIST: 'Doktor',
};

publicRouter.get(
  '/demo',
  asyncHandler(async (_req: Request, res: Response) => {
    if (!isFlagEnabled('DEMO_MODE_ENABLED')) {
      return res.json({ success: true, data: { enabled: false } });
    }

    const emails = DEMO_ACCOUNTS.map((account) => account.email);
    const [users, patients, appointments, leads, plans, invoices] = await Promise.all([
      prisma.user.findMany({
        where: { email: { in: emails } },
        select: { role: true },
      }),
      prisma.patient.count(),
      prisma.appointment.count(),
      prisma.lead.count(),
      prisma.treatmentPlan.count(),
      prisma.invoice.count(),
    ]);

    const existingRoles = new Set(users.map((u) => String(u.role)));
    const roleOrder = ['ADMIN', 'CALL_CENTER', 'SALES', 'BANKO', 'DENTIST'];
    const roles = roleOrder
      .filter((role) => existingRoles.has(role))
      .map((role) => ({ role, label: DEMO_ROLE_LABELS[role] || role }));

    res.json({
      success: true,
      data: {
        enabled: roles.length > 0,
        requiresLeadForm: true,
        roles,
        totals: { patients, appointments, leads, plans, invoices },
      },
    });
  })
);

publicRouter.post(
  '/demo-enter',
  asyncHandler(async (req: Request, res: Response) => {
    if (!isFlagEnabled('DEMO_MODE_ENABLED')) {
      return res.status(403).json({ success: false, message: 'Demo modu şu anda aktif değil' });
    }

    const data = demoEnterSchema.parse(req.body || {});
    const emails = DEMO_ACCOUNTS.map((a) => a.email);
    const candidates = await prisma.user.findMany({
      where: { email: { in: emails } },
      select: { id: true, name: true, email: true, role: true },
    });

    if (candidates.length === 0) {
      return res.status(503).json({ success: false, message: 'Demo hesapları henüz hazırlanmadı' });
    }

    const demoUser =
      candidates.find((u) => u.role === data.role) ||
      candidates.find((u) => u.email === 'admin@crdent.com') ||
      candidates[0];

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({ success: false, message: 'Sunucu yapılandırması hatalı' });
    }

    const meta = requestMeta(req);
    const lead = await prisma.demoAccessLead.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        phone: data.phone,
        clinicName: data.clinicName?.trim() || null,
        roleUsed: demoUser.role,
        demoEmail: demoUser.email,
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
    });

    const expiresIn = (process.env.JWT_EXPIRE || '7d') as import('jsonwebtoken').SignOptions['expiresIn'];
    const token = jwt.sign(
      { id: demoUser.id, email: demoUser.email, role: demoUser.role, isDemoSession: true },
      secret,
      { expiresIn }
    );

    await recordAudit({
      ...meta,
      userId: demoUser.id,
      userName: data.name,
      userEmail: data.email.toLowerCase(),
      role: demoUser.role,
      action: 'DEMO_ENTER',
      entity: 'demo',
      entityId: lead.id,
      statusCode: 200,
      description: `Demo giriş talebi kaydedildi: ${data.name} (${data.email}) → ${demoUser.role}`,
    });

    res.json({
      success: true,
      data: {
        user: {
          id: demoUser.id,
          name: demoUser.name,
          email: demoUser.email,
          role: demoUser.role,
          demoMode: true,
          demoRestricted: true,
        },
        token,
      },
    });
  })
);

// ---------- Admin: session ----------

adminRouter.get(
  '/session',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    if (!user) {
      return res.status(404).json({ success: false, message: 'Kullanıcı bulunamadı' });
    }
    res.json({ success: true, data: user });
  })
);

// ---------- Admin: AI blog editor ----------

adminRouter.get(
  '/blog/automation',
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await getBlogAutomation() });
  })
);

adminRouter.put(
  '/blog/automation',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = blogAutomationSchema.parse(req.body);
    const automation = await updateBlogAutomation(data);
    await recordAudit({
      ...auditInput(req),
      action: 'BLOG_AUTOMATION_UPDATE',
      entity: 'blog',
      statusCode: 200,
      description: `Blog otomasyonu güncellendi: ${automation.enabled ? 'açık' : 'kapalı'}, ${automation.intervalDays} gün`,
    });
    res.json({ success: true, data: automation });
  })
);

adminRouter.get(
  '/blog/topics',
  asyncHandler(async (_req: Request, res: Response) => {
    const topics = await prisma.blogTopic.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { post: { select: { id: true, slug: true, status: true } } },
    });
    res.json({ success: true, data: topics });
  })
);

adminRouter.post(
  '/blog/topics',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { topics } = blogTopicsSchema.parse(req.body);
    const added = await addBlogTopics(topics);
    if (added === 0) {
      return res.status(400).json({ success: false, message: 'En az 4 karakterlik yeni bir konu girin' });
    }
    await recordAudit({
      ...auditInput(req),
      action: 'BLOG_TOPIC_CREATE',
      entity: 'blog',
      statusCode: 201,
      description: `${added} blog konusu kuyruğa eklendi`,
    });
    res.status(201).json({ success: true, data: { added } });
  })
);

adminRouter.delete(
  '/blog/topics/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const topic = await prisma.blogTopic.findUnique({ where: { id: req.params.id } });
    if (!topic) return res.status(404).json({ success: false, message: 'Konu bulunamadı' });
    if (topic.status === 'GENERATING') {
      return res.status(409).json({ success: false, message: 'Üretim sürmekte olan konu silinemez' });
    }
    await prisma.blogTopic.delete({ where: { id: topic.id } });
    await recordAudit({
      ...auditInput(req),
      action: 'BLOG_TOPIC_DELETE',
      entity: 'blog',
      entityId: topic.id,
      statusCode: 200,
      description: `Blog konusu silindi: ${topic.topic}`,
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

adminRouter.post(
  '/blog/topics/:id/generate',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const topic = await prisma.blogTopic.findUnique({ where: { id: req.params.id } });
    if (!topic) return res.status(404).json({ success: false, message: 'Konu bulunamadı' });
    if (topic.status === 'PUBLISHED' || topic.status === 'GENERATING') {
      return res.status(409).json({ success: false, message: 'Bu konu zaten kullanılıyor' });
    }

    await prisma.blogTopic.update({
      where: { id: topic.id },
      data: { status: 'SCHEDULED', scheduledAt: new Date(), error: null },
    });
    void generateBlogTopic(topic.id).catch((error) => {
      console.error('[blog-editor] manuel üretim hatası:', error);
    });

    await recordAudit({
      ...auditInput(req),
      action: 'BLOG_TOPIC_GENERATE',
      entity: 'blog',
      entityId: topic.id,
      statusCode: 200,
      description: `Blog konusu üretime alındı: ${topic.topic}`,
    });
    res.json({ success: true, data: { status: 'scheduled' } });
  })
);

adminRouter.post(
  '/blog/tick',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const result = await tickBlogAutomation();
    await recordAudit({
      ...auditInput(req),
      action: 'BLOG_AUTOMATION_TICK',
      entity: 'blog',
      statusCode: 200,
      description: `Blog zamanlayıcısı çalıştırıldı: ${result.status}`,
    });
    res.json({ success: true, data: result });
  })
);

// ---------- Admin: blog ----------

adminRouter.get(
  '/blog',
  asyncHandler(async (req: Request, res: Response) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();

    const where: Record<string, unknown> = {};
    if (q) {
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (status === 'DRAFT' || status === 'PUBLISHED') {
      where.status = status;
    }

    const [items, total] = await Promise.all([
      prisma.blogPost.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.blogPost.count({ where }),
    ]);

    res.json({
      success: true,
      data: items,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
  })
);

adminRouter.get(
  '/blog/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const post = await prisma.blogPost.findUnique({ where: { id: req.params.id } });
    if (!post) return res.status(404).json({ success: false, message: 'Yazı bulunamadı' });
    res.json({ success: true, data: post });
  })
);

adminRouter.post(
  '/blog',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = blogSchema.parse(req.body);
    const slug = await ensureUniqueSlug(data.slug || data.title);
    const status = data.status || 'DRAFT';

    const post = await prisma.blogPost.create({
      data: {
        title: data.title,
        slug,
        excerpt: data.excerpt || null,
        content: data.content,
        coverImageUrl: data.coverImageUrl || null,
        status,
        authorName: data.authorName || req.user?.email || null,
        tags: normalizeTags(data.tags),
        metaTitle: data.metaTitle || null,
        metaDescription: data.metaDescription || null,
        aiGenerated: Boolean(data.aiGenerated),
        publishedAt: status === 'PUBLISHED' ? new Date() : null,
      },
    });

    await recordAudit({
      ...auditInput(req),
      action: 'BLOG_CREATE',
      entity: 'blog',
      entityId: post.id,
      statusCode: 201,
      description: `Blog yazısı oluşturuldu: ${post.title}`,
    });

    res.status(201).json({ success: true, data: post });
  })
);

adminRouter.post(
  '/blog/bulk',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { posts } = bulkBlogSchema.parse(req.body);
    const created = [];

    for (const item of posts) {
      const slug = await ensureUniqueSlug(item.slug || item.title);
      const status = item.status || 'DRAFT';
      const post = await prisma.blogPost.create({
        data: {
          title: item.title,
          slug,
          excerpt: item.excerpt || null,
          content: item.content,
          coverImageUrl: item.coverImageUrl || null,
          status,
          authorName: item.authorName || req.user?.email || null,
          tags: normalizeTags(item.tags),
          metaTitle: item.metaTitle || null,
          metaDescription: item.metaDescription || null,
          aiGenerated: Boolean(item.aiGenerated),
          publishedAt: status === 'PUBLISHED' ? new Date() : null,
        },
      });
      created.push(post);
    }

    await recordAudit({
      ...auditInput(req),
      action: 'BLOG_BULK_CREATE',
      entity: 'blog',
      statusCode: 201,
      description: `${created.length} blog yazısı toplu oluşturuldu`,
    });

    res.status(201).json({ success: true, data: created });
  })
);

adminRouter.put(
  '/blog/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.blogPost.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Yazı bulunamadı' });

    const data = blogSchema.partial().parse(req.body);
    const status = data.status || existing.status;
    const slugSource = data.slug || data.title || existing.slug;
    const slug = await ensureUniqueSlug(slugSource, existing.id);

    const post = await prisma.blogPost.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        slug,
        ...(data.excerpt !== undefined ? { excerpt: data.excerpt || null } : {}),
        ...(data.content !== undefined ? { content: data.content } : {}),
        ...(data.coverImageUrl !== undefined ? { coverImageUrl: data.coverImageUrl || null } : {}),
        status,
        ...(data.authorName !== undefined ? { authorName: data.authorName || null } : {}),
        ...(data.tags !== undefined ? { tags: normalizeTags(data.tags) } : {}),
        ...(data.metaTitle !== undefined ? { metaTitle: data.metaTitle || null } : {}),
        ...(data.metaDescription !== undefined ? { metaDescription: data.metaDescription || null } : {}),
        ...(data.aiGenerated !== undefined ? { aiGenerated: data.aiGenerated } : {}),
        publishedAt:
          status === 'PUBLISHED' ? existing.publishedAt || new Date() : null,
      },
    });

    await recordAudit({
      ...auditInput(req),
      action: 'BLOG_UPDATE',
      entity: 'blog',
      entityId: post.id,
      statusCode: 200,
      description: `Blog yazısı güncellendi: ${post.title}`,
    });

    res.json({ success: true, data: post });
  })
);

adminRouter.delete(
  '/blog/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.blogPost.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Yazı bulunamadı' });
    await prisma.blogPost.delete({ where: { id: existing.id } });
    await recordAudit({
      ...auditInput(req),
      action: 'BLOG_DELETE',
      entity: 'blog',
      entityId: existing.id,
      statusCode: 200,
      description: `Blog yazısı silindi: ${existing.title}`,
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

// ---------- Admin: references ----------

adminRouter.get(
  '/references',
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await prisma.reference.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: items });
  })
);

adminRouter.post(
  '/references',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = referenceSchema.parse(req.body);
    const logo = normalizeUrl(data.imageUrl);
    const link = normalizeUrl(data.url);
    if (!logo || !link) {
      return res.status(400).json({ success: false, message: 'Logo ve link zorunludur' });
    }

    const max = await prisma.reference.aggregate({ _max: { sortOrder: true } });
    const reference = await prisma.reference.create({
      data: {
        name: data.name || null,
        title: data.title || null,
        company: data.company || null,
        quote: data.quote || null,
        url: link,
        imageUrl: logo,
        rating: data.rating ?? 5,
        isPublished: data.isPublished ?? true,
        sortOrder: data.sortOrder ?? (max._max.sortOrder ?? 0) + 1,
      },
    });
    await recordAudit({
      ...auditInput(req),
      action: 'REFERENCE_CREATE',
      entity: 'reference',
      entityId: reference.id,
      statusCode: 201,
      description: `Referans eklendi: ${reference.name || reference.url || reference.id}`,
    });
    res.status(201).json({ success: true, data: reference });
  })
);

adminRouter.put(
  '/references/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.reference.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Referans bulunamadı' });
    const data = referenceSchema.partial().parse(req.body);
    const reference = await prisma.reference.update({
      where: { id: existing.id },
      data: {
        ...(data.name !== undefined ? { name: data.name || null } : {}),
        ...(data.title !== undefined ? { title: data.title || null } : {}),
        ...(data.company !== undefined ? { company: data.company || null } : {}),
        ...(data.quote !== undefined ? { quote: data.quote || null } : {}),
        ...(data.url !== undefined ? { url: normalizeUrl(data.url) } : {}),
        ...(data.imageUrl !== undefined ? { imageUrl: normalizeUrl(data.imageUrl) } : {}),
        ...(data.rating !== undefined ? { rating: data.rating } : {}),
        ...(data.isPublished !== undefined ? { isPublished: data.isPublished } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
    });
    await recordAudit({
      ...auditInput(req),
      action: 'REFERENCE_UPDATE',
      entity: 'reference',
      entityId: reference.id,
      statusCode: 200,
      description: `Referans güncellendi: ${reference.name || reference.url || reference.id}`,
    });
    res.json({ success: true, data: reference });
  })
);

adminRouter.delete(
  '/references/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.reference.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Referans bulunamadı' });
    await prisma.reference.delete({ where: { id: existing.id } });
    await recordAudit({
      ...auditInput(req),
      action: 'REFERENCE_DELETE',
      entity: 'reference',
      entityId: existing.id,
      statusCode: 200,
      description: `Referans silindi: ${existing.name}`,
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

// ---------- Admin: testimonials ----------

adminRouter.get(
  '/testimonials',
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await prisma.testimonial.findMany({
      orderBy: [{ reviewedAt: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: items });
  })
);

adminRouter.post(
  '/testimonials',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = testimonialSchema.parse(req.body);
    const testimonial = await prisma.testimonial.create({
      data: {
        name: data.name,
        title: data.title || null,
        clinic: data.clinic || null,
        content: data.content,
        rating: data.rating ?? 5,
        avatarUrl: normalizeUrl(data.avatarUrl),
        reviewedAt: data.reviewedAt || new Date(),
        isPublished: data.isPublished ?? true,
      },
    });
    await recordAudit({
      ...auditInput(req),
      action: 'TESTIMONIAL_CREATE',
      entity: 'testimonial',
      entityId: testimonial.id,
      statusCode: 201,
      description: `Deneyim eklendi: ${testimonial.name}`,
    });
    res.status(201).json({ success: true, data: testimonial });
  })
);

adminRouter.put(
  '/testimonials/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.testimonial.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Deneyim bulunamadı' });
    const data = testimonialSchema.partial().parse(req.body);
    const testimonial = await prisma.testimonial.update({
      where: { id: existing.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.title !== undefined ? { title: data.title || null } : {}),
        ...(data.clinic !== undefined ? { clinic: data.clinic || null } : {}),
        ...(data.content !== undefined ? { content: data.content } : {}),
        ...(data.rating !== undefined ? { rating: data.rating } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: normalizeUrl(data.avatarUrl) } : {}),
        ...(data.reviewedAt !== undefined ? { reviewedAt: data.reviewedAt } : {}),
        ...(data.isPublished !== undefined ? { isPublished: data.isPublished } : {}),
      },
    });
    await recordAudit({
      ...auditInput(req),
      action: 'TESTIMONIAL_UPDATE',
      entity: 'testimonial',
      entityId: testimonial.id,
      statusCode: 200,
      description: `Deneyim güncellendi: ${testimonial.name}`,
    });
    res.json({ success: true, data: testimonial });
  })
);

adminRouter.delete(
  '/testimonials/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.testimonial.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Deneyim bulunamadı' });
    await prisma.testimonial.delete({ where: { id: existing.id } });
    await recordAudit({
      ...auditInput(req),
      action: 'TESTIMONIAL_DELETE',
      entity: 'testimonial',
      entityId: existing.id,
      statusCode: 200,
      description: `Deneyim silindi: ${existing.name}`,
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

// ---------- Admin: AI ----------

adminRouter.get(
  '/ai/status',
  asyncHandler(async (_req: Request, res: Response) => {
    const ai = getAiConfig();
    res.json({
      success: true,
      data: {
        configured: ai.configured,
        provider: ai.provider,
        model: ai.model,
        fallbackModel: ai.fallbackModel,
      },
    });
  })
);

adminRouter.post(
  '/ai/generate',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      type: z.enum(['BLOG', 'SOCIAL', 'GENERAL']).default('BLOG'),
      topic: z.string().trim().min(3),
      keywords: z.string().trim().optional(),
      tone: z.string().trim().optional(),
      audience: z.string().trim().optional(),
      length: z.enum(['SHORT', 'MEDIUM', 'LONG']).optional(),
    });
    const data = schema.parse(req.body);
    const result = await generateMarketingContent(data);
    await recordAudit({
      ...auditInput(req),
      action: 'AI_GENERATE',
      entity: 'blog',
      statusCode: 200,
      description: `AI içerik üretildi: ${result.title}`,
    });
    res.json({ success: true, data: result });
  })
);

// ---------- Admin: Demo Access Leads ----------

adminRouter.get(
  '/demo-leads',
  asyncHandler(async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 50));

    const where: Record<string, unknown> = {};
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { clinicName: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.demoAccessLead.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.demoAccessLead.count({ where }),
    ]);

    res.json({ success: true, data: { items, total, page, pageSize } });
  })
);

adminRouter.delete(
  '/demo-leads/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.demoAccessLead.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Demo kaydı bulunamadı' });
    }
    await prisma.demoAccessLead.delete({ where: { id: existing.id } });
    await recordAudit({
      ...auditInput(req),
      action: 'DEMO_LEAD_DELETE',
      entity: 'demo',
      entityId: existing.id,
      statusCode: 200,
      description: `Demo talep kaydı silindi: ${existing.email}`,
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

export { publicRouter as publicMarketingRouter };
export default adminRouter;
