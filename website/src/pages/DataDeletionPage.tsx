import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import SiteLayout from '../components/SiteLayout';

export default function DataDeletionPage() {
  const [params] = useSearchParams();
  const code = params.get('code');

  useEffect(() => {
    document.title = 'Kullanıcı Veri Silme Talimatları — Okliva';
  }, []);

  return (
    <SiteLayout>
      <section className="mx-auto max-w-4xl px-6 pb-24 pt-32">
        <span className="text-sm font-semibold tracking-widest text-accent">META VERİ SİLME</span>
        <h1 className="mt-3 text-4xl font-bold tracking-tight md:text-5xl">Veri Silme Talimatları</h1>
        <p className="mt-3 text-sm text-muted-foreground">Data Deletion Instructions — Okliva Platform</p>

        {code && (
          <div className="mt-6 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-400">
            Veri silme talebiniz alınmıştır. Onay kodunuz: <strong className="font-mono">{code}</strong>
          </div>
        )}

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
          <div className="rounded-2xl glass p-6 space-y-3">
            <h2 className="text-lg font-semibold text-foreground">Otomatik Bağlantı Kesme ve Silme</h2>
            <ol className="list-decimal space-y-2 pl-5">
              <li>Kendi klinik CRM panelinizde <strong>Entegrasyonlar → Okliva Meta Hub</strong> sekmesini açın.</li>
              <li><strong>Bağlantıyı Kes</strong> butonuna tıklayın; Okliva Hub üzerindeki tüm şifreli Meta tokenları ve webhook yönlendirmeleri anında silinir.</li>
              <li>Ek olarak Facebook ayarlarınızdan <strong>İş Entegrasyonları (Business Integrations)</strong> menüsüne giderek <strong>Okliva</strong> uygulamasını kaldırabilirsiniz.</li>
            </ol>
          </div>

          <div className="rounded-2xl glass p-6 space-y-3">
            <h2 className="text-lg font-semibold text-foreground">Destek Üzerinden Silme Talebi</h2>
            <p>
              Manuel veri silme talebi için <strong>destek@okliva.com.tr</strong> adresine lisans/klinik adınızı veya
              ilgili Meta sayfa/hesap ID'nizi iletebilirsiniz. Talepler en geç 72 saat içinde tamamlanır.
            </p>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
