# Okliva

Okliva Diş Kliniği için modüler, rol tabanlı CRM. Hasta yolculuğu, randevu, tedavi planı, ödeme, doktor ekranları ve reklam/dönüşüm takibi tek panelde yönetilir. Pazarlama sitesi, blog ve referans yönetimi de aynı backend üzerinde çalışır.

## Öne çıkanlar

- Demo hesap veya hazır hasta verisi yoktur. İlk açılışta yönetici hesabı oluşturulur.
- Pazarlama sitesi: `okliva.com.tr` (Vite + React, `website/`).
- Blog, referanslar ve AI destekli içerik üretimi için yönetim paneli: `okliva.com.tr/panel` (yalnızca ADMIN).
- Rol bazlı erişim: yönetici, doktor, çağrı merkezi, satış danışmanı ve banko.
- Hasta No ve Randevu No ayrı seri numaralarıdır.
- Meta Lead Ads, Messenger, Instagram DM ve WhatsApp webhook altyapısı.
- Meta Pixel, Meta Conversions API, GA4, TikTok Pixel, Google Ads ve özel webhook dönüşüm gönderimi.
- Web sitesi formları: `/f/:token` adresinden yayınlanır; UTM, fbclid, gclid ve ttclid otomatik toplanır.
- Kampanya bazlı lead, aşama ve dönüşüm funnel'ı.
- Entegrasyon sağlığı, gelen olaylar ve gönderim hataları panelden izlenir.

## Teknoloji

- CRM Frontend: React 18, TypeScript, Vite, Tailwind CSS, Zustand, TanStack Query
- Website: React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query
- Backend: Node.js, Express, TypeScript, Prisma ORM, JWT
- Veritabanı: PostgreSQL 15
- Dağıtım: Docker Compose, Portainer, GitHub Actions, Cloudflare

## Portlar

| Hizmet | Dış port | İç port | Erişim |
|---|---:|---:|---|
| CRM Frontend | 4100 | 80 | Genel |
| Backend API | 4101 | 3001 | Genel |
| PostgreSQL | 4102 | 5432 | Yalnızca sunucu (127.0.0.1) |
| Redis | 4103 | 6379 | Yalnızca sunucu (127.0.0.1) |
| Adminer | 4104 | 8080 | Yalnızca sunucu (127.0.0.1) |
| Website | 4105 | 80 | Genel |

## Yerel geliştirme

```powershell
cd backend
Copy-Item .env.example .env
npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

```powershell
cd website
npm install
npm run dev
```

Frontend geliştirme sunucusu `/api` isteklerini `http://localhost:3001` adresine yönlendirir. Website geliştirme sunucusu `http://localhost:5174` üzerinde çalışır ve `/api` isteklerini aynı adrese proxy'ler.

## İlk kurulum

1. Uygulama açıldığında `GET /api/auth/setup-status` çağrılır.
2. Kullanıcı tablosu boşsa ekranda ilk yönetici kurulum formu görünür.
3. Kurulum tamamlanınca yönetici hesabı oluşturulur ve panele giriş yapılır.
4. Sonraki girişlerde normal e-posta/şifre formu kullanılır.

İsterseniz ortam değişkenleriyle ilk yönetici otomatik oluşturulabilir:

```env
INITIAL_ADMIN_NAME="Klinik Yöneticisi"
INITIAL_ADMIN_EMAIL="yonetici@okliva.com"
INITIAL_ADMIN_PASSWORD="guclu-bir-sifre"
```

Bu üç değişken doluysa ve veritabanında kullanıcı yoksa ilk açılışta yönetici oluşturulur.

## Ortam değişkenleri

`backend/.env.example` dosyasını temel alın. Üretimde mutlaka değiştirin:

