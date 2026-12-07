import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  OPENROUTER_FREE_MODEL,
  PROVIDER_ADAPTERS,
  extractJson,
  invokeRoleModel,
  isAuthError,
  isQuotaOrBillingError,
  resolveRoleModel,
} from '../src/ai/modelRouter.js';
import {
  decryptApiKey,
  encryptApiKey,
  maskApiKey,
  saveMemberAiPrefs,
  saveMemberApiKey,
} from '../src/ai/keyVault.js';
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
  assert.ok(encrypted.iv);
  assert.ok(encrypted.tag);
  assert.ok(encrypted.ciphertext);
  assert.notEqual(encrypted.ciphertext, rawKey);

  // Random IV ensures two encryptions of the same key differ
  const encrypted2 = encryptApiKey(rawKey, secret);
  assert.notEqual(encrypted.iv, encrypted2.iv);

  assert.equal(decryptApiKey(encrypted, secret), rawKey);
  assert.equal(decryptApiKey(encrypted2, secret), rawKey);

  // Tampered auth tag must fail decryption
  assert.throws(() => decryptApiKey({ ...encrypted, tag: crypto.randomBytes(16).toString('base64') }, secret));
  // Wrong secret must fail decryption
  assert.throws(() => decryptApiKey(encrypted, crypto.randomBytes(32).toString('hex')));

  // Masking hides the middle and keeps only short prefix + last 4 chars
  assert.equal(maskApiKey('sk-proj-12345678904a9f'), 'sk-...4a9f');
  assert.equal(maskApiKey('oc_sk_000000000000_dummyTestKey_wM-T'), 'oc_...wM-T');
});

// ---- 2. All 6 Provider Adapters & Automatic Free-Model Failover ----------------------------------

test('modelRouter: routes Role-Matched Free Fleet per role and fails over to openrouter/free on 402/429', async () => {
  for (const p of ['gemini', 'openrouter', 'opencode', 'deepseek', 'openai', 'anthropic']) {
    assert.equal(typeof PROVIDER_ADAPTERS[p], 'function', `Missing adapter for ${p}`);
  }

  const freeDefaults = {
    geminiApiKey: 'gem-key',
    openrouterApiKey: 'or-key',
    opencodeApiKey: 'oc-key',
  };

  // Role-Matched Free Fleet defaults when OpenRouter + OpenCode keys are configured
  const drafter = resolveRoleModel({ role: 'drafter', defaults: freeDefaults });
  assert.equal(drafter.provider, 'opencode');
  assert.equal(drafter.model, 'deepseek-v4.1-flash-free');

  const factChecker = resolveRoleModel({ role: 'factChecker', defaults: freeDefaults });
  assert.equal(factChecker.provider, 'openrouter');
  assert.equal(factChecker.model, 'nvidia/nemotron-3-ultra-550b-a55b:free');

  const clarity = resolveRoleModel({ role: 'clarity', defaults: freeDefaults });
  assert.equal(clarity.provider, 'openrouter');
  assert.equal(clarity.model, 'google/gemma-4-26b-a4b-it:free');

  // Failover chain for drafter: opencode:deepseek-v4.1-flash-free (429) -> openrouter:gemma-4-31b (402) -> openrouter/free (200)
  const visited = [];
  const fakeFetch = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : {};
    visited.push({ url, model: body.model });

    if (url.includes('opencode.ai')) {
      return { ok: false, status: 429, text: async () => '{"error":"Rate limited"}' };
    }
    if (url.includes('openrouter.ai') && body.model === 'google/gemma-4-31b-it:free') {
      return { ok: false, status: 402, text: async () => '{"error":"Quota exceeded"}' };
    }
    if (url.includes('openrouter.ai') && body.model === OPENROUTER_FREE_MODEL) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: 'Sure! Here is the JSON:\n```json\n{"ok":true,"engine":"openrouter-free"}\n```' } }],
        }),
      };
    }
    throw new Error(`Unexpected call: ${url} (${body.model})`);
  };

  const res = await invokeRoleModel({
    role: 'drafter',
    complexity: 'light',
    systemPrompt: 'Test',
    userPrompt: 'Hello',
    defaults: freeDefaults,
    fetchImpl: fakeFetch,
  });

  assert.equal(res.provider, 'openrouter');
  assert.equal(res.model, OPENROUTER_FREE_MODEL);
  assert.equal(res.billingSource, 'free_fallback');
  assert.equal(res.fallbackUsed, true);
  assert.deepEqual(res.data, { ok: true, engine: 'openrouter-free' });
  assert.equal(visited.length, 3);

  // Robust JSON extraction strips preamble + fences and retries once on malformed JSON
  assert.deepEqual(extractJson('Here you go:\n```json\n{"a":1}\n```\nDone!'), { a: 1 });
  let attempts = 0;
  const retryFetch = async () => {
    attempts += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: attempts === 1 ? 'not json at all' : '{"recovered":true}' } }],
      }),
    };
  };
  const recovered = await invokeRoleModel({
    role: 'drafter',
    defaults: { opencodeApiKey: 'oc-key' },
    fetchImpl: retryFetch,
  });
  assert.equal(attempts, 2);
  assert.deepEqual(recovered.data, { recovered: true });
});

