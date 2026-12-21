import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Mail, Phone, Search, Trash2, Users } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { ApiResponse, DemoAccessLead } from '../../types';

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Yönetici',
  CALL_CENTER: 'Çağrı Merkezi',
  SALES: 'Satış Danışmanı',
  BANKO: 'Banko / Tahsilat',
  DENTIST: 'Doktor',
};

type DemoLeadsPayload = {
  items: DemoAccessLead[];
  total: number;
  page: number;
  pageSize: number;
};

function escapeCsvCell(value: unknown) {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export default function PanelDemoLeadsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const leadsQuery = useQuery({
    queryKey: ['panel-demo-leads', search],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<DemoLeadsPayload>>('/content/demo-leads', {
        params: { q: search.trim() || undefined, pageSize: 200 },
      });
      return data.data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/content/demo-leads/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['panel-demo-leads'] });
      setFeedback({ type: 'ok', text: 'Demo talep kaydı silindi.' });
    },
    onError: () => {
      setFeedback({ type: 'err', text: 'Kayıt silinirken bir hata oluştu.' });
    },
  });

  const items: DemoAccessLead[] = leadsQuery.data?.items || [];
  const total = leadsQuery.data?.total || 0;

  const exportCsv = () => {
    const header = ['Tarih', 'Ad Soyad', 'E-posta', 'Telefon', 'Klinik', 'Rol', 'IP'];
    const rows = items.map((row) => [
      row.createdAt,
      row.name,
      row.email,
      row.phone,
      row.clinicName || '',
      ROLE_LABELS[row.roleUsed] || row.roleUsed,
      row.ip || '',
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `okliva-demo-talepleri-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold md:text-3xl">Demo Talepleri</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <code>demo.okliva.com.tr</code> adresine giriş yapan ziyaretçilerin bıraktığı iletişim kayıtları.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold">
            <Users className="h-3.5 w-3.5 text-primary" /> {total} kayıt
          </span>
          <button
            type="button"
            onClick={exportCsv}
            disabled={items.length === 0}
            className="btn-secondary !py-2 text-xs disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> CSV İndir
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Ad, e-posta, telefon veya klinik ara..."
          className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {leadsQuery.isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Yükleniyor...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            Henüz kayıtlı demo giriş talebi bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Tarih</th>
                  <th className="px-4 py-3">Ad Soyad</th>
                  <th className="px-4 py-3">E-posta</th>
                  <th className="px-4 py-3">Telefon</th>
                  <th className="px-4 py-3">Klinik</th>
                  <th className="px-4 py-3">Rol</th>
                  <th className="px-4 py-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-secondary/20">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      {formatDate(item.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium">{item.name}</td>
                    <td className="px-4 py-3">
                      <a
                        href={`mailto:${item.email}`}
                        className="inline-flex items-center gap-1.5 text-primary hover:underline"
                      >
                        <Mail className="h-3.5 w-3.5" /> {item.email}
                      </a>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <a
                        href={`tel:${item.phone}`}
                        className="inline-flex items-center gap-1.5 text-foreground hover:text-primary"
                      >
                        <Phone className="h-3.5 w-3.5 text-muted-foreground" /> {item.phone}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{item.clinicName || '—'}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                        {ROLE_LABELS[item.roleUsed] || item.roleUsed}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`${item.name} (${item.email}) kaydı silinsin mi?`)) {
                            deleteMutation.mutate(item.id);
                          }
                        }}
                        disabled={deleteMutation.isPending}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:border-destructive/40 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Sil
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