- `JWT_SECRET`: uzun ve rastgele bir değer.
- `INTEGRATION_SECRET`: entegrasyon gizli alanlarını şifrelemek için kullanılır. Boş bırakılırsa `JWT_SECRET` kullanılır.
- `POSTGRES_PASSWORD`: Docker Compose veritabanı şifresi.
- `CORS_ORIGIN`: `https://demo.okliva.com.tr,https://okliva.com.tr` (virgülle ayrılmış).
- `PUBLIC_APP_URL`: `https://demo.okliva.com.tr`, `PUBLIC_SITE_URL`: `https://okliva.com.tr`.
- `OPENROUTER_API_KEY`: panelden AI içerik üretimi için. `OPENROUTER_MODEL` (varsayılan `google/gemini-3.8-flash`) ve `OPENROUTER_FALLBACK_MODEL` (varsayılan `openai/gpt-4o-mini`) ile model seçilir.
- `META_APP_ID`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_PAGE_ACCESS_TOKEN`.
- `META_GRAPH_API_VERSION` (varsayılan `v26.0`), `META_PAGE_ID`, `META_AD_ACCOUNT_ID`, `META_SYNC_INTERVAL_MINUTES`.
- OAuth otomatik kurulumu için `META_OAUTH_REDIRECT_URI` ve gerekirse `META_OAUTH_SCOPES`.
- `MESSAGING_MODULE_ENABLED`: WhatsApp / Messenger / Instagram ortak gelen kutusu modülünü açar (`true`/`1`/`yes`/`on`). Varsayılan `false`.
- `DEMO_MODE_ENABLED` ve `DEMO_LOGIN_PASSWORD`: Giriş ekranındaki demo hesaplarını ve ortak demo şifresini açar. Müşteri kurulumlarında `false` bırakın.
- `PANEL_ADMIN_EMAILS`: İçerik paneline erişebilecek ADMIN e-postaları (virgülle ayrılır). Boşsa tüm ADMIN hesapları erişebilir.

Entegrasyon gizli alanları (access token, API secret vb.) veritabanında AES-256-GCM ile şifrelenir ve API yanıtlarında maskelenir.

## Entegrasyon kurulumu

Yönetici panelinde **Entegrasyon & Kampanya** ekranını açın.

### Meta Pixel ve Conversions API

- `Meta Pixel (Web)`: Pixel ID yeterlidir. Web formu açıldığında pixel yüklenir, form gönderiminde `Lead` olayı tetiklenir.
- `Meta Conversions API`: Pixel ID ve Access Token girin. Lead, iletişim, randevu, klinik ziyareti, tedavi onayı ve satış olayları sunucudan gönderilir.
- Test Event Code alanı Meta test olayları için kullanılabilir.

### Meta Lead Ads

- **Meta Reklamlar > Otomatik Meta Bağlantısı** kartından **Meta ile Bağlan** veya **Token ile Otomatik Kur** kullanın. Sayfa, reklam hesabı, pixel, sayfa `subscribed_apps` aboneliği ve uygulama webhook kaydı otomatik yapılır.
- Meta uygulamasında genel webhook adresi: `https://demo.okliva.com.tr/api/webhooks/meta`
- Doğrulama anahtarı `META_VERIFY_TOKEN` veya entegrasyon içindeki `verifyToken` ile aynı olmalıdır.
- Gelen lead `leadgen_id` ile tekrar kontrol edilir; telefon numarası bulunursa lead otomatik oluşturulur.
- **Meta Tanılama** kartı token, sayfa aboneliği, webhook, form erişimi ve CAPI durumunu gösterir.
- Arka plan senkronizasyonu `META_SYNC_INTERVAL_MINUTES` (varsayılan 5 dk) ile kaçırılan lead'leri tamamlar.
- Eski/özel `https://demo.okliva.com.tr/api/webhooks/meta/leadads` adresi de desteklenir.

### Messenger, Instagram DM ve WhatsApp (Ortak Gelen Kutusu)

- Modülü açmak için `MESSAGING_MODULE_ENABLED=true` ayarlayın. Kapalıyken webhook mesajları yalnızca Gelen Olaylar sekmesine `IGNORED` olarak düşer.
- Webhook adresleri:
  - `https://demo.okliva.com.tr/api/webhooks/meta/messenger`
  - `https://demo.okliva.com.tr/api/webhooks/meta/instagram`
  - `https://demo.okliva.com.tr/api/webhooks/whatsapp`
