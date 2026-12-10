import { BlogTopicStatus } from '@prisma/client';
import { prisma } from './prisma';
import { generateMarketingContent, slugify } from './ai';

const AUTOMATION_ID = 1;
const ACTIVE_STATUSES: BlogTopicStatus[] = [BlogTopicStatus.SCHEDULED, BlogTopicStatus.GENERATING];
const RETRYABLE_STATUSES: BlogTopicStatus[] = [
  BlogTopicStatus.QUEUED,
  BlogTopicStatus.SCHEDULED,
  BlogTopicStatus.FAILED,
];

const inFlight = new Set<string>();
let timer: NodeJS.Timeout | null = null;

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + Math.max(1, days) * 24 * 60 * 60 * 1000);
}

export async function getBlogAutomation() {
  return prisma.blogAutomation.upsert({
    where: { id: AUTOMATION_ID },
    update: {},
    create: { id: AUTOMATION_ID, enabled: true, intervalDays: 7 },
  });
}

export async function updateBlogAutomation(input: { enabled?: boolean; intervalDays?: number }) {
  const current = await getBlogAutomation();
  const enabled = input.enabled ?? current.enabled;
  const intervalDays = Math.min(365, Math.max(1, input.intervalDays ?? current.intervalDays));
  const nextRunAt = !enabled
    ? null
    : current.nextRunAt && current.enabled === enabled
      ? current.nextRunAt
      : new Date();

  const row = await prisma.blogAutomation.update({
    where: { id: AUTOMATION_ID },
    data: { enabled, intervalDays, nextRunAt },
  });

  if (row.enabled) {
    setTimeout(() => {
      void tickBlogAutomation().catch((error) => {
        console.error('[blog-automation] tick hatası:', error);
      });
    }, 250);
  }

  return row;
}

