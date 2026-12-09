import { Quote, Star } from 'lucide-react';
import type { Reference } from '../types';

export default function ReferenceCard({ reference }: { reference: Reference }) {
  return (
    <article className="flex h-full flex-col rounded-2xl glass p-6 transition hover:-translate-y-1 hover:glow">
      <Quote className="h-7 w-7 text-primary" />
      <p className="mt-4 flex-1 text-sm leading-relaxed text-muted-foreground">“{reference.quote}”</p>
      <div className="mt-5 flex items-center gap-3 border-t border-border pt-4">
        {reference.imageUrl ? (
          <img
            src={reference.imageUrl}
            alt={reference.name}
            className="h-11 w-11 rounded-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/15 font-display text-sm font-bold text-primary">
            {reference.name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-sm font-semibold">{reference.name}</div>
          <div className="truncate text-xs text-muted-foreground">
            {[reference.title, reference.company].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div className="flex shrink-0 gap-0.5">
          {Array.from({ length: 5 }).map((_, index) => (
            <Star
              key={index}
              className={`h-3.5 w-3.5 ${
                index < reference.rating ? 'fill-accent text-accent' : 'text-muted-foreground/40'
              }`}
            />
          ))}
        </div>
      </div>
    </article>
  );
}
