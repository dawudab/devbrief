import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  Check,
  ShieldCheck,
  Play,
  Menu,
  X,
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
import { StoryAdventureStage } from '@/components/landing/StoryAdventureStage';
import { ImpactSection } from '@/components/landing/ImpactSection';
import { useInView } from '@/hooks/useInView';
import { PilotWaitlistModal } from '@/components/landing/PilotWaitlistModal';
import { CryptoSupportModal } from '@/components/billing/CryptoSupportModal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { cn, isAuthPopupDismissed } from '@/lib/utils';
import { CommitTranslatorPlayground } from '@/components/landing/CommitTranslatorPlayground';
import { CouncilInspectorWidget } from '@/components/landing/CouncilInspectorWidget';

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
    { href: '#story', label: t('landing.nav.story') },
    { href: '#live-preview', label: t('landing.nav.livePreview') },
    { href: '#trust', label: t('landing.nav.trust') },
    { href: '#pricing', label: t('landing.nav.pricing') },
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

            <Button size="sm" variant="secondary" loading={signingIn} onClick={handleGoogleStart}>
              {!signingIn && <GoogleMark />}
              {t('landing.nav.signIn')}
            </Button>

            <Button size="sm" variant="primary" icon={Rocket} onClick={() => setPilotModalPlan('solo')}>
              {t('landing.nav.joinPilot')}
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

            <div className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-4 dark:border-slate-800 sm:grid-cols-3">
              <Button
                size="md"
                variant="secondary"
                icon={Building2}
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleOpenDemo();
                }}
                className="w-full"
              >
                {t('landing.demo.launchOwner')}
              </Button>
              <Button
                size="md"
                variant="secondary"
                icon={Code2}
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleOpenDevDemo();
                }}
                className="w-full"
              >
                {t('landing.demo.launchDev')}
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
                <span>{t('landing.nav.joinPilot')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Section 1 — Compact hero + full-width anime comic story */}
      <section id="story" aria-labelledby="hero-title" className="relative scroll-mt-20 overflow-hidden pt-10 sm:pt-14">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(56,101,248,0.16),transparent)]" />
        <div className="mx-auto max-w-3xl px-4 pb-8 text-center sm:px-6 sm:pb-10">
          <div className="animate-story-enter inline-flex items-center gap-2 rounded-full bg-brand-50 px-3.5 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-200/80 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-800/60">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('landing.scene.badge')}</span>
          </div>
          <h1
            id="hero-title"
            className="animate-story-enter mt-5 font-display text-3xl font-bold leading-[1.12] tracking-tight text-ink-950 sm:text-5xl lg:text-[3.35rem] dark:text-white"
            style={{ animationDelay: '80ms' }}
          >
            {t('landing.story.headline')}
          </h1>
          <p
            className="animate-story-enter mx-auto mt-4 max-w-2xl text-base leading-relaxed text-ink-600 sm:text-lg dark:text-slate-300"
            style={{ animationDelay: '160ms' }}
          >
            {t('landing.scene.sub')}
          </p>
        </div>
        <StoryAdventureStage />
      </section>

      {/* Section 2 — Sandbox launch + shared-state cellphone demo */}
      <LiveDemoSection onOpenOwnerDemo={handleOpenDemo} onOpenDevDemo={handleOpenDevDemo} />

      {/* Section 2b — Interactive commit translator + AI Council inspector */}
      <PlaygroundSection />

      {/* Section 3 — Animated pipeline, estimated impact graph & architecture pillars */}
      <ImpactSection />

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
                    'card-lift relative flex flex-col rounded-3xl p-5 transition sm:p-6',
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
              {t('landing.demo.launchOwner')}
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

/** Section 2: primary sandbox launches + the shared-state cellphone demo (both views stay in sync). */
function LiveDemoSection({ onOpenOwnerDemo, onOpenDevDemo }) {
  const { t } = useLanguage();
  // Tall section on mobile: reveal as soon as its header enters the viewport.
  const [ref, inView] = useInView({ threshold: 0.05, triggerOnce: true });
  const points = [
    { icon: Code2, text: t('landing.live.point1') },
    { icon: Building2, text: t('landing.live.point2') },
    { icon: Play, text: t('landing.live.point3') },
  ];
  return (
    <section
      id="live-preview"
      aria-labelledby="live-title"
      className="scroll-mt-20 border-b border-ink-200/70 bg-white py-12 sm:py-16 dark:border-slate-800 dark:bg-slate-900/60"
    >
      <div ref={ref} className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="story-reveal mx-auto max-w-2xl text-center" data-inview={inView}>
          <Badge tone="brand">{t('landing.live.badge')}</Badge>
          <h2 id="live-title" className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-4xl dark:text-white">
            {t('landing.live.title')}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-600 dark:text-slate-300">{t('landing.live.sub')}</p>
          <div className="mt-6 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center">
            <Button size="lg" variant="primary" icon={Building2} onClick={onOpenOwnerDemo} className="shadow-glow">
              {t('landing.demo.launchOwner')}
            </Button>
            <Button size="lg" variant="secondary" icon={Code2} onClick={onOpenDevDemo} className="!ring-ink-300 hover:!ring-brand-300 dark:ring-brand-500/30">
              {t('landing.demo.launchDev')}
            </Button>
          </div>
        </div>
        <div className="mt-10 grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <ul className="story-reveal space-y-3 lg:col-span-5" data-inview={inView} style={{ transitionDelay: inView ? '120ms' : '0ms' }}>
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="pt-1 text-sm leading-relaxed text-ink-700 dark:text-slate-300">{text}</span>
              </li>
            ))}
          </ul>
          <div className="story-reveal lg:col-span-7" data-inview={inView} style={{ transitionDelay: inView ? '220ms' : '0ms' }}>
            <InteractiveDemoMockup />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Section 2b: hands-on widgets — translate a real commit, then inspect how the AI Council blocks false "live" claims. */
function PlaygroundSection() {
  const { t } = useLanguage();
  const [ref, inView] = useInView({ threshold: 0.1, triggerOnce: true });
  return (
    <section id="playground" aria-labelledby="playground-title" className="scroll-mt-20 py-14 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div ref={ref} className="story-reveal mx-auto max-w-2xl text-center" data-inview={inView}>
          <Badge tone="brand">{t('landing.play.sectionBadge')}</Badge>
          <h2 id="playground-title" className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-4xl dark:text-white">
            {t('landing.play.sectionTitle')}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-600 dark:text-slate-300">{t('landing.play.sectionSub')}</p>
        </div>
        <div className="mt-10 space-y-6">
          <CommitTranslatorPlayground />
          <CouncilInspectorWidget />
        </div>
      </div>
    </section>
  );
}
