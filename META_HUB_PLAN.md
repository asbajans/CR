# Okliva Merkezi Meta Hub, AI Yazışma Otomasyonu ve AI Reklam Yönetimi — Master Geliştirme Planı

Bu doküman, Okliva'nın her diş kliniğinde kendi sunucusu ve domaininde izole çalışan CRM kurulumlarını; lisans, Meta entegrasyonları (**WhatsApp Cloud API**, **Instagram DM**, **Facebook Messenger**, **Lead Ads**, **Conversions API for CRM**, **Marketing API**) ve AI servisleri bakımından **`okliva.com.tr` (Okliva Hub)** üzerinden tek tıkla ve merkezi olarak yönetmek için hazırlanmış kalıcı geliştirme planıdır.

> **Son Güncelleme:** 2026-12-21  
> **Kapsam:** `CRDent` (Okliva Hub / `okliva.com.tr`) + `saatci-crm` (MVP Müşteri CRM — sıfır kesintili ikili mod geçiş)

---

## 1. Özet & Alınan Mimari Kararlar

| Konu | Karar | Gerekçe |
|---|---|---|
| **Genel Mimari** | **Hub-and-Spoke (`okliva.com.tr` merkez)** | Klinikler kendi domainlerini Meta'ya eklemez, Meta App oluşturmaz, `META_APP_SECRET` görmez. Mevcut WhatsApp QR ve AI Proxy deseni (`oklivaHub.ts`) birebir genişletilir. |
| **Meta Uygulaması** | Mevcut Tech Provider Business Portfolio altında **tek yeni Okliva Meta App** | Business Verification tekrar gerekmez; App Review App ID bazlı olduğu için yeni Okliva App ID için alınır. |
| **App Review Stratejisi** | **Fazlı (Hızlı Yol) — 2 Dalga** | **Dalga 1:** Mesajlaşma (WA Cloud, IG DM, Messenger) + Lead Ads + CAPI + `ads_read` + `business_management` hızlıca onaya gider. **Dalga 2:** Aynı uygulamaya `ads_management` eklenir. Dalga 1'de bile gerçek ROAS/randevu eşleştirme ve AI reklam önerileri çalışır. |
| **`saatci-crm` Geçişi** | **Sıfır Kesintili İkili Mod (Dual-Mode)** | Müşterinin aktif reklamları var ve şu an kendi portfolyosundaki Meta App üzerinden CRM/CAPI verisi gönderiyor. Yerel mod korunarak Hub modu yanına eklenecek; `leadgen_id` / `externalEventId` tekilleştirmesiyle kesintisiz devralınacak. |
| **Uygulama Sırası** | **Önce Yazılım → Sonra Meta Developers Kurulumu** | Webhook doğrulaması ve OAuth Redirect URI canlıya hazır olduğunda Meta Developers üzerinden uygulama oluşturulup bağlanacak. |

### Dalga 1 ve Dalga 2 İzin Listesi

- **Dalga 1 (Hızlı Onay):**
  - `whatsapp_business_management`
  - `whatsapp_business_messaging`
  - `pages_show_list`
  - `pages_read_engagement`
  - `pages_manage_metadata`
  - `pages_messaging`
  - `instagram_basic`
  - `instagram_manage_messages`
  - `leads_retrieval`
  - `ads_read`
  - `business_management`
- **Dalga 2 (Takip Onayı — aynı App ID):**
  - `ads_management`

---

## 2. Sistem Mimarisi & Veri Akışları

```mermaid
flowchart LR
    Meta["Meta Platform\n(WA Cloud, IG DM, Messenger,\nLead Ads, CAPI, Marketing API)"]
    Hub["Okliva Hub (okliva.com.tr)\n- Tek Meta App (Tech Provider)\n- Merkezi OAuth & Embedded Signup\n- Webhook Router + Lisans/Kota\n- AI, CAPI & Ads Proxy"]
    C1["Klinik 1 (saatci-crm)\nKendi Domaini + clientKey\n(İkili Mod: Yerel + Hub)"]
    C2["Klinik N (Yeni Müşteri)\nKendi Domaini + clientKey\n(Sadece Hub Modu)"]

    Meta <-->|"Sabit Webhook: /api/webhooks/meta\nSabit OAuth: /api/v1/meta/oauth/callback"| Hub
    Hub <-->|"clientKey + HMAC İmza\n& Outbound Proxy (/api/v1/meta/*)"| C1
    Hub <-->|"clientKey + HMAC İmza\n& Outbound Proxy (/api/v1/meta/*)"| C2
```

