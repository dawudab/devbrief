import { LegalLayout } from '@/components/layout/LegalLayout';

export function SecurityPage() {
  return (
    <LegalLayout
      title="Security Architecture"
      subtitle="How DevBrief isolates client workspaces, protects GitHub access, and prevents unreviewed AI output."
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Read-Only GitHub App &amp; 1-Repo Lock</h2>
        <p>
          DevBrief connects via a GitHub App with strictly <strong>read-only</strong> permissions (Contents, Metadata, Pull
          Requests) and zero write access to your code. Only a workspace&apos;s Lead Developer can install or select a
          repository — Business Owners are kept completely isolated from GitHub OAuth. Each repository is globally locked
          1-to-1 to a single workspace via server-only <code className="font-mono text-xs">repoLocks</code> records.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">2. Verified Webhooks &amp; Short-Lived Tokens</h2>
        <p>
          Every incoming GitHub webhook is verified with constant-time HMAC-SHA256 signature validation against the raw
          request body before processing. GitHub installation tokens are minted on demand via RS256 App JWTs, kept strictly
          in memory during processing, and never written to Firestore.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">3. Draft → Review → Publish Trust Gate</h2>
        <p>
          Incoming webhook events always land with <code className="font-mono text-xs">publishStatus: &apos;draft&apos;</code>{' '}
          and are blocked from non-technical roles in both Firestore queries and Firestore Security Rules. A post-generation
          semantic mismatch detector flags unsupported claims and blocks publishing until a developer edits the summary or
          explicitly records verification provenance.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">4. 5-Role RBAC &amp; Immutable Audit Trail</h2>
        <p>
          Workspace access is enforced server-side and in Firestore Security Rules across 5 roles (Owner, Lead Developer
          [max 3], Developer, Team Member, Investor). High-impact actions (publishing, approvals, deletions, repository
          changes, and role updates) are recorded in an append-only, immutable <code className="font-mono text-xs">auditLogs</code>{' '}
          subcollection readable only by Lead Developers and platform Super Admins.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">5. Offline PWA Safety</h2>
        <p>
          DevBrief&apos;s service worker caches only static public app-shell assets (HTML, CSS, JS, and icons). All
          authenticated Firestore and API traffic is strictly network-only — tenant data is never cached in browser
          CacheStorage, and approval/publish controls are automatically disabled while offline.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">6. Responsible Disclosure</h2>
        <p>
          To report a security issue or request architecture details, contact{' '}
          <a href="mailto:jihad@dawud.dev" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">
            jihad@dawud.dev
          </a>.
        </p>
      </section>
    </LegalLayout>
  );
}
