import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { cx } from '../lib/format';

const navItems = [
  { label: 'Özellikler', to: '/#ozellikler' },
  { label: 'Hasta Döngüsü', to: '/#dongu' },
  { label: 'AI', to: '/#ai' },
  { label: 'Referanslar', to: '/referanslar' },
  { label: 'Paketler', to: '/#paketler' },
  { label: 'Blog', to: '/blog' },
  { label: 'İletişim', to: '/#iletisim' },
];

export default function SiteHeader() {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  const isActive = (to: string) => {
    if (to === '/blog') return location.pathname.startsWith('/blog');
    if (to === '/referanslar') return location.pathname.startsWith('/referanslar');
    return false;
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50 glass">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight">
          Okliva<span className="text-primary">.</span>
        </Link>
        <nav className="hidden items-center gap-7 text-sm text-muted-foreground lg:flex">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cx('transition hover:text-foreground', isActive(item.to) && 'text-foreground')}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Link
            to="/#iletisim"
            className="hidden rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground glow sm:inline-flex"
          >
            Demo İste
          </Link>
          <button
            type="button"
            aria-label="Menüyü aç"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border text-foreground lg:hidden"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open ? (
        <div className="border-t border-border bg-background/95 lg:hidden">
          <nav className="mx-auto flex max-w-6xl flex-col gap-1 px-6 py-4 text-sm">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className={cx(
                  'rounded-lg px-3 py-2 transition hover:bg-secondary hover:text-foreground',
                  isActive(item.to) ? 'text-foreground' : 'text-muted-foreground'
                )}
              >
                {item.label}
              </Link>
            ))}
            <a
              href="https://demo.okliva.com.tr"
              target="_blank"
              rel="noreferrer"
              className="mt-2 rounded-full bg-primary px-5 py-2 text-center text-sm font-semibold text-primary-foreground"
            >
              Demo Paneli
            </a>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