- WhatsApp için Phone Number ID, WABA ID ve Access Token; Messenger için Sayfa ID ve Page Access Token; Instagram için Hesap ID ve Access Token gerekir.
- Meta App panelinde `page`, `instagram` ve `whatsapp_business_account` nesneleri için `messages` webhook alanı abone edilmelidir. Meta otomatik kurulumu ve **Mesajlar > Kanallar > Webhook Aboneliklerini Yenile** butonu bu abonelikleri kurar.
- Gerekli izinler: `pages_messaging`, `pages_manage_metadata`, `instagram_basic`, `instagram_manage_messages`, `whatsapp_business_messaging`, `whatsapp_business_management`. Uygulama canlı modda olmalıdır.
- **Mesajlar > Kanallar > Tanılama**; app aboneliklerini, sayfa/Instagram/WABA bağlantılarını, eksik entegrasyon alanlarını ve son gelen mesaj olaylarını gösterir.
- Gelen mesajlar **Mesajlar** ekranında tek gelen kutusunda toplanır: kanal, kişi, okunmamış sayısı ve durum (Açık/Beklemede/Kapalı) ile birlikte.
- Kanallar, panelin **Mesajlar > Kanallar** bölümünden veya entegrasyonlardan otomatik senkronize edilir.
- İlk mesajda kişi ve (kanal ayarında açıksa) `inbox:{kanal}:{gönderen}` harici kimliğiyle otomatik lead oluşturulur; telefonda eşleşen hasta kaydı varsa bağlanır.
- Kişi adı sohbet içinden düzenlenebilir, kişi tek tıkla hastaya dönüştürülebilir.
- Hızlı aksiyonlar: randevu oluşturma, tek kalemli teklif/tedavi planı, Meta/Google dönüşüm olayı gönderme.
- Meta 24 saat kuralı: Son müşteri mesajından sonra 24 saat içinde serbest metin gönderilebilir; şablon mesaj desteklenmez.

### Google Ads

- Müşteri ID ve dönüşüm aksiyonu ID girin.
- Webhook adresi tanımlanırsa olaylar oraya gönderilir.
- Aksi halde `gclid` bilgisi saklanır ve panelden Google Ads CSV dışa aktarımı yapılabilir.

### GA4 ve TikTok

- GA4: Measurement ID ve API Secret.
- TikTok: Pixel ID ve Access Token.

### Web formları

1. **Site Formları** sekmesinden yeni form oluşturun.
2. Form alanlarını JSON olarak düzenleyin.
3. Oluşan `/f/:token` adresini sitenize ekleyin.
4. Form gönderimleri otomatik lead olur; UTM, fbclid, gclid, ttclid, referrer ve landing page kaydedilir.
5. Formun bağlı olduğu kampanya varsa lead doğrudan o kampanyaya yazılır.

## Web sitesi, blog, deneyimler ve referanslar

- Pazarlama sitesi `website/` klasöründedir; üretimde `okliva.com.tr` alan adına bağlanır.
- Genel API'ler: `GET /api/public/blog`, `GET /api/public/blog/:slug`, `GET /api/public/testimonials`, `GET /api/public/references`.
- İçerik paneli: `https://okliva.com.tr/panel` (yalnızca `ADMIN` rolü; `PANEL_ADMIN_EMAILS` doluysa yalnızca listedeki hesaplar).
- Panelden blog yazıları (taslak/yayında), toplu Markdown yükleme, hasta/klinik deneyimleri (puan ve yorum), referanslar ve SEO alanları yönetilir.
- `/panel/blog` AI blog editörüdür: konu kuyruğu, otomatik yayın aralığı, “şimdi üret” ve yayın durumu değiştirme içerir. Otomasyon açıkken kuyruktaki sıradaki konu seçilen aralıkta AI ile üretilip yayınlanır.
- AI blog API'leri: `GET/PUT /api/content/blog/automation`, `GET/POST /api/content/blog/topics`, `DELETE /api/content/blog/topics/:id`, `POST /api/content/blog/topics/:id/generate`, `POST /api/content/blog/tick`.
- Deneyimler Google yorumlarına benzer yıldız puanıyla gösterilir; ana sayfada deneyimlerin altında referanslar listelenir.
- Referans eklerken logo (`imageUrl`) ve link (`url`) zorunludur; ad ve açıklama opsiyoneldir.
- **AI Studio** (`/panel/ai`) ve yazı editöründeki "AI ile Oluştur" özelliği OpenRouter kullanır; blog, sosyal medya ve genel metin üretebilir.
- AI üretimi için backend ortamına `OPENROUTER_API_KEY` ekleyin. Anahtar yoksa panel AI çağrılarında 503 döner, diğer özellikler çalışmaya devam eder.

## Kampanya takibi

Kampanya oluştururken şu alanları doldurun:

