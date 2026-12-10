import { BadgeCheck, Star } from 'lucide-react';
import { cx, formatDate } from '../lib/format';
import type { Testimonial } from '../types';

const avatarColors = [
  'bg-primary/15 text-primary',
  'bg-accent/15 text-accent',
  'bg-amber-400/15 text-amber-600',
  'bg-emerald-400/15 text-emerald-600',
  'bg-sky-400/15 text-sky-600',
  'bg-rose-400/15 text-rose-600',
];

export function StarRating({ rating, className }: { rating: number; className?: string }) {
  const rounded = Math.round(rating);
  return (
    <div
      className={cx('flex items-center gap-0.5', className)}
      role="img"
      aria-label={`${rating.toFixed(1)} / 5 puan`}
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className={cx(
            'h-4 w-4',
            index < rounded ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/30'
          )}
        />
      ))}
    </div>
  );
}

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

export default function TestimonialCard({ testimonial }: { testimonial: Testimonial }) {
  const details = [testimonial.title, testimonial.clinic].filter(Boolean).join(' · ');
  const color = avatarColors[testimonial.name.length % avatarColors.length];

  return (
    <article className="flex h-full flex-col rounded-2xl glass p-6 transition hover:-translate-y-1 hover:glow">
      <div className="flex items-center gap-3">
        {testimonial.avatarUrl ? (
          <img
            src={testimonial.avatarUrl}
            alt={testimonial.name}
            className="h-12 w-12 shrink-0 rounded-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className={cx('flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold', color)}>
            {initials(testimonial.name)}
          </div>
        )}
        <div className="min-w-0">
          <div className="truncate font-display text-sm font-semibold">{testimonial.name}</div>
          <div className="truncate text-xs text-muted-foreground">{details || 'Okliva kullanıcısı'}</div>
        </div>
      </div>
      <StarRating rating={testimonial.rating} className="mt-4" />
      <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">{testimonial.content}</p>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-border/70 pt-4 text-xs text-muted-foreground">
        <span>{formatDate(testimonial.reviewedAt)}</span>
        <span className="inline-flex items-center gap-1 text-primary">
          <BadgeCheck className="h-3.5 w-3.5" /> Klinik deneyimi
        </span>
      </div>
    </article>
  );
}
