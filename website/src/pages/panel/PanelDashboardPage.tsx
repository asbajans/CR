import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bot, FileText, Plus, Quote, Sparkles, Star } from 'lucide-react';
import { contentApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate } from '../../lib/format';

function StatCard({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="rounded-2xl glass p-5">
      <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="mt-2 font-display text-3xl font-bold">{value}</div>
      {hint ? <div className="mt-1 text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

export default function PanelDashboardPage() {
  const { user } = useAuth();
  const blogQuery = useQuery({
    queryKey: ['panel-blog', 'dashboard'],
    queryFn: () => contentApi.blogList({ pageSize: 100 }),
  });
  const referencesQuery = useQuery({ queryKey: ['panel-references'], queryFn: contentApi.references });
  const aiStatusQuery = useQuery({ queryKey: ['panel-ai-status'], queryFn: contentApi.aiStatus });

  const posts = blogQuery.data?.data ?? [];
  const references = referencesQuery.data ?? [];
  const published = posts.filter((post) => post.status === 'PUBLISHED').length;
  const drafts = posts.filter((post) => post.status === 'DRAFT').length;
  const aiStatus = aiStatusQuery.data;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold">Merhaba, {user?.name?.split(' ')[0] || 'Yönetici'}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sitenizin içeriklerini buradan yönetebilirsiniz.</p>
        </div>
        <Link to="/panel/blog/new" className="btn-primary">
          <Plus className="h-4 w-4" /> Yeni Yazı
        </Link>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Toplam yazı" value={blogQuery.isLoading ? '…' : posts.length} />
        <StatCard label="Yayında" value={blogQuery.isLoading ? '…' : published} />
        <StatCard label="Taslak" value={blogQuery.isLoading ? '…' : drafts} />
        <StatCard label="Referans" value={referencesQuery.isLoading ? '…' : references.length} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl glass p-6 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Son güncellenen yazılar</h2>
            <Link to="/panel/blog" className="text-sm font-semibold text-primary">
              Tümü
            </Link>
          </div>
          <div className="mt-4 divide-y divide-border">
            {posts.slice(0, 5).map((post) => (
              <Link
                key={post.id}
                to={`/panel/blog/${post.id}`}
                className="flex items-center justify-between gap-4 py-3 transition hover:text-primary"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{post.title}</div>
                  <div className="text-xs text-muted-foreground">{formatDate(post.updatedAt)}</div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    post.status === 'PUBLISHED'
                      ? 'bg-primary/15 text-primary'
                      : 'bg-secondary text-muted-foreground'
                  }`}
                >
                  {post.status === 'PUBLISHED' ? 'Yayında' : 'Taslak'}
                </span>
              </Link>
            ))}
            {!blogQuery.isLoading && posts.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">Henüz yazı yok.</div>
            ) : null}
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl glass p-6">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Bot className="h-4 w-4 text-primary" /> AI Durumu
            </div>
            {aiStatusQuery.isLoading ? (
              <p className="mt-3 text-sm text-muted-foreground">Kontrol ediliyor…</p>
            ) : aiStatus?.configured ? (
              <>
                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
                  <Sparkles className="h-3 w-3" /> Hazır
                </span>
                <p className="mt-3 text-xs text-muted-foreground">Model: {aiStatus.model}</p>
              </>
            ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  OPENROUTER_API_KEY tanımlanmadan AI içerik üretimi kullanılamaz.
                </p>
            )}
            <Link to="/panel/ai" className="btn-secondary mt-4 w-full !py-2 text-xs">
              AI Studio <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-2xl glass p-6">
            <h2 className="text-sm font-semibold">Hızlı işlemler</h2>
            <div className="mt-4 flex flex-col gap-2 text-sm">
              <Link to="/panel/blog/new" className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 transition hover:border-primary/40 hover:text-primary">
                <FileText className="h-4 w-4" /> Blog yazısı oluştur
              </Link>
              <Link to="/panel/deneyimler" className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 transition hover:border-primary/40 hover:text-primary">
                <Star className="h-4 w-4" /> Deneyim ekle
              </Link>
              <Link to="/panel/referanslar" className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 transition hover:border-primary/40 hover:text-primary">
                <Quote className="h-4 w-4" /> Referans ekle
              </Link>
              <Link to="/panel/ai" className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 transition hover:border-primary/40 hover:text-primary">
                <Sparkles className="h-4 w-4" /> AI ile içerik üret
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
