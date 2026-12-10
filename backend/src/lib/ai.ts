export type AiContentType = 'BLOG' | 'SOCIAL' | 'GENERAL';

export type AiGenerateInput = {
  type: AiContentType;
  topic: string;
  keywords?: string;
  tone?: string;
  audience?: string;
  length?: 'SHORT' | 'MEDIUM' | 'LONG';
  existingTitles?: string[];
};

export type AiGenerateResult = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  tags: string[];
  metaTitle: string;
  metaDescription: string;
};

type OpenRouterMessage = {
  role: 'system' | 'user';
  content: string;
};

const DEFAULT_MODEL = 'google/gemini-3.8-flash';
const DEFAULT_FALLBACK_MODEL = 'openai/gpt-4o-mini';

export function getAiConfig() {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim() || '';
  const model = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL;
  const fallbackModel = process.env.OPENROUTER_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
  return {
    configured: Boolean(apiKey),
    provider: 'openrouter' as const,
    model,
    fallbackModel,
    baseUrl: (process.env.OPENROUTER_BASE_URL?.trim() || 'https://openrouter.ai/api/v1').replace(/\/+$/, ''),
  };
}

export function isAiConfigured() {
  return getAiConfig().configured;
}

export function slugify(value: string) {
  const map: Record<string, string> = {
    ç: 'c',
    Ç: 'c',
    ğ: 'g',
    Ğ: 'g',
    ı: 'i',
    İ: 'i',
    ö: 'o',
    Ö: 'o',
    ş: 's',
    Ş: 's',
    ü: 'u',
    Ü: 'u',
  };
  return value
    .split('')
    .map((char) => map[char] ?? char)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

function buildMessages(input: AiGenerateInput): OpenRouterMessage[] {
  const typeLabel =
    input.type === 'BLOG'
      ? 'blog yazısı'
      : input.type === 'SOCIAL'
        ? 'sosyal medya içeriği (Instagram/Facebook gönderisi)'
        : 'web sitesi içeriği';
  const lengthLabel =
    input.length === 'SHORT'
      ? 'kısa (yaklaşık 300 kelime)'
      : input.length === 'LONG'
        ? 'uzun ve kapsamlı (1200+ kelime)'
        : 'orta uzunlukta (600-800 kelime)';

  const recent = (input.existingTitles || [])
    .map((title) => title.trim())
    .filter(Boolean)
    .slice(0, 15);
  const recentText = recent.length
    ? `Son yayınlanan başlıklar (bunları tekrarlama):\n${recent.map((title) => `- ${title}`).join('\n')}`
    : '';

  const system = [
    'Sen Okliva adlı diş klinikleri için geliştirilen CRM ve pazarlama yazılımının içerik editörüsün.',
    'Okliva; Meta/Google reklam entegrasyonu, akıllı randevu, WhatsApp hatırlatma, ortak mesajlaşma gelen kutusu, hasta yönetimi, finans/tahsilat, raporlama ve AI analiz özellikleri sunar.',
    'Hedef kitle diş kliniği sahipleri, klinik yöneticileri ve diş hekimleridir.',
    'Türkçe yaz. Tıbbi tanı koyma, tedavi garantisi verme ve kesin fiyat taahhüdü verme.',
    'İçerik Markdown formatında olsun; H2/H3 başlıklar, kısa paragraflar ve gerektiğinde madde listeleri kullan.',
    'Yanıtı SADECE aşağıdaki şemaya uygun geçerli bir JSON nesnesi olarak döndür:',
    '{"title":"...","slug":"...","excerpt":"...","content":"...","tags":["..."],"metaTitle":"...","metaDescription":"..."}',
    'slug alanı Türkçe karakter içermeyen, küçük harfli ve tireli olmalı. metaDescription en fazla 160 karakter olsun.',
  ].join('\n');

  const user = [
    `Üretilecek içerik türü: ${typeLabel}.`,
    `Konu: ${input.topic}.`,
    input.keywords ? `Anahtar kelimeler: ${input.keywords}.` : '',
    input.tone ? `Ton: ${input.tone}.` : 'Ton: profesyonel, güven veren, sade ve ikna edici.',
    input.audience ? `Hedef kitle notu: ${input.audience}.` : '',
    `Uzunluk: ${lengthLabel}.`,
    recentText,
  ]
    .filter(Boolean)
    .join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

function asString(value: unknown, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function stripCodeFence(value: string) {
  return value
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function normalizeResult(parsed: Record<string, unknown>, fallbackContent: string, topic: string): AiGenerateResult {
  const title = asString(parsed.title, topic);
  const slug = asString(parsed.slug) || slugify(title);
  const tags = Array.isArray(parsed.tags)
    ? parsed.tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 12)
    : asString(parsed.tags)
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
        .slice(0, 12);

  return {
    title,
    slug,
    excerpt: asString(parsed.excerpt, asString(parsed.metaDescription)),
    content: asString(parsed.content, fallbackContent),
    tags,
    metaTitle: asString(parsed.metaTitle, title),
    metaDescription: asString(parsed.metaDescription, asString(parsed.excerpt)).slice(0, 320),
  };
}

async function callOpenRouter(
  input: AiGenerateInput,
  model: string,
  config: ReturnType<typeof getAiConfig>,
  apiKey: string
): Promise<AiGenerateResult> {
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL?.trim() || process.env.PUBLIC_SITE_URL?.trim() || 'https://okliva.com.tr',
      'X-Title': process.env.OPENROUTER_APP_NAME?.trim() || 'Okliva',
    },
    body: JSON.stringify({
      model,
      messages: buildMessages(input),
      temperature: 0.8,
      max_tokens: 8192,
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(180000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`OpenRouter hata döndürdü (${response.status}): ${detail.slice(0, 500)}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = payload.choices?.[0]?.message?.content?.trim() || '';
  if (!raw) throw new Error('OpenRouter boş yanıt döndürdü');

  const text = stripCodeFence(raw);
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return normalizeResult(parsed, text, input.topic);
  } catch {
    return normalizeResult({ title: input.topic, content: text }, text, input.topic);
  }
}

export async function generateMarketingContent(input: AiGenerateInput): Promise<AiGenerateResult> {
  const config = getAiConfig();
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!config.configured || !apiKey) {
    const error = new Error('AI içerik üretimi için OPENROUTER_API_KEY tanımlanmalıdır');
    (error as Error & { statusCode?: number }).statusCode = 503;
    throw error;
  }

  const models = Array.from(new Set([config.model, config.fallbackModel].filter(Boolean)));
  let lastError: unknown;

  for (const model of models) {
    try {
      return await callOpenRouter(input, model, config, apiKey);
    } catch (error) {
      lastError = error;
      console.error(`[ai] OpenRouter modeli başarısız (${model}):`, error instanceof Error ? error.message : error);
    }
  }

  const message = lastError instanceof Error ? lastError.message : 'Bilinmeyen AI hatası';
  const error = new Error(`AI servisi yanıt veremedi: ${message}`);
  (error as Error & { statusCode?: number }).statusCode = 502;
  throw error;
}
