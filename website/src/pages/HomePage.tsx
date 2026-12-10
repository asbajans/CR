import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Bot,
  Brain,
  CalendarCheck,
  Check,
  Globe,
  Mail,
  Megaphone,
  MessageSquare,
  Repeat,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Stethoscope,
  Target,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import SiteLayout from '../components/SiteLayout';
import ReferenceCard from '../components/ReferenceCard';
import TestimonialsShowcase from '../components/TestimonialsShowcase';
import { publicApi } from '../lib/api';
import { formatDate } from '../lib/format';

const features: Array<{ icon: LucideIcon; title: string; description: string }> = [
  {
    icon: Megaphone,
    title: '360° Pazarlama',
    description: 'Kampanyalarınızı planlayın, yayınlayın ve hangi kampanyanın hasta getirdiğini anlık görün.',
  },
  {
    icon: CalendarCheck,
    title: 'Akıllı Randevu',
    description: 'Online randevu, otomatik hatırlatmalar ve hekim bazlı takvim yönetimi.',
  },
  {
    icon: BellRing,
    title: 'WhatsApp Randevu Hatırlatma',
    description:
      'Hastalarınıza randevu öncesinde WhatsApp üzerinden otomatik hatırlatmalar gönderin; iletişimi kolaylaştırın, unutulan randevuları azaltın.',
  },
  {
    icon: MessageSquare,
    title: 'Mesajlaşma Modülü',
    description: 'Hastalarınızla tüm konuşmalar tek gelen kutusunda; hızlı yanıt, hiç kaçan mesaj yok.',
  },
  {
    icon: Users,
    title: 'Hasta Yönetimi',
    description: 'Tedavi geçmişi, notlar ve iletişim bilgileri her an elinizin altında.',
  },
  {
    icon: Wallet,
    title: 'Finans ve Tahsilat',
    description: 'Tedavi planları, ödemeler ve gelir takibi tek ekranda.',
  },
  {
    icon: BarChart3,
    title: 'Raporlama',
    description: 'Reklam harcamasından kliniğe gelen hastaya kadar tüm süreci ölçün.',
  },
  {
    icon: Smartphone,
    title: 'Mobilden Kontrol',
    description: 'Kliniğinizi ve raporlarınızı telefonunuzdan, her yerden anlık takip edin.',
  },
];

const journeyNodes: Array<{ label: string; icon: LucideIcon; left: string; top: string }> = [
  { label: 'Reklam', icon: Megaphone, left: '50%', top: '12%' },
  { label: 'Talep', icon: UserPlus, left: '79.71%', top: '26.31%' },
  { label: 'İletişim', icon: MessageSquare, left: '87.05%', top: '58.46%' },
  { label: 'Randevu', icon: CalendarCheck, left: '66.49%', top: '84.24%' },
  { label: 'Hatırlatma', icon: BellRing, left: '33.51%', top: '84.24%' },
  { label: 'Tedavi', icon: Stethoscope, left: '12.95%', top: '58.46%' },
  { label: 'Sadakat', icon: Repeat, left: '20.29%', top: '26.31%' },
];

const aiSteps = [
  'Kampanya verileri analiz ediliyor…',
  'En çok hasta getiren kitle bulundu',
  'Bütçe Instagram’a kaydırıldı',
  'Yeni reklam metni önerildi',
];

const bars = [
  { height: '40%', delay: '0s' },
  { height: '65%', delay: '0.2s' },
  { height: '52%', delay: '0.4s' },
  { height: '80%', delay: '0.6s' },
  { height: '70%', delay: '0.8s' },
  { height: '95%', delay: '1s' },
  { height: '88%', delay: '1.2s' },
];

function CoverFallback({ title }: { title: string }) {
  return (
    <div className="flex h-full min-h-[160px] w-full items-center justify-center bg-gradient-to-br from-primary/20 via-secondary to-accent/10 p-6 text-center">
      <span className="font-display text-xl font-bold text-foreground/90">{title}</span>
    </div>
  );
}

