import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowLeft, Eye, Pencil, Save, Sparkles, Wand2 } from 'lucide-react';
import { apiErrorMessage, contentApi } from '../../lib/api';
import type { AiGenerateResult } from '../../types';

type FormState = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImageUrl: string;
  authorName: string;
  tags: string;
  metaTitle: string;
  metaDescription: string;
  status: 'DRAFT' | 'PUBLISHED';
  aiGenerated: boolean;
};

const emptyForm: FormState = {
  title: '',
  slug: '',
  excerpt: '',
  content: '',
  coverImageUrl: '',
  authorName: '',
  tags: '',
  metaTitle: '',
  metaDescription: '',
  status: 'DRAFT',
  aiGenerated: false,
};

const AI_DRAFT_KEY = 'okliva_ai_draft';

function slugify(value: string) {
  const map: Record<string, string> = {
    ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', İ: 'i',
    ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u',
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

export default function PanelBlogEditorPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<FormState>(emptyForm);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const initializedId = useRef<string | null>(null);

  const [aiTopic, setAiTopic] = useState('');
  const [aiKeywords, setAiKeywords] = useState('');
  const [aiTone, setAiTone] = useState('profesyonel ve güven veren');
  const [aiLength, setAiLength] = useState<'SHORT' | 'MEDIUM' | 'LONG'>('MEDIUM');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiMessage, setAiMessage] = useState('');

  const postQuery = useQuery({
    queryKey: ['panel-blog-post', id],
    queryFn: () => contentApi.blogGet(id!),
    enabled: Boolean(id),
    retry: 0,
  });

  useEffect(() => {
    if (postQuery.data && initializedId.current !== postQuery.data.id) {
      initializedId.current = postQuery.data.id;
      const post = postQuery.data;
      setForm({
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt || '',
        content: post.content,
        coverImageUrl: post.coverImageUrl || '',
        authorName: post.authorName || '',
        tags: post.tags.join(', '),
        metaTitle: post.metaTitle || '',
        metaDescription: post.metaDescription || '',
        status: post.status,
        aiGenerated: post.aiGenerated,
      });
    }
  }, [postQuery.data]);

  useEffect(() => {
    if (!isNew) return;
    const raw = sessionStorage.getItem(AI_DRAFT_KEY);
    if (!raw) return;
    sessionStorage.removeItem(AI_DRAFT_KEY);
    try {
      const draft = JSON.parse(raw) as AiGenerateResult;
      setForm((current) => ({
        ...current,
        title: draft.title || current.title,
        slug: draft.slug || current.slug,
        excerpt: draft.excerpt || current.excerpt,
        content: draft.content || current.content,
        tags: (draft.tags || []).join(', '),
        metaTitle: draft.metaTitle || current.metaTitle,
        metaDescription: draft.metaDescription || current.metaDescription,
        aiGenerated: true,
      }));
      setAiTopic(draft.title || '');
      setNotice('AI taslağı forma aktarıldı.');
    } catch {
      sessionStorage.removeItem(AI_DRAFT_KEY);
    }
  }, [isNew]);

  const update = (key: keyof FormState, value: string | boolean) => {
    setForm((current) => ({ ...current, [key]: value }) as FormState);
  };

  const handleGenerate = async () => {
    setAiError('');
    setAiMessage('');
    if (aiTopic.trim().length < 3) {
      setAiError('AI için en az 3 karakterlik bir konu girin.');
      return;
    }
    setAiLoading(true);
    try {
      const result = await contentApi.aiGenerate({
        type: 'BLOG',
        topic: aiTopic.trim(),
        keywords: aiKeywords.trim() || undefined,
        tone: aiTone.trim() || undefined,
        length: aiLength,
      });
      setForm((current) => ({
        ...current,
        title: result.title || current.title,
        slug: result.slug || current.slug,
        excerpt: result.excerpt || current.excerpt,
        content: result.content || current.content,
        tags: (result.tags || []).join(', '),
        metaTitle: result.metaTitle || current.metaTitle,
        metaDescription: result.metaDescription || current.metaDescription,
        aiGenerated: true,
      }));
      setAiMessage('AI içeriği forma aktarıldı. Kaydetmeden önce gözden geçirin.');
    } catch (generateError) {
      setAiError(apiErrorMessage(generateError));
    } finally {
      setAiLoading(false);
    }
  };

  const handleSave = async () => {
    setError('');
    setNotice('');
    if (form.title.trim().length < 3) {
      setError('Başlık en az 3 karakter olmalıdır.');
      return;
    }
    if (!form.content.trim()) {
      setError('İçerik boş olamaz.');
      return;
    }
    setSaving(true);
    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim() || undefined,
      excerpt: form.excerpt.trim() || null,
      content: form.content,
      coverImageUrl: form.coverImageUrl.trim() || null,
      status: form.status,
      authorName: form.authorName.trim() || null,
      tags: form.tags,
      metaTitle: form.metaTitle.trim() || null,
      metaDescription: form.metaDescription.trim() || null,
      aiGenerated: form.aiGenerated,
    };
    try {
      if (id) {
        await contentApi.blogUpdate(id, payload);
      } else {
        await contentApi.blogCreate(payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['panel-blog'] });
      await queryClient.invalidateQueries({ queryKey: ['public-blog'] });
      navigate('/panel/blog');
    } catch (saveError) {
      setError(apiErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  if (id && postQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-secondary" />
        <div className="h-96 animate-pulse rounded-2xl bg-secondary/60" />
      </div>
    );
  }

  if (id && postQuery.isError) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl glass p-10 text-center">
        <h1 className="text-xl font-bold">Yazı yüklenemedi</h1>
        <p className="mt-2 text-sm text-muted-foreground">{apiErrorMessage(postQuery.error)}</p>
        <Link to="/panel/blog" className="btn-secondary mt-6">
          Blog listesine dön
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link to="/panel/blog" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Blog yazıları
          </Link>
          <h1 className="mt-2 text-3xl font-bold">{isNew ? 'Yeni Blog Yazısı' : 'Yazıyı Düzenle'}</h1>
        </div>
        <button type="button" onClick={handleSave} disabled={saving} className="btn-primary">
          <Save className="h-4 w-4" /> {saving ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </div>

      {error ? (
        <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="mt-4 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-primary">
          {notice}
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-2xl glass p-5">
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Başlık</span>
              <input
                value={form.title}
                onChange={(event) => {
                  update('title', event.target.value);
                  if (isNew) update('slug', slugify(event.target.value));
                }}
                placeholder="Yazı başlığı"
                className="field !text-lg"
              />
            </label>
            <label className="mt-4 block text-sm">
              <span className="mb-1.5 block font-medium">Slug (URL)</span>
              <div className="flex gap-2">
                <input
                  value={form.slug}
                  onChange={(event) => update('slug', event.target.value)}
                  placeholder="otomatik-olusturulur"
                  className="field font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => update('slug', slugify(form.title))}
                  className="btn-secondary shrink-0 !px-4 !py-2 text-xs"
                >
                  Üret
                </button>
              </div>
            </label>
            <label className="mt-4 block text-sm">
              <span className="mb-1.5 block font-medium">Özet</span>
              <textarea
                value={form.excerpt}
                onChange={(event) => update('excerpt', event.target.value)}
                rows={3}
                placeholder="Kısa açıklama (liste ve SEO için)"
                className="field resize-y"
              />
            </label>
          </div>

          <div className="rounded-2xl glass p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-medium">İçerik</span>
              <div className="flex rounded-lg border border-border p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPreview(false)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
                    !preview ? 'bg-primary/15 text-primary' : 'text-muted-foreground'
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" /> Editör
                </button>
                <button
                  type="button"
                  onClick={() => setPreview(true)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
                    preview ? 'bg-primary/15 text-primary' : 'text-muted-foreground'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" /> Önizleme
                </button>
              </div>
            </div>
            {preview ? (
              <div className="min-h-[320px] rounded-xl border border-border bg-secondary/30 p-5">
                {form.content.trim() ? (
                  <article className="prose prose-invert max-w-none prose-headings:font-display prose-a:text-primary prose-li:marker:text-primary">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{form.content}</ReactMarkdown>
                  </article>
                ) : (
                  <p className="text-sm text-muted-foreground">Önizlenecek içerik yok.</p>
                )}
              </div>
            ) : (
              <textarea
                value={form.content}
                onChange={(event) => update('content', event.target.value)}
                rows={18}
                placeholder="Markdown formatında içerik yazın…"
                className="field resize-y font-mono text-sm"
              />
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Markdown desteklenir: ## başlık, **kalın**, - liste, [bağlantı](url).
            </p>
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl glass p-5">
            <h2 className="text-sm font-semibold">Yayın</h2>
            <label className="mt-4 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Durum</span>
              <select
                value={form.status}
                onChange={(event) => update('status', event.target.value)}
                className="field"
              >
                <option value="DRAFT">Taslak</option>
                <option value="PUBLISHED">Yayında</option>
              </select>
            </label>
            <label className="mt-3 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Yazar</span>
              <input
                value={form.authorName}
                onChange={(event) => update('authorName', event.target.value)}
                placeholder="Okliva"
                className="field"
              />
            </label>
            <label className="mt-3 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Etiketler (virgülle)</span>
              <input
                value={form.tags}
                onChange={(event) => update('tags', event.target.value)}
                placeholder="pazarlama, randevu"
                className="field"
              />
            </label>
            <label className="mt-3 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Kapak görseli URL</span>
              <input
                value={form.coverImageUrl}
                onChange={(event) => update('coverImageUrl', event.target.value)}
                placeholder="https://…"
                className="field"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-primary/30 glass p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-primary" /> AI ile Oluştur
            </h2>
            <label className="mt-4 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Konu</span>
              <input
                value={aiTopic}
                onChange={(event) => setAiTopic(event.target.value)}
                placeholder="Örn. Diş kliniğinde WhatsApp hatırlatma"
                className="field"
              />
            </label>
            <label className="mt-3 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Anahtar kelimeler</span>
              <input
                value={aiKeywords}
                onChange={(event) => setAiKeywords(event.target.value)}
                placeholder="randevu, hasta memnuniyeti"
                className="field"
              />
            </label>
            <label className="mt-3 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Ton</span>
              <input value={aiTone} onChange={(event) => setAiTone(event.target.value)} className="field" />
            </label>
            <label className="mt-3 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Uzunluk</span>
              <select
                value={aiLength}
                onChange={(event) => setAiLength(event.target.value as 'SHORT' | 'MEDIUM' | 'LONG')}
                className="field"
              >
                <option value="SHORT">Kısa (~300 kelime)</option>
                <option value="MEDIUM">Orta (~700 kelime)</option>
                <option value="LONG">Uzun (1200+ kelime)</option>
              </select>
            </label>
            {aiError ? <p className="mt-3 text-xs text-destructive">{aiError}</p> : null}
            {aiMessage ? <p className="mt-3 text-xs text-primary">{aiMessage}</p> : null}
            <button type="button" onClick={handleGenerate} disabled={aiLoading} className="btn-primary mt-4 w-full !py-2.5 text-xs">
              <Wand2 className="h-3.5 w-3.5" /> {aiLoading ? 'Üretiliyor…' : 'İçerik Üret'}
            </button>
            <p className="mt-2 text-[11px] text-muted-foreground">
              AI’nın ürettiği içeriği yayınlamadan önce mutlaka kontrol edin.
            </p>
          </div>

          <div className="rounded-2xl glass p-5">
            <h2 className="text-sm font-semibold">SEO</h2>
            <label className="mt-4 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Meta başlık</span>
              <input
                value={form.metaTitle}
                onChange={(event) => update('metaTitle', event.target.value)}
                placeholder="Boşsa yazı başlığı kullanılır"
                className="field"
              />
            </label>
            <label className="mt-3 block text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Meta açıklama</span>
              <textarea
                value={form.metaDescription}
                onChange={(event) => update('metaDescription', event.target.value)}
                rows={3}
                maxLength={320}
                placeholder="En fazla 160 karakter önerilir"
                className="field resize-y"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
