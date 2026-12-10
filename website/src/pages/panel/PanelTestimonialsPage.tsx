import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { apiErrorMessage, contentApi } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { StarRating } from '../../components/TestimonialCard';
import type { Testimonial } from '../../types';

type TestimonialForm = {
  name: string;
  title: string;
  clinic: string;
  content: string;
  rating: number;
  avatarUrl: string;
  reviewedAt: string;
  isPublished: boolean;
};

function makeEmptyForm(): TestimonialForm {
  return {
    name: '',
    title: '',
    clinic: '',
    content: '',
    rating: 5,
    avatarUrl: '',
    reviewedAt: new Date().toISOString().slice(0, 10),
    isPublished: true,
  };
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

export default function PanelTestimonialsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<TestimonialForm>(makeEmptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const testimonialsQuery = useQuery({ queryKey: ['panel-testimonials'], queryFn: contentApi.testimonials });
  const testimonials = testimonialsQuery.data ?? [];

  const openNew = () => {
    setEditingId(null);
    setForm(makeEmptyForm());
    setError('');
    setFormOpen(true);
  };

  const openEdit = (testimonial: Testimonial) => {
    setEditingId(testimonial.id);
    setForm({
      name: testimonial.name,
      title: testimonial.title || '',
      clinic: testimonial.clinic || '',
      content: testimonial.content,
      rating: testimonial.rating,
      avatarUrl: testimonial.avatarUrl || '',
      reviewedAt: testimonial.reviewedAt ? testimonial.reviewedAt.slice(0, 10) : '',
      isPublished: testimonial.isPublished,
    });
    setError('');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setForm(makeEmptyForm());
    setError('');
  };

  const update = (key: keyof TestimonialForm, value: string | number | boolean) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async () => {
    setError('');
    if (form.name.trim().length < 2) {
      setError('Ad soyad en az 2 karakter olmalıdır.');
      return;
    }
    if (form.content.trim().length < 10) {
      setError('Deneyim metni en az 10 karakter olmalıdır.');
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      title: form.title.trim() || null,
      clinic: form.clinic.trim() || null,
      content: form.content.trim(),
      rating: form.rating,
      avatarUrl: form.avatarUrl.trim() || null,
      ...(form.reviewedAt ? { reviewedAt: form.reviewedAt } : {}),
      isPublished: form.isPublished,
    };
    try {
      if (editingId) {
        await contentApi.testimonialUpdate(editingId, payload);
      } else {
        await contentApi.testimonialCreate(payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['panel-testimonials'] });
      await queryClient.invalidateQueries({ queryKey: ['public-testimonials'] });
      closeForm();
    } catch (saveError) {
      setError(apiErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (testimonial: Testimonial) => {
    if (!window.confirm(`“${testimonial.name}” deneyimini silmek istediğinize emin misiniz?`)) return;
    setDeletingId(testimonial.id);
    try {
      await contentApi.testimonialDelete(testimonial.id);
      await queryClient.invalidateQueries({ queryKey: ['panel-testimonials'] });
      await queryClient.invalidateQueries({ queryKey: ['public-testimonials'] });
    } catch (deleteError) {
      window.alert(apiErrorMessage(deleteError));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold">Deneyimler</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sitede görünen klinik deneyimlerini, puanları ve yorumları yönetin.
          </p>
        </div>
        <button type="button" onClick={openNew} className="btn-primary">
          <Plus className="h-4 w-4" /> Yeni Deneyim
        </button>
      </div>

      {formOpen ? (
        <div className="mt-6 rounded-2xl glass p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{editingId ? 'Deneyimi Düzenle' : 'Yeni Deneyim'}</h2>
            <button type="button" onClick={closeForm} className="rounded-lg p-1.5 text-muted-foreground hover:text-foreground">
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Google yorumlarına benzer şekilde ad, puan ve deneyim metni gösterilir.
          </p>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Ad soyad *</span>
              <input
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Örn. Dr. Elif Kaya"
                className="field"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Ünvan (opsiyonel)</span>
              <input
                value={form.title}
                onChange={(event) => update('title', event.target.value)}
                placeholder="Klinik sahibi, doktor…"
                className="field"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Klinik / kurum (opsiyonel)</span>
              <input
                value={form.clinic}
                onChange={(event) => update('clinic', event.target.value)}
                placeholder="Örn. Okliva Diş Kliniği"
                className="field"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Deneyim tarihi</span>
              <input
                type="date"
                value={form.reviewedAt}
                onChange={(event) => update('reviewedAt', event.target.value)}
                className="field"
              />
            </label>
            <div className="block text-sm md:col-span-2">
              <span className="mb-1.5 block font-medium">Puan</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: 5 }).map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => update('rating', index + 1)}
                    className="rounded-lg p-1 transition hover:bg-secondary"
                    aria-label={`${index + 1} yıldız`}
                  >
                    <Star
                      className={`h-7 w-7 ${
                        index < form.rating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/30'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-sm text-muted-foreground">{form.rating} / 5</span>
              </div>
            </div>
            <label className="block text-sm md:col-span-2">
              <span className="mb-1.5 block font-medium">Avatar URL (opsiyonel)</span>
              <input
                value={form.avatarUrl}
                onChange={(event) => update('avatarUrl', event.target.value)}
                placeholder="https://…/avatar.jpg"
                className="field"
              />
            </label>
            <label className="block text-sm md:col-span-2">
              <span className="mb-1.5 block font-medium">Deneyim metni *</span>
              <textarea
                rows={4}
                value={form.content}
                onChange={(event) => update('content', event.target.value)}
                placeholder="Kliniğin Okliva ile ilgili deneyimini yazın…"
                className="field resize-y"
              />
            </label>
            <label className="flex items-center gap-2 text-sm md:col-span-2">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(event) => update('isPublished', event.target.checked)}
                className="h-4 w-4 accent-[#38bdf8]"
              />
              Sitede yayınla
            </label>
          </div>
          {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={handleSave} disabled={saving} className="btn-primary !py-2.5 text-xs">
              {saving ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
            <button type="button" onClick={closeForm} className="btn-secondary !py-2.5 text-xs">
              Vazgeç
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-6 space-y-3">
        {testimonialsQuery.isLoading ? (
          Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-2xl bg-secondary/60" />
          ))
        ) : testimonials.length === 0 ? (
          <div className="rounded-2xl glass p-10 text-center text-sm text-muted-foreground">
            Henüz deneyim yok. “Yeni Deneyim” ile ilk deneyimi ekleyin.
          </div>
        ) : (
          testimonials.map((testimonial) => (
            <div key={testimonial.id} className="flex flex-col gap-3 rounded-2xl glass p-5 md:flex-row md:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-4">
                {testimonial.avatarUrl ? (
                  <img
                    src={testimonial.avatarUrl}
                    alt={testimonial.name}
                    className="h-12 w-12 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display text-sm font-bold text-primary">
                    {initials(testimonial.name)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{testimonial.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        testimonial.isPublished ? 'bg-primary/15 text-primary' : 'bg-secondary text-muted-foreground'
                      }`}
                    >
                      {testimonial.isPublished ? 'Yayında' : 'Gizli'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {[testimonial.title, testimonial.clinic].filter(Boolean).join(' · ') || 'Klinik deneyimi'}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <StarRating rating={testimonial.rating} />
                    <span className="text-xs text-muted-foreground">{formatDate(testimonial.reviewedAt)}</span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{testimonial.content}</p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(testimonial)}
                  className="rounded-lg border border-border p-2 text-muted-foreground transition hover:text-primary"
                  title="Düzenle"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={deletingId === testimonial.id}
                  onClick={() => handleDelete(testimonial)}
                  className="rounded-lg border border-border p-2 text-muted-foreground transition hover:border-destructive/50 hover:text-destructive disabled:opacity-50"
                  title="Sil"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
