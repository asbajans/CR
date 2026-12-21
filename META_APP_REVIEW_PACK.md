# Okliva — Meta App Review Başvuru Paketi (Dalga 1)

**Uygulama:** Okliva  
**App ID:** `2161511918067768`  
**Business Portfolio:** Crafters Group (`174779996552435`)  
**Taslak Submission ID:** `2161511978067762` (`UNSUBMITTED`)  
**Denetim Kaynağı:** Canlı `meta-devtools` MCP denetimi  
**Denetim Tarihi:** 2026-12-21  

> [!IMPORTANT]
> **MCP Yetki Sınırı:** Meta'nın resmi DevTools MCP sunucusu (`devtools_app_review_manage`) yalnızca mevcut bir taslağa izin ekleme (`add_to_app_review`) işlemini destekler. **Form metinlerini doldurma, screencast video yükleme, taslaktan fazla izin çıkarma, iletişim e-postası doğrulama, `test_page` seçme ve "Submit for Review" butonuna basma** işlemleri Meta tarafından MCP/API'ye kapalıdır ve Meta App Dashboard üzerinden yapılmalıdır.

---

## 1. Canlı MCP Denetim Özeti (`2161511918067768`)

### Hazır (Yeşil) Olanlar

| Alan | Durum | Canlı Değer / Detay |
| --- | --- | --- |
| Uygulama Modu | ✅ Hazır | `live_mode` (`is_live: true`, `status: null`) |
| Business Verification | ✅ Hazır | `business_verification_passes: true` (Crafters Group `174779996552435`) |
| Compliance | ✅ Hazır | `overall_status: "compliant"`, `required_actions: []`, `open_violation_count: 0` |
| Gizlilik Politikası | ✅ Hazır | `has_privacy_policy: true` → `https://okliva.com.tr/gizlilik` |
| Veri Silme URL | ✅ Hazır | `https://okliva.com.tr/veri-silme` |
| App Icon | ✅ Hazır | Yüklenmiş (`app_icon_url` dolu) |
| App Domains | ✅ Hazır | `okliva.com.tr`, `demo.okliva.com.tr` |
| OAuth Redirect URIs | ✅ Hazır | `https://okliva.com.tr/api/v1/meta/oauth/callback`, `https://demo.okliva.com.tr/api/v1/meta/oauth/callback`, `https://www.okliva.com.tr/api/v1/meta/oauth/callback` |
| JS SDK Allowed Domains | ✅ Hazır | `https://okliva.com.tr/`, `https://demo.okliva.com.tr/` |
| Use Cases (5 adet) | ✅ Hazır | `FACEBOOK_MESSAGING`, `INSTAGRAM_BUSINESS`, `MARKETING_API_ADS_ANALYTICS`, `MARKETING_API_LEADS_CAPTURE`, `WHATSAPP_BUSINESS_MESSAGING` |
| Webhook Abonelikleri (3 adet) | ✅ Hazır | `page` (`messages`, `leadgen`, `messaging_postbacks`, `message_reactions`), `instagram` (`messages`, `messaging_postbacks`, `message_reactions`, `messaging_seen`), `whatsapp_business_account` (`messages`, `account_update`, `message_template_status_update`, `smb_message_echoes`) — tümü `enabled: true`, `https://okliva.com.tr/...` |
| Önceki Başvuru Geçmişi | ✅ Temiz | `history.submissions: []`, `has_been_previously_reviewed: false` |

### Düzeltilmesi Gereken Ayarlar ve Tespit Edilen Engeller

