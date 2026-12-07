import { Sparkles, Wrench, Zap, ShieldCheck, Cog, Circle, CircleDashed, CheckCircle2 } from 'lucide-react';

export const STATUS_ICONS = { todo: Circle, in_progress: CircleDashed, completed: CheckCircle2 };

export const REACTIONS = ['👍', '🚀', '❤️', '👀'];

export const IMPACT_META = {
  feature: { label: 'New feature', icon: Sparkles, chip: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-800/60', dot: 'bg-violet-500' },
  fix: { label: 'Fix', icon: Wrench, chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/60', dot: 'bg-emerald-500' },
  improvement: { label: 'Improvement', icon: Zap, chip: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-800/60', dot: 'bg-sky-500' },
  security: { label: 'Security', icon: ShieldCheck, chip: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/60', dot: 'bg-amber-500' },
  maintenance: { label: 'Behind the scenes', icon: Cog, chip: 'bg-ink-100 text-ink-600 ring-ink-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', dot: 'bg-ink-400' },
};

export const TONES = {
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/60',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/60',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-800/60',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800/60',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-800/60',
  ink: 'bg-ink-100 text-ink-600 ring-ink-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-800/60',
};

export const TICKET_STATUSES = [
  { value: 'todo', label: 'To Do', tone: 'ink' },
  { value: 'in_progress', label: 'In Progress', tone: 'sky' },
  { value: 'completed', label: 'Completed', tone: 'emerald' },
];

export const TICKET_PRIORITIES = [
  { value: 'low', label: 'Low', tone: 'ink', hint: 'Nice to have' },
  { value: 'medium', label: 'Medium', tone: 'amber', hint: 'Soon-ish' },
  { value: 'high', label: 'High', tone: 'rose', hint: 'Urgent' },
];

export const statusMeta = (value) => TICKET_STATUSES.find((s) => s.value === value) || TICKET_STATUSES[0];
export const priorityMeta = (value) => TICKET_PRIORITIES.find((p) => p.value === value) || TICKET_PRIORITIES[1];

export const ROLES = {
  owner: { value: 'owner', label: 'Business Owner', short: 'Owner', tone: 'brand' },
  lead_dev: { value: 'lead_dev', label: 'Lead Developer', short: 'Lead Dev', tone: 'sky' },
  developer: { value: 'developer', label: 'Developer', short: 'Developer', tone: 'emerald' },
  team_member: { value: 'team_member', label: 'Team Member', short: 'Team', tone: 'violet' },
  investor: { value: 'investor', label: 'Investor', short: 'Investor', tone: 'amber' },
};

export const roleMeta = (value) => ROLES[value] || ROLES.team_member;

export {
  ALL_ROLES,
  SELF_ASSIGNABLE_ROLES,
  ADMIN_ROLES,
  TECH_ROLES,
  MAX_LEAD_DEVS,
  countLeadDevs,
} from '@shared/roles.js';
/** A member is shown as Online only with a fresh heartbeat (< 2 minutes old). */
export const PRESENCE_HEARTBEAT_MS = 45_000;
export const PRESENCE_STALE_MS = 120_000;

export function isMemberOnline(presence, now) {
  return Boolean(presence?.isOnline) && Boolean(presence?.lastSeen) && now - presence.lastSeen < PRESENCE_STALE_MS;
}

export const APPROVAL_STATUSES = {
  pending: { value: 'pending', label: 'Needs sign-off', tone: 'amber' },
  approved: { value: 'approved', label: 'Approved', tone: 'emerald' },
  changes_requested: { value: 'changes_requested', label: 'Tweaks requested', tone: 'rose' },
};

export const approvalMeta = (value) => APPROVAL_STATUSES[value] || APPROVAL_STATUSES.pending;

export const TICKET_KINDS = {
  change_request: { value: 'change_request', label: 'Change Request', tone: 'brand' },
  suggestion: { value: 'suggestion', label: 'Suggestion / Idea', tone: 'violet' },
};

export const MILESTONE_STATUSES = [
  { value: 'planned', label: 'Planned', tone: 'ink' },
  { value: 'in_progress', label: 'In Progress', tone: 'sky' },
  { value: 'completed', label: 'Completed', tone: 'emerald' },
];

export const COUNCIL_PRESET_OPTIONS = [
  { id: 'detailed_brief', labelKey: 'council.preset.detailed_brief' },
  { id: 'executive_brief', labelKey: 'council.preset.executive_brief' },
  { id: 'client_friendly', labelKey: 'council.preset.client_friendly' },
  { id: 'launch_milestone', labelKey: 'council.preset.launch_milestone' },
  { id: 'technical_stakeholder', labelKey: 'council.preset.technical_stakeholder' },
];

export const AUDIT_ACTION_META = {
  'update.published': { label: 'Published', tone: 'emerald' },
  'update.auto_published': { label: 'Auto-published', tone: 'emerald' },
  'update.approved': { label: 'Approved', tone: 'emerald' },
  'update.tweaks_requested': { label: 'Tweaks requested', tone: 'amber' },
  'update.deleted': { label: 'Post deleted', tone: 'rose' },
  'update.regenerated': { label: 'Regenerated', tone: 'sky' },
  'repo.connected': { label: 'Repo connected', tone: 'brand' },
  'repo.disconnected': { label: 'Repo disconnected', tone: 'rose' },
  'member.role_changed': { label: 'Role changed', tone: 'violet' },
  'member.invited': { label: 'Member invited', tone: 'sky' },
  'member.removed': { label: 'Member removed', tone: 'rose' },
  'workspace.plan_changed': { label: 'Plan changed', tone: 'brand' },
  'workspace.ai_config_updated': { label: 'AI Council updated', tone: 'violet' },
};
