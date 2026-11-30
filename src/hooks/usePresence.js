import { createElement, useEffect, useMemo } from 'react';
import { backend } from '@/lib/data';
import { PRESENCE_HEARTBEAT_MS, isMemberOnline } from '@/lib/constants';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useNow } from './useNow';
import { useSubscription } from './useSubscription';
import { cn, timeAgo } from '@/lib/utils';

/**
 * Automatic live presence heartbeat:
 * - Writes `{ isOnline: true, lastSeen: serverTimestamp() }` on mount, on tab focus/visible, and every 45s.
 * - Writes `{ isOnline: false, lastSeen: serverTimestamp() }` on `visibilitychange -> hidden` and `pagehide`.
 */
export function usePresenceHeartbeat() {
  const { user } = useAuth();
  const { workspaces, workspaceId, role } = useWorkspace();

  const memberships = useMemo(() => {
    if (!user?.uid) return [];
    const list = (workspaces || []).filter((w) => w?.id && w?.role).map((w) => ({ id: w.id, role: w.role }));
    if (workspaceId && role && !list.some((w) => w.id === workspaceId)) {
      list.push({ id: workspaceId, role });
    }
    return list;
  }, [user?.uid, workspaces, workspaceId, role]);

  useEffect(() => {
    if (!user?.uid || !memberships.length) return;
    const uid = user.uid;

    const sendHeartbeat = (online) => {
      backend.updatePresence?.(memberships, uid, online)?.catch?.(() => {});
    };

    const isVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

    sendHeartbeat(isVisible());

    const timer = setInterval(() => {
      if (isVisible()) sendHeartbeat(true);
    }, PRESENCE_HEARTBEAT_MS);

    const onVisibilityChange = () => {
      sendHeartbeat(document.visibilityState === 'visible');
    };
    const onFocus = () => sendHeartbeat(true);
    const onPageHide = () => sendHeartbeat(false);

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [user?.uid, memberships]);
}

/** Subscribes to `workspaces/{workspaceId}/members` and returns `{ presenceByUid, loading }`. */
export function useWorkspacePresence() {
  const { workspaceId } = useWorkspace();
  const { data, loading } = useSubscription(
    workspaceId && backend.subscribeMembers ? (cb) => backend.subscribeMembers(workspaceId, cb) : null,
    [workspaceId],
  );
  const presenceByUid = useMemo(() => {
    const map = {};
    for (const m of data || []) {
      if (m?.id) map[m.id] = m;
    }
    return map;
  }, [data]);
  return { presenceByUid, loading };
}

/**
 * Renders live Online (green pulsing dot + "Online") when `isOnline === true` and `now - lastSeen < 120000`,
 * or Offline (gray dot + "Last seen ...") otherwise. Uses `useNow()` so render stays pure.
 */
export function PresenceBadge({ presence, showLastSeen = true, className }) {
  const now = useNow(15_000);
  const { t, lang } = useLanguage();
  const online = isMemberOnline(presence, now);
  const lastSeenMs = presence?.lastSeen;
  const label = online
    ? t('presence.online')
    : showLastSeen && lastSeenMs
      ? t('presence.lastSeen', { time: timeAgo(lastSeenMs, lang) })
      : t('presence.offline');

  return createElement(
    'span',
    {
      className: cn(
        'inline-flex items-center gap-1.5 text-xs font-medium',
        online ? 'text-emerald-700' : 'text-ink-400',
        className,
      ),
    },
    createElement(
      'span',
      { className: 'relative flex h-2 w-2 shrink-0' },
      online
        ? createElement('span', {
            className: 'absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75',
          })
        : null,
      createElement('span', {
        className: cn('relative inline-flex h-2 w-2 rounded-full', online ? 'bg-emerald-500' : 'bg-ink-300'),
      }),
    ),
    createElement('span', null, label),
  );
}
