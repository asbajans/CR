import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowLeft, CalendarDays, Clock, User } from 'lucide-react';
import SiteLayout from '../components/SiteLayout';
import BlogCard from '../components/BlogCard';
import { publicApi } from '../lib/api';
import { formatDate, readingTime } from '../lib/format';

function setMetaDescription(content: string) {
  let element = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!element) {
    element = document.createElement('meta');
    element.name = 'description';
    document.head.appendChild(element);
  }
  element.content = content;
}

export default function BlogPostPage() {
  const { slug = '' } = useParams();
  const postQuery = useQuery({
    queryKey: ['public-blog-post', slug],
    queryFn: () => publicApi.blogPost(slug),
    enabled: Boolean(slug),
    retry: 0,
  });

  const post = postQuery.data;

  useEffect(() => {
    if (!post) return;
    document.title = post.metaTitle || `${post.title} — Okliva Blog`;
    setMetaDescription(post.metaDescription || post.excerpt || 'Okliva blog yazısı');
  }, [post]);

  return (
    <SiteLayout>
      <section className="relative pb-12 pt-32">
        <div className="pointer-events-none absolute inset-0 grid-bg" />
        <div className="relative mx-auto max-w-3xl px-6">
          <Link to="/blog" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Tüm yazılar
          </Link>
          {postQuery.isLoading ? (
            <div className="mt-8 space-y-4">
              <div className="h-6 w-40 animate-pulse rounded bg-secondary" />
              <div className="h-14 w-full animate-pulse rounded bg-secondary" />
              <div className="h-64 w-full animate-pulse rounded-2xl bg-secondary/70" />
            </div>
          ) : postQuery.isError || !post ? (
            <div className="mt-12 rounded-2xl glass p-10 text-center">
              <h1 className="text-2xl font-bold">Yazı bulunamadı</h1>
              <p className="mt-2 text-sm text-muted-foreground">Bu yazı kaldırılmış veya yayından çıkarılmış olabilir.</p>
              <Link to="/blog" className="btn-primary mt-6">
                Blog’a dön
              </Link>
            </div>
          ) : (
            <>
              <div className="mt-6 flex flex-wrap items-center gap-2">
                {post.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-secondary px-3 py-1 text-xs text-accent">
                    {tag}
                  </span>
                ))}
              </div>
              <h1 className="mt-4 text-4xl font-bold leading-tight md:text-5xl">{post.title}</h1>
              <div className="mt-5 flex flex-wrap items-center gap-5 text-sm text-muted-foreground">
                {post.authorName ? (
                  <span className="inline-flex items-center gap-2">
                    <User className="h-4 w-4" /> {post.authorName}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-2">
                  <CalendarDays className="h-4 w-4" /> {formatDate(post.publishedAt)}
                </span>
                <span className="inline-flex items-center gap-2">
                  <Clock className="h-4 w-4" /> {readingTime(post.content)} dk okuma
                </span>
              </div>
            </>
          )}
        </div>
      </section>

      {post ? (
        <section className="mx-auto max-w-3xl px-6 pb-16">
          {post.coverImageUrl ? (
            <img src={post.coverImageUrl} alt={post.title} className="mb-10 w-full rounded-2xl object-cover" />
          ) : null}
          <article className="prose prose-invert max-w-none prose-headings:font-display prose-headings:tracking-tight prose-a:text-primary prose-strong:text-foreground prose-img:rounded-2xl prose-li:marker:text-primary">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content}</ReactMarkdown>
          </article>
        </section>
      ) : null}

      {post?.related && post.related.length > 0 ? (
        <section className="mx-auto max-w-6xl px-6 pb-24">
          <h2 className="text-3xl font-bold">İlgili yazılar</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {post.related.map((related) => (
              <BlogCard key={related.id} post={related} />
            ))}
          </div>
        </section>
      ) : null}
    </SiteLayout>
  );
}
