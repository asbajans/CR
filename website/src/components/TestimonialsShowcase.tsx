import { BadgeCheck } from 'lucide-react';
import TestimonialCard, { StarRating } from './TestimonialCard';
import type { Testimonial } from '../types';

type TestimonialsShowcaseProps = {
  testimonials: Testimonial[];
  loading?: boolean;
};

export default function TestimonialsShowcase({ testimonials, loading }: TestimonialsShowcaseProps) {
  if (loading) {
    return (
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-56 animate-pulse rounded-2xl bg-secondary/60" />
        ))}
      </div>
    );
  }

  if (testimonials.length === 0) {
    return (
      <div className="rounded-2xl glass p-8 text-center text-sm text-muted-foreground">
        Deneyimler yönetim panelinden eklendikçe burada listelenir.
      </div>
    );
  }

  const average = testimonials.reduce((sum, testimonial) => sum + testimonial.rating, 0) / testimonials.length;

  return (
    <div>
      <div className="rounded-2xl glass p-6">
        <div className="flex flex-col items-center justify-between gap-5 text-center sm:flex-row sm:text-left">
          <div className="flex items-center gap-4">
            <div className="font-display text-5xl font-bold">{average.toFixed(1)}</div>
            <div>
              <StarRating rating={average} />
              <div className="mt-1 text-xs text-muted-foreground">{testimonials.length} klinik deneyimi</div>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-secondary/70 px-4 py-2 text-xs font-semibold text-muted-foreground">
            <BadgeCheck className="h-4 w-4 text-primary" /> Kliniklerin paylaştığı deneyimler
          </div>
        </div>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {testimonials.map((testimonial) => (
          <TestimonialCard key={testimonial.id} testimonial={testimonial} />
        ))}
      </div>
    </div>
  );
}
