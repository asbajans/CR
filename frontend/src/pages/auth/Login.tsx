import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../store/appStore';
import { api } from '../../lib/api';
import { APP_NAME, CLINIC_NAME, ROLE_HOME, STORAGE_KEYS } from '../../lib/constants';
import { apiError } from '../../lib/format';

type SetupState = {
  name: string;
  email: string;
  password: string;
  confirm: string;
};

type DemoRoleOption = { role: string; label: string };
type DemoTotals = { patients: number; appointments: number; leads: number; plans: number; invoices: number };
type DemoConfig = {
  enabled: boolean;
  requiresLeadForm?: boolean;
  roles?: DemoRoleOption[];
  totals?: DemoTotals;
};

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const { setUser } = useAppStore();
  const [mode, setMode] = useState<'login' | 'setup'>('login');
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [setupForm, setSetupForm] = useState<SetupState>({ name: '', email: '', password: '', confirm: '' });
  const [demo, setDemo] = useState<DemoConfig | null>(null);
  const [demoError, setDemoError] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoForm, setDemoForm] = useState({
    name: '',
    email: '',
    phone: '',
    clinicName: '',
    role: 'ADMIN',
  });

  useEffect(() => {
    let mounted = true;
    api
      .get('/auth/setup-status')
      .then((res) => {
        if (!mounted) return;
        setMode(res.data.data.needsSetup ? 'setup' : 'login');
      })
      .catch(() => {
        if (mounted) setMode('login');
      })
      .finally(() => {
        if (mounted) setChecking(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    api
      .get('/public/demo')
      .then((res) => {
        if (!mounted) return;
        const cfg: DemoConfig = res.data?.data || { enabled: false };
        setDemo(cfg);
        if (cfg.roles?.length) {
          setDemoForm((prev) => ({
            ...prev,
            role: cfg.roles!.some((r) => r.role === prev.role) ? prev.role : cfg.roles![0].role,
          }));
        }
      })
      .catch(() => {
        if (mounted) setDemo({ enabled: false });
      });
    return () => {
      mounted = false;
    };
  }, []);

  const persistSession = (user: any, token: string) => {
    localStorage.setItem(STORAGE_KEYS.token, token);
    localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
    setUser(user, token);
    navigate(ROLE_HOME[user.role] || '/');
  };

  const onLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/login', {
        email: loginForm.email,
        password: loginForm.password,
      });
      persistSession(res.data.data.user, res.data.data.token);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  const onDemoEnter = async (event: React.FormEvent) => {
    event.preventDefault();
    setDemoError('');
    setDemoLoading(true);
    try {
      const res = await api.post('/public/demo-enter', {
        name: demoForm.name.trim(),
        email: demoForm.email.trim(),
        phone: demoForm.phone.trim(),
        clinicName: demoForm.clinicName.trim() || undefined,
        role: demoForm.role,
      });
      persistSession(res.data.data.user, res.data.data.token);
    } catch (err) {
      setDemoError(apiError(err));
    } finally {
      setDemoLoading(false);
    }
  };

  const onSetup = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (setupForm.password.length < 8) {
      setError('Şifre en az 8 karakter olmalıdır');
      return;
    }
    if (setupForm.password !== setupForm.confirm) {
      setError('Şifreler eşleşmiyor');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/setup', {
        name: setupForm.name,
        email: setupForm.email,
        password: setupForm.password,
      });
      persistSession(res.data.data.user, res.data.data.token);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  const showDemo = Boolean(demo?.enabled && demo.roles?.length && mode === 'login');

  const heroCard = (
    <div className="hidden lg:flex flex-col justify-between rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-blue-900 p-10 text-white shadow-xl">
      <div>
        <img src="/okliva-logo-light.svg" alt={CLINIC_NAME} className="h-12 w-auto mb-8" />
        <h1 className="text-3xl font-bold leading-tight">
          {CLINIC_NAME}
          <span className="block text-blue-200 text-lg font-medium mt-2">Hasta yolculuğunun tamamı tek panelde</span>
        </h1>
        <p className="mt-6 text-slate-300 text-sm leading-relaxed">
          Lead intake, ön muayene, tedavi planı, ödeme, doktor ve raporlama süreçlerini tek bir yerden yönetin.
          Reklam kampanyalarınız, web formlarınız, WhatsApp, Instagram DM, Messenger ve santral çağrılarınız hasta
          kayıtlarıyla otomatik eşleşir.
        </p>
      </div>
      <div className="space-y-3 text-sm">
        {[
          'Çağrı merkezi lead, randevu ve AI santral yönetimi',
          'WhatsApp, Instagram DM ve Messenger tek gelen kutusu',
          'Satışçı ön muayene ve tedavi planı',
          'Banko ödeme, fatura ve taksit takibi',
          'Doktor tıbbi kart ve tedavi uygulama',
          'Meta Lead Ads, CAPI ve AI reklam analizi',
        ].map((item) => (
          <div key={item} className="flex items-center gap-3 text-slate-200">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-500/20 text-blue-200 text-xs">
              ✓
            </span>
            {item}
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400 mt-8">
        Yetkili klinik kullanıcıları e-posta ve şifreyle giriş yapabilir.
      </p>
    </div>
  );

  const formCard = (
    <div className="bg-white p-8 rounded-2xl shadow-lg flex flex-col justify-center">
      <div className="mb-6 text-center lg:text-left">
        <div className="lg:hidden flex justify-center mb-4">
          <img src="/okliva-logo.svg" alt={CLINIC_NAME} className="h-11 w-auto" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
          {mode === 'setup' ? 'İlk kurulum' : APP_NAME}
        </p>
        <h2 className="text-2xl font-bold text-slate-900 mt-1">
          {mode === 'setup' ? 'Yönetici hesabınızı oluşturun' : 'Panele giriş yapın'}
        </h2>
        <p className="text-sm text-slate-500 mt-2">
          {mode === 'setup'
            ? 'Kurulum yalnızca bir kez yapılır. Oluşturulan hesap yönetici yetkisiyle açılır.'
            : 'Klinik ekibiniz için tanımlanmış e-posta ve şifrenizle giriş yapın.'}
        </p>
      </div>

      {checking ? (
        <p className="text-sm text-slate-500 text-center py-8">Sistem durumu kontrol ediliyor...</p>
      ) : mode === 'setup' ? (
        <form onSubmit={onSetup} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Ad Soyad</label>
            <input
              value={setupForm.name}
              onChange={(e) => setSetupForm({ ...setupForm, name: e.target.value })}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              placeholder="Örn: Ayşe Yılmaz"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">E-posta</label>
            <input
              type="email"
              value={setupForm.email}
              onChange={(e) => setSetupForm({ ...setupForm, email: e.target.value })}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              placeholder="yonetici@klinik.com"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Şifre</label>
              <input
                type="password"
                value={setupForm.password}
                onChange={(e) => setSetupForm({ ...setupForm, password: e.target.value })}
                required
                minLength={8}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                placeholder="En az 8 karakter"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Şifre tekrar</label>
              <input
                type="password"
                value={setupForm.confirm}
                onChange={(e) => setSetupForm({ ...setupForm, confirm: e.target.value })}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                placeholder="Şifreyi tekrar girin"
              />
            </div>
          </div>
          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition disabled:opacity-60"
          >
            {loading ? 'Kurulum yapılıyor...' : 'Kurulumu Tamamla'}
          </button>
        </form>
      ) : (
        <form onSubmit={onLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">E-posta</label>
            <input
              type="email"
              value={loginForm.email}
              onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              placeholder="E-posta adresiniz"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Şifre</label>
            <input
              type="password"
              value={loginForm.password}
              onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              placeholder="••••••••"
            />
          </div>
          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition disabled:opacity-60"
          >
            {loading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
          </button>
        </form>
      )}

      <div className="mt-6 text-center text-xs text-slate-400">
        {APP_NAME} · {CLINIC_NAME}
      </div>
    </div>
  );

  const demoCard = showDemo ? (
    <div className="bg-white p-8 rounded-2xl shadow-lg flex flex-col justify-center">
      <div className="mb-5">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          Canlı Demo
        </span>
        <h2 className="text-2xl font-bold text-slate-900 mt-2">Demoyu Hemen Deneyin</h2>
        <p className="text-sm text-slate-500 mt-1">
          Demo paneline erişmek ve rol ekranlarını incelemek için iletişim bilgilerinizi girin.
        </p>
      </div>

      <form onSubmit={onDemoEnter} className="space-y-3.5">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Ad Soyad *</label>
          <input
            value={demoForm.name}
            onChange={(e) => setDemoForm({ ...demoForm, name: e.target.value })}
            required
            minLength={2}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
            placeholder="Adınız ve soyadınız"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">E-posta *</label>
            <input
              type="email"
              value={demoForm.email}
              onChange={(e) => setDemoForm({ ...demoForm, email: e.target.value })}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              placeholder="ornek@klinik.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Telefon *</label>
            <input
              type="tel"
              value={demoForm.phone}
              onChange={(e) => setDemoForm({ ...demoForm, phone: e.target.value })}
              required
              minLength={7}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              placeholder="05XX XXX XX XX"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Klinik Adı (opsiyonel)</label>
            <input
              value={demoForm.clinicName}
              onChange={(e) => setDemoForm({ ...demoForm, clinicName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              placeholder="Örn: Gülüş Diş Kliniği"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">İncelemek İstediğiniz Rol</label>
            <select
              value={demoForm.role}
              onChange={(e) => setDemoForm({ ...demoForm, role: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-white"
            >
              {demo?.roles?.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {demoError && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{demoError}</p>}

        <button
          type="submit"
          disabled={demoLoading}
          className="w-full py-3 bg-emerald-600 text-white font-semibold rounded-lg hover:bg-emerald-700 transition disabled:opacity-60"
        >
          {demoLoading ? 'Demo açılıyor...' : 'Demoya Giriş Yap'}
        </button>
      </form>

      <div className="mt-5 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
        Güvenlik nedeniyle herkese açık demo modunda harici Meta, WhatsApp, Santral ve gerçek mesaj gönderim
        bağlantıları kapalıdır; tüm ekranları ve örnek verileri özgürce inceleyebilirsiniz.
      </div>

      {demo?.totals ? (
        <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-500">
          <p className="font-semibold text-slate-600 mb-1">Hazır örnek veri</p>
          <p>
            {demo.totals.patients} hasta, {demo.totals.appointments} randevu, {demo.totals.leads} lead,{' '}
            {demo.totals.plans} tedavi planı ve {demo.totals.invoices} fatura.
          </p>
        </div>
      ) : null}
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-6">
        {showDemo ? (
          <>
            {formCard}
            {demoCard}
          </>
        ) : (
          <>
            {heroCard}
            {formCard}
          </>
        )}
      </div>
    </div>
  );
};
