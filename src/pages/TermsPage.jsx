import { LegalLayout } from '@/components/layout/LegalLayout';

export function TermsPage() {
  return (
    <LegalLayout
      title="Terms of Service"
      subtitle="Clear terms for agencies, developers, and business owners using DevBrief."
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Service Overview</h2>
        <p>
          DevBrief provides private client-ready workspaces that translate GitHub repository activity into plain-language
          draft updates for developer review, client sign-off, and change request tracking.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">2. Accounts &amp; Workspace Roles</h2>
        <p>
          You are responsible for managing access to your workspace using DevBrief&apos;s 5-role permission system (Owner,
          Lead Developer, Developer, Team Member, Investor). Lead Developers are responsible for authorizing GitHub App
          access only for repositories they have permission to connect.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">3. Developer Review &amp; AI Drafts</h2>
        <p>
          AI-generated summaries are provided as drafts to assist communication. Developers are expected to review drafts
          and verify any flagged semantic warnings before clicking &ldquo;Publish to Client.&rdquo; DevBrief is not liable
          for business decisions made based on unreviewed or inaccurate published summaries.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">4. Acceptable Use</h2>
        <p>
          You agree not to abuse, reverse-engineer, attempt to bypass tenant isolation or security rules, or use DevBrief
          to distribute malicious or unlawful content. Accounts violating these terms may be suspended.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">5. Plans, Pilot Program &amp; Termination</h2>
        <p>
          Free workspaces are subject to published workspace and member limits. Pro and Agency tiers and 30-Day Pilot
          access are provided as agreed during onboarding. You may disconnect repositories or delete your workspace at
          any time.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">6. Contact</h2>
        <p>
          Questions about these terms? Reach us at{' '}
          <a href="mailto:jihad@dawud.dev" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">
            jihad@dawud.dev
          </a>.
        </p>
      </section>
    </LegalLayout>
  );
}
