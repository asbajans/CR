import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ExternalLink,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Quote,
  Sparkles,
  Star,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { cx } from '../../lib/format';

const navItems: Array<{ to: string; label: string; icon: LucideIcon; end?: boolean }> = [
  { to: '/panel', label: 'Genel Bakış', icon: LayoutDashboard, end: true },
  { to: '/panel/blog', label: 'Blog Editörü', icon: FileText },
  { to: '/panel/deneyimler', label: 'Deneyimler', icon: Star },
  { to: '/panel/referanslar', label: 'Referanslar', icon: Quote },
  { to: '/panel/lisanslar', label: 'Lisanslar & Paketler', icon: KeyRound },
  { to: '/panel/demo-talepleri', label: 'Demo Talepleri', icon: Users },
  { to: '/panel/ai', label: 'AI Studio', icon: Sparkles },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cx(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
              isActive
                ? 'bg-primary/15 text-primary'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            )
          }
        >
          <item.icon className="h-4 w-4 shrink-0" />
          {item.label}
        </NavLink>
      ))}
    </>
  );
}

export default function PanelLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/panel/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-secondary/40 px-4 py-6 backdrop-blur lg:flex">
        <Link to="/panel" className="px-2 font-display text-2xl font-bold">
          Okliva<span className="text-primary">.</span>
        </Link>
        <div className="mt-1 px-2 text-xs uppercase tracking-widest text-muted-foreground">İçerik Paneli</div>
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          <NavItems />
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <ExternalLink className="h-4 w-4" /> Siteyi Görüntüle
          </a>
        </nav>
        <div className="mt-6 rounded-xl border border-border bg-card p-3">
          <div className="truncate text-sm font-semibold">{user?.name}</div>
          <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold transition hover:border-destructive/50 hover:text-destructive"
          >
            <LogOut className="h-3.5 w-3.5" /> Çıkış Yap
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
          <div className="flex items-center justify-between gap-4 px-4 py-3 md:px-8">
            <div className="flex items-center gap-3">
              <Link to="/panel" className="font-display text-xl font-bold lg:hidden">
                Okliva<span className="text-primary">.</span>
              </Link>
              <span className="hidden text-sm text-muted-foreground lg:inline">İçerik Yönetimi</span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <a href="/" target="_blank" rel="noreferrer" className="hidden items-center gap-1.5 text-muted-foreground hover:text-foreground sm:inline-flex">
                <ExternalLink className="h-4 w-4" /> Site
              </a>
              <span className="hidden max-w-[180px] truncate text-muted-foreground md:inline">{user?.email}</span>
              <button type="button" onClick={handleLogout} className="btn-secondary !px-4 !py-2 text-xs">
                <LogOut className="h-3.5 w-3.5" /> Çıkış
              </button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-border px-3 py-2 lg:hidden">
            <NavItems />
          </nav>
        </header>
        <main className="px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
