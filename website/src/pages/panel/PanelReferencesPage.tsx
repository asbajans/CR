import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiErrorMessage, contentApi } from '../../lib/api';
import type { Reference } from '../../types';

type ReferenceForm = {
  name: string;
  quote: string;
  imageUrl: string;
  url: string;
  isPublished: boolean;
};

const emptyForm: ReferenceForm = {
  name: '',
  quote: '',
  imageUrl: '',
  url: '',
  isPublished: true,
};

function referenceLabel(reference: Reference) {
  if (reference.name) return reference.name;
  try {
    return new URL(reference.url || '').hostname.replace(/^www\./, '') || 'Referans';
  } catch {
    return 'Referans';
  }
}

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
      name: reference.name || '',
      quote: reference.quote || '',
      imageUrl: reference.imageUrl || '',
      url: reference.url || '',
      isPublished: reference.isPublished,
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

  const update = (key: keyof ReferenceForm, value: string | boolean) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async () => {
    setError('');
    if (!form.imageUrl.trim()) {
      setError('Logo URL zorunludur.');
      return;
    }
    if (!form.url.trim()) {
      setError('Link zorunludur.');
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim() || null,
      quote: form.quote.trim() || null,
      imageUrl: form.imageUrl.trim(),
      url: form.url.trim(),
      isPublished: form.isPublished,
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
    if (!window.confirm(`“${referenceLabel(reference)}” referansını silmek istediğinize emin misiniz?`)) return;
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
            Sitede görünen referans logolarını ve linklerini yönetin.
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
          <p className="mt-1 text-xs text-muted-foreground">Logo ve link yeterlidir; diğer alanlar opsiyoneldir.</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Logo URL *</span>
              <input
                value={form.imageUrl}
                onChange={(event) => update('imageUrl', event.target.value)}
                placeholder="https://…/logo.png"
                className="field"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Link *</span>
              <input
                value={form.url}
                onChange={(event) => update('url', event.target.value)}
                placeholder="https://…"
                className="field"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Görünen ad (opsiyonel)</span>
              <input
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Klinik veya kişi adı"
                className="field"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Kısa metin (opsiyonel)</span>
              <input
                value={form.quote}
                onChange={(event) => update('quote', event.target.value)}
                placeholder="Kısa bir referans notu"
                className="field"
              />
            </label>
            {form.imageUrl.trim() ? (
              <div className="md:col-span-2">
                <span className="mb-1.5 block text-sm font-medium">Logo önizleme</span>
                <img
                  src={form.imageUrl.trim()}
                  alt="Logo önizleme"
                  className="h-16 max-w-[220px] rounded-xl border border-border bg-white object-contain p-2"
                />
              </div>
            ) : null}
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
                  <img
                    src={reference.imageUrl}
                    alt={referenceLabel(reference)}
                    className="h-14 w-20 shrink-0 rounded-xl border border-border bg-white object-contain p-1.5"
                  />
                ) : (
                  <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-xl bg-primary/15 font-display font-bold text-primary">
                    {referenceLabel(reference).slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{referenceLabel(reference)}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        reference.isPublished ? 'bg-primary/15 text-primary' : 'bg-secondary text-muted-foreground'
                      }`}
                    >
                      {reference.isPublished ? 'Yayında' : 'Gizli'}
                    </span>
                  </div>
                  {reference.url ? (
                    <a
                      href={reference.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      {reference.url} <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                  {reference.quote ? (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{reference.quote}</p>
                  ) : null}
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
