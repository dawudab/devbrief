import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';

export function LegalLayout({ title, subtitle, updated = 'December 2026', children }) {
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-700 transition hover:text-[#0A84FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-200 dark:hover:text-[#0A84FF]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <BrandLogo size="sm" showWordmark />
          </Link>
          <div className="flex items-center gap-3">
            <nav className="hidden items-center gap-4 text-xs font-medium text-slate-500 sm:flex dark:text-slate-400">
              <Link to="/privacy" className="hover:text-slate-900 dark:hover:text-white">Privacy</Link>
              <Link to="/terms" className="hover:text-slate-900 dark:hover:text-white">Terms</Link>
              <Link to="/security" className="hover:text-slate-900 dark:hover:text-white">Security</Link>
            </nav>
            <LanguageSwitcher compact />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
            DevBrief Trust &amp; Legal · Updated {updated}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-white">{title}</h1>
          {subtitle && <p className="mt-2 text-base text-slate-600 dark:text-slate-400">{subtitle}</p>}
        </div>

        <article className="space-y-6 rounded-3xl bg-white p-6 text-sm leading-relaxed text-slate-700 shadow-card ring-1 ring-slate-200/80 sm:p-8 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
          {children}
        </article>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="hover:text-slate-900 dark:hover:text-white">Privacy</Link>
            <Link to="/terms" className="hover:text-slate-900 dark:hover:text-white">Terms</Link>
            <Link to="/security" className="hover:text-slate-900 dark:hover:text-white">Security</Link>
          </div>
          <a
            href="mailto:jihad@dawud.dev"
            className="inline-flex items-center gap-1.5 font-medium text-brand-600 hover:underline dark:text-brand-400"
          >
            <Mail className="h-3.5 w-3.5" />
            jihad@dawud.dev
          </a>
        </footer>
      </main>
    </div>
  );
}
