import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { apiErrorMessage } from '../../lib/api';

export default function PanelLoginPage() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Yönetim Paneli Girişi — Okliva';
  }, []);

  if (user) {
    return <Navigate to="/panel" replace />;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (loginError) {
      setError(apiErrorMessage(loginError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-16">
      <div className="pointer-events-none absolute inset-0 grid-bg" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-[420px] w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-glow/15 blur-3xl" />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Siteye dön
        </Link>
        <form onSubmit={handleSubmit} className="rounded-3xl glass p-8 glow">
          <div className="font-display text-3xl font-bold">
            Okliva<span className="text-primary">.</span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">İçerik yönetim paneline hoş geldiniz.</p>
          <div className="mt-6 flex items-center gap-2 rounded-xl bg-secondary/70 px-3 py-2 text-xs text-muted-foreground">
            <LockKeyhole className="h-3.5 w-3.5 text-accent" /> Bu panel yalnızca yetkili içerik yöneticisi hesapları içindir.
          </div>
          <label className="mt-6 block text-sm">
            <span className="mb-1.5 block font-medium">E-posta</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field"
              placeholder="ornek@okliva.com.tr"
            />
          </label>
          <label className="mt-4 block text-sm">
            <span className="mb-1.5 block font-medium">Şifre</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="field"
              placeholder="••••••••"
            />
          </label>
          {error ? (
            <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          ) : null}
          <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full">
            {submitting ? 'Giriş yapılıyor…' : 'Giriş Yap'}
          </button>
        </form>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Yetkili panel hesabınızla giriş yapın.
        </p>
      </div>
    </div>
  );
}
