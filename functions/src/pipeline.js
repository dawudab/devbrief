import { logger } from 'firebase-functions';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { writeAuditLog } from './audit.js';
import { compileMultiCommitChange } from './ai/complexity.js';
import { runAdaptiveCouncil } from './ai/council.js';
import { resolveManualKeyContext, resolveWebhookKeyContext } from './ai/keyResolver.js';
import { getDecryptedPlatformKeys, getGlobalPaidStageModels, getGlobalStageModels } from './ai/platformConfig.js';
import { recordAiUsage } from './ai/quotas.js';
import { buildUpdateDoc } from './shared/github-events.js';
import { matchesMasterRepo } from './shared/master-repo.js';
import { heuristicTranslate } from './shared/translator-core.js';
import { createGitHubApp } from './github.js';
import { enforceFallbackPublicationInvariant, preservePublishedState } from './publication.js';
import { translateChange } from './translator.js';
import {
  AI_INCLUDE_DIFFS,
  AI_SECRETS,
  ANTHROPIC_API_KEY,
  BYOK_ENCRYPTION_KEY,
  DEEPSEEK_API_KEY,
  GEMINI_API_KEY,
  GEMINI_FAST_MODEL,
  GEMINI_MODEL,
  GEMINI_STRONG_MODEL,
  GITHUB_APP_ID,
  GITHUB_PRIVATE_KEY,
  OPENAI_API_KEY,
  OPENCODE_API_KEY,
  OPENROUTER_API_KEY,
} from './config.js';

const SKIP_DIFF = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|.*\.min\.(js|css)|.*\.(png|jpe?g|gif|svg|ico|woff2?|pdf))$/i;

function diffExcerpt(files, max = 12_000) {
  let out = '';
  for (const f of files) {
    if (SKIP_DIFF.test(f.filename) || !f.patch) continue;
    const chunk = `--- ${f.filename} (${f.status}, +${f.additions} -${f.deletions})\n${f.patch.slice(0, 2500)}\n`;
    if (out.length + chunk.length > max) break;
    out += chunk;
  }
  return out;
}

/** Adds accurate stats and a diff excerpt using a short-lived installation token. Best-effort. */
export async function enrichChange(change, installationId) {
  if (!installationId) return change;
  try {
    const github = createGitHubApp({ appId: GITHUB_APP_ID.value(), privateKey: GITHUB_PRIVATE_KEY.value() });
    const repoPath = `/repos/${change.repo}`;
    let files;
    if (change.kind === 'push') {
      const data = await github.request(installationId, change.before ? `${repoPath}/compare/${change.before}...${change.after}` : `${repoPath}/commits/${change.after}`);
      files = data.files || [];
      change.stats = {
        additions: files.reduce((n, f) => n + f.additions, 0),
        deletions: files.reduce((n, f) => n + f.deletions, 0),
        filesChanged: files.length,
        files: files.map((f) => f.filename).slice(0, 100),
      };
    } else {
      files = await github.request(installationId, `${repoPath}/pulls/${change.pr.number}/files?per_page=100`);
      change.stats.files = files.map((f) => f.filename).slice(0, 100);
    }
    if (AI_INCLUDE_DIFFS.value()) change.diffExcerpt = diffExcerpt(files);
  } catch (err) {
    logger.warn('Could not enrich change with GitHub data', { repo: change.repo, error: err.message });
  }
  return change;
}

export function translate(change, customAi = null) {
  return translateChange(change, {
    defaults: getCouncilDefaults(),
    customAi,
  });
}

function safeSecret(secretParam) {
  try {
    return secretParam.value() || '';
  } catch {
    return '';
  }
}

export function getCouncilDefaults() {
  return {
    geminiApiKey: safeSecret(GEMINI_API_KEY),
    openrouterApiKey: safeSecret(OPENROUTER_API_KEY),
    opencodeApiKey: safeSecret(OPENCODE_API_KEY),
    deepseekApiKey: safeSecret(DEEPSEEK_API_KEY),
    openaiApiKey: safeSecret(OPENAI_API_KEY),
    anthropicApiKey: safeSecret(ANTHROPIC_API_KEY),
    byokEncryptionKey: safeSecret(BYOK_ENCRYPTION_KEY),
    fastModel: GEMINI_FAST_MODEL.value() || GEMINI_MODEL.value() || 'gemini-2.5-flash',
    strongModel: GEMINI_STRONG_MODEL.value() || GEMINI_MODEL.value() || 'gemini-2.5-pro',
  };
}

export async function getCustomAiConfig(workspaceId) {
  const snap = await db.doc(`workspaces/${workspaceId}/private/aiConfig`).get();
  return snap.exists ? snap.data() : null;
}

export async function getMergedAiConfig(workspaceId, ws = null) {
  const [privateCfg, wsData] = await Promise.all([
    getCustomAiConfig(workspaceId),
    ws ? Promise.resolve(ws) : db.doc(`workspaces/${workspaceId}`).get().then((s) => s.data() || {}),
  ]);
  return {
    ...(wsData?.aiConfig || {}),
    ...(privateCfg || {}),
    roleModels: {
      ...(wsData?.aiConfig?.roleModels || {}),
      ...(privateCfg?.roleModels || {}),
    },
  };
}

