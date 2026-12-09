export type AiContentType = 'BLOG' | 'SOCIAL' | 'GENERAL';

export type AiGenerateInput = {
  type: AiContentType;
  topic: string;
  keywords?: string;
  tone?: string;
  audience?: string;
  length?: 'SHORT' | 'MEDIUM' | 'LONG';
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

export function isAiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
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

function buildPrompt(input: AiGenerateInput) {
  const typeLabel =
    input.type === 'BLOG'
      ? 'blog yazısı'
      : input.type === 'SOCIAL'
        ? 'sosyal medya içeriği (Instagram/Facebook gönderisi)'
        : 'web sitesi içeriği';
  const lengthLabel =
    input.length === 'SHORT' ? 'kısa (yaklaşık 300 kelime)' : input.length === 'LONG' ? 'uzun ve kapsamlı (1200+ kelime)' : 'orta uzunlukta (600-800 kelime)';

  return [
    'Sen Okliva adlı diş klinikleri için geliştirilen CRM ve pazarlama yazılımının içerik üreticisisin.',
    'Okliva; Meta/Google reklam entegrasyonu, akıllı randevu, WhatsApp hatırlatma, ortak mesajlaşma gelen kutusu, hasta yönetimi, finans/tahsilat, raporlama ve AI analiz özellikleri sunar.',
    'Hedef kitle diş kliniği sahipleri, klinik yöneticileri ve diş hekimleridir.',
    `Üretilecek içerik türü: ${typeLabel}.`,
    `Konu: ${input.topic}.`,
    input.keywords ? `Anahtar kelimeler: ${input.keywords}.` : '',
    input.tone ? `Ton: ${input.tone}.` : 'Ton: profesyonel, güven veren, sade ve ikna edici.',
    input.audience ? `Hedef kitle notu: ${input.audience}.` : '',
    `Uzunluk: ${lengthLabel}.`,
    'Türkçe yaz. Tıbbi tanı koyma, tedavi garantisi verme ve kesin fiyat taahhüdü verme.',
    'İçerik Markdown formatında olsun; H2/H3 başlıklar, kısa paragraflar ve gerektiğinde madde listeleri kullan.',
    'Yanıtı SADECE aşağıdaki şemaya uygun geçerli bir JSON nesnesi olarak döndür:',
    '{"title":"...","slug":"...","excerpt":"...","content":"...","tags":["..."],"metaTitle":"...","metaDescription":"..."}',
    'slug alanı Türkçe karakter içermeyen, küçük harfli ve tireli olmalı. metaDescription en fazla 160 karakter olsun.',
  ]
    .filter(Boolean)
    .join('\n');
}

function asString(value: unknown, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export async function generateMarketingContent(input: AiGenerateInput): Promise<AiGenerateResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const error = new Error('AI içerik üretimi için GEMINI_API_KEY tanımlanmalıdır');
    (error as Error & { statusCode?: number }).statusCode = 503;
    throw error;
  }

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: buildPrompt(input) }] }],
      generationConfig: {
        temperature: 0.85,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const error = new Error(`AI servisi hata döndürdü (${response.status}): ${detail.slice(0, 500)}`);
    (error as Error & { statusCode?: number }).statusCode = 502;
    throw error;
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = (payload.candidates?.[0]?.content?.parts || [])
    .map((part) => part.text || '')
    .join('')
    .trim();

  if (!text) {
    const error = new Error('AI servisi boş yanıt döndürdü');
    (error as Error & { statusCode?: number }).statusCode = 502;
    throw error;
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    parsed = { title: input.topic, content: text };
  }

  const title = asString(parsed.title, input.topic);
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
    content: asString(parsed.content),
    tags,
    metaTitle: asString(parsed.metaTitle, title),
    metaDescription: asString(parsed.metaDescription, asString(parsed.excerpt)).slice(0, 320),
  };
}
