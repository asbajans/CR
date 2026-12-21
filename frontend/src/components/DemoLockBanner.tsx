import React from 'react';
import { Lock } from 'lucide-react';
import { useAppStore } from '../store/appStore';

export const useIsDemoLocked = (): boolean => {
  return Boolean(useAppStore((state) => state.user?.demoRestricted));
};

export const DemoLockBanner: React.FC<{ section?: string }> = ({ section }) => {
  const isDemoLocked = useIsDemoLocked();
  if (!isDemoLocked) return null;

  return (
    <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <div>
        <p className="font-semibold">
          Demo Modu — Harici Bağlantılar Kapalı{section ? ` (${section})` : ''}
        </p>
        <p className="mt-0.5 text-xs text-amber-800">
          Güvenlik nedeniyle herkese açık demo modunda harici Meta OAuth, WhatsApp QR, Santral ve gerçek mesaj
          gönderim bağlantıları devre dışıdır. Tüm ekranları ve örnek raporları serbestçe inceleyebilirsiniz.
        </p>
      </div>
    </div>
  );
};