export async function getRecentUpdatesForCouncil(workspaceId, maxCount = 8) {
  try {
    const snap = await db
      .collection(`workspaces/${workspaceId}/updates`)
      .orderBy('createdAt', 'desc')
      .limit(maxCount)
      .get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    return [];
  }
}

export async function getResolvedCouncilDefaults() {
  const base = getCouncilDefaults();
  const [platformKeys, stageModels, paidStageModels] = await Promise.all([
    getDecryptedPlatformKeys({ encryptionKey: base.byokEncryptionKey }),
    getGlobalStageModels(),
    getGlobalPaidStageModels(),
  ]);
  return {
    ...base,
    platformKeys,
    stageModels,
    paidStageModels,
  };
}

export async function runCouncilForWorkspace(
  workspaceId,
  change,
  { ws = null, preset = null, forceFullCouncil = false, actorUid = null, isAutomaticWebhook = false } = {},
) {
  const [aiConfig, recentUpdates, defaults] = await Promise.all([
    getMergedAiConfig(workspaceId, ws),
    getRecentUpdatesForCouncil(workspaceId, 8),
    getResolvedCouncilDefaults(),
  ]);
  const keyContext = actorUid
    ? await resolveManualKeyContext({
        workspaceId,
        actorUid,
        ws,
        encryptionKey: defaults.byokEncryptionKey,
      })
    : await resolveWebhookKeyContext({
        workspaceId,
        ws,
        aiConfig,
        change,
        encryptionKey: defaults.byokEncryptionKey,
      });

  const result = await runAdaptiveCouncil(change, {
    aiConfig,
    recentUpdates,
    preset,
    forceFullCouncil,
    isAutomaticWebhook,
    defaults,
    keyContext,
  });

  // Record atomic monthly usage (deterministic fast-track and BYOK runs never deduct managed quota)
  if (result?.councilReview?.billingSource !== 'deterministic_rules') {
    await recordAiUsage({
      workspaceId,
      billingSource: result?.councilReview?.billingSource || keyContext?.billingSource || 'free_fallback',
      usedDeterministicFallback: Boolean(result?.councilReview?.usedDeterministicFallback),
    }).catch((err) => logger.warn('Failed to record AI usage', { workspaceId, error: err.message }));
  }

  return result;
}

/**
 * Fetches the latest commits from a newly connected GitHub repository and populates the workspace feed
 * immediately so the feed is never empty after connecting a repository.
 */
