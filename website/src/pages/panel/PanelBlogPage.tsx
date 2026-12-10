import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiErrorMessage, contentApi } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { BlogPost, BlogTopic, BlogTopicStatus } from '../../types';

const PAGE_SIZE = 20;

const TOPIC_STATUS: Record<BlogTopicStatus, { label: string; className: string }> = {
  QUEUED: { label: 'Sırada', className: 'bg-secondary text-muted-foreground' },
  SCHEDULED: { label: 'Zamanlandı', className: 'bg-amber-500/15 text-amber-300' },
  GENERATING: { label: 'Üretiliyor', className: 'bg-primary/15 text-primary' },
  PUBLISHED: { label: 'Yayınlandı', className: 'bg-emerald-500/15 text-emerald-300' },
  FAILED: { label: 'Hata', className: 'bg-destructive/15 text-destructive' },
};

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
}

function TopicStatusBadge({ status }: { status: BlogTopicStatus }) {
  const config = TOPIC_STATUS[status];
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${config.className}`}>
      {config.label}
    </span>
  );
}

function MiniFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-secondary/30 px-3 py-2">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-0.5 truncate text-xs font-medium">{value}</div>
    </div>
  );
}

export default function PanelBlogPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [topicDraft, setTopicDraft] = useState('');
  const [intervalDraft, setIntervalDraft] = useState('7');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const blogQuery = useQuery({
    queryKey: ['panel-blog', page, q, status],
    queryFn: () =>
      contentApi.blogList({ page, pageSize: PAGE_SIZE, q: q || undefined, status: status || undefined }),
    refetchInterval: 20000,
  });
  const automationQuery = useQuery({
    queryKey: ['panel-blog-automation'],
    queryFn: contentApi.blogAutomation,
  });
  const topicsQuery = useQuery({
    queryKey: ['panel-blog-topics'],
    queryFn: contentApi.blogTopics,
    refetchInterval: 10000,
  });
  const aiStatusQuery = useQuery({ queryKey: ['panel-ai-status'], queryFn: contentApi.aiStatus });

  const posts = blogQuery.data?.data ?? [];
  const pagination = blogQuery.data?.pagination;
  const automation = automationQuery.data;
  const topics = topicsQuery.data ?? [];
  const queuedCount = topics.filter((topic) => topic.status === 'QUEUED').length;
  const aiStatus = aiStatusQuery.data;

  useEffect(() => {
    if (automation) setIntervalDraft(String(automation.intervalDays));
  }, [automation]);

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['panel-blog'] }),
      queryClient.invalidateQueries({ queryKey: ['panel-blog-automation'] }),
      queryClient.invalidateQueries({ queryKey: ['panel-blog-topics'] }),
      queryClient.invalidateQueries({ queryKey: ['public-blog'] }),
    ]);
  };

  const saveAutomation = async (patch: { enabled?: boolean; intervalDays?: number }) => {
    setBusy('automation');
    setError('');
    setNotice('');
    try {
      await contentApi.blogAutomationUpdate(patch);
      await refreshAll();
      setNotice('Otomasyon ayarları kaydedildi.');
    } catch (automationError) {
      setError(apiErrorMessage(automationError));
    } finally {
      setBusy(null);
    }
  };

  const handleIntervalSave = () => {
    const days = Number(intervalDraft);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setError('Yayın aralığı 1 ile 365 gün arasında olmalıdır.');
      return;
    }
    void saveAutomation({ intervalDays: days });
  };

  const handleAddTopics = async () => {
    setError('');
    setNotice('');
    const lines = topicDraft
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length >= 4);
    if (lines.length === 0) {
      setError('Her satıra en az 4 karakterlik bir konu yazın.');
      return;
    }
    if (lines.length > 50) {
      setError('Tek seferde en fazla 50 konu eklenebilir.');
      return;
    }
    setBusy('topics');
    try {
      const result = await contentApi.blogTopicAdd(lines);
      setTopicDraft('');
      await refreshAll();
      setNotice(`${result.added} konu kuyruğa eklendi. Otomasyon açıksa sıradaki konu üretilmeye başlar.`);
    } catch (topicError) {
      setError(apiErrorMessage(topicError));
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateTopic = async (topic: BlogTopic) => {
    setBusy(`gen-${topic.id}`);
    setError('');
    setNotice('');
    try {
      await contentApi.blogTopicGenerate(topic.id);
      await refreshAll();
      setNotice('Konu üretime alındı. Durum birkaç dakika içinde güncellenecek.');
    } catch (topicError) {
      setError(apiErrorMessage(topicError));
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteTopic = async (topic: BlogTopic) => {
    if (!window.confirm(`“${topic.topic}” konusunu kuyruktan silmek istediğinize emin misiniz?`)) return;
    setBusy(`del-${topic.id}`);
    setError('');
    setNotice('');
    try {
      await contentApi.blogTopicDelete(topic.id);
      await refreshAll();
    } catch (topicError) {
      setError(apiErrorMessage(topicError));
    } finally {
      setBusy(null);
    }
  };

  const handleTick = async () => {
    setBusy('tick');
    setError('');
    setNotice('');
    try {
      const result = await contentApi.blogTick();
      await refreshAll();
      const messages: Record<string, string> = {
        queued: 'Sıradaki konu üretime alındı.',
        empty: 'Kuyrukta bekleyen konu yok.',
        not_due: 'Sıradaki otomatik çalışma zamanı henüz gelmedi.',
        busy: 'Zaten üretim süren bir konu var.',
        disabled: 'Otomasyon kapalı.',
        raced: 'Konu başka bir işlem tarafından alındı.',
      };
      setNotice(messages[result.status] || 'Zamanlayıcı çalıştırıldı.');
    } catch (tickError) {
      setError(apiErrorMessage(tickError));
    } finally {
      setBusy(null);
    }
  };

  const handleTogglePost = async (post: BlogPost) => {
    setTogglingId(post.id);
    setError('');
    setNotice('');
    try {
      await contentApi.blogUpdate(post.id, {
        status: post.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED',
      });
      await refreshAll();
      setNotice(post.status === 'PUBLISHED' ? 'Yazı yayından kaldırıldı.' : 'Yazı yayınlandı.');
    } catch (toggleError) {
      setError(apiErrorMessage(toggleError));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`“${title}” yazısını kalıcı olarak silmek istediğinize emin misiniz?`)) return;
    setDeletingId(id);
    setError('');
    try {
      await contentApi.blogDelete(id);
      await refreshAll();
    } catch (deleteError) {
      setError(apiErrorMessage(deleteError));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
            <Sparkles className="h-3.5 w-3.5" /> AI blog editörü
          </div>
          <h1 className="mt-3 text-3xl font-bold">Blog Yönetimi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Konu kuyruğu, otomatik yayın aralığı ve yayınlanan yazıları tek ekrandan yönetin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/panel/blog/bulk" className="btn-secondary">
            <Upload className="h-4 w-4" /> Toplu Yükle
          </Link>
          <Link to="/panel/blog/new" className="btn-primary">
            <Plus className="h-4 w-4" /> Yeni Yazı
          </Link>
        </div>
      </div>

      {error ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      ) : null}
      {notice ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-primary">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
        </div>
      ) : null}
      {aiStatusQuery.isSuccess && !aiStatus?.configured ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> OpenRouter anahtarı tanımlı değil. AI üretimi
          için sunucu ortamına OPENROUTER_API_KEY ekleyin.
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl glass p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="h-4 w-4 text-primary" /> Otomatik yayın
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Kuyruktaki sıradaki konu, seçilen aralıkta bir otomatik üretilip yayınlanır.
              </p>
            </div>
            <button
              type="button"
              aria-pressed={automation?.enabled ?? false}
              disabled={!automation || busy === 'automation'}
              onClick={() => void saveAutomation({ enabled: !automation?.enabled })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                automation?.enabled ? 'bg-primary' : 'bg-secondary'
              } disabled:opacity-50`}
              title={automation?.enabled ? 'Otomasyonu kapat' : 'Otomasyonu aç'}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                  automation?.enabled ? 'left-[22px]' : 'left-0.5'
                }`}
              />
            </button>
          </div>

          <div className="mt-4 flex items-end gap-2">
            <label className="block max-w-[180px] flex-1 text-sm">
              <span className="mb-1.5 block text-xs text-muted-foreground">Yayın aralığı (gün)</span>
              <input
                type="number"
                min={1}
                max={365}
                value={intervalDraft}
                onChange={(event) => setIntervalDraft(event.target.value)}
                className="field"
              />
            </label>
            <button
              type="button"
              onClick={handleIntervalSave}
              disabled={!automation || busy === 'automation'}
              className="btn-primary !py-2.5 text-xs"
            >
              {busy === 'automation' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Kaydet
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <MiniFact label="Durum" value={automation?.enabled ? 'Açık' : 'Kapalı'} />
            <MiniFact label="Sıradaki" value={formatDateTime(automation?.nextRunAt)} />
            <MiniFact label="Son üretim" value={formatDateTime(automation?.lastRunAt)} />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span>
              {aiStatus?.configured
                ? `Model: ${aiStatus.model}`
                : 'AI sağlayıcısı: OpenRouter (anahtar bekleniyor)'}
            </span>
            <button
              type="button"
              onClick={handleTick}
              disabled={busy === 'tick'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 font-semibold transition hover:border-primary/50 hover:text-primary disabled:opacity-50"
            >
              {busy === 'tick' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
              Zamanlayıcıyı çalıştır
            </button>
          </div>
        </section>

        <section className="rounded-2xl glass p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <FileText className="h-4 w-4 text-primary" /> Konu kuyruğu
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Her satıra bir konu yazın. Konular sırayla işlenir.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
              <Clock className="h-3 w-3" /> {queuedCount} sırada
            </span>
          </div>
          <textarea
            value={topicDraft}
            onChange={(event) => setTopicDraft(event.target.value)}
            rows={5}
            placeholder={'Örn. Diş kliniğinde WhatsApp randevu hatırlatma\nYeni hasta kazanımında Meta reklamlarının rolü'}
            className="field mt-3 resize-y"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleAddTopics}
              disabled={busy === 'topics'}
              className="btn-primary !py-2 text-xs"
            >
              {busy === 'topics' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Kuyruğa ekle
            </button>
            <span className="text-[11px] text-muted-foreground">Tek seferde en fazla 50 konu</span>
          </div>
        </section>
      </div>

      <section className="mt-6 overflow-hidden rounded-2xl glass">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">Konular</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Kuyruk durumu ve üretim sonuçları.</p>
          </div>
          <button
            type="button"
            onClick={() => void topicsQuery.refetch()}
            disabled={topicsQuery.isFetching}
            className="rounded-lg border border-border p-2 text-muted-foreground transition hover:text-primary disabled:opacity-50"
            title="Yenile"
          >
            <RefreshCw className={`h-4 w-4 ${topicsQuery.isFetching ? 'animate-spin' : ''}`} />
          </button>
        </div>
        {topicsQuery.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-xl bg-secondary/70" />
            ))}
          </div>
        ) : topics.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Henüz konu yok. Yukarıdaki alandan ilk konuyu ekleyin.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-sm">
              <thead className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-semibold">Konu</th>
                  <th className="px-3 py-3 font-semibold">Durum</th>
                  <th className="px-3 py-3 font-semibold">Yayın</th>
                  <th className="px-3 py-3 font-semibold">Hata</th>
                  <th className="px-5 py-3 text-right font-semibold">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {topics.map((topic) => (
                  <tr key={topic.id} className="align-top">
                    <td className="px-5 py-3">
                      <div className="font-medium">{topic.topic}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">Eklendi: {formatDateTime(topic.createdAt)}</div>
                    </td>
                    <td className="px-3 py-3">
                      <TopicStatusBadge status={topic.status} />
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {topic.post ? (
                        <a
                          href={`/blog/${topic.post.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          /blog/{topic.post.slug} <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground">{formatDateTime(topic.publishedAt)}</span>
                      )}
                    </td>
                    <td className="max-w-[220px] px-3 py-3 text-xs text-destructive" title={topic.error || undefined}>
                      <span className="line-clamp-3">{topic.error || '—'}</span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {topic.status !== 'PUBLISHED' && topic.status !== 'GENERATING' ? (
                          <button
                            type="button"
                            onClick={() => void handleGenerateTopic(topic)}
                            disabled={busy === `gen-${topic.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold transition hover:border-primary/50 hover:text-primary disabled:opacity-50"
                          >
                            {busy === `gen-${topic.id}` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                            Şimdi üret
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => void handleDeleteTopic(topic)}
                          disabled={busy === `del-${topic.id}` || topic.status === 'GENERATING'}
                          className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-destructive/50 hover:text-destructive disabled:opacity-50"
                          title="Konuyu sil"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-xl font-bold">Yayınlanan yazılar</h2>
            <p className="mt-1 text-sm text-muted-foreground">Yazıları düzenleyin, yayın durumunu değiştirin veya silin.</p>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 rounded-2xl glass p-4 md:flex-row md:items-center">
          <form
            className="relative flex-1"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setQ(searchInput.trim());
            }}
          >
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Başlık veya slug ara…"
              className="field pl-11"
            />
          </form>
          <div className="flex items-center gap-2">
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="field !w-auto"
            >
              <option value="">Tüm durumlar</option>
              <option value="PUBLISHED">Yayında</option>
              <option value="DRAFT">Taslak</option>
            </select>
            <button
              type="button"
              className="btn-secondary !px-4 !py-2.5 text-xs"
              onClick={() => {
                setPage(1);
                setQ(searchInput.trim());
              }}
            >
              Ara
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl glass">
          {blogQuery.isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-14 animate-pulse rounded-xl bg-secondary/70" />
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">Bu filtreye uygun yazı bulunamadı.</div>
          ) : (
            <div className="divide-y divide-border">
              {posts.map((post) => (
                <div key={post.id} className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 flex-1">
                    <Link to={`/panel/blog/${post.id}`} className="truncate font-semibold hover:text-primary">
                      {post.title}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          post.status === 'PUBLISHED' ? 'bg-primary/15 text-primary' : 'bg-secondary text-foreground/70'
                        }`}
                      >
                        {post.status === 'PUBLISHED' ? 'Yayında' : 'Taslak'}
                      </span>
                      <span>/blog/{post.slug}</span>
                      <span>· Güncellendi: {formatDate(post.updatedAt)}</span>
                      {post.aiGenerated ? <span className="text-accent">· AI</span> : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {post.status === 'PUBLISHED' ? (
                      <a
                        href={`/blog/${post.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-border p-2 text-muted-foreground transition hover:text-primary"
                        title="Sitede görüntüle"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleTogglePost(post)}
                      disabled={togglingId === post.id}
                      className="rounded-lg border border-border p-2 text-muted-foreground transition hover:text-primary disabled:opacity-50"
                      title={post.status === 'PUBLISHED' ? 'Yayından kaldır' : 'Yayınla'}
                    >
                      {togglingId === post.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : post.status === 'PUBLISHED' ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                    <Link
                      to={`/panel/blog/${post.id}`}
                      className="rounded-lg border border-border p-2 text-muted-foreground transition hover:text-primary"
                      title="Düzenle"
                    >
                      <Pencil className="h-4 w-4" />
                    </Link>
                    <button
                      type="button"
                      disabled={deletingId === post.id}
                      onClick={() => void handleDelete(post.id, post.title)}
                      className="rounded-lg border border-border p-2 text-muted-foreground transition hover:border-destructive/50 hover:text-destructive disabled:opacity-50"
                      title="Sil"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {pagination && pagination.totalPages > 1 ? (
          <div className="mt-6 flex items-center justify-center gap-4 text-sm">
            <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
              <ArrowLeft className="h-4 w-4" /> Önceki
            </button>
            <span className="text-muted-foreground">
              {pagination.page} / {pagination.totalPages} · {pagination.total} yazı
            </span>
            <button
              type="button"
              className="btn-secondary"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              Sonraki <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