### 2.1. Tek Tıkla Bağlama (Merkezi OAuth + WhatsApp Embedded Signup)
1. Klinik kendi panelinde **"Meta ile Bağlan"** veya **"WhatsApp Cloud API Bağla"** butonuna basar.
2. Klinik backend'i `POST https://okliva.com.tr/api/v1/meta/oauth/start` çağrısını `Authorization: Bearer <clientKey>` ile yapar.
3. Okliva Hub, içinde `{ licenseId, returnUrl, includeAdsManagement }` taşıyan 15 dakikalık imzalı JWT `state` üretir ve sabit `redirect_uri=https://okliva.com.tr/api/v1/meta/oauth/callback` adresli Facebook Login URL'i ile WhatsApp Embedded Signup yapılandırmasını (`appId`, `configId`, `graphVersion`) döner.
4. Klinik yöneticisi Meta ekranında onay verir.
5. Meta `GET https://okliva.com.tr/api/v1/meta/oauth/callback?code=...&state=...` adresine döner.
6. Hub; kısa kodu uzun ömürlü kullanıcı token'ına çevirir, izinleri (`/me/permissions`), Facebook Sayfalarını (`/me/accounts` + bağlı Instagram Business hesabı), Reklam Hesaplarını (`/me/adaccounts`) ve Pixel'leri (`act_{id}/adspixels`) keşfeder; token'ları AES-256-GCM ile `ClientMetaConnection.tokensEnc` içinde saklar; tek sayfa varsa otomatik `subscribed_apps` aboneliğini kurar.
7. Kullanıcı `${returnUrl}?metaHub=connected` (veya çoklu sayfa varsa `?metaHub=select_assets`) adresine geri yönlendirilir.
8. WhatsApp Cloud API için Embedded Signup tamamlandığında klinik `POST /api/v1/meta/whatsapp/embedded-signup` ile `{ code, wabaId, phoneNumberId, displayPhoneNumber }` gönderir; Hub token'ı şifreli saklar ve `POST /{wabaId}/subscribed_apps` aboneliğini yapar.

