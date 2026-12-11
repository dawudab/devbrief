import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FieldValue } from 'firebase-admin/firestore';
import {
  CONTRIBUTION_STATUSES,
  CRYPTO_NETWORKS,
  sanitizeCryptoContribution,
  sanitizePilotWaitlist,
} from '../src/shared/contributions.js';
import {
  RATE_LIMITS,
  callerKey,
  listCryptoContributions,
  recordCryptoContribution,
  recordPilotWaitlist,
  setCryptoContributionStatus,
} from '../src/contributions.js';
import { joinPilotWaitlist, submitCryptoContribution } from '../src/callables.js';
import { adminGetCryptoContributions, adminUpdateCryptoContributionStatus } from '../src/adminCallables.js';
import * as index from '../index.js';

/** Minimal Admin-SDK-shaped Firestore: doc/collection().doc()/orderBy().limit().get()/runTransaction. */
function fakeFirestore(initial = {}) {
  const store = new Map(Object.entries(initial));
  let autoId = 0;
  let clock = 1_000;
  const resolve = (data) =>
    Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v instanceof FieldValue ? ++clock : v]));
  const snap = (path) => ({ id: path.split('/').pop(), exists: store.has(path), data: () => store.get(path) });
  const docRef = (path) => ({
    id: path.split('/').pop(),
    path,
    get: async () => snap(path),
    set: async (data) => store.set(path, resolve(data)),
    update: async (data) => {
      if (!store.has(path)) throw new Error('NOT_FOUND');
      store.set(path, { ...store.get(path), ...resolve(data) });
    },
  });
  const query = (col, field = null, dir = 'asc', max = Infinity) => ({
    orderBy: (f, d = 'asc') => query(col, f, d, max),
    limit: (n) => query(col, field, dir, n),
    get: async () => {
      let docs = [...store.keys()].filter((k) => k.startsWith(`${col}/`) && k.split('/').length === 2).map(snap);
      if (field) {
        docs.sort((a, b) => (a.data()[field] ?? 0) - (b.data()[field] ?? 0));
        if (dir === 'desc') docs.reverse();
      }
      return { docs: docs.slice(0, max) };
    },
  });
  return {
    store,
    doc: docRef,
    collection: (col) => ({ ...query(col), doc: (id) => docRef(`${col}/${id || `auto${++autoId}`}`) }),
    runTransaction: async (fn) => fn({ get: async (r) => snap(r.path), set: (r, data) => store.set(r.path, resolve(data)) }),
  };
}

const entries = (fs, prefix) => [...fs.store.entries()].filter(([k]) => k.startsWith(prefix));

test('crypto contribution validation: networks, lengths, sanitizing, and required proof', () => {
  assert.deepEqual(CRYPTO_NETWORKS, ['arb_usd', 'eth_usd', 'usdt_eth', 'btc', 'tao']);
  assert.deepEqual(CONTRIBUTION_STATUSES, ['pending', 'verified', 'credited']);

  const clean = sanitizeCryptoContribution({
    network: 'usdt_eth',
    asset: '  USDT ',
    walletAddress: ' 0xAbC123 ',
    txHash: ' 0xdeadbeef​ ',
    amountNote: '  50 USDT\u0007 for Solo\nthanks  ',
    emailOrContact: ' dev@example.com\n',
    workspaceId: ' ws_1 ',
  });
  assert.deepEqual(clean, {
    network: 'usdt_eth',
    asset: 'USDT',
    walletAddress: '0xAbC123',
    txHash: '0xdeadbeef',
    amountNote: '50 USDT for Solo\nthanks',
    emailOrContact: 'dev@example.com',
    workspaceId: 'ws_1',
  });
  assert.equal(sanitizeCryptoContribution({ network: 'btc', amountNote: '0.001 BTC' }).workspaceId, null);

  assert.throws(() => sanitizeCryptoContribution({ network: 'doge', txHash: 'abc' }), /network must be one of/);
  assert.throws(() => sanitizeCryptoContribution({ network: 'btc' }), /transaction hash or an amount note/);
  assert.throws(() => sanitizeCryptoContribution({ network: 'btc', txHash: 'a'.repeat(161) }), /at most 160/);
  assert.throws(() => sanitizeCryptoContribution({ network: 'btc', amountNote: 'x'.repeat(301) }), /at most 300/);
  assert.throws(() => sanitizeCryptoContribution({ network: 'btc', txHash: '<script>' }), /invalid characters/);
  assert.throws(() => sanitizeCryptoContribution({ network: 'tao', txHash: 'abc', walletAddress: 'a b' }), /invalid characters/);
  assert.throws(() => sanitizeCryptoContribution({ network: 'tao', txHash: 'abc', workspaceId: '../x' }), /Invalid workspace/);
  assert.equal(sanitizeCryptoContribution({ network: 'btc', txHash: 'a'.repeat(160) }).txHash.length, 160);
});

