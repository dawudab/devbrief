import { FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { db } from '../admin.js';
import { VAULT_PROVIDERS, decryptApiKey, encryptApiKey, maskApiKey } from './keyVault.js';

export const STAGE_IDS = ['drafter', 'critics', 'leadEditor'];

export const RECOMMENDED_STAGE_MODELS = {
  drafter: {
    primary: 'openrouter:nvidia/nemotron-3.5-lightning:free',
    fallbacks: [
      'openrouter:nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
      'openrouter:openrouter/free',
    ],
  },
  critics: {
    primary: 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
    fallbacks: [
      'openrouter:nvidia/nemotron-3.5-super-vl:free',
      'openrouter:openrouter/free',
    ],
  },
  leadEditor: {
    primary: 'openrouter:nvidia/nemotron-3.5-super-vl:free',
    fallbacks: [
      'openrouter:nvidia/nemotron-3.5-lightning:free',
      'openrouter:openrouter/free',
    ],
  },
};

/**
 * Paid-tier fleet (solo / studio / team / enterprise while monthly quota remains): fast, uncapped, low-cost OpenRouter
 * production models sent as one native `models` fallback array per stage (~$0.002–$0.005 per 3-call Council run).
 */
export const RECOMMENDED_PAID_STAGE_MODELS = {
  drafter: {
    primary: 'openrouter:meta-llama/llama-4-scout',
    fallbacks: ['openrouter:mistralai/mistral-small-3.2-24b-instruct', 'openrouter:deepseek/deepseek-chat-v3.1'],
  },
  critics: {
    primary: 'openrouter:deepseek/deepseek-chat-v3.1',
    fallbacks: ['openrouter:mistralai/mistral-small-3.2-24b-instruct', 'openrouter:meta-llama/llama-4-scout'],
  },
  leadEditor: {
    primary: 'openrouter:mistralai/mistral-small-3.2-24b-instruct',
    fallbacks: ['openrouter:meta-llama/llama-4-scout', 'openrouter:deepseek/deepseek-chat-v3.1'],
  },
};

const CACHE_TTL_MS = 60_000;
let keysCache = { expiresAt: 0, data: null };
let stageModelsCache = { expiresAt: 0, data: null };
let paidStageModelsCache = { expiresAt: 0, data: null };

export function clearPlatformConfigCache() {
  keysCache = { expiresAt: 0, data: null };
  stageModelsCache = { expiresAt: 0, data: null };
  paidStageModelsCache = { expiresAt: 0, data: null };
}

function isValidKey(val) {
  const s = String(val || '').trim();
  return Boolean(s) && s !== 'disabled' && s !== 'unset';
}

/**
 * Parses a model spec like "openrouter:recursive/flint-v1.1:free", "opencode:beam-free",
 * "recursive/flint-v1.1:free", or `{ provider, model }` into `{ provider, model }`.
 */
export function parseModelSpec(spec, defaultProvider = 'openrouter') {
  if (!spec) return null;
  if (typeof spec === 'object' && spec.model) {
    const provider = String(spec.provider || defaultProvider).toLowerCase().trim();
    return { provider, model: String(spec.model).trim() };
  }
  const str = String(spec).trim();
  if (!str) return null;
  for (const p of VAULT_PROVIDERS) {
    if (str.toLowerCase().startsWith(`${p}:`)) {
      return { provider: p, model: str.slice(p.length + 1).trim() };
    }
  }
  return { provider: defaultProvider, model: str };
}

export function sanitizeStageModels(raw = {}, recommended = RECOMMENDED_STAGE_MODELS) {
  const out = {};
  for (const stage of STAGE_IDS) {
    const rec = recommended[stage];
    const entry = raw?.[stage];
    const primary = typeof entry?.primary === 'string' && entry.primary.trim()
      ? entry.primary.trim().slice(0, 160)
      : rec.primary;
    const fallbacks = Array.isArray(entry?.fallbacks)
      ? entry.fallbacks
          .map((f) => String(f || '').trim().slice(0, 160))
          .filter(Boolean)
          .slice(0, 6)
      : [...rec.fallbacks];
    out[stage] = { primary, fallbacks };
  }
  return out;
}

/**
 * Server-only: decrypts platform-wide API keys from `platformAiVault/keys` (60s in-memory cache).
 */
export async function getDecryptedPlatformKeys({
  encryptionKey = '',
  firestore = db,
  bypassCache = false,
} = {}) {
  if (!bypassCache && keysCache.data && Date.now() < keysCache.expiresAt) {
    return keysCache.data;
  }
  if (!isValidKey(encryptionKey)) return {};
  try {
    const snap = await firestore.doc('platformAiVault/keys').get();
    if (!snap.exists) {
      keysCache = { expiresAt: Date.now() + CACHE_TTL_MS, data: {} };
      return {};
    }
    const keysMap = snap.data()?.keys || {};
    const decrypted = {};
    for (const [provider, payload] of Object.entries(keysMap)) {
      if (!VAULT_PROVIDERS.includes(provider) || !payload?.ciphertext) continue;
      try {
        decrypted[provider] = decryptApiKey(payload, encryptionKey);
      } catch (err) {
        logger.warn('Failed to decrypt platform API key', { provider, error: err.message });
      }
    }
    keysCache = { expiresAt: Date.now() + CACHE_TTL_MS, data: decrypted };
    return decrypted;
  } catch (err) {
    logger.warn('Could not read platformAiVault/keys', { error: err.message });
    return {};
  }
}

export async function savePlatformApiKey({
  provider,
  apiKey,
  encryptionKey,
  firestore = db,
}) {
  const cleanProvider = String(provider || '').toLowerCase().trim();
  if (!VAULT_PROVIDERS.includes(cleanProvider)) {
    throw new Error(`Unsupported provider "${provider}". Supported: ${VAULT_PROVIDERS.join(', ')}`);
  }
  const encrypted = encryptApiKey(apiKey, encryptionKey);
  const masked = maskApiKey(apiKey);
  const now = Date.now();
  await firestore.doc('platformAiVault/keys').set(
    {
      keys: {
        [cleanProvider]: {
          ...encrypted,
          masked,
          updatedAt: now,
        },
      },
      updatedAt: now,
    },
    { merge: true },
  );
  clearPlatformConfigCache();
  return { provider: cleanProvider, masked, source: 'admin_vault', updatedAt: now };
}

export async function deletePlatformApiKey({ provider, firestore = db }) {
  const cleanProvider = String(provider || '').toLowerCase().trim();
  if (!VAULT_PROVIDERS.includes(cleanProvider)) {
    throw new Error(`Unsupported provider "${provider}"`);
  }
  const now = Date.now();
  await firestore
    .doc('platformAiVault/keys')
    .set({ keys: { [cleanProvider]: FieldValue.delete() }, updatedAt: now }, { merge: true })
    .catch(() => {});
  clearPlatformConfigCache();
  return { provider: cleanProvider, deleted: true };
}

export async function getPlatformKeyMetadata({ envKeys = {}, firestore = db } = {}) {
  const snap = await firestore.doc('platformAiVault/keys').get().catch(() => null);
  const vaultKeys = snap?.exists ? snap.data()?.keys || {} : {};
  const result = {};
  for (const provider of VAULT_PROVIDERS) {
    const vEntry = vaultKeys[provider];
    if (vEntry?.ciphertext) {
      result[provider] = {
        provider,
        masked: vEntry.masked || '••••',
        source: 'admin_vault',
        updatedAt: vEntry.updatedAt || null,
      };
    } else if (isValidKey(envKeys[provider])) {
      result[provider] = {
        provider,
        masked: maskApiKey(envKeys[provider]),
        source: 'env_secret',
        updatedAt: null,
      };
    } else {
      result[provider] = {
        provider,
        masked: null,
        source: 'not_set',
        updatedAt: null,
      };
    }
  }
  return result;
}

/**
 * Loads global free-model stage chains from `platformConfig/aiDefaults` (60s cache),
 * falling back to `RECOMMENDED_STAGE_MODELS` if unset.
 */
export async function getGlobalStageModels({ firestore = db, bypassCache = false } = {}) {
  if (!bypassCache && stageModelsCache.data && Date.now() < stageModelsCache.expiresAt) {
    return stageModelsCache.data;
  }
  try {
    const snap = await firestore.doc('platformConfig/aiDefaults').get();
    const data = snap.exists ? sanitizeStageModels(snap.data()?.stageModels || snap.data()) : sanitizeStageModels({});
    stageModelsCache = { expiresAt: Date.now() + CACHE_TTL_MS, data };
    return data;
  } catch (err) {
    logger.warn('Could not read platformConfig/aiDefaults; using recommended defaults', { error: err.message });
    return sanitizeStageModels({});
  }
}

/**
 * Loads global paid-fleet stage chains (`platformConfig/aiDefaults.paidStageModels`, 60s cache),
 * falling back to `RECOMMENDED_PAID_STAGE_MODELS`.
 */
export async function getGlobalPaidStageModels({ firestore = db, bypassCache = false } = {}) {
  if (!bypassCache && paidStageModelsCache.data && Date.now() < paidStageModelsCache.expiresAt) {
    return paidStageModelsCache.data;
  }
  try {
    const snap = await firestore.doc('platformConfig/aiDefaults').get();
    const data = sanitizeStageModels(snap.exists ? snap.data()?.paidStageModels || {} : {}, RECOMMENDED_PAID_STAGE_MODELS);
    paidStageModelsCache = { expiresAt: Date.now() + CACHE_TTL_MS, data };
    return data;
  } catch (err) {
    logger.warn('Could not read paid stage models; using recommended paid fleet', { error: err.message });
    return sanitizeStageModels({}, RECOMMENDED_PAID_STAGE_MODELS);
  }
}

/** Saves the free fleet (`stageModels`) and/or paid fleet (`paidStageModels`); omitted fleets are left unchanged. */
export async function saveGlobalStageModels({ stageModels = null, paidStageModels = null, firestore = db }) {
  const now = Date.now();
  const patch = { updatedAt: now };
  if (stageModels) patch.stageModels = sanitizeStageModels(stageModels);
  if (paidStageModels) patch.paidStageModels = sanitizeStageModels(paidStageModels, RECOMMENDED_PAID_STAGE_MODELS);
  await firestore.doc('platformConfig/aiDefaults').set(patch, { merge: true });
  clearPlatformConfigCache();
  return patch.stageModels || patch.paidStageModels;
}