test('runAdaptiveCouncil: falls back to deterministic grounded translator when all remote providers fail', async () => {
  const always503 = async () => ({ ok: false, status: 503, text: async () => 'Service Unavailable' });
  const change = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    commits: [{ sha: 'abc1234', message: 'Adjust footer spacing on mobile', author: 'dev' }],
    stats: { additions: 6, deletions: 2, filesChanged: 1, files: ['src/styles/footer.css'] },
  };

  const result = await runAdaptiveCouncil(change, {
    defaults: { geminiApiKey: 'gem-key', openrouterApiKey: 'or-key', opencodeApiKey: 'oc-key' },
    fetchImpl: always503,
  });

  assert.equal(result.councilReview.overallVerdict, 'needs_review');
  assert.equal(result.councilReview.billingSource, 'free_fallback');
  assert.equal(result.councilReview.providerUsed, 'deterministic_fallback');
  assert.equal(result.councilReview.fallbackReason, 'All remote providers unreachable or rate-limited');
  assert.notEqual(result.councilReview.confidence, 60);
  assert.equal(result.autoPublish, false);
  assert.ok(result.summary.headline.length > 0);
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

// ---- 3. Monthly Quotas per Tier & BYOK Bypass ----------------------------------------------------

test('quotas: enforces free (15), pro (150), agency (600) limits and BYOK never consumes managed quota', async () => {
  assert.deepEqual(MONTHLY_MANAGED_AI_QUOTAS, { free: 15, pro: 150, agency: 600 });
  assert.equal(getMonthlyAiQuota('free'), 15);
  assert.equal(getMonthlyAiQuota('pro'), 150);
  assert.equal(getMonthlyAiQuota('agency'), 600);

  const now = new Date('2026-12-10T12:00:00Z');
  const firestore = createMockFirestore({
    'workspaces/ws-free': { plan: 'free', members: { dev1: 'developer' } },
    'workspaces/ws-free/aiUsage/2026-12': { managedRunsUsed: 15, freeFallbackRunsUsed: 2, byokRunsUsed: 4 },
  });

  const status = await getWorkspaceAiQuotaStatus({ workspaceId: 'ws-free', plan: 'free', firestore, now });
  assert.equal(status.limit, 15);
  assert.equal(status.remainingManagedRuns, 0);
  assert.equal(status.isManagedQuotaExhausted, true);
  assert.equal(status.resetAt, '2027-01-01T00:00:00.000Z');

  // Exhausted managed quota drops seamlessly to free_fallback
  const manualCtx = await resolveManualKeyContext({
    workspaceId: 'ws-free',
    actorUid: 'dev1',
    ws: { plan: 'free', members: { dev1: 'developer' } },
    encryptionKey: '',
    firestore,
    now,
  });
  assert.equal(manualCtx.billingSource, 'free_fallback');
  assert.equal(manualCtx.forceFreeFallback, true);

  // Recording a BYOK run increments byokRunsUsed ONLY, never managedRunsUsed
  await recordAiUsage({ workspaceId: 'ws-free', billingSource: 'byok_personal', firestore, now });
  const afterByok = await getWorkspaceAiQuotaStatus({ workspaceId: 'ws-free', plan: 'free', firestore, now });
  assert.equal(afterByok.managedRunsUsed, 15);
  assert.equal(afterByok.byokRunsUsed, 5);
});

// ---- 4. Webhook Key Resolution (managed_pool, workspace_shared_byok, committer_byok) -------------

test('keyResolver: resolves webhook keys across managed_pool, workspace_shared_byok, and committer_byok', async () => {
  const secret = crypto.randomBytes(32).toString('hex');
  const now = new Date('2026-12-10T12:00:00Z');
  const ws = {
    plan: 'pro',
    members: { lead1: 'lead_dev', dev2: 'developer' },
    profiles: {
      lead1: { name: 'Lead One', email: 'lead@acme.dev', githubLogin: 'leadone' },
      dev2: { name: 'Dev Two', email: 'dev2@acme.dev', githubLogin: 'devtwo' },
    },
  };
  const firestore = createMockFirestore({
    'workspaces/ws-1': ws,
    'workspaces/ws-1/aiUsage/2026-12': { managedRunsUsed: 10, freeFallbackRunsUsed: 0, byokRunsUsed: 0 },
  });

  // Lead1 shares a workspace BYOK key; Dev2 has a private personal BYOK key
  await saveMemberApiKey({
    workspaceId: 'ws-1',
    uid: 'lead1',
    provider: 'openrouter',
    apiKey: 'sk-or-lead-shared-key-9999',
    encryptionKey: secret,
    firestore,
  });
  await saveMemberAiPrefs({
    workspaceId: 'ws-1',
    uid: 'lead1',
    shareWithWorkspace: true,
    firestore,
  });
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

  // Mode 1: managed_pool (default)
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
  assert.equal(managed.forceFreeFallback, false);

  // Mode 2: workspace_shared_byok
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
  assert.equal(shared.byokKeys.openrouter, 'sk-or-lead-shared-key-9999');

  // Mode 3: committer_byok (matches dev2's personal BYOK for ws-1)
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
  assert.equal(committer.byokKeys.openai, 'sk-openai-dev2-personal-7777');
  assert.equal(committer.resolvedUid, 'dev2');
});
