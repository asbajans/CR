import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { authMiddleware, roleGuard, AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { generateMarketingContent, isAiConfigured, slugify } from '../lib/ai';

const publicRouter = Router();
const adminRouter = Router();

adminRouter.use(authMiddleware);
adminRouter.use(roleGuard('ADMIN'));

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

const referenceSchema = z.object({
  name: z.string().trim().min(2),
  title: z.string().trim().optional().nullable(),
  company: z.string().trim().optional().nullable(),
  quote: z.string().trim().min(5),
  imageUrl: z.string().trim().optional().nullable(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  isPublished: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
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
    const max = await prisma.reference.aggregate({ _max: { sortOrder: true } });
    const reference = await prisma.reference.create({
      data: {
        name: data.name,
        title: data.title || null,
        company: data.company || null,
        quote: data.quote,
        imageUrl: data.imageUrl || null,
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
      description: `Referans eklendi: ${reference.name}`,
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
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.title !== undefined ? { title: data.title || null } : {}),
        ...(data.company !== undefined ? { company: data.company || null } : {}),
        ...(data.quote !== undefined ? { quote: data.quote } : {}),
        ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl || null } : {}),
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
      description: `Referans güncellendi: ${reference.name}`,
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

// ---------- Admin: AI ----------

adminRouter.get(
  '/ai/status',
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({
      success: true,
      data: { configured: isAiConfigured(), model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' },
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

export { publicRouter as publicMarketingRouter };
export default adminRouter;
