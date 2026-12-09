import { Link } from 'react-router-dom';

export default function SiteFooter() {
  return (
    <footer className="border-t border-border py-10 text-sm text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-center md:flex-row md:text-left">
        <div>© {new Date().getFullYear()} Okliva · okliva.com.tr</div>
        <div className="flex flex-wrap items-center justify-center gap-5">
          <Link to="/blog" className="transition hover:text-foreground">
            Blog
          </Link>
          <Link to="/referanslar" className="transition hover:text-foreground">
            Referanslar
          </Link>
          <a href="https://demo.okliva.com.tr" className="transition hover:text-foreground">
            Demo
          </a>
          <Link to="/panel" className="transition hover:text-foreground">
            Yönetim Paneli
          </Link>
          <a href="mailto:info@okliva.com.tr" className="transition hover:text-foreground">
            info@okliva.com.tr
          </a>
        </div>
      </div>
    </footer>
  );
}
