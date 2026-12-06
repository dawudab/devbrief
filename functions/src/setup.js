import { logger } from 'firebase-functions';
import { onRequest } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { createGitHubApp, exchangeOAuthCode, userCanAccessInstallation, verifyState } from './github.js';
import { APP_URL, GITHUB_APP_ID, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_PRIVATE_KEY, STATE_SECRET } from './config.js';

class SetupError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}

function resolveReturnBase(candidate, fallback) {
  const defaultBase = (fallback || 'https://devbrief.app').replace(/\/$/, '');
  if (typeof candidate !== 'string' || !candidate) return defaultBase;
  try {
    const parsed = new URL(candidate);
    const isAllowed =
      parsed.origin === defaultBase ||
      parsed.hostname === 'devbrief.app' ||
      parsed.hostname.endsWith('.devbrief.app') ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1';
    return isAllowed ? parsed.origin : defaultBase;
  } catch {
    return defaultBase;
  }
}

/**
 * GET /api/github/setup  (GitHub App "Callback URL" / "Setup URL")
 *
 * Decoupled architecture:
 * - Saves the GitHub App `githubInstallationId` + `githubAccountLogin` on the Lead Dev's user profile (`users/{uid}`).
 * - Redirects back to `https://devbrief.app/settings` with workspace context preserved so the Lead Dev can
 *   choose the exact 1 master repository for that workspace from the in-app dropdown without touching any other workspace.
 */
export const githubSetup = onRequest({ secrets: [GITHUB_PRIVATE_KEY, GITHUB_CLIENT_SECRET, STATE_SECRET], maxInstances: 10 }, async (req, res) => {
  const defaultAppUrl = (APP_URL.value() || 'https://devbrief.app').replace(/\/$/, '');

  const { installation_id: installationIdRaw, state: stateToken, code, setup_action: setupAction } = req.query;
  const state = stateToken ? verifyState(String(stateToken), STATE_SECRET.value()) : null;
  const returnBase = resolveReturnBase(state?.returnUrl, defaultAppUrl);
  const redirect = (query) => res.redirect(303, `${returnBase}/settings?${new URLSearchParams(query)}`);

  try {
    if (setupAction === 'request') return redirect({ github: 'error', reason: 'installation' });

    const installationId = Number(installationIdRaw);
    if (!Number.isSafeInteger(installationId) || installationId <= 0) {
      throw new SetupError('installation');
    }

    // When GitHub redirects after "Manage GitHub Access" (setup_action=update) without a signed state token,
    // pass the callback params to the authenticated frontend so it restores `pendingGithubWorkspaceId` and saves the link.
    if (!state?.uid) {
      const params = {
        github: 'callback',
        installation_id: String(installationId),
        setup_action: typeof setupAction === 'string' && setupAction ? setupAction : 'update',
      };
      if (typeof code === 'string' && code) params.code = code;
      return redirect(params);
    }

    if (typeof code === 'string' && code) {
      try {
        const userToken = await exchangeOAuthCode({
          clientId: GITHUB_CLIENT_ID.value(),
          clientSecret: GITHUB_CLIENT_SECRET.value(),
          code,
        });
        if (!(await userCanAccessInstallation(userToken, installationId))) {
          throw new SetupError('forbidden');
        }
      } catch (oauthErr) {
        if (oauthErr instanceof SetupError) throw oauthErr;
        logger.warn('OAuth code verification skipped or failed; falling back to App JWT verification', { error: oauthErr.message });
      }
    }

    const github = createGitHubApp({ appId: GITHUB_APP_ID.value(), privateKey: GITHUB_PRIVATE_KEY.value() });
    const installation = await github.getInstallation(installationId).catch(() => {
      throw new SetupError('installation');
    });

    // Verify caller is still a Lead Dev on the target workspace if workspaceId was included in state
    if (state.ws) {
      const wsSnap = await db.doc(`workspaces/${state.ws}`).get();
      const role = wsSnap.data()?.members?.[state.uid];
      if (role !== 'lead_dev') throw new SetupError('forbidden');
    }

    // Store GitHub installation strictly at the User level (`users/{uid}`) so it can be reused across workspaces
    // without inheriting or colliding with any other workspace's master repository.
    await db.doc(`users/${state.uid}`).set(
      {
        githubInstallationId: installationId,
        githubAccountLogin: installation.account?.login || null,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    const query = {
      github: 'connected',
      installation_id: String(installationId),
    };
    if (state.ws) query.ws = state.ws;
    return redirect(query);
  } catch (err) {
    const reason = err instanceof SetupError ? err.reason : 'installation';
    logger.warn('GitHub setup failed', { reason, error: err.message });
    return redirect({ github: 'error', reason });
  }
});