test('submitCryptoContribution: stores a pending record with uid (or null when anonymous); never touches plans', async () => {
  const firestore = fakeFirestore({ 'workspaces/ws1': { plan: 'free' } });
  const signedIn = await recordCryptoContribution({
    firestore,
    request: { auth: { uid: 'u1' }, data: { network: 'arb_usd', asset: 'USDC', txHash: '0xabc', workspaceId: 'ws1', emailOrContact: 'a@b.co' } },
  });
  assert.equal(signedIn.status, 'pending');
  const doc = firestore.store.get(`cryptoContributions/${signedIn.contributionId}`);
  assert.deepEqual(
    { ...doc, createdAt: typeof doc.createdAt },
    {
      network: 'arb_usd',
      asset: 'USDC',
      walletAddress: '',
      txHash: '0xabc',
      amountNote: '',
      emailOrContact: 'a@b.co',
      workspaceId: 'ws1',
      uid: 'u1',
      status: 'pending',
      createdAt: 'number',
    },
  );
  assert.equal(firestore.store.get('workspaces/ws1').plan, 'free', 'contributions never auto-upgrade a workspace');

  const anon = await recordCryptoContribution({
    firestore,
    request: { auth: null, rawRequest: { ip: '203.0.113.9', headers: {} }, data: { network: 'btc', amountNote: '0.002 BTC' } },
  });
  assert.equal(firestore.store.get(`cryptoContributions/${anon.contributionId}`).uid, null);
  // Client-supplied status / uid are ignored.
  const spoof = await recordCryptoContribution({
    firestore,
    request: { auth: { uid: 'u2' }, data: { network: 'tao', txHash: 'abc', status: 'credited', uid: 'admin' } },
  });
  const spoofDoc = firestore.store.get(`cryptoContributions/${spoof.contributionId}`);
  assert.equal(spoofDoc.status, 'pending');
  assert.equal(spoofDoc.uid, 'u2');

  await assert.rejects(
    () => recordCryptoContribution({ firestore, request: { auth: { uid: 'u1' }, data: { network: 'sol', txHash: 'x' } } }),
    (err) => err.code === 'invalid-argument',
  );
});

test('submitCryptoContribution: throttled per uid / hashed IP', async () => {
  const firestore = fakeFirestore();
  const req = { auth: null, rawRequest: { ip: '198.51.100.7', headers: {} }, data: { network: 'btc', txHash: 'abc' } };
  for (let i = 0; i < RATE_LIMITS.cryptoContribution.max; i++) await recordCryptoContribution({ firestore, request: req, now: 5_000 });
  await assert.rejects(() => recordCryptoContribution({ firestore, request: req, now: 5_000 }), (e) => e.code === 'resource-exhausted');
  // New window resets the counter.
  await recordCryptoContribution({ firestore, request: req, now: 5_000 + RATE_LIMITS.cryptoContribution.windowMs });
  assert.match(callerKey(req), /^ip_[0-9a-f]{32}$/);
  assert.ok(!callerKey(req).includes('198.51'), 'raw IP is never stored');
  assert.equal(callerKey({ auth: { uid: 'abc' } }), 'uid_abc');
});

test('adminGetCryptoContributions / adminUpdateCryptoContributionStatus: newest first, valid statuses only', async () => {
  const firestore = fakeFirestore();
  const ids = [];
  for (const txHash of ['first', 'second', 'third']) {
    ids.push((await recordCryptoContribution({ firestore, request: { auth: { uid: `u_${txHash}` }, data: { network: 'eth_usd', txHash } } })).contributionId);
  }
  const list = await listCryptoContributions({ firestore });
  assert.deepEqual(list.map((c) => c.txHash), ['third', 'second', 'first']);
  assert.equal(typeof list[0].createdAt, 'number');

  const res = await setCryptoContributionStatus({ firestore, contributionId: ids[0], status: 'verified', reviewerUid: 'admin1' });
  assert.deepEqual(res, { ok: true, contributionId: ids[0], status: 'verified', previousStatus: 'pending' });
  await setCryptoContributionStatus({ firestore, contributionId: ids[0], status: 'credited', reviewerUid: 'admin1' });
  const doc = firestore.store.get(`cryptoContributions/${ids[0]}`);
  assert.equal(doc.status, 'credited');
  assert.equal(doc.reviewedBy, 'admin1');
  await assert.rejects(() => setCryptoContributionStatus({ firestore, contributionId: ids[0], status: 'refunded' }), /Status must be one of/);
  await assert.rejects(() => setCryptoContributionStatus({ firestore, contributionId: 'missing', status: 'verified' }), /not found/);
  await assert.rejects(() => setCryptoContributionStatus({ firestore, contributionId: '../x', status: 'verified' }), /Invalid contribution ID/);
});

