import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { db } from '../admin.js';
import { COUNCIL_ROLES } from './modelRouter.js';

export const VAULT_PROVIDERS = ['gemini', 'openrouter', 'opencode', 'deepseek', 'openai', 'anthropic'];

/**
 * Derives a 32-byte AES-256 key from a hex string, base64 string, or passphrase.
 */
export function deriveAesKey(secret) {
  const raw = String(secret || '').trim();
  if (!raw || raw === 'unset' || raw === 'disabled') {
    throw new Error('BYOK_ENCRYPTION_KEY is not configured');
  }
  if (/^[0-9a-f]{64}$/i.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

/**
 * Encrypts a plaintext API key using AES-256-GCM with a random 12-byte IV and 16-byte auth tag.
 */
export function encryptApiKey(plaintext, secret) {
  const clean = String(plaintext || '').trim();
  if (!clean) throw new Error('API key cannot be empty');
  const key = deriveAesKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted API key payload.
 */
export function decryptApiKey(payload, secret) {
  if (!payload?.iv || !payload?.tag || !payload?.ciphertext) {
    throw new Error('Invalid encrypted key payload');
  }
  const key = deriveAesKey(secret);
  const iv = Buffer.from(payload.iv, 'base64');
  const tag = Buffer.from(payload.tag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Produces a safe masked display preview for an API key (e.g. "sk-...4a9f").
 */
export function maskApiKey(plaintext) {
  const clean = String(plaintext || '').trim();
  if (!clean) return '';
  if (clean.length <= 8) return `${clean.slice(0, 2)}...${clean.slice(-2)}`;
  const sep = clean.search(/[-_]/);
  const prefixLen = sep > 0 && sep <= 3 ? sep + 1 : 3;
  const prefix = clean.slice(0, prefixLen);
  const suffix = clean.slice(-4);
  return `${prefix}...${suffix}`;
}

export function vaultDocId(workspaceId, uid) {
  return `${workspaceId}_${uid}`;
}

export function sanitizeRoleModels(roleModels = {}) {
  const clean = {};
  if (!roleModels || typeof roleModels !== 'object') return clean;
  for (const role of COUNCIL_ROLES) {
    const entry = roleModels[role];
    if (!entry) continue;
    if (typeof entry === 'string') {
      const trimmed = entry.trim().slice(0, 120);
      if (trimmed) clean[role] = trimmed;
    } else if (typeof entry === 'object') {
      const provider = String(entry.provider || 'gemini').toLowerCase().trim();
      if (!VAULT_PROVIDERS.includes(provider)) continue;
      const model = entry.model ? String(entry.model).trim().slice(0, 120) : '';
      clean[role] = { provider, ...(model ? { model } : {}) };
    }
  }
  return clean;
}

export async function getMemberAiPrefs({ workspaceId, uid, firestore = db }) {
  const ref = firestore.doc(`workspaces/${workspaceId}/memberAiPrefs/${uid}`);
  const snap = await ref.get();
  if (!snap.exists) {
    return {
      uid,
      workspaceId,
      roleModels: {},
      configuredProviders: {},
      shareWithWorkspace: false,
      updatedAt: null,
    };
  }
  const data = snap.data() || {};
  return {
    uid,
    workspaceId,
    roleModels: data.roleModels || {},
    configuredProviders: data.configuredProviders || {},
    shareWithWorkspace: Boolean(data.shareWithWorkspace),
    updatedAt: data.updatedAt || null,
  };
}

export async function saveMemberAiPrefs({
  workspaceId,
  uid,
  roleModels = undefined,
  shareWithWorkspace = undefined,
  firestore = db,
}) {
  const ref = firestore.doc(`workspaces/${workspaceId}/memberAiPrefs/${uid}`);
  const existing = await getMemberAiPrefs({ workspaceId, uid, firestore });
  const next = {
    uid,
    workspaceId,
    roleModels: roleModels !== undefined ? sanitizeRoleModels(roleModels) : existing.roleModels,
    configuredProviders: existing.configuredProviders || {},
    shareWithWorkspace:
      typeof shareWithWorkspace === 'boolean' ? shareWithWorkspace : Boolean(existing.shareWithWorkspace),
    updatedAt: Date.now(),
  };
  await ref.set(next, { merge: true });
  return next;
}

export async function saveMemberApiKey({
  workspaceId,
  uid,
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

  const vaultRef = firestore.doc(`aiKeyVault/${vaultDocId(workspaceId, uid)}`);
  await vaultRef.set(
    {
      workspaceId,
      uid,
      keys: {
        [cleanProvider]: {
          ...encrypted,
          updatedAt: now,
        },
      },
      updatedAt: now,
    },
    { merge: true },
  );

  const prefsRef = firestore.doc(`workspaces/${workspaceId}/memberAiPrefs/${uid}`);
  await prefsRef.set(
    {
      uid,
      workspaceId,
      configuredProviders: {
        [cleanProvider]: {
          masked,
          updatedAt: now,
        },
      },
      updatedAt: now,
    },
    { merge: true },
  );

  return { provider: cleanProvider, masked, updatedAt: now };
}

export async function deleteMemberApiKey({ workspaceId, uid, provider, firestore = db }) {
  const cleanProvider = String(provider || '').toLowerCase().trim();
  if (!VAULT_PROVIDERS.includes(cleanProvider)) {
    throw new Error(`Unsupported provider "${provider}"`);
  }
  const now = Date.now();
  const vaultRef = firestore.doc(`aiKeyVault/${vaultDocId(workspaceId, uid)}`);
  const prefsRef = firestore.doc(`workspaces/${workspaceId}/memberAiPrefs/${uid}`);

  await Promise.all([
    vaultRef.set({ keys: { [cleanProvider]: FieldValue.delete() }, updatedAt: now }, { merge: true }).catch(() => {}),
    prefsRef
      .set(
        {
          uid,
          workspaceId,
          configuredProviders: { [cleanProvider]: FieldValue.delete() },
          updatedAt: now,
        },
        { merge: true },
      )
      .catch(() => {}),
  ]);
  return { provider: cleanProvider, deleted: true };
}

/**
 * Server-only: decrypts all stored API keys for a single (workspaceId, uid) pair.
 */
export async function getDecryptedMemberKeys({ workspaceId, uid, encryptionKey, firestore = db }) {
  if (!workspaceId || !uid || !encryptionKey) return {};
  try {
    const snap = await firestore.doc(`aiKeyVault/${vaultDocId(workspaceId, uid)}`).get();
    if (!snap.exists) return {};
    const keysMap = snap.data()?.keys || {};
    const decrypted = {};
    for (const [provider, payload] of Object.entries(keysMap)) {
      if (!VAULT_PROVIDERS.includes(provider) || !payload?.ciphertext) continue;
      try {
        decrypted[provider] = decryptApiKey(payload, encryptionKey);
      } catch (err) {
        logger.warn('Failed to decrypt BYOK entry', { workspaceId, uid, provider, error: err.message });
      }
    }
    return decrypted;
  } catch (err) {
    logger.warn('Could not read aiKeyVault document', { workspaceId, uid, error: err.message });
    return {};
  }
}

/**
 * Finds the first developer in `workspaceId` who opted into `shareWithWorkspace: true`
 * and has at least one decrypted BYOK key.
 */
export async function findWorkspaceSharedByok({ workspaceId, encryptionKey, firestore = db }) {
  if (!workspaceId || !encryptionKey) return null;
  try {
    const snap = await firestore
      .collection(`workspaces/${workspaceId}/memberAiPrefs`)
      .where('shareWithWorkspace', '==', true)
      .limit(5)
      .get();
    for (const docSnap of snap.docs) {
      const prefs = docSnap.data() || {};
      const uid = prefs.uid || docSnap.id;
      const keys = await getDecryptedMemberKeys({ workspaceId, uid, encryptionKey, firestore });
      if (Object.keys(keys).length > 0) {
        return {
          uid,
          keys,
          roleModels: prefs.roleModels || {},
        };
      }
    }
  } catch (err) {
    logger.warn('Failed to query workspace shared BYOK', { workspaceId, error: err.message });
  }
  return null;
}

/**
 * Matches a GitHub commit/PR author (email or handle) to a workspace dev's personal BYOK.
 */
export async function findCommitterByok({ workspaceId, ws = {}, change = {}, encryptionKey, firestore = db }) {
  if (!workspaceId || !encryptionKey) return null;
  const members = ws?.members || {};
  const profiles = ws?.profiles || {};

  const handles = new Set();
  const emails = new Set();
  const addHandle = (v) => {
    if (v) handles.add(String(v).trim().toLowerCase().replace(/^@/, ''));
  };
  const addEmail = (v) => {
    if (v) emails.add(String(v).trim().toLowerCase());
  };

  addHandle(change?.actor?.login);
  addHandle(change?.pr?.author);
  for (const c of change?.commits || []) {
    addHandle(c?.author);
    addHandle(c?.authorLogin);
    addEmail(c?.authorEmail);
    addEmail(c?.email);
  }

  for (const [uid, role] of Object.entries(members)) {
    if (role !== 'lead_dev' && role !== 'developer') continue;
    const prof = profiles[uid] || {};
    const profEmail = String(prof.email || '').trim().toLowerCase();
    const profGithub = String(prof.githubLogin || prof.github || '').trim().toLowerCase().replace(/^@/, '');
    const profName = String(prof.name || '').trim().toLowerCase();

    const matched =
      (profEmail && emails.has(profEmail)) ||
      (profGithub && handles.has(profGithub)) ||
      (profName && handles.has(profName));

    if (!matched) continue;

    const [keys, prefs] = await Promise.all([
      getDecryptedMemberKeys({ workspaceId, uid, encryptionKey, firestore }),
      getMemberAiPrefs({ workspaceId, uid, firestore }),
    ]);
    if (Object.keys(keys).length > 0) {
      return {
        uid,
        keys,
        roleModels: prefs.roleModels || {},
      };
    }
  }
  return null;
}
