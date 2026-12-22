import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import {
  clinicApi,
  resolveClinic,
  setAuthToken,
  setClinicBaseUrl,
  setOnUnauthorized,
} from '@/api/client';
import { loadSavedLocale, setAppLocale, SupportedLocale } from '@/i18n';
import { unregisterDevicePushToken } from '@/notifications/push';
import { AuthUser, ResolvedClinic } from '@/types';

const KEYS = {
  clinic: 'okliva_clinic',
  token: 'okliva_token',
  user: 'okliva_user',
  biometric: 'okliva_biometric',
};

type AuthState = {
  hydrated: boolean;
  clinic: ResolvedClinic | null;
  token: string | null;
  user: AuthUser | null;
  locale: SupportedLocale;
  biometricEnabled: boolean;
  biometricVerified: boolean;
  clinicBlockedMessage: string | null;

  hydrate: () => Promise<void>;
  setClinic: (clinic: ResolvedClinic) => Promise<void>;
  clearClinic: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setLocale: (locale: SupportedLocale) => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  setBiometricVerified: (verified: boolean) => void;
  clearClinicBlockedMessage: () => void;
};

async function saveJson(key: string, value: unknown) {
  await SecureStore.setItemAsync(key, JSON.stringify(value));
}

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await SecureStore.getItemAsync(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>((set, get) => {
  setOnUnauthorized(() => {
    void get().logout();
  });

  return {
    hydrated: false,
    clinic: null,
    token: null,
    user: null,
    locale: 'tr',
    biometricEnabled: false,
    biometricVerified: true,
    clinicBlockedMessage: null,

    hydrate: async () => {
      try {
        const [clinic, token, user, locale, bioRaw] = await Promise.all([
          readJson<ResolvedClinic>(KEYS.clinic),
          SecureStore.getItemAsync(KEYS.token),
          readJson<AuthUser>(KEYS.user),
          loadSavedLocale(),
          SecureStore.getItemAsync(KEYS.biometric),
        ]);

        const biometricEnabled = bioRaw === '1';

        if (clinic?.apiBaseUrl) {
          setClinicBaseUrl(clinic.apiBaseUrl);
        }
        if (token) {
          setAuthToken(token);
        }

        set({
          hydrated: true,
          clinic,
          token: token || null,
          user,
          locale,
          biometricEnabled,
          biometricVerified: !biometricEnabled || !token,
        });

        if (clinic && token) {
          void get().refreshSession();
        }
      } catch {
        set({ hydrated: true });
      }
    },

    setClinic: async (clinic) => {
      setClinicBaseUrl(clinic.apiBaseUrl);
      await saveJson(KEYS.clinic, clinic);
      set({ clinic, clinicBlockedMessage: null });
    },

    clearClinic: async () => {
      await unregisterDevicePushToken().catch(() => {});
      setAuthToken(null);
      setClinicBaseUrl(null);
      await Promise.all([
        SecureStore.deleteItemAsync(KEYS.clinic).catch(() => {}),
        SecureStore.deleteItemAsync(KEYS.token).catch(() => {}),
        SecureStore.deleteItemAsync(KEYS.user).catch(() => {}),
      ]);
      set({
        clinic: null,
        token: null,
        user: null,
        biometricVerified: true,
      });
    },

    login: async (email, password) => {
      const clinic = get().clinic;
      if (!clinic?.apiBaseUrl) {
        throw new Error('Önce klinik kodunu doğrulayın.');
      }
      setClinicBaseUrl(clinic.apiBaseUrl);

      const res = await clinicApi.post('/auth/login', {
        email: email.trim().toLowerCase(),
        password,
      });

      const payload = res.data?.data;
      if (!payload?.token || !payload?.user) {
        throw new Error(res.data?.message || 'Giriş yapılamadı.');
      }

      setAuthToken(payload.token);
      await Promise.all([
        SecureStore.setItemAsync(KEYS.token, payload.token),
        saveJson(KEYS.user, payload.user),
      ]);

      set({
        token: payload.token,
        user: payload.user,
        biometricVerified: true,
        clinicBlockedMessage: null,
      });

      return payload.user as AuthUser;
    },

    logout: async () => {
      await unregisterDevicePushToken().catch(() => {});
      setAuthToken(null);
      await Promise.all([
        SecureStore.deleteItemAsync(KEYS.token).catch(() => {}),
        SecureStore.deleteItemAsync(KEYS.user).catch(() => {}),
      ]);
      set({ token: null, user: null, biometricVerified: true });
    },

    refreshSession: async () => {
      const { clinic, token } = get();
      if (!clinic) return;

      try {
        const refreshedClinic = await resolveClinic(clinic.clinicCode);
        setClinicBaseUrl(refreshedClinic.apiBaseUrl);
        await saveJson(KEYS.clinic, refreshedClinic);
        set({ clinic: refreshedClinic, clinicBlockedMessage: null });
      } catch (err: any) {
        const status = err?.response?.status;
        if (status === 402 || status === 403 || status === 404) {
          const message =
            err?.response?.data?.message ||
            'Kliniğinizin lisansı askıya alındı veya süresi doldu.';
          await get().logout();
          set({ clinicBlockedMessage: message });
          return;
        }
      }

      if (!token) return;
      try {
        const res = await clinicApi.get('/auth/me');
        if (res.data?.data) {
          const user = res.data.data as AuthUser;
          await saveJson(KEYS.user, user);
          set({ user });
        }
      } catch {
        // 401 is handled by axios interceptor
      }
    },

    setLocale: async (locale) => {
      await setAppLocale(locale);
      set({ locale });
    },

    setBiometricEnabled: async (enabled) => {
      await SecureStore.setItemAsync(KEYS.biometric, enabled ? '1' : '0').catch(() => {});
      set({ biometricEnabled: enabled, biometricVerified: true });
    },

    setBiometricVerified: (verified) => {
      set({ biometricVerified: verified });
    },

    clearClinicBlockedMessage: () => {
      set({ clinicBlockedMessage: null });
    },
  };
});
