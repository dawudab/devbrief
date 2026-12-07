export function cn(...classes) {
  return classes.flat().filter(Boolean).join(' ');
}

const UNITS = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

const rtfEn = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const rtfFr = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
const rtfAr = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });

export function timeAgo(ms, lang = 'en') {
  if (!ms) return '';
  const seconds = Math.round((ms - Date.now()) / 1000);
  if (Math.abs(seconds) < 45) return lang === 'ar' ? 'الآن' : lang === 'fr' ? 'à l’instant' : 'just now';
  const rtf = lang === 'ar' ? rtfAr : lang === 'fr' ? rtfFr : rtfEn;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size || unit === 'minute') return rtf.format(Math.round(seconds / size), unit);
  }
  return '';
}

export function formatDateTime(ms, lang = 'en') {
  const locale = lang === 'ar' ? 'ar-SA' : lang === 'fr' ? 'fr-FR' : undefined;
  return ms
    ? new Date(ms).toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '';
}

export function shortSha(sha) {
  return sha ? String(sha).slice(0, 7) : '';
}

export function greeting(name, lang = 'en') {
  const h = new Date().getHours();
  if (lang === 'ar') {
    const part = h < 12 ? 'صباح الخير' : h < 18 ? 'مساء الخير' : 'مساء النور';
    return name ? `${part}، ${name.split(' ')[0]}` : part;
  }
  if (lang === 'fr') {
    const part = h < 18 ? 'Bonjour' : 'Bonsoir';
    return name ? `${part}, ${name.split(' ')[0]}` : part;
  }
  const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return name ? `${part}, ${name.split(' ')[0]}` : part;
}

/**
 * Sanitizes and normalizes raw Markdown / untrusted text before rendering in client cards,
 * comments, and request descriptions:
 * - Strips raw Markdown headings (##), bold/italic markers (** / __), code fences, and inline backticks
 * - Converts safe markdown links `[label](https://...)` to `label` and strips unsafe `javascript:` / `data:` URLs
 * - Strips HTML tags so raw markup never leaks into UI text
 */
export function sanitizeMarkdown(input = '') {
  if (input == null) return '';
  let text = String(input);
  // Strip unsafe URI schemes (javascript:, vbscript:, data:)
  text = text.replace(/\b(?:javascript|vbscript|data)\s*:/gi, '');
  // Convert markdown links [label](url) -> label (handling balanced parens inside URLs)
  text = text.replace(/!?\[([^\]]+)\]\((?:[^()\s]|\([^()]*\))*\)/g, '$1');
  // Strip fenced code blocks markers while preserving inner text
  text = text.replace(/```[a-z0-9_-]*\n?/gi, '');
  // Strip inline backticks
  text = text.replace(/`([^`]*)`/g, '$1');
  // Strip heading prefixes (#, ##, ###) at line starts
  text = text.replace(/^[ \t]*#{1,6}[ \t]+/gm, '');
  // Strip blockquote markers
  text = text.replace(/^[ \t]*>[ \t]?/gm, '');
  // Strip bold / italic / strikethrough tokens
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/~~([^~]+)~~/g, '$1');
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1$2');
  // Strip raw HTML tags
  text = text.replace(/<\/?[a-z][^>]*>/gi, '');
  return text.replace(/[ \t]{2,}/g, ' ').trim();
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || '?';
}

/** Owner-friendly delivery status for a feed update. */
export function deliveryStatus(update) {
  if (update.kind === 'pull_request_opened') return { label: 'In review', tone: 'amber' };
  if (update.kind === 'pull_request_merged') return { label: 'Shipped', tone: 'emerald' };
  if (update.branch && update.branch === update.defaultBranch) return { label: 'Shipped', tone: 'emerald' };
  return { label: 'In progress', tone: 'sky' };
}

export function buildInviteLink(inviteCode) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/join?code=${encodeURIComponent(inviteCode)}`;
}

export function formatInviteMessage({ inviterName, role, businessName, inviteCode }) {
  const roleLabel = { developer: 'dev', lead_dev: 'lead developer', owner: 'owner', investor: 'investor' }[role] || 'team member';
  const inviteLink = buildInviteLink(inviteCode);
  return `${inviterName || 'Someone'} is inviting you as ${roleLabel} to ${businessName || 'a workspace'} on DevBrief. Join here: ${inviteLink} | Invite Code: ${inviteCode}`;
}

export async function shareInvite({ inviterName, role, businessName, inviteCode }) {
  const text = formatInviteMessage({ inviterName, role, businessName, inviteCode });
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: `Join ${businessName || 'DevBrief'}`, text });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}

export function isAuthPopupDismissed(err) {
  return err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request';
}
