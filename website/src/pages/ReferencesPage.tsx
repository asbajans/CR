import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { publicApi } from '../lib/api';
import SiteLayout from '../components/SiteLayout';
import ReferenceCard from '../components/ReferenceCard';

export default function ReferencesPage() {
  const referencesQuery = useQuery({ queryKey: ['public-references'], queryFn: publicApi.references });
  const references = referencesQuery.data ?? [];

  useEffect(() => {
    document.title = 'Referanslar — Okliva';
  }, []);

  return (
    <SiteLayout>
      <section className="relative pb-12 pt-32">
        <div className="pointer-events-none absolute inset-0 grid-bg" />
        <div className="pointer-events-none absolute left-1/2 top-24 h-[360px] w-[620px] -translate-x-1/2 rounded-full bg-glow/15 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-6 text-center">
          <span className="text-sm font-semibold tracking-widest text-accent">REFERANSLAR</span>
          <h1 className="mt-4 text-5xl font-bold tracking-tight md:text-6xl">
            Kliniklerin <span className="text-gradient">Okliva deneyimi</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">
            Okliva’yı kullanan kliniklerin deneyimleri ve memnuniyeti.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        {referencesQuery.isLoading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-52 animate-pulse rounded-2xl bg-secondary/60" />
            ))}
          </div>
        ) : references.length === 0 ? (
          <div className="rounded-2xl glass p-10 text-center text-muted-foreground">
            Henüz yayınlanmış bir referans yok. Referanslar yönetim panelinden eklendikçe burada listelenir.
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {references.map((reference) => (
              <ReferenceCard key={reference.id} reference={reference} />
            ))}
          </div>
        )}
      </section>
    </SiteLayout>
  );
}
