import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  CANDIDATE_TIMEOUT_MS,
  OPENROUTER_FREE_MODEL,
  PROVIDER_ADAPTERS,
  STAGE_MAX_TOKENS,
  extractJson,
  getRoleFreeFleetCandidates,
  invokeRoleModel,
  isAuthError,
  isQuotaOrBillingError,
  pingProviderModel,
  resolveRoleModel,
} from '../src/ai/modelRouter.js';
import {
  decryptApiKey,
  encryptApiKey,
  maskApiKey,
  saveMemberAiPrefs,
  saveMemberApiKey,
} from '../src/ai/keyVault.js';
import {
  RECOMMENDED_STAGE_MODELS,
  clearPlatformConfigCache,
  getDecryptedPlatformKeys,
  getGlobalStageModels,
  getPlatformKeyMetadata,
  saveGlobalStageModels,
  savePlatformApiKey,
} from '../src/ai/platformConfig.js';
import { getWorkspaceAiQuotaStatus, recordAiUsage } from '../src/ai/quotas.js';
import { resolveManualKeyContext, resolveWebhookKeyContext } from '../src/ai/keyResolver.js';
import { runAdaptiveCouncil } from '../src/ai/council.js';
import { MONTHLY_MANAGED_AI_QUOTAS, getMonthlyAiQuota } from '../src/shared/plans.js';

