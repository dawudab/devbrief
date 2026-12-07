import { LegalLayout } from '@/components/layout/LegalLayout';

export function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      subtitle="How DevBrief collects, processes, and protects your workspace and GitHub data."
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Data We Collect</h2>
        <p>
          When you sign in to DevBrief via Firebase Authentication (Google or Guest sign-in), we store your display name,
          email address (if provided), profile photo URL, and workspace membership records in Google Cloud Firestore.
          If you submit a Pilot or Waitlist request, we store your name, company/agency name, contact details (email or
          WhatsApp), plan interest, and optional notes.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">2. GitHub Repository Data (Read-Only)</h2>
        <p>
          Only a workspace&apos;s Lead Developer can connect a GitHub App installation and lock one master repository per
          workspace. DevBrief requests <strong>read-only</strong> GitHub permissions (Contents, Metadata, and Pull Requests).
          When a push or pull request event arrives via signed webhook, DevBrief reads commit messages, PR titles/descriptions,
          changed file paths, and truncated code diffs (excluding lockfiles and binary assets). Raw diffs are not stored in
          Firestore after translation completes.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">3. AI Translation Processing (Gemini &amp; Optional Custom AI)</h2>
        <p>
          To generate plain-English and Arabic draft summaries, DevBrief sends commit metadata, PR text, and truncated diff
          excerpts to Google Gemini (or a workspace&apos;s own configured AI provider if a developer sets a custom API key).
          Every AI-generated summary lands in <strong>Draft</strong> status and is hidden from clients until a developer
          reviews and publishes it.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">4. Multi-Tenant Isolation</h2>
        <p>
          Each workspace is isolated under its own Firestore tenant path and protected by strict 5-role Firestore Security
          Rules. Non-technical roles (Owner, Team Member, Investor) can only read published summaries and never see draft
          updates, webhook logs, or private developer AI settings.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">5. Disconnect, Deletion &amp; Control</h2>
        <p>
          A Lead Developer can disconnect the master repository at any time in Settings, which releases the repository lock
          and permanently clears the workspace&apos;s feed updates and webhook logs. You can also revoke the GitHub App
          directly in your GitHub installation settings. Business Owners can delete their entire workspace and all nested
          records at any time.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">6. Contact</h2>
        <p>
          For privacy questions, data export, or deletion requests, email{' '}
          <a href="mailto:jihad@dawud.dev" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">
            jihad@dawud.dev
          </a>.
        </p>
      </section>
    </LegalLayout>
  );
}
