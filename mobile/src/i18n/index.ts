import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
import tr from './tr.json';
import en from './en.json';

export type SupportedLocale = 'tr' | 'en';
export const LOCALE_STORAGE_KEY = 'okliva_locale';

function detectDeviceLocale(): SupportedLocale {
  const code = Localization.getLocales()?.[0]?.languageCode?.toLowerCase();
  return code === 'en' ? 'en' : 'tr';
}

export function initI18n() {
  if (!i18n.isInitialized) {
    i18n.use(initReactI18next).init({
      compatibilityJSON: 'v4',
      resources: {
        tr: { translation: tr },
        en: { translation: en },
      },
      lng: detectDeviceLocale(),
      fallbackLng: 'tr',
      interpolation: {
        escapeValue: false,
      },
    });
  }
  return i18n;
}

export async function loadSavedLocale(): Promise<SupportedLocale> {
  try {
    const saved = await SecureStore.getItemAsync(LOCALE_STORAGE_KEY);
    if (saved === 'tr' || saved === 'en') {
      await i18n.changeLanguage(saved);
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  const detected = detectDeviceLocale();
  await i18n.changeLanguage(detected);
  return detected;
}

export async function setAppLocale(locale: SupportedLocale): Promise<void> {
  await i18n.changeLanguage(locale);
  await SecureStore.setItemAsync(LOCALE_STORAGE_KEY, locale).catch(() => {});
}

initI18n();

export default i18n;
