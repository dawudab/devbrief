import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  Check,
  ShieldCheck,
  Smartphone,
  GitBranch,
  Play,
  Menu,
  X,
  Eye,
  Building2,
  Rocket,
  Mail,
  Code2,
  HeartHandshake,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { InteractiveDemoMockup } from '@/components/landing/InteractiveDemoMockup';
import { PilotWaitlistModal } from '@/components/landing/PilotWaitlistModal';
import { CryptoSupportModal } from '@/components/billing/CryptoSupportModal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { cn, isAuthPopupDismissed } from '@/lib/utils';

const CURRENT_YEAR = new Date().getFullYear();

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.06L5.84 9.9C6.71 7.3 9.14 5.38 12 5.38z" />
    </svg>
  );
}

export function LandingPage() {
  const { signInWithGoogle } = useAuth();
  const { t } = useLanguage();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const headerRef = useRef(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [pilotModalPlan, setPilotModalPlan] = useState(null); // null | interested tier for the Free 30-Day Pilot survey
  const [cryptoOpen, setCryptoOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    const onOutside = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
    };
  }, [mobileMenuOpen]);

  const handleSectionClick = (e, href) => {
    setMobileMenuOpen(false);
    if (href.startsWith('#')) {
      const target = document.querySelector(href);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  useEffect(() => {
    const onPageShow = (e) => {
      if (e.persisted) setSigningIn(false);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const handleGoogleStart = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setSigningIn(false);
      if (isAuthPopupDismissed(err)) return;
      toast.error(err);
      navigate('/signin');
    }
  };

  // Sandbox deep links (handled by DemoLinkHandler in App.jsx): Owner workspace vs Lead Dev workspace.
  const handleOpenDemo = () => navigate('/?demo=1&role=owner');
  const handleOpenDevDemo = () => navigate('/?demo=1&role=dev');

  const navLinks = [
    { href: '#how-it-works', label: t('landing.nav.howItWorks') },
    { href: '#live-preview', label: t('landing.nav.livePreview') },
    { href: '#vision', label: t('landing.nav.vision') },
    { href: '#pricing', label: t('landing.nav.pricing') },
  ];

  const steps = [
    {
      num: '01',
      tag: t('landing.how.s1Tag'),
      title: t('landing.how.s1Title'),
      desc: t('landing.how.s1Desc'),
      icon: GitBranch,
      accent: 'bg-brand-50 text-brand-600 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30',
    },
    {
      num: '02',
      tag: t('landing.how.s2Tag'),
      title: t('landing.how.s2Title'),
      desc: t('landing.how.s2Desc'),
      icon: Sparkles,
      accent: 'bg-violet-50 text-violet-600 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30',
    },
    {
      num: '03',
      tag: t('landing.how.s3Tag'),
      title: t('landing.how.s3Title'),
      desc: t('landing.how.s3Desc'),
      icon: Smartphone,
      accent: 'bg-emerald-50 text-emerald-600 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
    },
  ];

  const visionPillars = [
    { icon: Eye, title: t('landing.vision.v1Title'), desc: t('landing.vision.v1Desc') },
    { icon: ShieldCheck, title: t('landing.vision.v2Title'), desc: t('landing.vision.v2Desc') },
    { icon: Building2, title: t('landing.vision.v3Title'), desc: t('landing.vision.v3Desc') },
  ];

  // 5-tier pricing (mirrors shared/plans.js). `action`: 'start' = Google sign-in, otherwise opens the pilot/contact modal.
  const tierDef = (id, price, opts = {}) => ({
    id,
    name: t(`landing.pricing.${id}Name`),
    audience: t(`landing.pricing.${id}Audience`),
    price,
    features: [1, 2, 3, 4].map((n) => t(`landing.pricing.${id}F${n}`)),
    ctaLabel: t(`landing.pricing.${id}Cta`),
    ...opts,
  });
  const tiers = [
    tierDef('free', '$0', { action: 'start' }),
    tierDef('solo', '$24', { popular: true, pilotPlan: 'solo' }),
    tierDef('studio', '$89', { pilotPlan: 'studio' }),
    tierDef('team', '$249', { pilotPlan: 'team' }),
    tierDef('enterprise', t('landing.pricing.enterprisePrice'), { pilotPlan: 'enterprise', icon: Mail }),
  ];

  return (
    <div className="min-h-dvh bg-ink-50 text-ink-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Sticky Top Navbar */}
      <header ref={headerRef} className="sticky top-0 z-40 border-b border-ink-200/70 bg-white/85 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <a href="#" className="flex shrink-0 items-center">
            <BrandLogo size="sm" showWordmark className="md:hidden" />
            <BrandLogo size="md" showWordmark className="hidden md:inline-flex" />
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Landing navigation">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-ink-600 transition hover:bg-ink-100/80 hover:text-ink-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Desktop controls (md and up) */}
          <div className="hidden items-center gap-2 md:flex">
            <ThemeToggle className="h-9 w-9 ring-1 ring-inset ring-ink-200/80 dark:ring-slate-700" />
            <LanguageSwitcher />

            <Button size="sm" variant="secondary" onClick={handleOpenDemo}>
              <Play className="h-3.5 w-3.5 fill-brand-600 text-brand-600 dark:text-brand-300" />
              {t('landing.nav.tryDemo')}
            </Button>

            <Button size="sm" variant="primary" loading={signingIn} onClick={handleGoogleStart}>
              {!signingIn && <GoogleMark />}
              {t('landing.nav.signInGoogle')}
            </Button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-600 hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>

          {/* Mobile controls (< md): ONLY Sign In + Menu dropdown button */}
          <div className="flex shrink-0 items-center gap-2 md:hidden">
            <Link
              to="/signin"
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-xl bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t('landing.nav.signIn')}
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-700 ring-1 ring-inset ring-ink-200/80 transition hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Dropdown Panel */}
        {mobileMenuOpen && (
          <div className="border-b border-slate-200 bg-white px-4 py-4 shadow-lg dark:border-slate-800 dark:bg-slate-900 lg:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => handleSectionClick(e, link.href)}
                  className="rounded-xl px-3 py-2.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {link.label}
                </a>
              ))}
              <Link
                to="/security"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {t('impact.security')} &amp; Trust
              </Link>
            </nav>

            <div className="mt-3 space-y-3 border-t border-slate-200/80 pt-3 dark:border-slate-800 md:hidden">
              <div className="flex items-center justify-between px-3">
                <span className="text-xs font-semibold text-ink-600 dark:text-slate-300">{t('settings.appearance')}</span>
                <ThemeToggle className="h-9 w-9 ring-1 ring-inset ring-ink-200/80 dark:ring-slate-700" />
              </div>
              <div className="flex items-center justify-between px-3">
                <span className="text-xs font-semibold text-ink-600 dark:text-slate-300">{t('settings.language')}</span>
                <LanguageSwitcher />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-4 dark:border-slate-800 sm:grid-cols-2">
              <Button
                size="md"
                variant="secondary"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleOpenDemo();
                }}
                className="w-full"
              >
                <Play className="h-4 w-4 fill-brand-600 text-brand-600 dark:text-brand-300" />
                {t('landing.nav.tryDemo')}
              </Button>
              <Button
                size="md"
                variant="primary"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPilotModalPlan('solo');
                }}
                className="w-full"
              >
                <span>{t('landing.pilot.cta')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Hero + Embedded Interactive Preview */}
      <section className="relative overflow-hidden pb-16 pt-12 sm:pb-24 sm:pt-16">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(56,101,248,0.16),transparent)]" />

        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Hero Copy */}
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3.5 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-200/80 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-800/60">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t('landing.hero.badge')}</span>
              </div>

              <h1 className="mt-5 font-display text-3xl font-bold leading-[1.12] tracking-tight text-ink-950 dark:text-white sm:text-5xl lg:text-[3.35rem]">
                {t('landing.hero.headline')}{' '}
                <span className="bg-gradient-to-r from-brand-600 to-brand-400 bg-clip-text text-transparent">
                  {t('landing.hero.headlineAccent')}
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink-600 dark:text-slate-300 sm:text-lg">
                {t('landing.hero.sub')}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  size="lg"
                  variant="primary"
                  loading={signingIn}
                  onClick={handleGoogleStart}
                  className="shadow-glow"
                >
                  {!signingIn && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                      <GoogleMark />
                    </span>
                  )}
                  {t('landing.hero.ctaPrimary')}
                </Button>

                <Button
                  size="lg"
                  variant="secondary"
                  onClick={handleOpenDemo}
                  className="!ring-ink-300 hover:!ring-brand-300 dark:ring-brand-500/30"
                >
                  <Building2 className="h-4 w-4 text-brand-600 dark:text-brand-300" aria-hidden="true" />
                  {t('landing.demo.launchOwner')}
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  onClick={handleOpenDevDemo}
                  className="!ring-ink-300 hover:!ring-brand-300 dark:ring-brand-500/30"
                >
                  <Code2 className="h-4 w-4 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                  {t('landing.demo.launchDev')}
                </Button>
              </div>

              <ul className="mt-8 grid grid-cols-1 gap-2.5 text-sm text-ink-600 dark:text-slate-300 sm:grid-cols-3">
                {[t('landing.hero.trust1'), t('landing.hero.trust2'), t('landing.hero.trust3')].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-800/60">
                      <Check className="h-3 w-3" />
                    </span>
                    <span className="text-xs font-medium text-ink-700 dark:text-slate-300">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Interactive Embedded Mobile Mockup */}
            <div id="live-preview" className="scroll-mt-24 lg:col-span-5">
              <InteractiveDemoMockup onOpenOwnerDemo={handleOpenDemo} onOpenDevDemo={handleOpenDevDemo} />
            </div>
          </div>
        </div>
      </section>

      {/* How It Works (3-Step Visual Flow) */}
      <section id="how-it-works" className="scroll-mt-20 border-y border-ink-200/70 bg-white py-16 dark:border-slate-800 dark:bg-slate-900/60 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <Badge tone="brand">{t('landing.how.badge')}</Badge>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-950 dark:text-white sm:text-4xl">
              {t('landing.how.title')}
            </h2>
            <p className="mt-3 text-base text-ink-500 dark:text-slate-400">{t('landing.how.sub')}</p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {steps.map(({ num, tag, title, desc, icon: Icon, accent }) => (
              <div
                key={num}
                className="relative flex flex-col rounded-3xl bg-ink-50/70 p-6 ring-1 ring-inset ring-ink-200/80 transition hover:bg-white hover:shadow-card dark:bg-slate-900 dark:ring-slate-800 dark:hover:bg-slate-800/80"
              >
                <div className="flex items-center justify-between">
                  <span className={cn('flex h-11 w-11 items-center justify-center rounded-2xl ring-1 ring-inset', accent)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-2xl font-bold text-ink-200 dark:text-slate-700">{num}</span>
                </div>
                <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">{tag}</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-ink-900 dark:text-slate-100">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600 dark:text-slate-400">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* The Vision Section */}
      <section id="vision" className="scroll-mt-20 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-ink-950 via-ink-900 to-brand-950 p-7 text-white shadow-elevated sm:p-12">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-brand-300 ring-1 ring-inset ring-white/15">
                  {t('landing.vision.badge')}
                </span>
                <h2 className="mt-4 font-display text-2xl font-bold leading-tight text-white sm:text-4xl">
                  {t('landing.vision.title')}
                </h2>
                <p className="mt-4 text-base font-medium leading-relaxed text-brand-100 sm:text-lg">
                  {t('landing.vision.lead')}
                </p>
                <p className="mt-4 text-sm leading-relaxed text-ink-300 sm:text-base">{t('landing.vision.p1')}</p>
                <p className="mt-3 text-sm leading-relaxed text-ink-300 sm:text-base">{t('landing.vision.p2')}</p>
              </div>

              <div className="space-y-4 lg:col-span-5">
                {visionPillars.map(({ icon: Icon, title, desc }) => (
                  <div
                    key={title}
                    className="rounded-2xl bg-white/5 p-4 ring-1 ring-inset ring-white/10 backdrop-blur-sm"
                  >
                    <div className="flex items-start gap-3.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/20 text-brand-300 ring-1 ring-brand-400/30">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="font-display text-base font-semibold text-white">{title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-ink-300 sm:text-sm">{desc}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5-Tier Pricing Section + active 30-Day Pilot banner */}
      <section id="pricing" className="scroll-mt-20 border-t border-ink-200/70 bg-white py-16 dark:border-slate-800 dark:bg-slate-900/60 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <Badge tone="brand">{t('landing.pricing.badge')}</Badge>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-950 dark:text-white sm:text-4xl">
              {t('landing.pricing.title')}
            </h2>
            <p className="mt-3 text-base text-ink-500 dark:text-slate-400">{t('landing.pricing.sub')}</p>
          </div>

          <div className="mx-auto mt-8 flex max-w-4xl flex-col items-start gap-4 rounded-3xl bg-gradient-to-r from-brand-600 to-brand-500 p-5 text-white shadow-glow sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-inset ring-white/25">
                <Rocket className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-white/80">{t('landing.pilot.bannerBadge')}</p>
                <p className="mt-0.5 font-display text-lg font-bold leading-snug">{t('landing.pilot.bannerTitle')}</p>
                <p className="mt-1 text-sm leading-relaxed text-white/85">{t('landing.pilot.bannerDesc')}</p>
              </div>
            </div>
            <Button size="md" variant="secondary" onClick={() => setPilotModalPlan('solo')} className="w-full shrink-0 sm:w-auto">
              <span>{t('landing.pilot.cta')}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </Button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 xl:items-stretch">
            {tiers.map((tier) => {
              const TierIcon = tier.icon || ArrowRight;
              return (
                <article
                  key={tier.id}
                  aria-labelledby={`tier-${tier.id}`}
                  className={cn(
                    'relative flex flex-col rounded-3xl p-5 transition sm:p-6',
                    tier.popular
                      ? 'bg-white shadow-glow ring-2 ring-brand-600 dark:bg-slate-900 dark:ring-brand-500'
                      : 'bg-ink-50/60 ring-1 ring-inset ring-ink-200/80 dark:bg-slate-900/80 dark:ring-slate-800',
                  )}
                >
                  {tier.popular && (
                    <span className="absolute -top-3 start-5 rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm">
                      {t('landing.pricing.popular')}
                    </span>
                  )}
                  <h3 id={`tier-${tier.id}`} className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">
                    {tier.name}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-ink-500 dark:text-slate-400">{tier.audience}</p>

                  <div className="mt-4 flex flex-wrap items-baseline gap-1">
                    <span
                      className={cn(
                        'font-display font-bold tracking-tight text-ink-950 dark:text-white',
                        tier.id === 'enterprise' ? 'text-2xl' : 'text-3xl',
                      )}
                      dir="ltr"
                    >
                      {tier.price}
                    </span>
                    <span className="text-sm font-medium text-ink-500 dark:text-slate-400">{t('landing.pricing.perMonth')}</span>
                  </div>
                  {tier.note && <p className="mt-1 text-xs font-medium text-brand-700 dark:text-brand-300">{tier.note}</p>}

                  <ul className="mt-5 flex-1 space-y-2.5 border-t border-ink-200/70 pt-5 dark:border-slate-800">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-sm leading-snug text-ink-700 dark:text-slate-300">
                        <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                          <Check className="h-3 w-3" aria-hidden="true" />
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6">
                    {tier.action === 'start' ? (
                      <Button size="md" variant="primary" loading={signingIn} onClick={handleGoogleStart} className="w-full">
                        {!signingIn && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white">
                            <GoogleMark />
                          </span>
                        )}
                        {tier.ctaLabel}
                      </Button>
                    ) : (
                      <Button
                        size="md"
                        variant={tier.popular ? 'dark' : 'secondary'}
                        onClick={() => setPilotModalPlan(tier.pilotPlan)}
                        className="!h-auto min-h-11 w-full !whitespace-normal !px-3 py-2.5 text-center leading-snug"
                      >
                        <span>{tier.ctaLabel}</span>
                        <TierIcon className={cn('h-4 w-4 shrink-0', !tier.icon && 'rtl:rotate-180')} aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div
            id="support"
            className="mx-auto mt-6 flex max-w-3xl flex-col items-center gap-3 rounded-2xl bg-rose-50/60 px-5 py-4 text-center ring-1 ring-inset ring-rose-200/80 sm:flex-row sm:justify-between sm:text-start dark:bg-rose-500/10 dark:ring-rose-500/25"
          >
            <div>
              <p className="text-sm font-semibold text-ink-900 dark:text-slate-100">{t('landing.support.title')}</p>
              <p className="mt-0.5 text-xs text-ink-600 dark:text-slate-300">{t('landing.support.desc')}</p>
            </div>
            <Button size="md" variant="secondary" icon={HeartHandshake} onClick={() => setCryptoOpen(true)} className="w-full shrink-0 sm:w-auto">
              {t('crypto.trigger')}
            </Button>
          </div>

          <div className="mx-auto mt-4 max-w-3xl rounded-2xl bg-ink-50/80 px-5 py-3.5 text-center ring-1 ring-inset ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
            <p className="flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-ink-700 sm:text-sm dark:text-slate-300">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>{t('landing.pricing.byokCallout')}</span>
            </p>
          </div>
        </div>
      </section>

      {/* Minimalist Footer */}
      <footer className="border-t border-ink-200/80 bg-ink-50 py-10 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <BrandLogo size="sm" showWordmark />
            <p className="text-center text-xs text-ink-500 dark:text-slate-400 sm:text-start">{t('landing.footer.tagline')}</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-ink-600 dark:text-slate-400">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href} className="hover:text-ink-900 dark:hover:text-white">
                {link.label}
              </a>
            ))}
            <Link to="/privacy" className="hover:text-ink-900 dark:hover:text-white">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-ink-900 dark:hover:text-white">
              Terms
            </Link>
            <Link to="/security" className="hover:text-ink-900 dark:hover:text-white">
              Security
            </Link>
            <button type="button" onClick={handleOpenDemo} className="hover:text-brand-600 dark:hover:text-brand-400">
              {t('landing.nav.tryDemo')}
            </button>
            <Link to="/signin" className="font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300">
              {t('landing.nav.signIn')}
            </Link>
            <LanguageSwitcher compact />
          </div>
        </div>
        <div className="mx-auto mt-6 max-w-6xl border-t border-ink-200/60 px-4 pt-5 text-center text-xs text-ink-400 dark:border-slate-800 dark:text-slate-500 sm:px-6">
          {t('landing.footer.rights', { year: CURRENT_YEAR })}
        </div>
      </footer>
      <PilotWaitlistModal
        open={Boolean(pilotModalPlan)}
        initialPlan={pilotModalPlan || 'pilot_30_day'}
        onClose={() => setPilotModalPlan(null)}
      />
      <CryptoSupportModal open={cryptoOpen} onClose={() => setCryptoOpen(false)} />
    </div>
  );
}