- `UTM Kampanya Adı`: Lead eşleştirmesinde kullanılır.
- `Reklam / Kampanya ID`: Meta Lead Ads reklam kimliğiyle eşleşir.
- `Pixel ID`: Raporlama ve doğrulama için saklanır.

Lead durumu değiştiğinde geçmiş kaydı oluşur ve dönüşüm olayı tetiklenir:

| Lead durumu | Dönüşüm olayı | Meta olay adı |
|---|---|---|
| CONTACTED | LEAD_CONTACTED | Contact |
| APPOINTMENT_BOOKED | APPOINTMENT_BOOKED | Schedule |
| CLINIC_VISIT | CLINIC_VISIT | ClinicVisit |
| TREATMENT_APPROVED | TREATMENT_APPROVED | TreatmentApproved |
| SOLD | SALE | Purchase |

Özet sekmesinde kampanya bazında lead sayısı, aşamalar, olay sayısı ve başarılı/başarısız gönderimler görünür.

## Docker Compose ile çalıştırma

Proje kökünde `.env` oluşturun. Compose dosyası en az `POSTGRES_PASSWORD` ve `JWT_SECRET` değerlerini zorunlu tutar:

```powershell
Copy-Item .env.example .env
```

```env
POSTGRES_PASSWORD=guclu-veritabani-sifresi
JWT_SECRET=uzun-rastgele-anahtar
INTEGRATION_SECRET=baska-uzun-rastgele-anahtar
CORS_ORIGIN=https://demo.okliva.com.tr,https://okliva.com.tr
PUBLIC_APP_URL=https://demo.okliva.com.tr
PUBLIC_SITE_URL=https://okliva.com.tr
OPENROUTER_API_KEY=openrouter-api-anahtari
OPENROUTER_MODEL=google/gemini-3.8-flash
OPENROUTER_FALLBACK_MODEL=openai/gpt-4o-mini
META_VERIFY_TOKEN=meta-dogrulama-anahtari
```

`POSTGRES_PASSWORD` değerinde `@`, `:`, `/`, `?` gibi URL karakterleri kullanmayın; `DATABASE_URL` bu değerden üretilir.

```powershell
docker compose up -d --build
```

PostgreSQL, Redis ve Adminer portları yalnızca sunucunun `127.0.0.1` adresine bağlanır. Uzak sunucuda Adminer'a erişmek için SSH tüneli kullanın.

Backend konteyneri açılışta `prisma migrate deploy` çalıştırır ve ardından derlenmiş Node.js sunucusunu başlatır.

## Portainer ve GitHub Actions

1. GitHub deposunu oluşturun ve bu projeyi push edin.
2. Portainer'da yeni bir stack oluşturun, repository olarak bu depoyu seçin.
3. Stack ortam değişkenlerini yukarıdaki gibi tanımlayın.
4. Portainer stack ayarlarından **Webhook URL**'ünü kopyalayın.
5. GitHub repository secrets:
   - `PORTAINER_WEBHOOK_URL` (Portainer stack webhook URL'si)
6. `main` dalına push edildiğinde CI/CD çalışır ve Portainer webhook ile stack'i yeniden dağıtır.
7. Cloudflare'de `demo.okliva.com.tr` alan adını CRM frontend'e (4100), `okliva.com.tr` alan adını website'ye (4105) yönlendirin. API çağrıları reverse proxy ile `/api` üzerinden 4101'e iletilir.

Webhook secret'i tanımlanmamışsa deploy işi atlanır; bu durumda Portainer'dan manuel yeniden dağıtım yapabilirsiniz.

## Sağlık kontrolü

- `GET /health`
- `GET /api/health`

## Notlar

- Hasta tıbbi kayıtları yalnızca doktor ve yönetici tarafından görülebilir.
- Website içerik paneli CRM kullanıcılarını kullanır; yalnızca `ADMIN` rolü erişebilir.
- AI ile üretilen içerikler yayınlanmadan önce kontrol edilmelidir; sistem tıbbi tanı veya tedavi garantisi üretmez.
- Meta Lead Ads leadleri için Page Access Token zorunludur; token yoksa olay `PENDING` olarak kaydedilir.
- Webhook imzası `META_APP_SECRET` tanımlıysa `X-Hub-Signature-256` ile doğrulanır.
- Entegrasyon API yanıtlarında gizli alanlar `••••••••` olarak maskelenir; düzenleme sırasında alanı olduğu gibi bırakmak kayıtlı değeri korur.
