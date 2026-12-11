/**
 * Firestore logic for Crypto Contribution & Support records and the Free 30-Day Pilot survey.
 * Callables in callables.js / adminCallables.js are thin wrappers; everything here takes an injectable `firestore`
 * so it is unit-testable without the emulator.
 *
 * Collections (client access denied in firestore.rules — Admin SDK only):
 *   cryptoContributions/{id}  { network, asset, walletAddress, txHash, amountNote, emailOrContact, workspaceId, uid,
 *                               status: 'pending'|'verified'|'credited', createdAt, updatedAt?, reviewedBy? }
 *   pilotRequests/{id}        survey entries (also accepts the legacy client-side form; see firestore.rules)
 *   rateLimits/{key}          fixed-window counters for the two public callables
 */
import crypto from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import {
  ContributionValidationError,
  PILOT_PRICE_USD,
  isValidContributionStatus,
  sanitizeCryptoContribution,
  sanitizePilotWaitlist,
} from './shared/contributions.js';

export const RATE_LIMITS = {
  cryptoContribution: { max: 10, windowMs: 60 * 60 * 1000 },
  pilotWaitlist: { max: 5, windowMs: 60 * 60 * 1000 },
};

function toMillis(v) {
  if (!v) return null;
  if (typeof v === 'number') return v;
  if (typeof v.toMillis === 'function') return v.toMillis();
  return null;
}

function asHttpsError(err) {
  if (err instanceof ContributionValidationError) return new HttpsError('invalid-argument', err.message);
  return err;
}

/** Stable, non-reversible caller key: the uid when signed in, otherwise a hash of the client IP. */
export function callerKey(request) {
  if (request?.auth?.uid) return `uid_${request.auth.uid}`;
  const forwarded = request?.rawRequest?.headers?.['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || request?.rawRequest?.ip || 'unknown';
  return `ip_${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 32)}`;
}

/** Fixed-window limiter backed by `rateLimits/{bucket}_{key}`. Throws `resource-exhausted` when over the cap. */
export async function enforceRateLimit({ firestore, bucket, key, max, windowMs, now = Date.now() }) {
  const ref = firestore.doc(`rateLimits/${bucket}_${key}`);
  await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() || {} : {};
    const fresh = !data.windowStart || now - data.windowStart >= windowMs;
    const count = fresh ? 0 : Number(data.count) || 0;
    if (count >= max) {
      throw new HttpsError('resource-exhausted', 'Too many submissions. Please try again later.');
    }
    tx.set(ref, { windowStart: fresh ? now : data.windowStart, count: count + 1, updatedAt: now });
  });
}

/** `submitCryptoContribution` core: validate, throttle, store as `pending`. Never grants a plan by itself. */
export async function recordCryptoContribution({ request, firestore, now = Date.now() }) {
  let clean;
  try {
    clean = sanitizeCryptoContribution(request?.data);
  } catch (err) {
    throw asHttpsError(err);
  }
  await enforceRateLimit({ firestore, bucket: 'crypto', key: callerKey(request), now, ...RATE_LIMITS.cryptoContribution });
  const ref = firestore.collection('cryptoContributions').doc();
  await ref.set({
    ...clean,
    uid: request?.auth?.uid || null,
    status: 'pending',
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, contributionId: ref.id, status: 'pending' };
}

/** `adminGetCryptoContributions` core: newest first (caps at 500). */
export async function listCryptoContributions({ firestore, limit = 500 }) {
  const snap = await firestore.collection('cryptoContributions').orderBy('createdAt', 'desc').limit(limit).get();
  return snap.docs.map((d) => {
    const data = d.data() || {};
    return { id: d.id, ...data, createdAt: toMillis(data.createdAt), updatedAt: toMillis(data.updatedAt) };
  });
}

/** `adminUpdateCryptoContributionStatus` core. Plan upgrades stay manual (adminSetWorkspacePlan / quota overrides). */
export async function setCryptoContributionStatus({ firestore, contributionId, status, reviewerUid }) {
  if (typeof contributionId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(contributionId)) {
    throw new HttpsError('invalid-argument', 'Invalid contribution ID');
  }
  if (!isValidContributionStatus(status)) {
    throw new HttpsError('invalid-argument', 'Status must be one of: pending, verified, credited');
  }
  const ref = firestore.doc(`cryptoContributions/${contributionId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Contribution not found');
  const previousStatus = snap.data()?.status || 'pending';
  await ref.update({ status, reviewedBy: reviewerUid || null, updatedAt: FieldValue.serverTimestamp() });
  return { ok: true, contributionId, status, previousStatus };
}

/**
 * `joinPilotWaitlist` core: stores the survey in `pilotRequests` with the applicant's `interestedTier`.
 * `planInterest` mirrors it so the existing Super Admin pilot inbox keeps working; the pilot is always $0.
 */
export async function recordPilotWaitlist({ request, firestore, now = Date.now() }) {
  let clean;
  try {
    clean = sanitizePilotWaitlist(request?.data);
  } catch (err) {
    throw asHttpsError(err);
  }
  await enforceRateLimit({ firestore, bucket: 'pilot', key: callerKey(request), now, ...RATE_LIMITS.pilotWaitlist });
  const ref = firestore.collection('pilotRequests').doc();
  await ref.set({
    ...clean,
    planInterest: clean.interestedTier,
    pilotPriceUsd: PILOT_PRICE_USD,
    source: 'pilot_survey',
    uid: request?.auth?.uid || null,
    status: 'new',
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, requestId: ref.id, interestedTier: clean.interestedTier, pilotPriceUsd: PILOT_PRICE_USD };
}
