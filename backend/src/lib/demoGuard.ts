import { Response, NextFunction } from 'express';
import type { AuthRequest } from '../middleware/auth';

export function isFlagEnabled(name: string): boolean {
  const raw = String(process.env[name] || '')
    .trim()
    .toLowerCase();
  return ['1', 'true', 'yes', 'on'].includes(raw);
}

export function isDemoModeEnabled(): boolean {
  return isFlagEnabled('DEMO_MODE_ENABLED');
}

function parseEmailList(raw?: string | null): string[] {
  return String(raw || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

export function getDemoBypassEmails(): Set<string> {
  const emails = new Set<string>([
    ...parseEmailList(process.env.DEMO_BYPASS_EMAILS || 'metareview@okliva.com.tr,panel@okliva.com.tr'),
    ...parseEmailList(process.env.META_REVIEWER_EMAIL),
    ...parseEmailList(process.env.PANEL_ADMIN_EMAILS),
  ]);
  return emails;
}

export function isDemoRestrictedUser(
  user?: { email?: string | null; isDemoSession?: boolean } | null
): boolean {
  if (!isDemoModeEnabled()) return false;
  if (user?.isDemoSession === true) return true;
  const email = String(user?.email || '').trim().toLowerCase();
  if (!email) return true;
  return !getDemoBypassEmails().has(email);
}

export const DEMO_BLOCK_MESSAGE =
  'Demo modunda harici Meta, WhatsApp, Santral ve mesaj gönderim bağlantıları güvenlik nedeniyle devre dışıdır.';

export function blockExternalInDemo(req: AuthRequest, res: Response, next: NextFunction) {
  if (isDemoRestrictedUser(req.user)) {
    return res.status(403).json({
      success: false,
      code: 'DEMO_EXTERNAL_BLOCKED',
      message: DEMO_BLOCK_MESSAGE,
    });
  }
  return next();
}
