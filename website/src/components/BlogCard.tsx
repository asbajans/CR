import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { BlogPostSummary } from '../types';
import { formatDate } from '../lib/format';

export default function BlogCard({ post }: { post: BlogPostSummary }) {
  return (
    <Link
      to={`/blog/${post.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl glass transition hover:-translate-y-1 hover:glow"
    >
      <div className="h-44 overflow-hidden">
        {post.coverImageUrl ? (
          <img
            src={post.coverImageUrl}
            alt={post.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/20 via-secondary to-accent/10 p-6 text-center">
            <span className="font-display text-lg font-bold text-foreground/90">{post.title}</span>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{formatDate(post.publishedAt)}</span>
          {post.tags.slice(0, 2).map((tag) => (
            <span key={tag} className="rounded-full bg-secondary px-2 py-0.5">
              {tag}
            </span>
          ))}
        </div>
        <h3 className="mt-3 text-xl font-semibold leading-snug">{post.title}</h3>
        {post.excerpt ? <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{post.excerpt}</p> : null}
        <span className="mt-auto pt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">
          Devamını oku <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