/** Minimal in-memory Firestore mock supporting doc/collection/where/get/set with merge + increment. */
function createMockFirestore(initialDocs = {}) {
  const store = new Map(Object.entries(initialDocs));

  function applyMerge(prev = {}, next = {}) {
    const out = { ...prev };
    for (const [k, v] of Object.entries(next)) {
      if (v && typeof v === 'object' && v.constructor?.name === 'NumericIncrementTransform') {
        out[k] = (Number(out[k]) || 0) + (Number(v.operand) || 1);
      } else if (v && typeof v === 'object' && typeof v._methodName === 'string' && v._methodName.includes('increment')) {
        out[k] = (Number(out[k]) || 0) + (Number(v._operand) || 1);
      } else if (v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype) {
        out[k] = applyMerge(out[k] && typeof out[k] === 'object' ? out[k] : {}, v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  return {
    _store: store,
    doc(path) {
      return {
        async get() {
          const val = store.get(path);
          return { exists: val !== undefined, id: path.split('/').pop(), data: () => val };
        },
        async set(data, opts) {
          const prev = opts?.merge ? store.get(path) || {} : {};
          store.set(path, opts?.merge ? applyMerge(prev, data) : data);
        },
      };
    },
    collection(colPath) {
      const filters = [];
      const queryObj = {
        where(field, op, value) {
          filters.push({ field, op, value });
          return queryObj;
        },
        limit() {
          return queryObj;
        },
        async get() {
          const prefix = `${colPath}/`;
          const docs = [];
          for (const [k, v] of store.entries()) {
            if (!k.startsWith(prefix)) continue;
            const rest = k.slice(prefix.length);
            if (rest.includes('/')) continue;
            const pass = filters.every((f) => f.op === '==' && v?.[f.field] === f.value);
            if (pass) docs.push({ id: rest, data: () => v });
          }
          return { docs };
        },
      };
      return queryObj;
    },
  };
}

// ---- 1. AES-256-GCM Encrypt/Decrypt Round-Trip & Key Masking -------------------------------------

test('keyVault: AES-256-GCM encrypt/decrypt round-trip, tamper rejection, and key masking', () => {
  const secret = crypto.randomBytes(32).toString('hex');
  const rawKey = 'sk-or-v1-abc1234567890abcdef4a9f';

  const encrypted = encryptApiKey(rawKey, secret);
  assert.equal(encrypted.alg, 'aes-256-gcm');
  assert.notEqual(encrypted.ciphertext, rawKey);

  const encrypted2 = encryptApiKey(rawKey, secret);
  assert.notEqual(encrypted.iv, encrypted2.iv);

  assert.equal(decryptApiKey(encrypted, secret), rawKey);
  assert.throws(() => decryptApiKey({ ...encrypted, tag: crypto.randomBytes(16).toString('base64') }, secret));
  assert.throws(() => decryptApiKey(encrypted, crypto.randomBytes(32).toString('hex')));

  assert.equal(maskApiKey('sk-proj-12345678904a9f'), 'sk-...4a9f');
  assert.equal(maskApiKey('oc_sk_000000000000_dummyTestKey_wM-T'), 'oc_...wM-T');
});

// ---- 2. Zero-Gemini Default Pool, 22s Timeout, Token Caps & Exact Fallback Reason ----------------

test('modelRouter: routes stage free models with 30s timeout, high max_tokens, reasoning disabled default, 400 retry, and reasoning JSON recovery', async () => {
  assert.equal(CANDIDATE_TIMEOUT_MS, 30_000);
  assert.deepEqual(STAGE_MAX_TOKENS, { drafter: 4096, critics: 4096, leadEditor: 6144 });
  for (const p of ['gemini', 'openrouter', 'opencode', 'deepseek', 'openai', 'anthropic']) {
    assert.equal(typeof PROVIDER_ADAPTERS[p], 'function', `Missing adapter for ${p}`);
  }

  const defaults = { geminiApiKey: 'gem-ignored', openrouterApiKey: 'or-key', opencodeApiKey: 'oc-optional' };

  // Never defaults to Gemini or OpenCode in default free fleet
  assert.equal(resolveRoleModel({ role: 'drafter', defaults }).model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(resolveRoleModel({ role: 'critics', defaults }).model, 'nvidia/nemotron-3-ultra-550b-a55b:free');
  assert.equal(resolveRoleModel({ role: 'leadEditor', defaults }).model, 'nvidia/nemotron-3.5-super-vl:free');
  const defaultCandidates = getRoleFreeFleetCandidates('drafter', defaults);
  assert.equal(defaultCandidates.some((c) => c.provider === 'opencode'), false);

  // 1. Default sends reasoning: { enabled: false }, NO response_format on OpenRouter, and recovers JSON from reasoning when finish_reason === 'stop'
  const seenRequests = [];
  const fakeFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    seenRequests.push(body);
    if (body.model === 'nvidia/nemotron-3.5-lightning:free') {
      // Simulate model spending all max_tokens on reasoning with finish_reason: 'length' (not recoverable -> failover)
      return {
        ok: true,
        status: 200,
        json: async () => ({
          model: 'nvidia/nemotron-3.5-lightning:free',
          choices: [{ finish_reason: 'length', message: { content: '', reasoning: 'truncated thinking...' } }],
        }),
      };
    }
    if (body.model === 'baidu/ernie-5.5-flash-preview:free') {
      // Simulate content: null with finish_reason: 'stop' and valid JSON inside reasoning -> recovers cleanly!
      return {
        ok: true,
        status: 200,
        json: async () => ({
          model: 'baidu/ernie-5.5-flash-preview:free',
          choices: [
            {
              finish_reason: 'stop',
              message: { content: null, reasoning: 'Final output:\n{"ok":true,"recoveredFromReasoning":true}' },
            },
          ],
        }),
      };
    }
    throw new Error(`Unexpected model: ${body.model}`);
  };

  const res = await invokeRoleModel({
    role: 'drafter',
    defaults,
    timeoutMs: 30,
    fetchImpl: fakeFetch,
  });
  assert.equal(res.model, 'baidu/ernie-5.5-flash-preview:free');
  assert.equal(res.fallbackUsed, true);
  assert.equal(seenRequests[0].max_tokens, 4096);
  assert.deepEqual(seenRequests[0].reasoning, { enabled: false });
  assert.equal(seenRequests[0].response_format, undefined);
  assert.deepEqual(res.data, { ok: true, recoveredFromReasoning: true });

  // extractJson strips <think> blocks + markdown fences
  assert.deepEqual(extractJson('<think>hmm</think>\n```json\n{"x":42}\n```'), { x: 42 });
});

test('runAdaptiveCouncil: records exact HTTP status/error in fallbackReason when all remote providers fail', async () => {
  const always429 = async () => ({ ok: false, status: 429, text: async () => '{"error":"Too many requests"}' });
  const change = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    commits: [{ sha: 'abc1234', message: 'Adjust footer spacing on mobile', author: 'dev' }],
    stats: { additions: 6, deletions: 2, filesChanged: 1, files: ['src/styles/footer.css'] },
  };

  const result = await runAdaptiveCouncil(change, {
    defaults: { openrouterApiKey: 'or-key' },
    fetchImpl: always429,
  });

  assert.equal(result.councilReview.overallVerdict, 'needs_review');
  assert.equal(result.councilReview.providerUsed, 'deterministic_fallback');
  assert.equal(result.councilReview.usedDeterministicFallback, true);
  assert.ok(result.councilReview.fallbackReason.includes('Stage [drafter] failed:'));
  assert.ok(result.councilReview.fallbackReason.includes('429'));
  assert.notEqual(result.councilReview.confidence, 60);
  assert.equal(result.autoPublish, false);
});

test('invokeRoleModel: tags BYOK 401/402 errors with isByokError so callables surface clean HttpsError', async () => {
  const auth401Fetch = async () => ({ ok: false, status: 401, text: async () => 'Invalid API key' });

  await assert.rejects(
    () =>
      invokeRoleModel({
        role: 'drafter',
        systemPrompt: 'Test',
        userPrompt: 'Hi',
        keyContext: { billingSource: 'byok_personal', byokKeys: { openai: 'sk-bad-key' } },
        fetchImpl: auth401Fetch,
      }),
    (err) => err.isByokError === true && isAuthError(err),
  );

  assert.equal(isQuotaOrBillingError({ status: 402 }), true);
  assert.equal(isQuotaOrBillingError({ status: 429 }), true);
});

// ---- 3. Platform Key Vault, Live Stage Models & Provider Ping ------------------------------------

test('platformConfig & pingProviderModel: encrypts platform keys, loads live stage models, and reports ping status', async () => {
  clearPlatformConfigCache();
  const secret = crypto.randomBytes(32).toString('hex');
  const firestore = createMockFirestore();

  await savePlatformApiKey({
    provider: 'openrouter',
    apiKey: 'sk-or-v1-platform-vault-key-1234',
    encryptionKey: secret,
    firestore,
  });

  const decrypted = await getDecryptedPlatformKeys({ encryptionKey: secret, firestore, bypassCache: true });
  assert.equal(decrypted.openrouter, 'sk-or-v1-platform-vault-key-1234');

  const meta = await getPlatformKeyMetadata({ envKeys: { opencode: 'oc_sk_env_key_9999' }, firestore });
  assert.equal(meta.openrouter.source, 'admin_vault');
  assert.equal(meta.opencode.source, 'env_secret');
  assert.equal(meta.openai.source, 'not_set');

  // Live global stage model override
  const customStages = {
    ...RECOMMENDED_STAGE_MODELS,
    drafter: { primary: 'openrouter:custom/coder:free', fallbacks: ['openrouter:openrouter/free'] },
  };
  await saveGlobalStageModels({ stageModels: customStages, firestore });
  const loadedStages = await getGlobalStageModels({ firestore, bypassCache: true });
  assert.equal(loadedStages.drafter.primary, 'openrouter:custom/coder:free');

  // Live ping diagnostic: sends reasoning: { enabled: false }, retries 400 "Reasoning is mandatory" with effort: 'minimal'
  const pingPayloads = [];
  const okPing = await pingProviderModel({
    provider: 'openrouter',
    model: '',
    apiKey: 'sk-or-test',
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(init.body);
      pingPayloads.push(body);
      if (pingPayloads.length === 1) {
        return { ok: false, status: 400, text: async () => '{"error":"Reasoning is mandatory for this endpoint"}' };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          model: 'nvidia/nemotron-3.5-lightning:free',
          choices: [{ message: { content: '{"pong":true}' } }],
        }),
      };
    },
  });
  assert.equal(okPing.ok, true);
  assert.equal(okPing.status, 200);
  assert.equal(okPing.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(pingPayloads.length, 2);
  assert.deepEqual(pingPayloads[0].reasoning, { enabled: false });
  assert.deepEqual(pingPayloads[1].reasoning, { effort: 'minimal' });
  assert.equal(pingPayloads[1].max_tokens, 512);

  const errPing = await pingProviderModel({
    provider: 'openrouter',
    model: OPENROUTER_FREE_MODEL,
    apiKey: 'sk-or-test',
    fetchImpl: async () => ({ ok: false, status: 429, text: async () => 'Rate limit hit' }),
  });
  assert.equal(errPing.ok, false);
  assert.equal(errPing.status, 429);
  assert.ok(errPing.error.includes('429'));
});

// ---- 4. Monthly Quotas, Fallback Failure Tracking & Webhook Key Resolution -----------------------

test('quotas & keyResolver: enforces tier limits, quotaOverride, fallbackFailures, and webhook key modes', async () => {
  assert.deepEqual(MONTHLY_MANAGED_AI_QUOTAS, { free: 15, pro: 150, agency: 600 });
  assert.equal(getMonthlyAiQuota('agency'), 600);

  const secret = crypto.randomBytes(32).toString('hex');
  const now = new Date('2026-12-10T12:00:00Z');
  const ws = {
    plan: 'pro',
    aiConfig: { paidModelsEnabled: true, quotaOverride: 200 },
    members: { lead1: 'lead_dev', dev2: 'developer' },
    profiles: {
      lead1: { name: 'Lead One', email: 'lead@acme.dev', githubLogin: 'leadone' },
      dev2: { name: 'Dev Two', email: 'dev2@acme.dev', githubLogin: 'devtwo' },
    },
  };
  const firestore = createMockFirestore({
    'workspaces/ws-1': ws,
    'workspaces/ws-1/aiUsage/2026-12': { managedRunsUsed: 10, freeFallbackRunsUsed: 0, byokRunsUsed: 0, fallbackFailures: 0 },
  });

  await recordAiUsage({
    workspaceId: 'ws-1',
    billingSource: 'free_fallback',
    usedDeterministicFallback: true,
    firestore,
    now,
  });
  const qStatus = await getWorkspaceAiQuotaStatus({ workspaceId: 'ws-1', plan: 'pro', quotaOverride: 200, firestore, now });
  assert.equal(qStatus.limit, 200);
  assert.equal(qStatus.fallbackFailures, 1);
  assert.equal(qStatus.managedRunsUsed, 10);

  await saveMemberApiKey({
    workspaceId: 'ws-1',
    uid: 'lead1',
    provider: 'openrouter',
    apiKey: 'sk-or-lead-shared-key-9999',
    encryptionKey: secret,
    firestore,
  });
  await saveMemberAiPrefs({ workspaceId: 'ws-1', uid: 'lead1', shareWithWorkspace: true, firestore });
  await saveMemberApiKey({
    workspaceId: 'ws-1',
    uid: 'dev2',
    provider: 'openai',
    apiKey: 'sk-openai-dev2-personal-7777',
    encryptionKey: secret,
    firestore,
  });

  const changeByDev2 = {
    actor: { login: 'devtwo' },
    commits: [{ sha: '111', message: 'Update nav', author: 'devtwo', authorEmail: 'dev2@acme.dev' }],
  };

  // paidModelsEnabled: true -> managed_pool
  const managed = await resolveWebhookKeyContext({
    workspaceId: 'ws-1',
    ws,
    aiConfig: { webhookKeyMode: 'managed_pool' },
    change: changeByDev2,
    encryptionKey: secret,
    firestore,
    now,
  });
  assert.equal(managed.billingSource, 'managed_pool');
  assert.equal(managed.paidModelsEnabled, true);

  // paidModelsEnabled: false (default) -> free_fallback
  const freeDefault = await resolveManualKeyContext({
    workspaceId: 'ws-1',
    actorUid: 'unknown-dev',
    ws: { plan: 'free', aiConfig: {} },
    encryptionKey: '',
    firestore,
    now,
  });
  assert.equal(freeDefault.billingSource, 'free_fallback');
  assert.equal(freeDefault.paidModelsEnabled, false);

  // workspace_shared_byok
  const shared = await resolveWebhookKeyContext({
    workspaceId: 'ws-1',
    ws,
    aiConfig: { webhookKeyMode: 'workspace_shared_byok' },
    change: changeByDev2,
    encryptionKey: secret,
    firestore,
    now,
  });
  assert.equal(shared.billingSource, 'byok_workspace');

  // committer_byok
  const committer = await resolveWebhookKeyContext({
    workspaceId: 'ws-1',
    ws,
    aiConfig: { webhookKeyMode: 'committer_byok' },
    change: changeByDev2,
    encryptionKey: secret,
    firestore,
    now,
  });
  assert.equal(committer.billingSource, 'byok_personal');
  assert.equal(committer.resolvedUid, 'dev2');
});