export async function addBlogTopics(items: Array<{ topic: string; keywords?: string }>) {
  const seen = new Set<string>();
  const data = items
    .map((item) => ({
      topic: item.topic.trim(),
      keywords: (item.keywords || '').trim(),
    }))
    .filter((item) => {
      if (item.topic.length < 4) return false;
      const key = item.topic.toLocaleLowerCase('tr-TR');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  if (data.length === 0) return 0;

  await prisma.blogTopic.createMany({
    data: data.map((item) => ({
      topic: item.topic,
      keywords: item.keywords,
      status: BlogTopicStatus.QUEUED,
    })),
  });

  const automation = await getBlogAutomation();
  if (automation.enabled) {
    await prisma.blogAutomation.update({
      where: { id: AUTOMATION_ID },
      data: { nextRunAt: new Date() },
    });
    setTimeout(() => {
      void tickBlogAutomation().catch((error) => {
        console.error('[blog-automation] tick hatası:', error);
      });
    }, 500);
  }

  return data.length;
}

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

export async function generateBlogTopic(topicId: string) {
  if (inFlight.has(topicId)) return { status: 'already_running' as const };
  inFlight.add(topicId);

  try {
    const claimed = await prisma.blogTopic.updateMany({
      where: { id: topicId, status: { in: RETRYABLE_STATUSES } },
      data: { status: BlogTopicStatus.GENERATING, error: null },
    });
    if (claimed.count === 0) return { status: 'skipped' as const };

    const topic = await prisma.blogTopic.findUnique({ where: { id: topicId } });
    if (!topic) return { status: 'missing' as const };

    const recent = await prisma.blogPost.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 15,
      select: { title: true },
    });

    const result = await generateMarketingContent({
      type: 'BLOG',
      topic: topic.topic,
      keywords: topic.keywords || undefined,
      length: 'MEDIUM',
      existingTitles: recent.map((post) => post.title),
    });

    const slug = await ensureUniqueSlug(result.slug || result.title);
    const now = new Date();
    const post = await prisma.blogPost.create({
      data: {
        title: result.title,
        slug,
        excerpt: result.excerpt || null,
        content: result.content,
        status: 'PUBLISHED',
        authorName: 'Okliva AI',
        tags: result.tags,
        metaTitle: result.metaTitle || null,
        metaDescription: result.metaDescription || null,
        aiGenerated: true,
        publishedAt: now,
      },
    });

    await prisma.$transaction([
      prisma.blogTopic.update({
        where: { id: topic.id },
        data: {
          status: BlogTopicStatus.PUBLISHED,
          postId: post.id,
          publishedAt: now,
          error: null,
        },
      }),
      prisma.blogAutomation.upsert({
        where: { id: AUTOMATION_ID },
        update: { lastRunAt: now },
        create: { id: AUTOMATION_ID, enabled: true, intervalDays: 7, lastRunAt: now },
      }),
    ]);

    console.log(`[blog-automation] yayınlandı: ${post.title} (/blog/${post.slug})`);
    return { status: 'published' as const, postId: post.id, slug: post.slug };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[blog-automation] üretim hatası (${topicId}):`, message);
    await prisma.blogTopic
      .update({
        where: { id: topicId },
        data: { status: BlogTopicStatus.FAILED, error: message.slice(0, 1000) },
      })
      .catch(() => undefined);
    return { status: 'failed' as const, error: message };
  } finally {
    inFlight.delete(topicId);
  }
}

export async function tickBlogAutomation() {
  const automation = await getBlogAutomation();
  if (!automation.enabled) return { status: 'disabled' as const };

  const now = new Date();
  if (automation.nextRunAt && automation.nextRunAt > now) {
    return { status: 'not_due' as const };
  }

  const active = await prisma.blogTopic.count({
    where: { status: { in: ACTIVE_STATUSES } },
  });
  if (active > 0) {
    return { status: 'busy' as const };
  }

  const topic = await prisma.blogTopic.findFirst({
    where: { status: BlogTopicStatus.QUEUED },
    orderBy: { createdAt: 'asc' },
  });
  if (!topic) return { status: 'empty' as const };

  const claimed = await prisma.blogTopic.updateMany({
    where: { id: topic.id, status: BlogTopicStatus.QUEUED },
    data: { status: BlogTopicStatus.SCHEDULED, scheduledAt: now, error: null },
  });
  if (claimed.count === 0) return { status: 'raced' as const };

  await prisma.blogAutomation.update({
    where: { id: AUTOMATION_ID },
    data: { nextRunAt: addDays(now, automation.intervalDays) },
  });

  void generateBlogTopic(topic.id).catch((error) => {
    console.error('[blog-automation] üretim görevi hatası:', error);
  });

  return { status: 'queued' as const, topicId: topic.id };
}

export async function resetStuckBlogTopics() {
  const cutoff = new Date(Date.now() - 15 * 60 * 1000);
  const result = await prisma.blogTopic.updateMany({
    where: {
      status: { in: [BlogTopicStatus.GENERATING, BlogTopicStatus.SCHEDULED] },
      updatedAt: { lt: cutoff },
    },
    data: {
      status: BlogTopicStatus.FAILED,
      error: 'Üretim zaman aşımına uğradı; konuyu yeniden deneyin.',
    },
  });
  if (result.count > 0) {
    console.log(`[blog-automation] ${result.count} takılı konu başarısız olarak işaretlendi`);
  }
}

export function startBlogAutomationJob() {
  const seconds = Number(process.env.BLOG_AUTOMATION_INTERVAL_SECONDS || 60);
  if (!Number.isFinite(seconds) || seconds <= 0) return;

  void resetStuckBlogTopics().catch((error) => {
    console.error('[blog-automation] takılı konu temizliği başarısız:', error);
  });

  const startup = setTimeout(() => {
    void tickBlogAutomation().catch((error) => {
      console.error('[blog-automation] başlangıç tick hatası:', error);
    });
  }, 10000);
  startup.unref?.();

  timer = setInterval(() => {
    void tickBlogAutomation().catch((error) => {
      console.error('[blog-automation] tick hatası:', error);
    });
  }, seconds * 1000);
  timer.unref?.();

  console.log(`[blog-automation] arka plan zamanlayıcısı açık (${seconds} sn)`);
}

export function stopBlogAutomationJob() {
  if (timer) clearInterval(timer);
  timer = null;
}
