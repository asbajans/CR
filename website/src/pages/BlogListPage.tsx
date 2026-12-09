import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import SiteLayout from '../components/SiteLayout';
import BlogCard from '../components/BlogCard';
import { publicApi } from '../lib/api';

const PAGE_SIZE = 9;

export default function BlogListPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');

  const blogQuery = useQuery({
    queryKey: ['public-blog', page, q],
    queryFn: () => publicApi.blog({ page, pageSize: PAGE_SIZE, q: q || undefined }),
  });

  useEffect(() => {
    document.title = 'Blog — Okliva';
  }, []);

  useEffect(() => {
    setPage(1);
  }, [q]);

  const posts = blogQuery.data?.data ?? [];
  const pagination = blogQuery.data?.pagination;

  return (
    <SiteLayout>
      <section className="relative pb-10 pt-32">
        <div className="pointer-events-none absolute inset-0 grid-bg" />
        <div className="relative mx-auto max-w-6xl px-6 text-center">
          <span className="text-sm font-semibold tracking-widest text-accent">BLOG</span>
          <h1 className="mt-4 text-5xl font-bold tracking-tight md:text-6xl">
            Klinik büyümesi için <span className="text-gradient">içerikler</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">
            Diş klinizi pazarlaması, hasta deneyimi ve klinik yönetimi üzerine güncel yazılar.
          </p>
          <form
            className="mx-auto mt-8 flex max-w-md items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setQ(searchInput.trim());
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Yazılarda ara…"
                className="field pl-11"
              />
            </div>
            <button type="submit" className="btn-primary shrink-0">
              Ara
            </button>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        {blogQuery.isLoading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-80 animate-pulse rounded-2xl bg-secondary/60" />
            ))}
          </div>
        ) : blogQuery.isError ? (
          <div className="rounded-2xl glass p-8 text-center text-sm text-muted-foreground">
            Yazılar yüklenemedi. Lütfen daha sonra tekrar deneyin.
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl glass p-10 text-center">
            <p className="text-muted-foreground">
              {q ? `“${q}” için sonuç bulunamadı.` : 'Henüz yayınlanmış bir yazı yok.'}
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <BlogCard key={post.id} post={post} />
              ))}
            </div>
            {pagination && pagination.totalPages > 1 ? (
              <div className="mt-10 flex items-center justify-center gap-4 text-sm">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  <ArrowLeft className="h-4 w-4" /> Önceki
                </button>
                <span className="text-muted-foreground">
                  {pagination.page} / {pagination.totalPages}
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
          </>
        )}
      </section>
    </SiteLayout>
  );
}