export async function backfillRepositoryActivity(workspaceId, installationId, repo) {
  if (!workspaceId || !installationId || !repo?.fullName) return { imported: 0 };
  try {
    const github = createGitHubApp({ appId: GITHUB_APP_ID.value(), privateKey: GITHUB_PRIVATE_KEY.value() });
    const commits = await github.request(installationId, `/repos/${repo.fullName}/commits?per_page=5`);
    if (!Array.isArray(commits) || commits.length === 0) return { imported: 0 };

    const wsRef = db.doc(`workspaces/${workspaceId}`);
    const batch = db.batch();
    let imported = 0;

    for (const item of commits.slice(0, 5)) {
      const sha = item?.sha;
      if (!sha) continue;
      const deliveryId = `backfill-${repo.id}-${sha.slice(0, 12)}`;
      const message = item.commit?.message || 'Code update';
      const authorLogin = item.author?.login || item.commit?.author?.name || 'developer';
      const avatarUrl = item.author?.avatar_url || null;
      const committedIso = item.commit?.author?.date || item.commit?.committer?.date || new Date().toISOString();
      const committedMs = Date.parse(committedIso) || Date.now();

      const change = {
        kind: 'push',
        repo: repo.fullName,
        repoId: repo.id,
        branch: repo.defaultBranch || 'main',
        defaultBranch: repo.defaultBranch || 'main',
        before: item.parents?.[0]?.sha || null,
        after: sha,
        compareUrl: item.html_url || null,
        actor: { login: authorLogin, avatarUrl },
        commits: [
          {
            sha,
            message,
            author: authorLogin,
            url: item.html_url || null,
            timestamp: committedIso,
          },
        ],
        pr: null,
        stats: { additions: null, deletions: null, filesChanged: 1, files: [] },
        pushedAt: committedIso,
      };

      const summary = heuristicTranslate(change);
      const updateRef = wsRef.collection('updates').doc(deliveryId);
      batch.set(
        updateRef,
        {
          ...buildUpdateDoc(change, summary, { deliveryId, observedAt: committedMs, publishStatus: 'draft' }),
          approvalStatus: 'pending',
          createdAt: Timestamp.fromMillis(committedMs),
        },
        { merge: true },
      );

      // Also queue in webhookLogs so processWebhookLog can enrich diff stats and translate via Gemini
      const logRef = wsRef.collection('webhookLogs').doc(deliveryId);
      batch.set(
        logRef,
        {
          event: 'push',
          action: 'backfill',
          deliveryId,
          repo: repo.fullName,
          repoId: repo.id,
          status: 'queued',
          message: `Initial sync · ${message.split('\n')[0].slice(0, 80)}`,
          installationId,
          change,
          createdAtMs: committedMs,
          receivedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      imported++;
    }

    if (imported > 0) await batch.commit();
    return { imported };
  } catch (err) {
    logger.warn('Initial repository backfill failed', { workspaceId, repo: repo?.fullName, error: err.message });
    return { imported: 0, error: err.message };
  }
}

/**
 * Webhook deliveries are acknowledged immediately and queued as webhookLogs docs.
 * This trigger does the slow work (GitHub API + Gemini) and writes the feed update.
 * The update doc ID is the GitHub delivery ID, so retried deliveries are idempotent.
 */
export const processWebhookLog = onDocumentCreated(
  { document: 'workspaces/{workspaceId}/webhookLogs/{logId}', secrets: [GITHUB_PRIVATE_KEY, ...AI_SECRETS], timeoutSeconds: 180, retry: false },
  async (event) => {
    const log = event.data?.data();
    if (!log || log.status !== 'queued' || !log.change) return;
    const { workspaceId } = event.params;
    const started = Date.now();
    const logRef = event.data.ref;
    try {
      const wsSnap = await db.doc(`workspaces/${workspaceId}`).get();
      const ws = wsSnap.data();
      const changeRepoId = log.change.repoId ?? log.repoId;
      const changeRepoName = log.change.repo ?? log.repo;
      // Strict master-repo check before writing to updates (prevents cross-pollination if repo changed mid-queue)
      if (!matchesMasterRepo(ws, changeRepoId, changeRepoName)) {
        await logRef.update({
          status: 'ignored',
          message: 'Ignored · repository does not match workspace master repository',
          durationMs: Date.now() - started,
          change: FieldValue.delete(),
        }).catch(() => {});
        return;
      }

      const enriched = await enrichChange(log.change, log.installationId);
      const compiledChange = compileMultiCommitChange(enriched) || enriched;
      const councilResult = await runCouncilForWorkspace(workspaceId, compiledChange, { ws, isAutomaticWebhook: true });
      const { summary, translations } = councilResult;
      // DGI-2026-001: deterministic fallback is always held as draft + needs_review, even with Auto-Publish enabled.
      const { councilReview, autoPublish } = enforceFallbackPublicationInvariant(councilResult);

      const updateRef = db.doc(`workspaces/${workspaceId}/updates/${log.deliveryId}`);
      const existingSnap = await updateRef.get();
      const existingUpdate = existingSnap.exists ? existingSnap.data() : null;
      const observedAt = log.createdAtMs || Date.now();
      const createdAt = log.createdAtMs ? Timestamp.fromMillis(log.createdAtMs) : FieldValue.serverTimestamp();
      const baseDoc = buildUpdateDoc(compiledChange, summary, {
        deliveryId: log.deliveryId,
        observedAt,
        publishStatus: autoPublish ? 'published' : 'draft',
      });

      const updatePayload = preservePublishedState({
        ...baseDoc,
        translations,
        councilReview,
        preset: councilReview.preset,
        // Per-preset cache: switching audience views later reads this instead of calling a model.
        presetVersions: {
          [councilReview.preset]: { summary, translations, generatedAt: Date.now(), source: 'council' },
        },
        compiledCommitCount: compiledChange.compiledCommitCount || (compiledChange.commits || []).length,
        approvalStatus: 'pending',
        createdAt,
        ...(autoPublish
          ? {
              publishStatus: 'published',
              publishedSummary: summary,
              publishedByUid: 'system:council',
              publishedByName: 'DevBrief Council',
              publishedAt: FieldValue.serverTimestamp(),
            }
          : {}),
      }, existingUpdate);

      await updateRef.set(updatePayload, { merge: true });

      const alreadyPublished = existingUpdate?.publishStatus === 'published';
      if (autoPublish && !alreadyPublished) {
        await writeAuditLog(workspaceId, {
          action: 'update.auto_published',
          actorUid: 'system:council',
          actorName: 'DevBrief Council',
          actorRole: 'system',
          targetType: 'update',
          targetId: log.deliveryId,
          summary: `Auto-published "${summary.headline}" after ${councilReview.tier} council pass (${councilReview.confidence}% confidence, 0 flags)`,
        });
      }

      await logRef.update({
        status: 'processed',
        message: `Council (${councilReview.tier}) ${alreadyPublished ? 'refreshed draft (already published)' : autoPublish ? 'auto-published' : 'held as draft'} · ${(compiledChange.commits || []).length} commit(s) on ${compiledChange.branch}`,
        durationMs: Date.now() - started,
        change: FieldValue.delete(),
      });
    } catch (err) {
      const duplicate = err.code === 6;
      if (!duplicate) logger.error('Failed to process webhook', { workspaceId, deliveryId: log.deliveryId, error: err.message });
      await logRef.update({
        status: duplicate ? 'ignored' : 'error',
        message: duplicate ? 'Duplicate delivery (already processed)' : `Processing failed: ${err.message}`.slice(0, 300),
        durationMs: Date.now() - started,
        change: FieldValue.delete(),
      });
    }
  },
);
