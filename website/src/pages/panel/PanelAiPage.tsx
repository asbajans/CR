import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, FileText, Loader2, Sparkles, Wand2 } from 'lucide-react';
import { apiErrorMessage, contentApi } from '../../lib/api';
import type { AiGenerateResult } from '../../types';

const AI_DRAFT_KEY = 'okliva_ai_draft';

const typeOptions: Array<{ value: 'BLOG' | 'SOCIAL' | 'GENERAL'; label: string; hint: string }> = [
  { value: 'BLOG', label: 'Blog yazısı', hint: 'SEO uyumlu, başlık ve meta alanlarıyla birlikte' },
  { value: 'SOCIAL', label: 'Sosyal medya', hint: 'Instagram / Facebook gönderisi' },
  { value: 'GENERAL', label: 'Genel metin', hint: 'Web sitesi veya tanıtım metni' },
];

export default function PanelAiPage() {
  const navigate = useNavigate();
  const [type, setType] = useState<'BLOG' | 'SOCIAL' | 'GENERAL'>('BLOG');
  const [topic, setTopic] = useState('');
  const [keywords, setKeywords] = useState('');
  const [tone, setTone] = useState('profesyonel ve güven veren');
  const [audience, setAudience] = useState('');
  const [length, setLength] = useState<'SHORT' | 'MEDIUM' | 'LONG'>('MEDIUM');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AiGenerateResult | null>(null);
  const [copied, setCopied] = useState('');

  const aiStatusQuery = useQuery({ queryKey: ['panel-ai-status'], queryFn: contentApi.aiStatus });
  const aiStatus = aiStatusQuery.data;

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(''), 2000);
    } catch {
      setError('Panoya kopyalama başarısız oldu.');
    }
  };

  const handleGenerate = async () => {
    setError('');
    if (topic.trim().length < 3) {
      setError('Lütfen en az 3 karakterlik bir konu girin.');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const generated = await contentApi.aiGenerate({
        type,
        topic: topic.trim(),
        keywords: keywords.trim() || undefined,
        tone: tone.trim() || undefined,
        audience: audience.trim() || undefined,
        length,
      });
      setResult(generated);
    } catch (generateError) {
      setError(apiErrorMessage(generateError));
    } finally {
      setLoading(false);
    }
  };

  const sendToBlogEditor = () => {
    if (!result) return;
    sessionStorage.setItem(AI_DRAFT_KEY, JSON.stringify(result));
    navigate('/panel/blog/new');
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <h1 className="text-3xl font-bold">AI Studio</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Blog, sosyal medya ve web içeriklerini yapay zekâ ile üretin.
        </p>
      </div>

      {aiStatusQuery.isSuccess && !aiStatus?.configured ? (
        <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          OPENROUTER_API_KEY tanımlı değil. Sunucu ortam değişkenlerine OpenRouter anahtarını ekleyin.
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="space-y-5 rounded-2xl glass p-6 lg:col-span-2">
          <div>
            <span className="mb-2 block text-sm font-medium">İçerik türü</span>
            <div className="grid gap-2">
              {typeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setType(option.value)}
                  className={`rounded-xl border px-4 py-3 text-left transition ${
                    type === option.value
                      ? 'border-primary/60 bg-primary/10'
                      : 'border-border bg-secondary/40 hover:border-primary/30'
                  }`}
                >
                  <div className="text-sm font-semibold">{option.label}</div>
                  <div className="text-xs text-muted-foreground">{option.hint}</div>
                </button>
              ))}
            </div>
          </div>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Konu *</span>
            <input
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="Örn. Diş kliniğinde hasta memnuniyetini artırma"
              className="field"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Anahtar kelimeler</span>
            <input
              value={keywords}
              onChange={(event) => setKeywords(event.target.value)}
              placeholder="randevu, hasta takibi"
              className="field"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Ton</span>
              <input value={tone} onChange={(event) => setTone(event.target.value)} className="field" />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Uzunluk</span>
              <select
                value={length}
                onChange={(event) => setLength(event.target.value as 'SHORT' | 'MEDIUM' | 'LONG')}
                className="field"
              >
                <option value="SHORT">Kısa</option>
                <option value="MEDIUM">Orta</option>
                <option value="LONG">Uzun</option>
              </select>
            </label>
          </div>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Hedef kitle notu</span>
            <input
              value={audience}
              onChange={(event) => setAudience(event.target.value)}
              placeholder="Örn. Yeni açılan klinik sahipleri"
              className="field"
            />
          </label>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <button type="button" onClick={handleGenerate} disabled={loading} className="btn-primary w-full">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            {loading ? 'Üretiliyor…' : 'İçerik Üret'}
          </button>
          {aiStatus?.configured ? (
            <p className="text-center text-xs text-muted-foreground">
              OpenRouter · Model: {aiStatus.model}
              {aiStatus.fallbackModel ? ` · Yedek: ${aiStatus.fallbackModel}` : ''}
            </p>
          ) : null}
        </div>

        <div className="rounded-2xl glass p-6 lg:col-span-3">
          {result ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">Sonuç</h2>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => copy('title', result.title)} className="btn-secondary !px-3 !py-1.5 text-xs">
                    {copied === 'title' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} Başlık
                  </button>
                  <button type="button" onClick={() => copy('content', result.content)} className="btn-secondary !px-3 !py-1.5 text-xs">
                    {copied === 'content' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} İçerik
                  </button>
                  <button type="button" onClick={sendToBlogEditor} className="btn-primary !px-3 !py-1.5 text-xs">
                    <FileText className="h-3.5 w-3.5" /> Blog taslağına aktar
                  </button>
                </div>
              </div>
              <div className="mt-5 space-y-4">
                <div>
                  <div className="text-xs uppercase tracking-widest text-muted-foreground">Başlık</div>
                  <div className="mt-1 font-display text-2xl font-bold">{result.title}</div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-widest text-muted-foreground">Özet</div>
                  <p className="mt-1 text-sm text-muted-foreground">{result.excerpt}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {result.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-accent">
                      {tag}
                    </span>
                  ))}
                </div>
                <div className="max-h-[520px] overflow-y-auto rounded-xl border border-border bg-secondary/30 p-5">
                  <article className="prose prose-invert max-w-none prose-headings:font-display prose-a:text-primary prose-li:marker:text-primary">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{result.content}</ReactMarkdown>
                  </article>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                {loading ? (
                  <Sparkles className="h-8 w-8 animate-pulse text-primary" />
                ) : (
                  <Sparkles className="h-8 w-8 text-primary/60" />
                )}
              </div>
              <p className="mt-4 max-w-xs text-sm text-muted-foreground">
                {loading
                  ? 'Yapay zekâ içeriğinizi hazırlıyor…'
                  : 'Formu doldurup “İçerik Üret” butonuna bastığınızda sonuç burada görünecek.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