### 2.2. Merkezi Webhook Yönlendirme
1. Meta tüm `page`, `instagram` ve `whatsapp_business_account` webhook'larını tek sabit URL'e gönderir: `https://okliva.com.tr/api/webhooks/meta`.
2. Hub, `X-Hub-Signature-256` imzasını doğrular (önce `OklivaHubSettings.metaAppSecret`, yoksa `.env` `META_HUB_APP_SECRET` / `META_APP_SECRET`).
3. Payload içinden hedef varlık ID'lerini çıkarır: `pageId`, `igAccountId`, `wabaId`, `phoneNumberId`.
4. `ClientMetaConnection` tablosunda eşleşen aktif lisansları bulur.
5. Eğer olay `page` → `leadgen` ise Hub kendi `pageAccessToken`'ıyla `/{leadgen_id}` ve `/{form_id}` verisini Graph API'den çekerek `enrichedLeads` dizisi olarak zarfa ekler (klinik CRM'in elinde Meta token olmasa dahi isim/telefon/e-posta/kampanya bilgisi anında ulaşır).
6. İlgili kliniğin `${lastInstanceUrl}/api/webhooks/meta-hub` adresine `POST` gönderir ve sonucu `ClientMetaWebhookDelivery` tablosuna kaydeder.

### 2.3. Merkezi Outbound Proxy
- Klinik panelinden mesaj gönderimi, CAPI dönüşüm bildirimi, yedek lead senkronizasyonu ve reklam okuma/yönetim çağrılarının tamamı `Authorization: Bearer <clientKey>` ile `/api/v1/meta/*` uçlarına gelir.
- Her çağrıda lisans durumu (`ACTIVE`), modül yetkisi (`metaMessaging`, `metaLeadAdsCapi`, `aiAdsManager`) ve aylık kota (`metaMessagesLimit`, `metaCapiEventsLimit`) merkezden kontrol edilir.
- Lisans askıya alınırsa veya süresi dolarsa Meta trafiği anında merkezden kesilir.

---

## 3. Veritabanı Şeması (`CRDent/backend/prisma/schema.prisma`)

### 3.1. `ClientMetaConnection`
- `id` (UUID PK), `licenseId` (UUID Unique → `ClientLicense.id`, Cascade)
- `status`: `DISCONNECTED` | `PENDING_SELECTION` | `CONNECTED` | `ERROR`
- Meta kullanıcı bilgisi: `metaUserId`, `metaUserName`
- Seçili varlıklar: `pageId`, `pageName`, `igAccountId`, `igUsername`, `wabaId`, `phoneNumberId`, `displayPhoneNumber`, `adAccountId`, `adAccountName`, `pixelId`, `pixelName`
- `scopes`: `String[]` (verilen gerçek Graph izinleri — `ads_management` kontrolü için kullanılır)
- `tokensEnc`: `Json?` (AES-256-GCM şifreli — `{ userAccessToken, pageAccessToken, pageTokens: Record<pageId, token>, whatsappAccessToken }`) — **asla API yanıtlarına dönmez**
- `availableAssets`: `Json?` (token içermeyen `{ pages, adAccounts, pixels }`)
- `subscriptions`: `Json?` (`{ page, instagram, whatsapp }` abonelik sonuçları)
- `tokenExpiresAt`, `lastWebhookAt`, `lastError`, `createdAt`, `updatedAt`
- İndeksler: `status`, `pageId`, `igAccountId`, `wabaId`, `phoneNumberId`

### 3.2. `ClientMetaWebhookDelivery`
- `id` (UUID PK), `licenseId` (UUID → `ClientLicense.id`, Cascade)
- `objectType` (`page` | `instagram` | `whatsapp_business_account`), `assetId`, `targetUrl`
- `status`: `PENDING` | `DELIVERED` | `FAILED` | `NO_TARGET`
- `httpStatus`, `error`, `payload` (Json), `createdAt`
- İndeksler: `(licenseId, createdAt)`, `status`

### 3.3. `OklivaHubSettings` (configEnc içinde şifreli Meta alanları)
- `metaAppId` (env fallback: `META_HUB_APP_ID`, `META_APP_ID`)
- `metaAppSecret` (env fallback: `META_HUB_APP_SECRET`, `META_APP_SECRET`)
- `metaVerifyToken` (env fallback: `META_HUB_VERIFY_TOKEN`, `META_VERIFY_TOKEN`)
- `metaEmbeddedSignupConfigId` (env fallback: `META_EMBEDDED_SIGNUP_CONFIG_ID`)
- `metaHubPublicUrl` (env fallback: `META_HUB_PUBLIC_URL`, `PUBLIC_APP_URL`, varsayılan `https://okliva.com.tr`)

### 3.4. `ClientLicense` Yetki, Kota ve Kullanım Metrikleri
- **Entitlements (`entitlements` JSON):**
  - Mevcut: `whatsappQr`, `messagingApi`, `aiAutoReply`, `aiTranscript`, `aiAnalysis`, `pbxIntegration`, `voiceAiAgent`
  - Yeni: `metaMessaging`, `metaLeadAdsCapi`, `aiAdsManager`
- **Quotas (`quotas` JSON):**
  - Mevcut: `aiTokensLimit`, `aiRepliesLimit`, `transcriptMinutesLimit`, `callMinutesLimit`, `whatsappSessionsLimit`
  - Yeni: `metaMessagesLimit` (varsayılan `5000`), `metaCapiEventsLimit` (varsayılan `5000`)
- **Kullanım Metrikleri (`ClientLicenseUsage.metric`):**
  - Yeni: `META_MESSAGE`, `META_CAPI_EVENT`, `META_ADS_SYNC`

---

## 4. Okliva Hub ↔ Klinik CRM API Sözleşmesi

Tüm korumalı uçlar **`Authorization: Bearer <clientKey>`** (veya `x-client-key`) ve isteğe bağlı **`X-CRDent-Instance: https://klinik-domain.com`** başlığı ile çağrılır.

| Method & Uç | Yetki / Kota | Açıklama |
|---|---|---|
| `POST /api/v1/meta/oauth/start` | Aktif lisans (`metaMessaging` veya `metaLeadAdsCapi`) | OAuth URL'i ve WhatsApp Embedded Signup yapılandırmasını döner (`{ returnUrl?, includeAdsManagement? }`). |
| `GET /api/v1/meta/oauth/callback` | Public (imzalı `state`) | Meta dönüşünü işler, varlıkları keşfeder, token'ları şifreli saklar ve `returnUrl`'e redirect eder. |
| `POST /api/v1/meta/oauth/select-assets` | Aktif lisans | `{ pageId?, igAccountId?, adAccountId?, pixelId? }` ile aktif varlıkları seçer ve `subscribed_apps` aboneliğini kurar. |
| `POST /api/v1/meta/whatsapp/embedded-signup` | `metaMessaging` | `{ code?, wabaId, phoneNumberId, displayPhoneNumber? }` ile WhatsApp Cloud API bağlantısını tamamlar ve WABA'yı abone eder. |
| `GET /api/v1/meta/status` | Aktif lisans | Token sızdırmadan bağlı varlıkları, abonelikleri, izinleri (`hasAdsManagement`), son webhook zamanını ve Hub yapılandırma durumunu döner. |
| `POST /api/v1/meta/disconnect` | Aktif lisans | `{ scope?: 'all' | 'whatsapp' | 'page' | 'ads' }` ile seçili bağlantıyı temizler. |
| `POST /api/v1/meta/messages/send` | `metaMessaging` + `metaMessagesLimit` | `{ channel: 'WHATSAPP' | 'INSTAGRAM_DM' | 'MESSENGER', to, text?, template? }` gönderimi. |
| `POST /api/v1/meta/capi/event` | `metaLeadAdsCapi` + `metaCapiEventsLimit` | CRM dönüşüm olayını CAPI for CRM standardında ilgili Pixel'e gönderir. |
| `POST /api/v1/meta/leads/sync` | `metaLeadAdsCapi` | `{ since?, limit? }` ile Page Lead Ads formlarından son lead'leri çekip normalize döner (90 günlük yedek senkronizasyon). |
| `GET /api/v1/meta/ads/overview` | `aiAdsManager` (`ads_read`) | `?datePreset=last_30d&since=&until=` ile kampanya/adset/ad + insights verilerini döner. |
| `POST /api/v1/meta/ads/mutate` | `aiAdsManager` (`ads_management` — Dalga 2) | `{ entityId, entityType, status?, dailyBudgetCents? }` güncellemesi yapar. `ads_management` yoksa `403` döner. |
| `GET /api/v1/meta/webhooks/deliveries` | Aktif lisans | Son 30 webhook teslimat kaydını döner. |

### Hub → Klinik Webhook Teslim Sözleşmesi (`POST {lastInstanceUrl}/api/webhooks/meta-hub`)
- Başlıklar:
  - `Content-Type: application/json`
  - `x-okliva-client-key: <clientKey>`
  - `x-okliva-hub-signature: sha256=<HMAC_SHA256(clientKey, rawBody)>`
- Gövde:
```json
{
  "source": "okliva-meta-hub",
  "receivedAt": "2026-12-21T10:00:00.000Z",
  "object": "page",
  "assetId": "1234567890",
  "payload": { "...": "ham Meta webhook gövdesi" },
  "enrichedLeads": [
    {
      "leadgenId": "987654321",
      "formId": "111222333",
      "pageId": "1234567890",
      "name": "Ahmet Yılmaz",
      "phone": "05321234567",
      "email": "ahmet@ornek.com",
      "campaignId": "444",
      "campaignName": "İmplant Kampanyası",
      "adsetId": "555",
      "adsetName": "İstanbul 35+",
      "adId": "666",
      "adName": "Video 1",
      "platform": "ig",
      "isOrganic": false,
      "createdTime": "2026-12-21T09:59:55+0000",
      "rawFieldData": []
    }
  ]
}
```

---

## 5. Meta CRM Olarak Görünme & Conversions API for CRM (CAPI) Standardı

Okliva'nın Meta Events Manager ve Lead Ads tarafında **CRM** olarak tanınması ve reklam algoritmalarının gerçek hasta/satış verisiyle optimize edilmesi için tüm CAPI çağrıları şu kurallara uyar:

- `action_source`: `"system_generated"`
- `custom_data.event_source`: `"crm"`
- `custom_data.lead_event_source`: `"Okliva"`
- `user_data.lead_id`: **Meta'nın orijinal `leadgen_id` değeri** (asla hashlenmez, CRM UUID yazılmaz)
- `user_data.em`, `user_data.ph`, `user_data.fn`, `user_data.ln`: Normalize edilip **SHA-256** ile hashlenir (zaten 64 hex karakter ise çift hashleme yapılmaz).

| CRM Olayı / Lead Durumu | Meta `event_name` |
|---|---|
| `LEAD_CREATED` (Yeni Lead) | `Lead` |
| `LEAD_CONTACTED` (İletişime Geçildi) | `Contact` |
| `APPOINTMENT_BOOKED` (Randevu Alındı) | `Schedule` |
| `CLINIC_VISIT` (Klinik Ziyareti) | `ClinicVisit` |
| `TREATMENT_APPROVED` (Tedavi Onaylandı) | `TreatmentApproved` |
| `SALE` (Satıldı) | `Purchase` |
| `PAYMENT_RECEIVED` (Ödeme Alındı) | `PaymentReceived` |

---

## 6. Aşama 2 Detaylı Tasarımı — `saatci-crm` İkili Mod & Sıfır Kesintili Göç

`saatci-crm` aktif reklam aldığından ve mevcut müşteri portfolyosundaki Meta App ile CRM dönüşümleri gönderdiğinden **sıfır kesintili ikili (dual-mode)** geçiş uygulanacaktır:

1. **Sağlayıcı Katmanı (`saatci-crm/backend/src/services/channelProviders.ts`):**
   - `OKLIVA_META_HUB` provider tipi eklenecek.
   - `WHATSAPP`, `INSTAGRAM_DM`, `MESSENGER` kanalları `provider === 'OKLIVA_META_HUB'` olduğunda yerel token aramadan `POST ${apiBaseUrl}/meta/messages/send` ucunu çağıracak.
   - Mevcut yerel Meta token ayarları **silinmeyecek**.
2. **Webhook Alıcısı (`saatci-crm/backend/src/routes/webhooks.ts`):**
   - `POST /api/webhooks/meta-hub` ucu eklenecek.
   - `x-okliva-client-key` ve `x-okliva-hub-signature` (HMAC-SHA256) doğrulaması yapılacak.
   - `enrichedLeads` geldiğinde mevcut `Lead` tablosunda `externalId = leadgenId` kontrolü yapılacak (yerel webhook ile aynı anda gelse bile çift kayıt oluşmaz!).
   - Mesajlaşma olayları doğrudan mevcut `ingestMessage()` / `markConversationRead()` / `updateMessageStatuses()` fonksiyonlarına beslenecek.
3. **CAPI & Lead Sync İkili Modu (`tracking.ts` ve `metaSyncJob.ts`):**
   - `META_CAPI` gönderiminde: `metaHubMode === 'HUB'` (veya Hub bağlı ve yerel CAPI kapalı) ise `/api/v1/meta/capi/event` kullanılır; `DUAL` geçiş sürecinde yerel CAPI yedeği tutulur (aynı `event_id` ile Meta tarafında deduplication sağlanır); doğrulama tamamlanınca yerel CAPI kapatılıp `HUB` moduna geçilir.
   - `metaSyncJob.ts` 90 günlük yedek senkronizasyonu `POST /api/v1/meta/leads/sync` üzerinden çalıştırıp `externalId = leadgenId` ile tekilleştirerek kaydeder.
4. **Tek Tık Kurulum Arayüzü (`saatci-crm/frontend`):**
   - Entegrasyonlar ekranında **"Meta & WhatsApp'ı Tek Tıkla Bağla"** kartı:
     - Kanal durum rozetleri (WhatsApp Cloud, Instagram DM, Messenger, Lead Ads, Pixel/CAPI, Reklam Hesabı).
     - `Meta ile Bağlan` (OAuth) ve `WhatsApp Cloud API Bağla` (Embedded Signup) butonları.
     - Çoklu sayfa / reklam hesabı / pixel seçim modalı.
     - Geçiş modu göstergesi (`Yerel` / `İkili Geçiş` / `Okliva Hub`).
5. **Sıfır Kesintili Geçiş Kontrol Listesi:**
   - [ ] Hub üzerinden `saatci-crm` OAuth bağlantısını kur (yerel webhook açık kalsın).
   - [ ] `POST /api/webhooks/meta-hub` üzerinde test lead + mesaj alımını doğrula.
   - [ ] `testEventCode` ile Hub CAPI gönderimini Events Manager Test Events ekranında doğrula.
   - [ ] `externalId` / `event_id` tekilleştirmesiyle çift kayıt olmadığını onayla.
   - [ ] Yerel `META_LEAD_ADS` / `META_CAPI` entegrasyonunu pasifize et ve sadece `OKLIVA_META_HUB` ile devam et.

---

## 7. Aşama 3 Detaylı Tasarımı — Omnichannel AI Yazışma Otomasyonu

Mevcut santral AI altyapısı (`saatci-crm/backend/src/services/aiAgent.ts` + Okliva Hub `/api/v1/ai/chat`) tüm mesaj kanallarına (**WhatsApp Cloud, WhatsApp QR, Instagram DM, Facebook Messenger**) bağlanacaktır:

1. **Debounce (Bekleme Penceresi):** Hasta art arda kısa mesajlar attığında (örn. "merhaba" / "implant" / "fiyat ne kadar") 4–6 saniye beklenip son mesajlar tek bir bağlamda AI'a gönderilir ve tek, doğal bir yanıt üretilir.
2. **İnsan Devralma (Human Takeover):** Çağrı merkezi veya satış personeli konuşmaya manuel yanıt yazdığında AI o konuşmada yapılandırılabilir süre boyunca (varsayılan 4 saat) otomatik susar; panelde tek tıkla **"AI'ı Tekrar Aç"** butonu bulunur.
3. **Mesai Saati & Kanal Bazlı Prompt:** Her kanal için ayrı `aiPrompt`, ton ve mesai dışı karşılama kuralı.
4. **Yapılandırılmış Aksiyonlar (Structured JSON Output):** AI yanıtla birlikte aksiyon döner:
   - `extract_contact`: Mesajdan ad-soyad, telefon, ilgilenilen tedavi bilgisini çıkarıp otomatik `Lead` oluşturma/güncelleme.
   - `check_slots` / `request_appointment`: Uygun ön muayene saatlerini sorgulayıp hastaya sunma, onaylanınca taslak/kesin ön muayene randevusu oluşturma.
   - `handoff_to_human`: Fiyat pazarlığı, şikayet veya tıbbi acil durumda konuşmayı "İnsan Bekliyor" durumuna alıp ekibe bildirim düşürme.
5. **Santral (PBX) + Yazışma Birleşik Bağlamı:** Aynı telefon numarasına ait son çağrı kaydının transkript özeti (`CallLog` / AI analizi), yazışma AI sistem prompt'una özet olarak eklenir. Böylece *"Az önce telefonda konuştuk"* diyen hastayı AI tanır.

---

## 8. Aşama 4 Detaylı Tasarımı — AI Reklam Yönetimi

1. **Dalga 1 (`ads_read` ile hemen çalışır):**
   - Hub `GET /api/v1/meta/ads/overview` ile kampanya, adset, reklam ve insights (`spend`, `impressions`, `clicks`, `ctr`, `cpc`, `leads`, `cpl`) verilerini çeker.
   - `saatci-crm` bu verileri CRM'deki `Lead` → `Appointment` (geldi/gelmedi) → `TreatmentPlan` (onaylandı) → `Invoice` (tahsilat) kayıtlarıyla eşleştirir.
   - Hesaplanan gerçek metrikler: **Gerçek Randevu Maliyeti**, **Klinik Ziyaret Oranı**, **Gerçek ROAS**.
   - AI günlük/haftalık özet üretir ve `AdRecommendation` tablosuna öneriler ekler (bütçe kaydırma, düşük performanslı reklam uyarısı, yeni Türkçe reklam metni/kanca üretimi).
2. **Dalga 2 (`ads_management` onayı sonrası):**
   - **"AI Önerir → Yönetici Tek Tık Onaylar → Hub Uygular (`POST /api/v1/meta/ads/mutate`)"** akışı aktif edilir.
   - Güvenlik korumaları (Guardrails): Günlük bütçe üst limiti, tek seferde maks % değişim oranı, zorunlu yönetici onayı ve tam audit log kaydı.

---

## 9. Aşama 5 Detaylı Meta Developers & App Review Rehberi

### 9.1. Meta Uygulaması Kurulumu
1. `https://developers.facebook.com` adresinde doğrulanmış Tech Provider **Business Portfolio** altında **Okliva** adlı yeni bir Business uygulaması oluştur.
2. Eklenecek ürünler / use case'ler:
   - **WhatsApp** (Embedded Signup Configuration ID oluştur → `metaEmbeddedSignupConfigId`)
   - **Messenger**
   - **Instagram**
   - **Facebook Login for Business**
   - **Webhooks**
   - **Marketing API**
3. Sabit URL tanımları:
   - **Webhook Callback URL:** `https://okliva.com.tr/api/webhooks/meta`
   - **Webhook Verify Token:** Okliva Panel → Lisanslar → Merkezi Ayarlar ekranındaki `metaVerifyToken`
   - **Valid OAuth Redirect URI:** `https://okliva.com.tr/api/v1/meta/oauth/callback`
   - **Privacy Policy URL:** `https://okliva.com.tr/gizlilik` (yayında ve erişilebilir olmalı)
   - **Data Deletion Callback / Instructions URL:** `https://okliva.com.tr/veri-silme`
4. Abone olunacak Webhook nesneleri ve alanları:
   - **Page:** `leadgen`, `messages`, `messaging_postbacks`, `message_reactions`
   - **Instagram:** `messages`, `messaging_postbacks`, `message_reactions`
   - **WhatsApp Business Account:** `messages`
5. App ID, App Secret, Verify Token ve Embedded Signup Config ID değerlerini **Okliva Panel (`okliva.com.tr/panel/lisanslar`) → Merkezi AI, Meta Hub & Servis Keyleri** bölümüne (veya backend `.env` dosyasına) gir.

### 9.2. App Review Screencast Listesi
- **Dalga 1 Screencast'leri:**
  1. `saatci-crm` içinden tek tık Meta OAuth + WhatsApp Embedded Signup bağlama.
  2. WhatsApp Cloud API gelen/giden mesajlaşma (`whatsapp_business_messaging`, `whatsapp_business_management`).
  3. Facebook Messenger gelen/giden mesajlaşma (`pages_messaging`, `pages_manage_metadata`, `pages_show_list`).
  4. Instagram DM gelen/giden mesajlaşma (`instagram_basic`, `instagram_manage_messages`).
  5. Meta Lead Ads formundan lead çekme ve CAPI dönüşüm olayı gönderimi (`leads_retrieval`, `pages_read_engagement`, `business_management`).
  6. Reklam performans dashboard'u ve gerçek ROAS raporu (`ads_read`).
- **Dalga 2 Screencast'i:**
  1. AI önerisini yöneticinin tek tıkla onaylayıp kampanya durumunu / bütçesini güncellemesi (`ads_management`).

---

## 10. Canlı İlerleme Takip Listesi

### Aşama 1 — Okliva Hub (`CRDent`) Merkezi Meta Altyapısı
- [x] `META_HUB_PLAN.md` master dokümanı oluşturuldu
- [x] `schema.prisma` ve idempotent SQL migration (`ClientMetaConnection`, `ClientMetaWebhookDelivery`)
- [x] `oklivaHub.ts` Meta Hub ayarları (DB şifreli + `.env` fallback) ve public status
- [x] `services/metaHub.ts` (OAuth, Embedded Signup, varlık seçimi, `subscribed_apps`, outbound mesaj, CAPI for CRM, lead sync, ads overview/mutate, webhook router)
- [x] `routes/metaHub.ts` (`/api/v1/meta/*`), `licenseServer.ts` yeni yetki/kota/metrikler, `webhooks.ts` merkezi yönlendirme, `index.ts` bağlama, `.env.example`
- [x] `website/` tipler ve `PanelLicensesPage.tsx` Meta Hub ayar formu + durum rozetleri
- [x] `prisma validate` / `prisma generate` / `backend` build / `website` build doğrulaması

### Aşama 2 — `saatci-crm` İkili Mod & Tek Tık Kurulum
- [x] `OKLIVA_META_HUB` provider tipi (`channelProviders.ts`)
- [x] `POST /api/webhooks/meta-hub` alıcısı (HMAC + `clientKey` doğrulama + `leadgen_id` tekilleştirme)
- [x] `tracking.ts` ve `metaSyncJob.ts` dual-mode (`LOCAL` / `DUAL` / `HUB`)
- [x] Frontend tek tık kurulum kartı + çoklu varlık seçim alanı + WhatsApp Embedded Signup formu (`MetaHubPanel.tsx`)
- [ ] `saatci-crm` aktif reklam akışında sıfır kesintili geçiş doğrulaması *(Meta Developers kurulumu sonrası canlıda yapılacak)*

### Aşama 3 — Omnichannel AI Yazışma Otomasyonu
- [x] Gelen mesaj debounce kuyruğu (`aiDebounceSeconds`, varsayılan 5 sn)
- [x] Human Takeover (manuel yanıtta AI duraklatma + `AI'ı Tekrar Aç` butonu)
- [x] Structured JSON CRM aksiyonları (`extractContact`, müsait slot ipuçları, `handoffToHuman`)
- [x] Santral (PBX) çağrı transkript özetinin yazışma AI bağlamına eklenmesi

### Aşama 4 — AI Reklam Yönetimi
- [x] Dalga 1 (`ads_read`): Insights + CRM gerçek Randevu/Ziyaret/ROAS eşleştirme + `AdRecommendation` AI önerileri (`aiAdsManager.ts` + `AiAdsManagerPanel.tsx`)
- [x] Dalga 2 (`ads_management`): Onaylı AI yürütme + bütçe üst limiti/adım koruması (`aiAdsMaxDailyBudget`, `aiAdsMaxBudgetStepPct`)

### Aşama 5 — Meta Developers Kurulumu & App Review
- [x] Yasal sayfalar (`/gizlilik`, `/veri-silme`) ve Meta Data Deletion callback (`POST /api/v1/meta/data-deletion`)
- [x] Tech Provider portfolyosu (**Crafters Group**, `business_id=174779996552435`) altında **Okliva** Meta App oluşturuldu (**App ID:** `2161511918067768`), App Settings > Basic ve OAuth Redirect URI (`https://okliva.com.tr/api/v1/meta/oauth/callback`) kaydedildi
- [x] `1024×1024` App Icon kaydedildi ve **WhatsApp Embedded Signup Configuration ID** oluşturuldu (**Config ID:** `1972154377140450`, System User Access Token / süresiz, `whatsapp_business_management` + `whatsapp_business_messaging`)
- [x] Deploy tamamlandıktan sonra Okliva Panel'e App ID / App Secret / Verify Token / Config ID girişi + Meta **Webhooks** (`https://okliva.com.tr/api/webhooks/meta`) doğrulama ve abonelik (`Page`: `leadgen`, `messages`, `messaging_postbacks`, `message_reactions`; `Instagram`: `messages`, `messaging_postbacks`, `message_reactions`, `messaging_seen`; `WhatsApp Business Account`: `messages`, `account_update`, `message_template_status_update`, `smb_message_echoes`) + **JS SDK Allowed Domain** (`https://okliva.com.tr/`) eklendi
- [x] Canlı `meta-devtools` MCP denetimi yapıldı (`Okliva` / `2161511918067768`, taslak `2161511978067762`) ve eksiksiz başvuru paketi oluşturuldu: [META_APP_REVIEW_PACK.md](file:///c:/Users/EXCALIBUR/Documents/CRDent/META_APP_REVIEW_PACK.md)
- [ ] Development Mode canlı uçtan uca test (`saatci-crm`) ve `api_precheck` çağrıları *(detaylar `META_APP_REVIEW_PACK.md` Bölüm 2)*
- [ ] Dalga 1 App Review başvurusu ve onay *(e-posta doğrulama, Dalga 2'lik 3 izni taslaktan çıkarma, `test_page`, screencast & form metinleri → `META_APP_REVIEW_PACK.md`)*
- [ ] Dalga 2 (`ads_management`, `pages_manage_ads`, `Marketing API Access Tier`) App Review başvurusu ve onay