export default function HomePage() {
  const [journeyIndex, setJourneyIndex] = useState(0);
  const [aiIndex, setAiIndex] = useState(0);

  const referencesQuery = useQuery({ queryKey: ['public-references'], queryFn: publicApi.references });
  const testimonialsQuery = useQuery({ queryKey: ['public-testimonials'], queryFn: publicApi.testimonials });
  const blogQuery = useQuery({ queryKey: ['public-blog', 'home'], queryFn: () => publicApi.blog({ pageSize: 3 }) });

  useEffect(() => {
    document.title = 'Okliva — Diş Klinikleri için 360° Pazarlama ve Yönetim';
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setJourneyIndex((value) => (value + 1) % journeyNodes.length);
    }, 1600);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setAiIndex((value) => (value + 1) % aiSteps.length);
    }, 1900);
    return () => window.clearInterval(timer);
  }, []);

  const references = referencesQuery.data ?? [];
  const testimonials = testimonialsQuery.data ?? [];
  const posts = blogQuery.data?.data ?? [];

  return (
    <SiteLayout>
      <section className="relative pb-20 pt-32">
        <div className="pointer-events-none absolute inset-0 grid-bg" />
        <div className="pointer-events-none absolute left-1/2 top-20 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-glow/20 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-6 text-center">
          <span className="inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs text-accent">
            <Sparkles className="h-3.5 w-3.5" /> Diş klinikleri için yeni nesil yazılım
          </span>
          <h1 className="mx-auto mt-6 max-w-4xl text-5xl font-bold leading-tight tracking-tight md:text-7xl">
            Kliniğinizin geleceği <span className="text-gradient">tek platformda</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            Okliva; pazarlamadan randevuya, hasta takibinden mesajlaşmaya kadar diş kliniğinizin ihtiyaç duyduğu her
            şeyi eksiksiz yönetir.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <a
              href="#iletisim"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3 font-semibold text-primary-foreground glow"
            >
              Ücretsiz Demo <ArrowRight className="h-4 w-4" />
            </a>
            <a href="#ozellikler" className="rounded-full glass px-7 py-3 font-semibold">
              Özellikleri Keşfet
            </a>
          </div>
          <div className="relative mx-auto mt-16 max-w-4xl overflow-hidden rounded-3xl glass glow animate-float">
            <img src="/images/okliva-logo.jpg" alt="Okliva logosu" className="w-full" />
          </div>
        </div>
      </section>

      <section className="border-y border-border">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-6 py-10 sm:grid-cols-3">
          <div className="flex items-center gap-4">
            <Zap className="h-8 w-8 shrink-0 text-accent" />
            <div>
              <div className="font-display font-semibold">Hepsi bir arada</div>
              <div className="text-sm text-muted-foreground">Ayrı ayrı programlara son</div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Globe className="h-8 w-8 shrink-0 text-accent" />
            <div>
              <div className="font-display font-semibold">Bulut tabanlı</div>
              <div className="text-sm text-muted-foreground">Her yerden, her cihazdan erişim</div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <ShieldCheck className="h-8 w-8 shrink-0 text-accent" />
            <div>
              <div className="font-display font-semibold">Klinik odaklı</div>
              <div className="text-sm text-muted-foreground">Diş hekimliğine özel tasarlandı</div>
            </div>
          </div>
        </div>
      </section>

      <section id="ozellikler" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24">
        <h2 className="text-center text-4xl font-bold md:text-5xl">
          İhtiyacınız olan <span className="text-gradient">her şey</span>
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-center text-muted-foreground">
          Kliniğinizi büyütmek ve yönetmek için gereken tüm modüller tek çatı altında.
        </p>
        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, index) => (
            <div
              key={feature.title}
              style={{ animationDelay: `${index * 0.08}s` }}
              className="group animate-fade-up rounded-2xl glass p-7 transition hover:-translate-y-1 hover:glow"
            >
              <div className="mb-5 inline-flex rounded-xl bg-primary/15 p-3">
                <feature.icon className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="entegrasyon" className="mx-auto max-w-6xl scroll-mt-24 px-6 pb-24">
        <div className="relative overflow-hidden rounded-3xl glass p-10 md:p-16">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
          <div className="relative grid items-center gap-10 md:grid-cols-2">
            <div>
              <h2 className="text-4xl font-bold">
                Meta ve Google ile <span className="text-gradient">tam entegre</span>
              </h2>
              <p className="mt-4 text-muted-foreground">
                Facebook, Instagram ve Google reklamlarınızdan gelen talepler otomatik olarak Okliva’ya düşer. Hangi
                reklamın kaç hasta getirdiğini net olarak görün, bütçenizi doğru yere yatırın.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {['Meta', 'Instagram', 'Google Ads', 'WhatsApp'].map((name) => (
                <div
                  key={name}
                  className="rounded-2xl border border-border bg-secondary/50 p-6 text-center font-display text-lg font-semibold"
                >
                  {name}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="dongu" className="mx-auto max-w-6xl scroll-mt-24 px-6 pb-24">
        <h2 className="text-center text-4xl font-bold md:text-5xl">
          Hasta yolculuğu <span className="text-gradient">kesintisiz bir döngü</span>
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-center text-muted-foreground">
          Reklamdan sadık hastaya kadar her adım Okliva’da otomatik ilerler ve yeniden başlar.
        </p>
        <div className="relative mx-auto mt-14 aspect-square w-full max-w-[520px]">
          <div className="absolute inset-[12%] rounded-full border border-dashed border-primary/40 animate-orbit" />
          <div className="absolute inset-[30%] flex flex-col items-center justify-center rounded-full glass p-4 text-center glow">
            <Megaphone className="h-8 w-8 text-accent" />
            <div className="animate-fade-up">
              <div className="mt-2 font-display text-lg font-bold md:text-2xl">Reklam</div>
              <div className="text-xs text-muted-foreground md:text-sm">Meta ve Google kampanyası</div>
            </div>
          </div>
          {journeyNodes.map((node, index) => {
            const active = index === journeyIndex;
            return (
              <div
                key={node.label}
                className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
                style={{ left: node.left, top: node.top }}
              >
                <div
                  className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full border transition-all duration-500 md:h-14 md:w-14 ${
                    active
                      ? 'scale-125 border-primary bg-primary text-primary-foreground glow'
                      : 'border-border bg-secondary text-primary'
                  }`}
                >
                  <node.icon className="h-5 w-5 md:h-6 md:w-6" />
                </div>
                <div
                  className={`mt-1 text-[11px] font-semibold md:text-xs ${
                    active ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {node.label}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section id="raporlama" className="mx-auto max-w-6xl scroll-mt-24 px-6 pb-24">
        <div className="grid items-center gap-12 md:grid-cols-2">
          <div>
            <h2 className="text-4xl font-bold">
              Canlı raporlama, <span className="text-gradient">cebinizde</span>
            </h2>
            <p className="mt-4 text-muted-foreground">
              Reklam harcaması, gelen talepler, randevular ve gelir anlık güncellenir. Tüm raporlara telefonunuzdan,
              her yerden ulaşın.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-3">
              <div className="rounded-2xl glass p-4 text-center">
                <div className="font-display text-2xl font-bold text-primary">+%38</div>
                <div className="text-xs text-muted-foreground">Yeni hasta</div>
              </div>
              <div className="rounded-2xl glass p-4 text-center">
                <div className="font-display text-2xl font-bold text-primary">%92</div>
                <div className="text-xs text-muted-foreground">Randevuya gelme</div>
              </div>
              <div className="rounded-2xl glass p-4 text-center">
                <div className="font-display text-2xl font-bold text-primary">4,2x</div>
                <div className="text-xs text-muted-foreground">Reklam getirisi</div>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Rakamlar örnek gösterimdir.</p>
          </div>
          <div className="mx-auto w-full max-w-[300px] animate-float">
            <div className="rounded-[2.5rem] border-4 border-secondary bg-card p-5 glow">
              <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-secondary" />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Bu hafta</span>
                <TrendingUp className="h-4 w-4 text-accent" />
              </div>
              <div className="mt-4 flex h-36 items-end gap-2">
                {bars.map((bar, index) => (
                  <div
                    key={index}
                    className="flex-1 animate-bar rounded-t-md bg-gradient-to-t from-primary to-accent"
                    style={{ height: bar.height, animationDelay: bar.delay }}
                  />
                ))}
              </div>
              <svg viewBox="0 0 200 60" className="mt-4 w-full">
                <polyline
                  points="0,50 30,42 60,45 90,28 120,32 150,15 200,8"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  className="animate-draw"
                />
              </svg>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-secondary p-2">
                  Randevu <b className="block text-base text-foreground">128</b>
                </div>
                <div className="rounded-xl bg-secondary p-2">
                  Talep <b className="block text-base text-foreground">342</b>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="ai" className="mx-auto max-w-6xl scroll-mt-24 px-6 pb-24">
        <div className="relative overflow-hidden rounded-3xl glass p-8 md:p-14">
          <div className="pointer-events-none absolute -bottom-20 -left-20 h-72 w-72 rounded-full bg-glow/30 blur-3xl" />
          <div className="relative grid items-center gap-10 md:grid-cols-2">
            <div>
              <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
                Opsiyonel modül
              </span>
              <h2 className="mt-4 text-4xl font-bold">
                AI Analiz ve <span className="text-gradient">AI Kampanya Yönetimi</span>
              </h2>
              <p className="mt-4 text-muted-foreground">
                Yapay zekâ kampanyalarınızı sürekli analiz eder, hangi reklamın hasta getirdiğini bulur ve bütçe ile
                içerik önerileriyle kampanyalarınızı yönetir.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                <li className="flex items-center gap-3">
                  <Brain className="h-5 w-5 shrink-0 text-primary" /> Hasta ve kampanya verilerinin akıllı analizi
                </li>
                <li className="flex items-center gap-3">
                  <Target className="h-5 w-5 shrink-0 text-primary" /> Doğru kitleye otomatik hedefleme
                </li>
                <li className="flex items-center gap-3">
                  <Bot className="h-5 w-5 shrink-0 text-primary" /> Bütçe ve reklam metni önerileri
                </li>
              </ul>
            </div>
            <div className="relative overflow-hidden rounded-2xl border border-border bg-secondary/60 p-6">
              <div className="pointer-events-none absolute inset-x-0 h-10 animate-scan bg-gradient-to-b from-transparent via-primary/25 to-transparent" />
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 glow">
                  <Brain className="h-6 w-6 animate-pulse text-primary" />
                </div>
                <div className="font-display font-semibold">Okliva AI</div>
              </div>
              <div className="space-y-3">
                {aiSteps.map((step, index) => (
                  <div
                    key={step}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all duration-500 ${
                      index === aiIndex ? 'bg-card opacity-100' : 'opacity-25'
                    }`}
                  >
                    <Sparkles
                      className={`h-4 w-4 shrink-0 text-primary ${index === aiIndex && index === 0 ? 'animate-spin' : ''}`}
                    />
                    {step}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="deneyimler" className="mx-auto max-w-6xl scroll-mt-24 px-6 pb-24">
        <div className="text-center">
          <span className="text-sm font-semibold tracking-widest text-accent">DENEYİMLER</span>
          <h2 className="mt-4 text-4xl font-bold md:text-5xl">
            Kliniklerin <span className="text-gradient">Okliva deneyimi</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Okliva’yı kullanan kliniklerin deneyimlerini ve memnuniyetini keşfedin.
          </p>
        </div>
        <div className="mt-10">
          <TestimonialsShowcase testimonials={testimonials} loading={testimonialsQuery.isLoading} />
        </div>

        <div id="referanslar" className="mt-16 scroll-mt-24 border-t border-border pt-12">
          <div className="text-center">
            <span className="text-sm font-semibold tracking-widest text-accent">REFERANSLAR</span>
            <h3 className="mt-4 text-3xl font-bold md:text-4xl">
              Bize güvenen <span className="text-gradient">klinikler</span>
            </h3>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">
              Okliva’yı tercih eden kliniklerden bazıları.
            </p>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {references.slice(0, 6).map((reference) => (
              <ReferenceCard key={reference.id} reference={reference} />
            ))}
            {references.length === 0 ? (
              <div className="col-span-full rounded-2xl glass p-8 text-center text-sm text-muted-foreground">
                Referanslar yönetim panelinden eklendikçe burada listelenir.
              </div>
            ) : null}
          </div>
          {references.length > 0 ? (
            <div className="mt-8 text-center">
              <Link
                to="/referanslar"
                className="inline-flex items-center gap-2 rounded-full glass px-6 py-3 text-sm font-semibold"
              >
                Tüm referanslar <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : null}
        </div>
      </section>

      <section id="blog" className="mx-auto max-w-6xl scroll-mt-24 px-6 pb-24">
        <div className="flex flex-col items-center justify-between gap-4 text-center md:flex-row md:text-left">
          <div>
            <span className="text-sm font-semibold tracking-widest text-accent">BLOG</span>
            <h2 className="mt-4 text-4xl font-bold">
              Klinik büyümesi için <span className="text-gradient">içerikler</span>
            </h2>
          </div>
          <Link to="/blog" className="inline-flex items-center gap-2 rounded-full glass px-6 py-3 text-sm font-semibold">
            Tüm yazılar <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {posts.map((post) => (
            <Link
              key={post.id}
              to={`/blog/${post.slug}`}
              className="group flex h-full flex-col overflow-hidden rounded-2xl glass transition hover:-translate-y-1 hover:glow"
            >
              <div className="h-40 overflow-hidden">
                {post.coverImageUrl ? (
                  <img
                    src={post.coverImageUrl}
                    alt={post.title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <CoverFallback title={post.title} />
                )}
              </div>
              <div className="flex flex-1 flex-col p-6">
                <div className="text-xs text-muted-foreground">{formatDate(post.publishedAt)}</div>
                <h3 className="mt-2 text-lg font-semibold leading-snug">{post.title}</h3>
                {post.excerpt ? (
                  <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{post.excerpt}</p>
                ) : null}
                <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">
                  Devamını oku <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </Link>
          ))}
          {posts.length === 0 ? (
            <div className="col-span-full rounded-2xl glass p-8 text-center text-sm text-muted-foreground">
              Blog yazıları yönetim panelinden eklendikçe burada listelenir.
            </div>
          ) : null}
        </div>
      </section>

      <section id="paketler" className="mx-auto max-w-6xl scroll-mt-24 px-6 pb-24">
        <div className="text-center">
          <span className="text-sm font-semibold tracking-widest text-accent">ESNEK KULLANIM SEÇENEKLERİ</span>
          <h2 className="mt-4 text-4xl font-bold md:text-5xl">
            Kliniğinize uygun <span className="text-gradient">paketi seçin</span>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">
            Aylık paketle başlayın veya Okliva’yı kendi sunucunuzda kullanın. Her iki seçenekte de kullanıcı başına
            ücret yok.
          </p>
        </div>
        <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
          <article className="relative flex flex-col rounded-3xl border border-primary/50 bg-card p-7 glow md:p-9">
            <div className="mb-6 inline-flex w-fit items-center gap-2 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
              <Globe className="h-3.5 w-3.5" /> Aylık kullanım
            </div>
            <h3 className="text-2xl font-semibold">Aylık Paket</h3>
            <p className="mt-3 text-sm text-muted-foreground">Kliniğinizin pazarlama ve yönetim süreçleri tek platformda.</p>
            <div className="mt-8 flex items-baseline gap-2">
              <span className="font-display text-5xl font-bold tracking-tight">7.999</span>
              <span className="text-lg text-muted-foreground">TL / ay</span>
            </div>
            <ul className="my-8 space-y-4 text-sm">
              {[
                '360° pazarlama ve klinik yönetimi',
                'Meta ve Google entegrasyonları',
                'Randevu ve hasta takibi',
                'Mesajlaşma ve WhatsApp randevu hatırlatmaları',
                'Kullanıcı başına ücret yok',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <Check className="h-4 w-4 shrink-0 text-accent" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <a
              href="#iletisim"
              className="mt-auto inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground"
            >
              Demo İste <ArrowRight className="h-4 w-4" />
            </a>
          </article>
          <article className="flex flex-col rounded-3xl glass p-7 md:p-9">
            <div className="mb-6 inline-flex w-fit items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-accent">
              <Server className="h-3.5 w-3.5" /> Size özel kurulum
            </div>
            <h3 className="text-2xl font-semibold">Kendi Sunucunuzda</h3>
            <p className="mt-3 text-sm text-muted-foreground">
              Okliva’yı kliniğinizin kendi sunucusunda kullanmak isteyenler için.
            </p>
            <div className="mt-8 font-display text-3xl font-bold">Birlikte görüşelim</div>
            <p className="mt-2 text-sm text-muted-foreground">Kurulum ve fiyatlandırma için görüşme gereklidir.</p>
            <ul className="my-8 space-y-4 text-sm">
              {[
                'Kendi sunucunuza kurulum seçeneği',
                'Kliniğinizin ihtiyaçlarına göre görüşme',
                'Kurulum kapsamının birlikte belirlenmesi',
                'Kullanıcı başına ücret yok',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <Check className="h-4 w-4 shrink-0 text-accent" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <a
              href="#iletisim"
              className="mt-auto inline-flex items-center justify-center gap-2 rounded-full border border-border bg-secondary px-6 py-3 font-semibold"
            >
              Kurulum İçin Görüşelim <ArrowRight className="h-4 w-4" />
            </a>
          </article>
        </div>
        <p className="mt-6 flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <Users className="h-4 w-4 shrink-0 text-accent" /> Ekibiniz için kullanıcı başına ek ücret ödemezsiniz.
        </p>
      </section>

      <section id="iletisim" className="relative scroll-mt-24 px-6 pb-24 text-center">
        <h2 className="text-4xl font-bold md:text-5xl">
          Kliniğinizi <span className="text-gradient">bir üst seviyeye</span> taşıyın
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
          Okliva’yı kliniğinizde nasıl kullanabileceğinizi görmek için bize ulaşın.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <a
            href="mailto:info@okliva.com.tr"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-8 py-4 font-semibold text-primary-foreground glow"
          >
            <Mail className="h-5 w-5" /> info@okliva.com.tr
          </a>
          <a
            href="https://demo.okliva.com.tr"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full glass px-8 py-4 font-semibold"
          >
            Demo Paneli <ArrowRight className="h-5 w-5" />
          </a>
        </div>
      </section>
    </SiteLayout>
  );
}
