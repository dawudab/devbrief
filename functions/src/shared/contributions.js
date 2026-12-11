/**
 * Crypto Contribution & Support + Free 30-Day Pilot survey — shared validation (frontend + Cloud Functions).
 * Pure functions only: no Firestore, no network. Copied to functions/src/shared/ by `sync-shared`.
 */
import { PLAN_IDS } from './plans.js';

/** Supported contribution rails. Ids are stored verbatim on `cryptoContributions/{id}.network`. */
export const CRYPTO_NETWORKS = ['arb_usd', 'eth_usd', 'usdt_eth', 'btc', 'tao'];

/** Review lifecycle set by Super Admin. `credited` = a manual plan/quota upgrade was applied. */
export const CONTRIBUTION_STATUSES = ['pending', 'verified', 'credited'];

/** Plan tiers a pilot applicant can say they are interested in. The pilot itself is always $0 while testing. */
export const PILOT_INTEREST_TIERS = PLAN_IDS;
export const DEFAULT_PILOT_INTEREST_TIER = 'solo';
export const PILOT_PRICE_USD = 0;

const LIMITS = {
  asset: 24,
  walletAddress: 128,
  txHash: 160,
  amountNote: 300,
  emailOrContact: 140,
  name: 100,
  contact: 140,
  role: 80,
  company: 120,
  notes: 1000,
};

// Wallet addresses and tx hashes across EVM (0x…), Bitcoin (bech32/base58) and Bittensor (SS58) are alphanumeric;
// a few explorers prefix a chain id ("eip155:42161:0x…"), so allow ':' '_' '-' '.' as separators.
const ONCHAIN_ID = /^[A-Za-z0-9:._-]+$/;
const WORKSPACE_ID = /^[A-Za-z0-9_-]{1,128}$/;
// Strip C0/C1 control chars (incl. newlines in single-line fields) and zero-width / bidi-override characters.
// Built from escaped strings so no literal control / invisible characters live in the source.
const STRIP_RANGES = '\\u007F-\\u009F\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF';
const CONTROL_CHARS = new RegExp(`[\\u0000-\\u001F${STRIP_RANGES}]`, 'g');
const CONTROL_CHARS_KEEP_NEWLINES = new RegExp(`[\\u0000-\\u0009\\u000B-\\u001F${STRIP_RANGES}]`, 'g');

export class ContributionValidationError extends Error {
  constructor(message, field) {
    super(message);
    this.name = 'ContributionValidationError';
    this.field = field;
  }
}

/** Trim, drop control characters, cap length. Non-strings become ''. */
export function cleanText(value, max, { multiline = false } = {}) {
  if (typeof value !== 'string') return '';
  return value
    .replace(multiline ? CONTROL_CHARS_KEEP_NEWLINES : CONTROL_CHARS, '')
    .trim()
    .slice(0, max);
}

function cleanOnchainId(value, max, field) {
  const v = cleanText(value, max + 1);
  if (!v) return '';
  if (v.length > max) throw new ContributionValidationError(`${field} must be at most ${max} characters`, field);
  if (!ONCHAIN_ID.test(v)) throw new ContributionValidationError(`${field} contains invalid characters`, field);
  return v;
}

/**
 * Validates + normalizes a `submitCryptoContribution` payload.
 * Returns the fields to persist (server adds uid / status / createdAt). Throws ContributionValidationError.
 */
export function sanitizeCryptoContribution(input = {}) {
  const data = input && typeof input === 'object' ? input : {};
  const network = typeof data.network === 'string' ? data.network.trim() : '';
  if (!CRYPTO_NETWORKS.includes(network)) {
    throw new ContributionValidationError(`network must be one of: ${CRYPTO_NETWORKS.join(', ')}`, 'network');
  }
  if (typeof data.txHash === 'string' && data.txHash.trim().length > LIMITS.txHash) {
    throw new ContributionValidationError(`txHash must be at most ${LIMITS.txHash} characters`, 'txHash');
  }
  if (typeof data.amountNote === 'string' && data.amountNote.trim().length > LIMITS.amountNote) {
    throw new ContributionValidationError(`amountNote must be at most ${LIMITS.amountNote} characters`, 'amountNote');
  }
  const txHash = cleanOnchainId(data.txHash, LIMITS.txHash, 'txHash');
  const amountNote = cleanText(data.amountNote, LIMITS.amountNote, { multiline: true });
  if (!txHash && !amountNote) {
    throw new ContributionValidationError('Provide a transaction hash or an amount note so we can match your contribution', 'txHash');
  }
  const rawWs = typeof data.workspaceId === 'string' ? data.workspaceId.trim() : '';
  if (rawWs && !WORKSPACE_ID.test(rawWs)) {
    throw new ContributionValidationError('Invalid workspace ID', 'workspaceId');
  }
  return {
    network,
    asset: cleanText(data.asset, LIMITS.asset),
    walletAddress: cleanOnchainId(data.walletAddress, LIMITS.walletAddress, 'walletAddress'),
    txHash,
    amountNote,
    emailOrContact: cleanText(data.emailOrContact, LIMITS.emailOrContact),
    workspaceId: rawWs || null,
  };
}

export function isValidContributionStatus(status) {
  return CONTRIBUTION_STATUSES.includes(status);
}

/** Validates + normalizes a `joinPilotWaitlist` survey payload. `interestedTier` defaults to 'solo'. */
export function sanitizePilotWaitlist(input = {}) {
  const data = input && typeof input === 'object' ? input : {};
  const name = cleanText(data.name, LIMITS.name);
  const contact = cleanText(data.contact, LIMITS.contact);
  if (!name) throw new ContributionValidationError('Name is required', 'name');
  if (contact.length < 3) throw new ContributionValidationError('An email or WhatsApp contact is required', 'contact');
  const tierRaw = typeof data.interestedTier === 'string' ? data.interestedTier.trim() : '';
  if (tierRaw && !PILOT_INTEREST_TIERS.includes(tierRaw)) {
    throw new ContributionValidationError(`interestedTier must be one of: ${PILOT_INTEREST_TIERS.join(', ')}`, 'interestedTier');
  }
  return {
    name,
    contact,
    contactType: contact.includes('@') ? 'email' : 'whatsapp',
    role: cleanText(data.role, LIMITS.role),
    interestedTier: tierRaw || DEFAULT_PILOT_INTEREST_TIER,
    company: cleanText(data.company, LIMITS.company),
    notes: cleanText(data.notes, LIMITS.notes, { multiline: true }),
  };
}