test('joinPilotWaitlist: stores interestedTier (default solo), $0 pilot, admin-inbox compatible fields', async () => {
  assert.equal(sanitizePilotWaitlist({ name: 'A', contact: 'a@b.co' }).interestedTier, 'solo');
  for (const tier of ['free', 'solo', 'studio', 'team', 'enterprise']) {
    assert.equal(sanitizePilotWaitlist({ name: 'A', contact: 'a@b.co', interestedTier: tier }).interestedTier, tier);
  }
  assert.throws(() => sanitizePilotWaitlist({ name: 'A', contact: 'a@b.co', interestedTier: 'pro' }), /interestedTier must be one of/);
  assert.throws(() => sanitizePilotWaitlist({ name: '', contact: 'a@b.co' }), /Name is required/);
  assert.throws(() => sanitizePilotWaitlist({ name: 'A', contact: 'x' }), /contact is required/);

  const firestore = fakeFirestore();
  const res = await recordPilotWaitlist({
    firestore,
    request: { auth: null, rawRequest: { ip: '192.0.2.1', headers: {} }, data: { name: ' Sam ', contact: '+1 415 555 0199', role: 'Freelance dev', interestedTier: 'studio' } },
  });
  assert.deepEqual({ interestedTier: res.interestedTier, pilotPriceUsd: res.pilotPriceUsd }, { interestedTier: 'studio', pilotPriceUsd: 0 });
  const doc = firestore.store.get(`pilotRequests/${res.requestId}`);
  assert.equal(doc.name, 'Sam');
  assert.equal(doc.contact, '+1 415 555 0199');
  assert.equal(doc.contactType, 'whatsapp');
  assert.equal(doc.role, 'Freelance dev');
  assert.equal(doc.interestedTier, 'studio');
  assert.equal(doc.planInterest, 'studio');
  assert.equal(doc.pilotPriceUsd, 0);
  assert.equal(doc.status, 'new');
  assert.equal(typeof doc.createdAt, 'number');

  const dflt = await recordPilotWaitlist({ firestore, request: { auth: { uid: 'u9' }, data: { name: 'Lee', contact: 'lee@x.io' } } });
  assert.equal(firestore.store.get(`pilotRequests/${dflt.requestId}`).interestedTier, 'solo');
  assert.equal(firestore.store.get(`pilotRequests/${dflt.requestId}`).uid, 'u9');
  assert.equal(entries(firestore, 'rateLimits/pilot_').length, 2);
});

test('callable wrappers: exported, validate input, and admin callables require the admin claim', async () => {
  for (const name of ['submitCryptoContribution', 'joinPilotWaitlist', 'adminGetCryptoContributions', 'adminUpdateCryptoContributionStatus']) {
    assert.equal(typeof index[name], 'function', `${name} exported from index.js`);
  }
  for (const gone of ['createStripeCheckoutSession', 'createStripePortalSession', 'stripeWebhook']) {
    assert.equal(index[gone], undefined, `${gone} removed`);
  }
  await assert.rejects(() => submitCryptoContribution.run({ auth: null, data: { network: 'doge', txHash: 'x' } }), (e) => e.code === 'invalid-argument');
  await assert.rejects(() => joinPilotWaitlist.run({ auth: null, data: { name: 'A', contact: 'a@b.co', interestedTier: 'gold' } }), (e) => e.code === 'invalid-argument');
  await assert.rejects(() => adminGetCryptoContributions.run({ auth: { uid: 'u1', token: {} }, data: {} }), (e) => e.code === 'permission-denied');
  await assert.rejects(() => adminGetCryptoContributions.run({ auth: null, data: {} }), (e) => e.code === 'permission-denied');
  await assert.rejects(
    () => adminUpdateCryptoContributionStatus.run({ auth: { uid: 'u1', token: { admin: false } }, data: { contributionId: 'c1', status: 'credited' } }),
    (e) => e.code === 'permission-denied',
  );
});

test('no Stripe left in functions: dependency, config, predeploy check, hosting rewrite', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies?.stripe, undefined);
  for (const f of ['src/config.js', 'scripts/check-prod-env.mjs', '../firebase.json', 'index.js']) {
    assert.doesNotMatch(readFileSync(join(root, f), 'utf8'), /stripe/i, f);
  }
});