| Alan | Durum | Bulgu |
| --- | --- | --- |
| `can_submit` | ❌ Engel | `false` (`cannot_submit_reason`: `"Cannot submit to App Review while a previous submission is in review."` — taslak ve eksik `api_precheck`/adım gereksinimleri tamamlanana kadar Meta gönderimi engelliyor) |
| `contact_email_verified` | ⚠️ Eksik | `false` (`ahmedsaidbulut@gmail.com` doğrulanmamış) |
| `terms_of_service_url` | ℹ️ Opsiyonel | `null` (isteğe bağlı olarak eklenebilir) |
| Son 30 Gün API Çağrısı | ❌ Engel | `total_calls: 0` (quota: `240`) |
| Taslak Kapsamı | ❌ Engel | Taslak `2161511978067762` içinde **15 izin** var; Dalga 2'ye ait `Marketing API Access Tier` (`0/500`), `ads_management` ve `pages_manage_ads` Dalga 1 taslağından çıkarılmalı |
| `pages_messaging` Test Sayfası | ❌ Engel | `test_page` adımı tamamlanmamış |

### Taslak `2161511978067762` İçindeki 15 İznin Canlı Durumu

Tümü için `standard_access: true`, `advanced_access: false`, `in_current_submission: true`:

| # | İzin / Özellik | Dalga | `api_testing` | Eksik Adımlar |
| ---: | --- | --- | --- | --- |
| 1 | `whatsapp_business_management` | Dalga 1 | **`ERROR` (`0/1`)** | `use_case`, `screencast`, `api_precheck`, `data_use_checkup` |
| 2 | `whatsapp_business_messaging` | Dalga 1 | `NOT_STARTED` (`0/1`) | `use_case`, `screencast`, `api_precheck`, `data_use_checkup` |
| 3 | `pages_show_list` | Dalga 1 | Yok | `use_case`, `screencast`, `data_use_checkup` |
| 4 | `pages_read_engagement` | Dalga 1 | `NOT_STARTED` (`0/1`) | `use_case`, `screencast`, `api_precheck`, `data_use_checkup` |
| 5 | `pages_manage_metadata` | Dalga 1 | `NOT_STARTED` (`0/1`) | `use_case`, `screencast`, `api_precheck`, `data_use_checkup` |
| 6 | `pages_messaging` | Dalga 1 | `NOT_STARTED` (`0/1`) | `use_case`, `screencast`, `api_precheck`, `data_use_checkup`, **`test_page`** |
| 7 | `instagram_basic` | Dalga 1 | `NOT_STARTED` (`0/1`) | `use_case`, `screencast`, `api_precheck`, `data_use_checkup` |
| 8 | `instagram_manage_messages` | Dalga 1 | Yok (önkoşul: `instagram_basic`) | `use_case`, `screencast`, `data_use_checkup` |
| 9 | `leads_retrieval` | Dalga 1 | Yok | `use_case`, `data_use_checkup` |
| 10 | `ads_read` | Dalga 1 | `NOT_STARTED` (`0/1`) | `use_case`, `screencast`, `api_precheck`, `data_use_checkup` |
| 11 | `business_management` | Dalga 1 | `NOT_STARTED` (`0/1`) | `use_case`, `screencast`, `api_precheck`, `data_use_checkup` |
| 12 | `public_profile` | Dalga 1 | Yok | `data_use_checkup` |
| 13 | **`Marketing API Access Tier`** | **Dalga 2 (ÇIKAR)** | **`NOT_STARTED` (`0/500`)** | `use_case`, `api_precheck`, `data_use_checkup` |
| 14 | **`ads_management`** | **Dalga 2 (ÇIKAR)** | `NOT_STARTED` (`0/1`) | `use_case`, `screencast`, `api_precheck`, `data_use_checkup` |
| 15 | **`pages_manage_ads`** | **Dalga 2 (ÇIKAR)** | `NOT_STARTED` (`0/1`) | `use_case`, `screencast`, `api_precheck`, `data_use_checkup` |

---

## 2. Gönderim Öncesi Engel Kaldırma Kontrol Listesi (Tam Sıra)

### Adım 1 — İletişim E-postasını Doğrula
1. Aç: `https://developers.facebook.com/apps/2161511918067768/settings/basic/`
2. `ahmedsaidbulut@gmail.com` adresinin doğrulama bağlantısına tıklayıp `contact_email_verified` durumunu onaylı hale getir.
3. İsteğe bağlı olarak **Terms of Service URL** alanını doldur (`https://okliva.com.tr/...` varsa).

