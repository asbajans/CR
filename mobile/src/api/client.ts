import axios, { AxiosError } from 'axios';
import Constants from 'expo-constants';
import { ResolvedClinic } from '@/types';

const DEFAULT_HUB_URL = 'https://okliva.com.tr/api/v1';

const hubBaseUrl = String(
  process.env.EXPO_PUBLIC_OKLIVA_HUB_URL ||
    Constants.expoConfig?.extra?.oklivaHubUrl ||
    DEFAULT_HUB_URL
)
  .trim()
  .replace(/\/+$/, '');

export const hubApi = axios.create({
  baseURL: hubBaseUrl,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

export const clinicApi = axios.create({
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

let currentToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setClinicBaseUrl(url: string | null) {
  clinicApi.defaults.baseURL = url ? url.replace(/\/+$/, '') : undefined;
}

export function setAuthToken(token: string | null) {
  currentToken = token;
}

export function setOnUnauthorized(cb: (() => void) | null) {
  onUnauthorizedCallback = cb;
}

clinicApi.interceptors.request.use((config) => {
  if (currentToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${currentToken}`;
  }
  return config;
});

clinicApi.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401 && currentToken && onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }
    return Promise.reject(error);
  }
);

export function parseClinicCodeInput(raw: string): string {
  const input = String(raw || '').trim();
  if (!input) return '';

  // Handle okliva://clinic/SAATCI
  const deepLinkMatch = input.match(/okliva:\/\/clinic\/([^/?#\s]+)/i);
  if (deepLinkMatch?.[1]) {
    return decodeURIComponent(deepLinkMatch[1]).trim().toUpperCase();
  }

  // Handle URLs with ?code= or /clinic/CODE
  try {
    if (/^https?:\/\//i.test(input)) {
      const url = new URL(input);
      const qCode = url.searchParams.get('code') || url.searchParams.get('clinicCode');
      if (qCode) return qCode.trim().toUpperCase();
      const pathMatch = url.pathname.match(/\/clinic\/([^/?#]+)/i);
      if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]).trim().toUpperCase();
    }
  } catch {
    // fallback to plain code normalization
  }

  const trMap: Record<string, string> = {
    ç: 'C',
    Ç: 'C',
    ğ: 'G',
    Ğ: 'G',
    ı: 'I',
    İ: 'I',
    ö: 'O',
    Ö: 'O',
    ş: 'S',
    Ş: 'S',
    ü: 'U',
    Ü: 'U',
  };

  return input
    .split('')
    .map((ch) => trMap[ch] ?? ch)
    .join('')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 20);
}

export async function resolveClinic(rawCode: string): Promise<ResolvedClinic> {
  const clinicCode = parseClinicCodeInput(rawCode);
  const res = await hubApi.post('/licenses/resolve-clinic', { clinicCode });
  const data = res.data;
  if (!data?.valid || !data?.apiBaseUrl) {
    throw new Error(data?.message || 'Klinik kodu doğrulanamadı.');
  }
  return {
    clinicCode: data.clinicCode,
    clinicName: data.clinicName,
    apiBaseUrl: data.apiBaseUrl,
    status: data.status || 'ACTIVE',
    planName: data.planName || null,
    entitlements: data.entitlements || {},
  };
}

export function apiErrorMessage(err: unknown, fallback = 'Bir hata oluştu'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; error?: string } | undefined;
    if (data?.message) return String(data.message);
    if (data?.error) return String(data.error);
    if (err.message) return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
