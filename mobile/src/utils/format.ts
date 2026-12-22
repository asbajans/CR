import * as Haptics from 'expo-haptics';

export function istanbulDateKey(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function addDaysToDateKey(dateKey: string, delta: number): string {
  const base = new Date(`${dateKey}T12:00:00+03:00`);
  if (Number.isNaN(base.getTime())) return istanbulDateKey();
  base.setUTCDate(base.getUTCDate() + delta);
  return istanbulDateKey(base);
}

export function buildDayStrip(todayKey: string, locale = 'tr') {
  const dayFmt = new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'tr-TR', {
    timeZone: 'Europe/Istanbul',
    weekday: 'short',
  });
  return Array.from({ length: 7 }, (_, i) => {
    const offset = i - 1; // yesterday .. +5 days
    const key = addDaysToDateKey(todayKey, offset);
    const dt = new Date(`${key}T12:00:00+03:00`);
    const dayNum = Number(key.slice(8, 10));
    return {
      key,
      dayNum,
      weekday: dayFmt.format(dt).replace('.', '').toUpperCase().slice(0, 3),
      isToday: key === todayKey,
    };
  });
}

export function combineIstanbulDateTime(dateKey: string, timeHHMM: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey.trim())) return null;
  if (!/^\d{2}:\d{2}$/.test(timeHHMM.trim())) return null;
  const dt = new Date(`${dateKey.trim()}T${timeHHMM.trim()}:00+03:00`);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString();
}

export function extractIstanbulDateAndTime(iso: string): { dateKey: string; time: string } {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return { dateKey: istanbulDateKey(), time: '10:00' };
  }
  const dateKey = istanbulDateKey(dt);
  const time = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
  return { dateKey, time };
}

export function formatTimeTR(iso: string): string {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function formatDateShort(isoOrKey: string, locale = 'tr'): string {
  try {
    const dt = /^\d{4}-\d{2}-\d{2}$/.test(isoOrKey)
      ? new Date(`${isoOrKey}T12:00:00+03:00`)
      : new Date(isoOrKey);
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'tr-TR', {
      timeZone: 'Europe/Istanbul',
      day: '2-digit',
      month: 'short',
    }).format(dt);
  } catch {
    return isoOrKey;
  }
}

export function formatMoney(amount: number | string | null | undefined, currency = 'TRY'): string {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return `0 ${currency}`;
  const symbol = currency === 'EUR' ? '€' : currency === 'USD' ? '$' : '₺';
  return `${symbol}${num.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`;
}

export function hapticSuccess() {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function hapticLight() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