### Adım 2 — Taslak `2161511978067762` İçinden Dalga 2 İzinlerini Çıkar
1. Aç: `https://developers.facebook.com/apps/2161511918067768/app-review/submissions/`
2. Dalga 1'in hızlı onaylanması için şu 3 kalemi mevcut taslaktan **kaldır**:
   - **`Marketing API Access Tier`** *(500 başarılı API çağrısı şartı nedeniyle 0/500 iken gönderimi doğrudan bloke eder)*
   - **`ads_management`** *(Dalga 2'de aynı App ID üzerinden eklenecek)*
   - **`pages_manage_ads`** *(Dalga 2'de `ads_management` ile birlikte eklenecek)*
3. Taslakta yalnızca **11 çekirdek izin + `public_profile`** kalsın:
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
   - `public_profile`

### Adım 3 — `api_precheck` Çağrılarını Tetikle (Her İzin İçin En Az 1 Başarılı Çağrı)
Meta App Review dokümantasyonuna göre başarılı test API çağrılarının panele yansıması **24–48 saat** sürebilir (son 30 gün içinde yapılmış olmalıdır). Graph API Explorer veya doğrudan Okliva (`2161511918067768`) üzerinden üretilmiş token ile şu çağrıları çalıştır:

| İzin | Mevcut Durum | Çalıştırılacak Graph API Çağrısı |
| --- | --- | --- |
| `business_management` | `NOT_STARTED` (`0/1`) | `GET /me/businesses` |
| `pages_show_list` | Precheck yok (yine de çağır) | `GET /me/accounts` |
| `pages_read_engagement` | `NOT_STARTED` (`0/1`) | `GET /{page-id}?fields=id,name,fan_count,instagram_business_account` |
| `pages_manage_metadata` | `NOT_STARTED` (`0/1`) | `GET /{page-id}/subscribed_apps` (ve gerekiyorsa `POST /{page-id}/subscribed_apps`) |
| `pages_messaging` | `NOT_STARTED` (`0/1`) | `GET /{page-id}/conversations?platform=messenger` ve bir test/admin kullanıcısına `POST /{page-id}/messages` ile 1 test yanıtı |
| `instagram_basic` | `NOT_STARTED` (`0/1`) | `GET /{ig-user-id}?fields=id,username,name` |
| `ads_read` | `NOT_STARTED` (`0/1`) | `GET /{ad-account-id}/campaigns?fields=id,name,status` ve `GET /{ad-account-id}/insights?date_preset=last_7d` |
| `whatsapp_business_management` | **`ERROR` (`0/1`)** | Okliva (`2161511918067768`) Embedded Signup / System User token'ı ile `GET /{waba-id}?fields=id,name` ve `GET /{waba-id}/phone_numbers` |
| `whatsapp_business_messaging` | `NOT_STARTED` (`0/1`) | `POST /{phone-number-id}/messages` (izinli test alıcı numarasına `hello_world` şablonu veya 1 test metni gönder) |

> [!TIP]
> Çağrılar tamamlandıktan sonra 24–48 saat içinde `meta-devtools` MCP üzerinden `devtools_app_review` (`privileges`) yeniden çalıştırılarak her bir izinde `api_testing.status` değerinin tamamlandığı doğrulanabilir.

### Adım 4 — İncelemeci İçin Canlı Test Ortamı Hazırla (`demo.okliva.com.tr`)
Meta incelemecileri, sağlanan test bilgileriyle giriş yapıp **Facebook Login / OAuth, varlık seçimi, mesajlaşma ve lead akışını** hiçbir telefon/kayıt duvarına takılmadan uçtan uca test edebilmelidir.

Önerilen ikili yapı:
- **Herkese Açık Demo Hesabı (`demo.okliva.com.tr`):** Lead Kapısı (Ad, E-posta, Telefon) aktif; harici Meta OAuth / WhatsApp QR / Santral bağlantıları güvenlik nedeniyle kilitli.
- **Özel Meta Reviewer Test Hesabı (ör. `metareview@okliva.com.tr`):** Doğrudan e-posta + şifre girişi (Lead Kapısı bypass), test amaçlı Meta OAuth / Messenger / Instagram / WhatsApp / Lead Ads / Ads Read ekranları aktif ve yalnızca test varlıklarına bağlı.

### Adım 5 — `pages_messaging` Altında `test_page` Seç
1. App Review taslağında `pages_messaging` satırını aç.
2. **Test Page** adımında incelemede kullanılacak aktif Facebook test sayfasını seç ve kaydet.

### Adım 6 — Metinleri, Videoları ve Data Use Checkup Yanıtlarını Girip Gönder
Aşağıdaki Bölüm 3, 4, 5 ve 6'daki hazır içerikleri kullanarak tüm formları doldur ve `Submit for Review` butonuna bas.

---

## 3. Genel İncelemeci Talimatları & App Verification (İngilizce — Kopyala/Yapıştır)

```text
Okliva (https://okliva.com.tr) is a B2B SaaS CRM designed for dental clinics to manage patient inquiries, appointments, and clinic marketing performance in one unified workspace.

Test Environment & Credentials:
- Login URL: https://demo.okliva.com.tr
- Email: [REVIEWER_EMAIL]
- Password: [REVIEWER_PASSWORD]
- Test Facebook Page: [TEST_PAGE_NAME]
- Test Instagram Business Account: [TEST_IG_USERNAME]

Step-by-step Testing Guide:
1. Open https://demo.okliva.com.tr and sign in using the reviewer credentials above.
2. Navigate to "Integrations" -> "Okliva Meta Hub".
3. Click "Connect with Meta" to start the Facebook Login for Business OAuth flow (redirect URI: https://okliva.com.tr/api/v1/meta/oauth/callback).
4. Grant access to the test Business Portfolio, Facebook Page, connected Instagram Business account, and Ad Account, then confirm asset selection inside the Okliva Meta Hub panel.
5. (For WhatsApp) Click "Connect WhatsApp (Embedded Signup)" to launch Meta WhatsApp Embedded Signup using Configuration ID 1972154377140450 and link a test WABA/phone number.
6. Navigate to "Messaging" (Unified Inbox):
   - Inbound Facebook Messenger, Instagram DM, and WhatsApp messages sent to the connected test assets arrive in real time via webhooks (https://okliva.com.tr/api/webhooks/meta).
   - Select any conversation and send a reply directly from the CRM inbox.
   - Each conversation displays the connected channel/account badge and supports manual human takeover (pausing automated assistant drafts at any time).
7. Navigate to "Leads / CRM Pipeline" to view incoming Facebook Lead Ads submissions retrieved via webhooks and converted into patient lead records.
8. Navigate to "Marketing / Ads Insights" to view read-only campaign metrics (spend, impressions, clicks, leads) matched against CRM appointments and conversions.

Privacy & Data Deletion:
- Privacy Policy: https://okliva.com.tr/gizlilik
- Data Deletion Instructions: https://okliva.com.tr/veri-silme
- Automated Meta Data Deletion Callback: https://okliva.com.tr/api/v1/meta/data-deletion
- Clinic staff can also disconnect Meta assets at any time inside the Meta Hub panel, immediately stopping webhook syncing and revoking stored tokens.
```

---

## 4. Dalga 1 İzinleri İçin `use_case` Metinleri (İngilizce — Kopyala/Yapıştır)

### 1. `whatsapp_business_management`
```text
Okliva is a B2B dental clinic CRM that allows authorized clinic administrators to connect their own WhatsApp Business Accounts (WABA) via Meta Embedded Signup inside our Integrations > Okliva Meta Hub panel.

We use `whatsapp_business_management` to:
- Retrieve the clinic's authorized WABA details and connected business phone numbers after Embedded Signup.
- Verify phone number registration and display account/connection health inside the clinic's CRM dashboard.
- Subscribe the clinic's WABA to our webhook endpoint so incoming patient messages and status updates are delivered in real time.

No WhatsApp Business assets are accessed unless the clinic administrator explicitly connects them through Meta's official flow, and tokens are stored encrypted per tenant with strict data isolation.
```

### 2. `whatsapp_business_messaging`
```text
Okliva enables dental clinic front-desk and patient coordinator teams to communicate with patients over WhatsApp directly from the clinic's unified CRM inbox.

We use `whatsapp_business_messaging` to:
- Receive inbound WhatsApp patient inquiries (appointment requests, treatment questions, rescheduling) via webhook into the clinic's Messaging inbox.
- Allow clinic agents to send real-time replies to patients who initiated a conversation or opted in.
- Deliver appointment reminders and approved status updates while honoring Meta's messaging policies and 24-hour customer service window.

All messages are strictly scoped to the clinic's own connected WhatsApp phone number, with full conversation visibility and human agent control.
```

### 3. `pages_show_list`
```text
Okliva allows dental clinic administrators to connect one or more Facebook Pages they manage during the Meta Hub onboarding flow.

We use `pages_show_list` to:
- Fetch the list of Facebook Pages the authenticated administrator has granted access to during Facebook Login for Business.
- Display those authorized Pages inside Okliva Meta Hub so the administrator can explicitly choose which Page(s) to connect to their CRM workspace.
- Let multi-branch clinics manage multiple clinic Pages under separate channel badges.

Only Pages explicitly selected by the user are synced; unselected Pages are ignored and no data is shared across clinics.
```

### 4. `pages_read_engagement`
```text
Okliva connects dental clinic Facebook Pages to our CRM inbox and Lead Ads reporting modules so clinics can identify their active Page assets and link them to Instagram Business accounts and ad campaigns.

We use `pages_read_engagement` to:
- Read basic Page metadata (Page ID, name, and linked Instagram Business account reference) for the Pages explicitly authorized by the clinic administrator.
- Verify Page connectivity and display accurate account labels inside the CRM hub and conversation headers.
- Support read-only association between connected Pages, Lead Ads forms, and CRM performance reports.

We do not scrape public pages, modify public Page posts, or sell/share Page engagement data with third parties.
```

### 5. `pages_manage_metadata`
```text
Okliva delivers real-time Facebook Messenger messages and Lead Ads submissions directly to the clinic's CRM workspace via webhooks.

We use `pages_manage_metadata` to:
- Subscribe each clinic-selected Facebook Page to Okliva's webhook endpoint (`/{page-id}/subscribed_apps`) for `messages`, `messaging_postbacks`, `message_reactions`, and `leadgen` events.
- Verify active webhook subscription status inside our Meta Hub diagnostic panel.
- Unsubscribe the Page cleanly when the clinic administrator disconnects the Page from Okliva.

This permission is strictly limited to managing webhook subscriptions for Pages explicitly selected by the clinic admin.
```

### 6. `pages_messaging`
```text
Okliva provides a unified omnichannel inbox where dental clinic teams manage incoming patient inquiries from Facebook Messenger alongside other clinic channels.

We use `pages_messaging` to:
- Receive inbound Messenger conversations and messages from patients reaching out to the clinic's Facebook Page via webhooks.
- Display Messenger threads in the clinic's CRM inbox with the exact connected Page badge so multi-branch staff reply from the correct Page.
- Send timely agent replies (and optional clinic-controlled drafts with instant human takeover) directly to patients within the allowed messaging window.

Okliva never sends unsolicited bulk spam or shares patient conversation data across tenant workspaces.
```

### 7. `instagram_basic`
```text
Okliva allows dental clinics to connect the Instagram Business account(s) linked to their authorized Facebook Pages so staff can identify and manage clinic Instagram DM channels inside the CRM.

We use `instagram_basic` to:
- Read basic profile metadata (IG User ID, username, display name) of the Instagram Business account(s) linked to the clinic's selected Facebook Page(s).
- Show available Instagram Business accounts in the Okliva Meta Hub selector so administrators can choose which account(s) to enable.
- Label incoming Instagram DM conversations accurately with the corresponding account badge inside the unified inbox.

We only access Instagram Business accounts explicitly authorized by the clinic administrator through Facebook Login for Business.
```

### 8. `instagram_manage_messages`
```text
Okliva helps dental clinic reception and patient-coordination teams answer patient Direct Messages received on their connected Instagram Business accounts from a single CRM inbox.

We use `instagram_manage_messages` to:
- Receive inbound Instagram DM messages, postbacks, reactions, and seen events via webhook (`https://okliva.com.tr/api/webhooks/meta`) into the clinic's CRM workspace.
- Synchronize existing authorized threads so staff have conversation context when assisting patients.
- Allow clinic agents to reply directly to Instagram DMs (with optional AI drafting and immediate human takeover) using the correct connected Instagram account.

Access is strictly limited to Instagram Business accounts explicitly connected by the clinic administrator, and messages are never sold or shared across tenants.
```

### 9. `leads_retrieval`
```text
Dental clinics using Okliva run Meta Lead Ads campaigns to generate consultation and treatment inquiries. Manual CSV downloads delay follow-up and reduce conversion rates.

We use `leads_retrieval` to:
- Receive real-time `leadgen` webhook notifications whenever a prospective patient submits a clinic's Meta Lead Ad form.
- Fetch the submitted lead details (such as name, phone, email, and form/ad metadata) via Graph API immediately after the webhook event.
- Create a deduplicated Lead record in the clinic's CRM pipeline so the call center team can contact the patient quickly and schedule a consultation.

Lead data belongs strictly to the clinic that owns the connected Page/form and is isolated per tenant in Okliva.
```

### 10. `ads_read`
```text
Okliva includes a read-only Marketing Analytics & AI Insights dashboard that helps dental clinic owners measure how their Meta ads perform in terms of real CRM outcomes (booked consultations, clinic visits, and revenue/ROAS).

We use `ads_read` to:
- List the ad accounts and campaigns explicitly granted by the clinic administrator during OAuth.
- Fetch read-only campaign, ad set, and ad performance insights (spend, impressions, clicks, reach, and lead counts).
- Match Meta spend and campaign IDs with internal CRM appointments and conversion events so clinics can evaluate real ROI and receive optimization recommendations.

In this submission wave, Okliva only requests read-only access (`ads_read`); it does not create, edit, pause, or delete ad campaigns.
```

### 11. `business_management`
```text
Okliva serves dental clinics that manage their Facebook Pages, Instagram Business accounts, Ad Accounts, and Conversions API Datasets/Pixels inside Meta Business Portfolios.

We use `business_management` to:
- Discover the authorized Business Portfolio assets explicitly granted during Facebook Login for Business without exposing unrelated portfolios.
- Scope connected Pages, Instagram accounts, Ad Accounts, and Datasets/Pixels strictly to the permissions granted by the clinic administrator.
- Allow the clinic admin to verify/select the correct Dataset (Pixel) for sending CRM lifecycle conversion events (Conversions API for CRM) and maintain accurate WhatsApp/Page ownership checks.

Okliva never accesses or displays businesses, ad accounts, or datasets outside the granular scope approved by the user.
```

---

## 5. Data Handling / Data Use Checkup Yanıtları (İngilizce)

- **How is Meta Platform Data stored and protected?**
  > Meta OAuth tokens and API secrets are encrypted at rest (AES-256-GCM) and transmitted exclusively over HTTPS/TLS. Every clinic operates in a strictly isolated tenant boundary; Platform Data from one clinic is never shared with, visible to, or combined with another clinic.
- **Data minimization & purpose limitation:**
  > Okliva only stores the minimum asset IDs, display names, message content, lead contact fields, and read-only campaign metrics required for the clinic's authorized CRM workflows. We do not sell, broker, or use Meta Platform Data to train cross-customer models or serve third-party advertising.
- **Access control & retention:**
  > Access inside the CRM is enforced by role-based access control (Admin, Call Center, Sales, Banko, Dentist). Medical records are restricted solely to Dentist and Admin roles. Platform Data is retained only while the clinic's integration remains active or as required by applicable law.
- **How can users request deletion or disconnect?**
  > Administrators can disconnect Meta integrations directly in Okliva Meta Hub (revoking stored tokens and stopping webhooks). End users can submit deletion requests via our Data Deletion page (`https://okliva.com.tr/veri-silme`), and Meta's automated deletion requests are handled by `POST https://okliva.com.tr/api/v1/meta/data-deletion` with status tracking. Privacy Policy: `https://okliva.com.tr/gizlilik`.
- **Does the app support Data Protection / Legal Compliance?**
  > Yes. Verified business entity under Crafters Group (`174779996552435`), compliant App Dashboard status (`0` open violations), and documented Privacy Policy & Data Deletion endpoints.

---

## 6. Screencast Kayıt Kontrol Listesi (Her Video 60–90 sn)

> [!TIP]
> Tüm kayıtlarda **tarayıcı adres çubuğunun görünür** olmasına, arayüz dilinin/akışının net olmasına ve mümkünse **İngilizce kısa altyazı/anlatım** eklenmesine dikkat et.

| Video | Kapsadığı İzinler | Kayıt Akışı (Adım Adım) |
| --- | --- | --- |
| **Video 1 — Onboarding & Varlık Seçimi** | `business_management`, `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata`, `instagram_basic` | 1. `demo.okliva.com.tr` giriş → `Integrations > Okliva Meta Hub`<br>2. **Connect with Meta** butonuna tıkla → Facebook Login for Business izin ekranını ve varlık seçimini göster<br>3. Okliva'ya dönüş → izin verilen Business Portfolio, Facebook Page(ler) ve bağlı Instagram hesaplarının listelendiğini göster<br>4. Page + IG seçip kaydet → Webhook abonelik durumunun aktif (`subscribed`) olduğunu göster |
| **Video 2 — Messenger & Instagram DM** | `pages_messaging`, `instagram_manage_messages`, `instagram_basic` | 1. Test Facebook/Instagram hesabından test Page/IG'ye canlı mesaj gönder<br>2. `Messaging` gelen kutusunda mesajın gerçek zamanlı düştüğünü ve **hesap etiketinin** göründüğünü göster<br>3. CRM içinden yanıt yazıp gönder → test hesabında yanıtın ulaştığını göster (ayrıca **AI'ı Duraklat / İnsan Devral** kontrolünü kısaca göster) |
| **Video 3 — WhatsApp Embedded Signup & Mesajlaşma** | `whatsapp_business_management`, `whatsapp_business_messaging` | 1. `Okliva Meta Hub` → **Connect WhatsApp (Embedded Signup)** (`Config ID: 1972154377140450`) akışını başlat<br>2. Bağlanan WABA ve telefon numarasının CRM'de göründüğünü göster<br>3. Test telefonundan gelen mesajı `Messaging` ekranında aç, yanıtla ve test telefonuna ulaştığını göster |
| **Video 4 — Meta Lead Ads** | `leads_retrieval`, `pages_show_list`, `pages_manage_metadata` | 1. Meta Lead Ads Testing Tool (veya test formu) ile 1 test lead gönder<br>2. Okliva `Leads / Pipeline` ekranında yeni lead kaydının ad/telefon/form bilgisiyle otomatik oluştuğunu göster |
| **Video 5 — Reklam Raporlama (Read-Only)** | `ads_read`, `business_management` | 1. `Okliva Meta Hub`'da izin verilen Reklam Hesabı ve Veri Seti (Dataset/Pixel) seçimini göster<br>2. `Marketing / Ads Insights` ekranını aç → kampanya harcama, gösterim, tıklama, lead ve CRM eşleştirme metriklerini göster *(yalnızca okuma amaçlı olduğunu vurgula)* |
