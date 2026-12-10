import { ExternalLink } from 'lucide-react';
import type { Reference } from '../types';

function referenceLabel(reference: Reference) {
  if (reference.name) return reference.name;
  try {
    return new URL(reference.url || '').hostname.replace(/^www\./, '') || 'Referans';
  } catch {
    return 'Referans';
  }
}

export default function ReferenceCard({ reference }: { reference: Reference }) {
  const label = referenceLabel(reference);
  const details = [reference.title, reference.company].filter(Boolean).join(' · ');

  const body = (
    <>
      {reference.imageUrl ? (
        <img
          src={reference.imageUrl}
          alt={label}
          className="h-16 max-w-[200px] object-contain"
          loading="lazy"
        />
      ) : (
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 font-display text-xl font-bold text-primary">
          {label.slice(0, 1).toUpperCase()}
        </div>
      )}
      {reference.name || details ? (
        <div className="text-center">
          {reference.name ? <div className="font-display text-sm font-semibold">{reference.name}</div> : null}
          {details ? <div className="mt-0.5 text-xs text-muted-foreground">{details}</div> : null}
        </div>
      ) : null}
      {reference.quote ? (
        <p className="text-center text-sm leading-relaxed text-muted-foreground">“{reference.quote}”</p>
      ) : null}
      {reference.url ? (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
          Siteyi ziyaret et <ExternalLink className="h-3 w-3" />
        </span>
      ) : null}
    </>
  );

  return (
    <article className="flex h-full flex-col rounded-2xl glass p-6 transition hover:-translate-y-1 hover:glow">
      {reference.url ? (
        <a
          href={reference.url}
          target="_blank"
          rel="noreferrer"
          className="flex flex-1 flex-col items-center justify-center gap-3"
        >
          {body}
        </a>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3">{body}</div>
      )}
    </article>
  );
}
