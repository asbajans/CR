import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { apiErrorMessage, contentApi } from '../../lib/api';
import type { Reference } from '../../types';

type ReferenceForm = {
  name: string;
  title: string;
  company: string;
  quote: string;
  imageUrl: string;
  rating: number;
  isPublished: boolean;
  sortOrder: number;
};

const emptyForm: ReferenceForm = {
  name: '',
  title: '',
  company: '',
  quote: '',
  imageUrl: '',
  rating: 5,
  isPublished: true,
  sortOrder: 0,
};

export default function PanelReferencesPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ReferenceForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const referencesQuery = useQuery({ queryKey: ['panel-references'], queryFn: contentApi.references });
  const references = referencesQuery.data ?? [];

  const openNew = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setFormOpen(true);
  };

  const openEdit = (reference: Reference) => {
    setEditingId(reference.id);
    setForm({
      name: reference.name,
      title: reference.title || '',
      company: reference.company || '',
      quote: reference.quote,
      imageUrl: reference.imageUrl || '',
      rating: reference.rating,
      isPublished: reference.isPublished,
      sortOrder: reference.sortOrder,
    });
    setError('');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setError('');
  };

  const update = (key: keyof ReferenceForm, value: string | number | boolean) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async () => {
    setError('');
    if (form.name.trim().length < 2) {
      setError('İsim en az 2 karakter olmalıdır.');
      return;
    }
    if (form.quote.trim().length < 5) {
      setError('Referans metni en az 5 karakter olmalıdır.');
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      title: form.title.trim() || null,
      company: form.company.trim() || null,
      quote: form.quote.trim(),
      imageUrl: form.imageUrl.trim() || null,
      rating: form.rating,
      isPublished: form.isPublished,
      sortOrder: form.sortOrder,
    };
    try {
      if (editingId) {
        await contentApi.referenceUpdate(editingId, payload);
      } else {
        await contentApi.referenceCreate(payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['panel-references'] });
      await queryClient.invalidateQueries({ queryKey: ['public-references'] });
      closeForm();
    } catch (saveError) {
      setError(apiErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (reference: Reference) => {
    if (!window.confirm(`“${reference.name}” referansını silmek istediğinize emin misiniz?`)) return;
    setDeletingId(reference.id);
    try {
      await contentApi.referenceDelete(reference.id);
      await queryClient.invalidateQueries({ queryKey: ['panel-references'] });
      await queryClient.invalidateQueries({ queryKey: ['public-references'] });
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
          <h1 className="text-3xl font-bold">Referanslar</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sitede görünen hasta ve klinik referanslarını yönetin.
          </p>
        </div>
        <button type="button" onClick={openNew} className="btn-primary">
          <Plus className="h-4 w-4" /> Yeni Referans
        </button>
      </div>

      {formOpen ? (
        <div className="mt-6 rounded-2xl glass p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{editingId ? 'Referansı Düzenle' : 'Yeni Referans'}</h2>
            <button type="button" onClick={closeForm} className="rounded-lg p-1.5 text-muted-foreground hover:text-foreground">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">İsim *</span>
              <input value={form.name} onChange={(event) => update('name', event.target.value)} className="field" />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Ünvan</span>
              <input
                value={form.title}
                onChange={(event) => update('title', event.target.value)}
                placeholder="Örn. Klinik Sahibi"
                className="field"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Klinik / Şirket</span>
              <input value={form.company} onChange={(event) => update('company', event.target.value)} className="field" />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Görsel URL</span>
              <input
                value={form.imageUrl}
                onChange={(event) => update('imageUrl', event.target.value)}
                placeholder="https://…"
                className="field"
              />
            </label>
            <label className="block text-sm md:col-span-2">
              <span className="mb-1.5 block font-medium">Referans metni *</span>
              <textarea
                value={form.quote}
                onChange={(event) => update('quote', event.target.value)}
                rows={3}
                className="field resize-y"
                placeholder="Hasta veya klinik deneyimi…"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Puan</span>
              <select
                value={form.rating}
                onChange={(event) => update('rating', Number(event.target.value))}
                className="field"
              >
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>
                    {value} yıldız
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Sıra</span>
              <input
                type="number"
                value={form.sortOrder}
                onChange={(event) => update('sortOrder', Number(event.target.value))}
                className="field"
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
        {referencesQuery.isLoading ? (
          Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-2xl bg-secondary/60" />
          ))
        ) : references.length === 0 ? (
          <div className="rounded-2xl glass p-10 text-center text-sm text-muted-foreground">
            Henüz referans yok. “Yeni Referans” ile ilk referansı ekleyin.
          </div>
        ) : (
          references.map((reference) => (
            <div key={reference.id} className="flex flex-col gap-3 rounded-2xl glass p-5 md:flex-row md:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-4">
                {reference.imageUrl ? (
                  <img src={reference.imageUrl} alt={reference.name} className="h-12 w-12 rounded-full object-cover" />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display font-bold text-primary">
                    {reference.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{reference.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        reference.isPublished ? 'bg-primary/15 text-primary' : 'bg-secondary text-muted-foreground'
                      }`}
                    >
                      {reference.isPublished ? 'Yayında' : 'Gizli'}
                    </span>
                    <span className="flex items-center gap-0.5">
                      {Array.from({ length: reference.rating }).map((_, index) => (
                        <Star key={index} className="h-3 w-3 fill-accent text-accent" />
                      ))}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {[reference.title, reference.company].filter(Boolean).join(' · ')}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">“{reference.quote}”</p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(reference)}
                  className="rounded-lg border border-border p-2 text-muted-foreground transition hover:text-primary"
                  title="Düzenle"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={deletingId === reference.id}
                  onClick={() => handleDelete(reference)}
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
