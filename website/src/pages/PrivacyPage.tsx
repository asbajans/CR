import { useEffect } from 'react';
import SiteLayout from '../components/SiteLayout';

export default function PrivacyPage() {
  useEffect(() => {
    document.title = 'Gizlilik Politikası — Okliva';
  }, []);

  return (
    <SiteLayout>
      <section className="mx-auto max-w-4xl px-6 pb-24 pt-32">
        <span className="text-sm font-semibold tracking-widest text-accent">YASAL & KVKK</span>
        <h1 className="mt-3 text-4xl font-bold tracking-tight md:text-5xl">Gizlilik Politikası</h1>
        <p className="mt-3 text-sm text-muted-foreground">Son güncelleme: 21 Aralık 2026</p>

        <div className="mt-10 space-y-6 text-sm leading-relaxed text-muted-foreground">
          <div className="rounded-2xl glass p-6 space-y-3">
            <h2 className="text-lg font-semibold text-foreground">1. Veri Sorumlusu ve Kapsam</h2>
            <p>
              Okliva Diş Kliniği CRM Platformu (<strong>okliva.com.tr</strong>), lisanslı diş kliniklerinin kendi izole
              sunucularında çalışan CRM sistemleri ile Meta Platform (WhatsApp Cloud API, Instagram DM, Facebook
              Messenger, Meta Lead Ads, Conversions API for CRM ve Marketing API) arasında güvenli bir entegrasyon
              köprüsü sunar.
            </p>
          </div>

          <div className="rounded-2xl glass p-6 space-y-3">
            <h2 className="text-lg font-semibold text-foreground">2. İşlenen Veriler ve Güvenlik</h2>
            <p>
              Meta OAuth ve WhatsApp Embedded Signup kapsamında yalnızca kliniğin açıkça yetkilendirdiği sayfa,
              Instagram profesyonel hesabı, WhatsApp Business hesabı, reklam hesabı ve pixel tanımlayıcıları ile şifreli
              erişim anahtarları (AES-256-GCM) saklanır. Kliniklerin hasta tıbbi kayıtları Okliva merkezi sunucusunda
              tutulmaz; yalnızca kliniğin kendi sunucusunda işlenir.
            </p>
            <p>
              Dönüşüm olayları (Conversions API for CRM) Meta'ya iletilirken e-posta ve telefon numaraları SHA-256 ile
              tek yönlü olarak hashlenir.
            </p>
          </div>

          <div className="rounded-2xl glass p-6 space-y-3">
            <h2 className="text-lg font-semibold text-foreground">3. Verilerin Silinmesi ve Haklarınız</h2>
            <p>
              KVKK, GDPR ve Meta Platform politikaları uyarınca dilediğiniz zaman Meta bağlantınızı kesebilir veya
              verilerinizin silinmesini talep edebilirsiniz. Ayrıntılar için{' '}
              <a href="/veri-silme" className="text-accent underline">
                Veri Silme Talimatları
              </a>{' '}
              sayfamızı ziyaret edebilirsiniz.
            </p>
          </div>

          <div className="rounded-2xl glass p-6 space-y-2">
            <h2 className="text-lg font-semibold text-foreground">4. English Summary (Meta Platform Policy)</h2>
            <p>
              Okliva acts solely as an integration hub between licensed dental clinics' self-hosted CRM instances and
              Meta APIs (WhatsApp Cloud API, Instagram Messaging, Facebook Messenger, Lead Ads, Conversions API for CRM,
              and Marketing API). Access tokens are encrypted with AES-256-GCM and never shared with third parties.
              Medical patient records remain exclusively on each clinic's own server. Users can revoke access or request
              deletion at <a href="/veri-silme" className="text-accent underline">okliva.com.tr/veri-silme</a>.
            </p>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
