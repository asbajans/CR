# Okliva Mobile (Expo + React Native)

Merkezi Okliva Diş Kliniği mobil uygulaması. App Store ve Google Play'de **tek uygulama** olarak yayınlanır; her klinik kendi **Klinik Kodu** (manuel veya QR) ile giriş yapar ve kendi sunucusuna bağlanır.

## Ortam Değişkenleri

`mobile/.env` oluşturun:

```env
EXPO_PUBLIC_OKLIVA_HUB_URL=https://okliva.com.tr/api/v1
```

## Yerel Çalıştırma

```bash
cd mobile
npm install
npx expo start
```

## EAS Build Profilleri (`eas.json`)

- **Development Build (VoIP/SIP, WebRTC ve Push bildirim testi için önerilen):**
  ```bash
  eas build --profile development --platform android
  eas build --profile development --platform ios
  ```
- **Preview (Android APK / Dahili iOS dağıtım):**
  ```bash
  eas build --profile preview --platform android
  ```
- **Production (App Store & Google Play):**
  ```bash
  eas build --profile production --platform all
  ```

## VoIP / SIP Softphone Notu

`sip.js` motoru hazırdır ve her kullanıcının SIP bilgilerini `GET /api/telephony/sip-config` üzerinden alır:
- **EAS Development/Production Build** içinde `react-native-webrtc` / `react-native-incall-manager` native paketleri bağlandığında tam uygulama içi SIP/WebRTC sesli görüşme aktif olur.
- Native WebRTC modülü olmayan ortamlarda (ör. Expo Go) uygulama otomatik olarak **Santral Click-to-Call (AMI)** veya **Cihaz Araması (`tel:`)** moduna düşer.

## Mağaza İnceleme Bilgileri

App Store / Google Play incelemesi için Okliva Lisans Paneli'nde `DEMO` klinik kodu oluşturup demo kullanıcı hesabını inceleme notuna ekleyin.
