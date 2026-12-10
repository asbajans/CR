import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ExternalLink, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { apiErrorMessage, contentApi } from '../../lib/api';
import { formatDate } from '../../lib/format';

const PAGE_SIZE = 20;

export default function PanelBlogPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const blogQuery = useQuery({
    queryKey: ['panel-blog', page, q, status],
    queryFn: () =>
      contentApi.blogList({ page, pageSize: PAGE_SIZE, q: q || undefined, status: status || undefined }),
  });

  const posts = blogQuery.data?.data ?? [];
  const pagination = blogQuery.data?.pagination;

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`“${title}” yazısını kalıcı olarak silmek istediğinize emin misiniz?`)) return;
    setDeletingId(id);
    try {
      await contentApi.blogDelete(id);
      await queryClient.invalidateQueries({ queryKey: ['panel-blog'] });
    } catch (error) {
      window.alert(apiErrorMessage(error));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold">Blog Yazıları</h1>
          <p className="mt-1 text-sm text-muted-foreground">Yazılarınızı oluşturun, düzenleyin ve yayınlayın.</p>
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

      <div className="mt-6 flex flex-col gap-3 rounded-2xl glass p-4 md:flex-row md:items-center">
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

      <div className="mt-6 overflow-hidden rounded-2xl glass">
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
                    onClick={() => handleDelete(post.id, post.title)}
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
    </div>
  );
}
