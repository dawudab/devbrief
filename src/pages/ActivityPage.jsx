import { Navigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Github } from '@/components/ui/GithubIcon';
import { useWorkspace } from '@/context/WorkspaceContext';
import { backend } from '@/lib/data';
import { PageHeader } from '@/components/layout/AppShell';
import { WebhookLogList } from '@/components/dev/WebhookLogList';
import { TranslatorPlayground } from '@/components/dev/TranslatorPlayground';
import { SimulateEventButton } from '@/components/dev/SimulateEventButton';
import { formatDateTime } from '@/lib/utils';

export function ActivityPage() {
  const { isDeveloper, workspace, workspaceId } = useWorkspace();
  if (!isDeveloper) return <Navigate to="/" replace />;
  const gh = workspace?.github;

  return (
    <div key={workspaceId} className="space-y-6">
      <PageHeader title="Webhooks" subtitle="GitHub App deliveries and AI pipeline status." action={gh?.selectedRepo && <SimulateEventButton />} />

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Github className="h-4 w-4" /> Installation
          </div>
          <dl className="mt-2.5 space-y-1.5 font-mono text-[11.5px] text-slate-700 dark:text-slate-300">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">id</dt>
              <dd className="truncate text-slate-900 dark:text-slate-100">{workspace?.githubInstallationId ?? gh?.installationId ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">repo</dt>
              <dd className="truncate text-slate-900 dark:text-slate-100">{workspace?.masterRepoFullName ?? gh?.selectedRepo?.fullName ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">status</dt>
              <dd className="text-slate-900 dark:text-slate-100">{gh?.status ?? 'not installed'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">since</dt>
              <dd className="text-slate-900 dark:text-slate-100">{gh?.connectedAt ? formatDateTime(gh.connectedAt) : '—'}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Security
          </div>
          <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            <li>• HMAC-SHA256 signature verified on every delivery</li>
            <li>• Installation tokens minted per request, never stored</li>
            <li>
              • Data scoped to <span className="font-mono text-slate-800 dark:text-slate-200">workspaces/{'{id}'}</span> by security rules
            </li>
            {backend.mode === 'demo' && <li className="text-amber-700 dark:text-amber-400">• Demo Mode: deliveries are simulated locally</li>}
          </ul>
        </div>
      </section>

      <TranslatorPlayground key={`tp-${workspaceId}`} />

      <section>
        <h2 className="mb-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200">Recent deliveries</h2>
        <WebhookLogList key={`wl-${workspaceId}`} />
      </section>
    </div>
  );
}
