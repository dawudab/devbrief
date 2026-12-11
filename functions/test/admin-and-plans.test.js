import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  timingSafeStringEqual,
  verifyAdminCredentials,
  createMemoryRateLimiter,
} from '../src/adminAuth.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  requireSuperAdmin,
  adminAddWorkspaceMember,
  adminUpdateMemberRole,
  adminRemoveWorkspaceMember,
  adminManageInvites,
  adminSetWorkspacePlan,
  adminResetWorkspaceGithub,
  adminLookupUser,
  adminClearUserGithubInstall,
} from '../src/adminCallables.js';
import {
  PLAN_IDS,
  SELF_SERVE_PLAN_IDS,
  canAddLeadDev,
  canAddWorkspaceMember,
  canCreateWorkspace,
  countOwnedWorkspaces,
  getMonthlyAiQuota,
  getPlanEntitlements,
  isPaidPlan,
  normalizeAccountStatus,
  normalizePlan,
  planLimitMessage,
  resolveEffectivePlan,
} from '../src/shared/plans.js';
import { validateRoleAssignment } from '../src/shared/roles.js';
import Stripe from 'stripe';
import {
  applyStripeEvent,
  computeBillingUpdate,
  createStripeCheckoutSession,
  createStripePortalSession,
  entitlementForSubscription,
  safeRedirectUrl,
  stripeWebhook,
} from '../src/billing.js';

test('timingSafeStringEqual & verifyAdminCredentials enforce constant-time exact matches', () => {
  assert.equal(timingSafeStringEqual('admin', 'admin'), true);
  assert.equal(timingSafeStringEqual('<your-admin-password>', '<your-admin-password>'), true);
  assert.equal(timingSafeStringEqual('admin', 'admin2'), false);
  assert.equal(timingSafeStringEqual('admi', 'admin'), false);
  assert.equal(timingSafeStringEqual('', ''), false);
  assert.equal(timingSafeStringEqual(null, 'admin'), false);

  assert.equal(
    verifyAdminCredentials({
      username: 'admin',
      password: 'secret-value-123',
      expectedUsername: 'admin',
      expectedPassword: 'secret-value-123',
    }),
    true,
  );
  assert.equal(
    verifyAdminCredentials({
      username: 'admin',
      password: 'wrong-password',
      expectedUsername: 'admin',
      expectedPassword: 'secret-value-123',
    }),
    false,
  );
  assert.equal(
    verifyAdminCredentials({
      username: 'wrong-user',
      password: 'secret-value-123',
      expectedUsername: 'admin',
      expectedPassword: 'secret-value-123',
    }),
    false,
  );
});

test('createMemoryRateLimiter blocks brute-force attempts within window and resets cleanly', () => {
  const limiter = createMemoryRateLimiter({ maxAttempts: 3, windowMs: 10_000 });
  const ip = 'ip-hash-1';
  assert.equal(limiter.isBlocked(ip, 1000), false);
  limiter.recordFailure(ip, 1000);
  limiter.recordFailure(ip, 2000);
  assert.equal(limiter.isBlocked(ip, 2500), false);
  limiter.recordFailure(ip, 3000);
  assert.equal(limiter.isBlocked(ip, 3500), true);

  // Window expiry unblocks
  assert.equal(limiter.isBlocked(ip, 12_000), false);

  // Explicit reset unblocks immediately
  limiter.recordFailure(ip, 20_000);
  limiter.recordFailure(ip, 20_100);
  limiter.recordFailure(ip, 20_200);
  assert.equal(limiter.isBlocked(ip, 20_300), true);
  limiter.reset(ip);
  assert.equal(limiter.isBlocked(ip, 20_300), false);
});

test('requireSuperAdmin strictly requires token.admin === true', () => {
  assert.doesNotThrow(() => requireSuperAdmin({ auth: { uid: 'devsync-super-admin', token: { admin: true } } }));
  assert.throws(() => requireSuperAdmin({}), /Super Admin/);
  assert.throws(() => requireSuperAdmin({ auth: null }), /Super Admin/);
  assert.throws(() => requireSuperAdmin({ auth: { uid: 'u1', token: {} } }), /Super Admin/);
  assert.throws(() => requireSuperAdmin({ auth: { uid: 'u1', token: { admin: false } } }), /Super Admin/);
  assert.throws(() => requireSuperAdmin({ auth: { uid: 'u1', token: { admin: 'true' } } }), /Super Admin/);
});

test('5-tier plans enforce Free / Solo / Studio / Team / Enterprise entitlements and quotas', () => {
  assert.deepEqual(PLAN_IDS, ['free', 'solo', 'studio', 'team', 'enterprise']);
  const table = {
    free: { price: 0, ws: 1, seats: 2, leads: 1, quota: 15, fleet: 'free' },
    solo: { price: 24, ws: 2, seats: 3, leads: 1, quota: 100, fleet: 'paid' },
    studio: { price: 89, ws: 8, seats: 15, leads: 3, quota: 450, fleet: 'paid' },
    team: { price: 249, ws: 25, seats: Infinity, leads: 5, quota: 1500, fleet: 'paid' },
    enterprise: { price: null, ws: Infinity, seats: Infinity, leads: Infinity, quota: 5000, fleet: 'paid' },
  };
  for (const [id, t] of Object.entries(table)) {
    const p = getPlanEntitlements(id);
    assert.equal(p.priceMonthly, t.price, `${id} price`);
    assert.equal(p.maxWorkspaces, t.ws, `${id} workspaces`);
    assert.equal(p.maxMembersPerWorkspace, t.seats, `${id} seats`);
    assert.equal(p.maxLeadDevsPerWorkspace, t.leads, `${id} lead devs`);
    assert.equal(getMonthlyAiQuota(id), t.quota, `${id} quota`);
    assert.equal(p.aiFleet, t.fleet, `${id} fleet`);
    assert.equal(isPaidPlan(id), id !== 'free');
  }
  assert.deepEqual(SELF_SERVE_PLAN_IDS, ['solo', 'studio', 'team']);

  // Legacy ids keep working for existing workspace/user docs.
  assert.equal(normalizePlan('pro'), 'solo');
  assert.equal(normalizePlan('agency'), 'studio');
  assert.equal(getMonthlyAiQuota('pro'), 100);
  assert.equal(getPlanEntitlements('agency').maxLeadDevsPerWorkspace, 3);
  assert.equal(normalizePlan('bogus'), 'free');
  assert.equal(normalizePlan('constructor'), 'free');
  assert.equal(normalizeAccountStatus('suspended'), 'suspended');
  assert.equal(normalizeAccountStatus(undefined), 'active');

  assert.equal(resolveEffectivePlan('free', 'pro'), 'solo');
  assert.equal(resolveEffectivePlan('solo', 'agency'), 'studio');
  assert.equal(resolveEffectivePlan('team', 'studio', 'enterprise'), 'enterprise');
  assert.equal(resolveEffectivePlan(null, undefined), 'free');

  // Limits: workspaces, seats (Free = 1 dev + 1 client), lead devs.
  assert.equal(canCreateWorkspace('free', 0), true);
  assert.equal(canCreateWorkspace('free', 1), false);
  assert.equal(canCreateWorkspace('solo', 1), true);
  assert.equal(canCreateWorkspace('solo', 2), false);
  assert.equal(canCreateWorkspace('studio', 7), true);
  assert.equal(canCreateWorkspace('studio', 8), false);
  assert.equal(canCreateWorkspace('team', 25), false);
  assert.equal(canCreateWorkspace('enterprise', 10_000), true);
  assert.equal(canAddWorkspaceMember('free', 1), true);
  assert.equal(canAddWorkspaceMember('free', 2), false);
  assert.equal(canAddWorkspaceMember('solo', 3), false);
  assert.equal(canAddWorkspaceMember('studio', 14), true);
  assert.equal(canAddWorkspaceMember('studio', 15), false);
  assert.equal(canAddWorkspaceMember('team', 500), true);
  assert.equal(canAddLeadDev('free', 1), false);
  assert.equal(canAddLeadDev('team', 4), true);
  assert.equal(canAddLeadDev('team', 5), false);
  assert.equal(canAddLeadDev('enterprise', 99), true);
  assert.match(planLimitMessage('free', 'members'), /Free plan allows 2 members/);

  // Role assignment honours the plan's Lead Dev cap.
  const members = { a: 'owner', l1: 'lead_dev', d: 'developer' };
  assert.match(validateRoleAssignment({ members, actorUid: 'a', targetUid: 'd', newRole: 'lead_dev', maxLeadDevs: 1 }), /at most 1 Lead Developer/);
  assert.equal(validateRoleAssignment({ members, actorUid: 'a', targetUid: 'd', newRole: 'lead_dev', maxLeadDevs: 3 }), null);

  assert.equal(
    countOwnedWorkspaces([
      { id: 'w1', role: 'owner' },
      { id: 'w2', role: 'team_member' },
      { id: 'w3', role: 'lead_dev' },
    ]),
    2,
  );
});

test('all new Super-Admin support callables are exported, reject non-admin callers, and log super_admin audit entries', async () => {
  const callables = [
    ['adminAddWorkspaceMember', adminAddWorkspaceMember],
    ['adminUpdateMemberRole', adminUpdateMemberRole],
    ['adminRemoveWorkspaceMember', adminRemoveWorkspaceMember],
    ['adminManageInvites', adminManageInvites],
    ['adminSetWorkspacePlan', adminSetWorkspacePlan],
    ['adminResetWorkspaceGithub', adminResetWorkspaceGithub],
    ['adminLookupUser', adminLookupUser],
    ['adminClearUserGithubInstall', adminClearUserGithubInstall],
  ];

  for (const [name, fn] of callables) {
    assert.ok(fn && typeof fn.run === 'function', `${name} should be a Firebase v2 onCall function`);
    await assert.rejects(
      () => fn.run({ auth: { uid: 'regular-user', token: { admin: false } }, data: {} }),
      /Super Admin/,
      `${name} must reject non-admin callers`,
    );
    await assert.rejects(
      () => fn.run({ auth: null, data: {} }),
      /Super Admin/,
      `${name} must reject unauthenticated callers`,
    );
  }

  const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
  const adminSrc = readFileSync(join(srcDir, 'adminCallables.js'), 'utf8');
  const superAdminAuditCount = (adminSrc.match(/actorRole:\s*'super_admin'/g) || []).length;
  assert.ok(superAdminAuditCount >= 7, `Expected >= 7 super_admin audit log writes, found ${superAdminAuditCount}`);
});

// ---- Stripe billing --------------------------------------------------------------------------------------------

const PRICE_MAP = { solo: 'price_solo', studio: 'price_studio', team: 'price_team' };
const sub = (over = {}) => ({
  id: 'sub_1',
  object: 'subscription',
  customer: 'cus_1',
  status: 'active',
  cancel_at_period_end: false,
  metadata: { workspaceId: 'ws1' },
  items: { data: [{ price: { id: 'price_studio' }, current_period_end: 1_900_000_000 }] },
  ...over,
});

/** In-memory Firestore with doc/collection().doc()/runTransaction(get/set merge), enough for applyStripeEvent. */
function fakeFirestore(initial = {}) {
  const store = new Map(Object.entries(initial));
  let autoId = 0;
  const ref = (path) => ({ path });
  const read = (path) => ({ exists: store.has(path), data: () => store.get(path) });
  const write = (path, data, opts) => {
    const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => !(v && typeof v === 'object' && v.constructor?.name?.includes('Transform'))));
    store.set(path, opts?.merge ? { ...(store.get(path) || {}), ...clean } : clean);
  };
  return {
    store,
    doc: (path) => ({ ...ref(path), get: async () => read(path) }),
    collection: (col) => ({ doc: () => ref(`${col}/auto${++autoId}`) }),
    runTransaction: async (fn) =>
      fn({ get: async (r) => read(r.path), set: (r, data, opts) => write(r.path, data, opts) }),
  };
}

test('Stripe entitlement: plan comes from the price ID; active/trialing/past_due keep it, terminal statuses revert', () => {
  assert.equal(entitlementForSubscription(sub(), PRICE_MAP).plan, 'studio');
  assert.equal(entitlementForSubscription(sub({ status: 'trialing' }), PRICE_MAP).plan, 'studio');
  assert.equal(entitlementForSubscription(sub({ status: 'past_due' }), PRICE_MAP).active, true);
  for (const status of ['canceled', 'unpaid', 'incomplete_expired']) {
    const ent = entitlementForSubscription(sub({ status }), PRICE_MAP);
    assert.equal(ent.plan, 'free', status);
    assert.equal(ent.terminal, true, status);
  }
  assert.equal(entitlementForSubscription(sub(), PRICE_MAP).currentPeriodEnd, 1_900_000_000_000);
  // Metadata can never grant a plan: an unknown price is ignored even if metadata claims a target plan.
  const forged = sub({ metadata: { workspaceId: 'ws1', targetPlan: 'enterprise' }, items: { data: [{ price: { id: 'price_unknown' } }] } });
  assert.equal(computeBillingUpdate({ event: { type: 'customer.subscription.updated', created: 1 }, ws: {}, subscription: forged, priceMap: PRICE_MAP }).reason, 'unknown_price');
});

test('Stripe computeBillingUpdate: upgrade, downgrade, cancellation, stale and superseded events', () => {
  const ev = (type, created = 100) => ({ type, created, id: `evt_${type}_${created}` });
  const up = computeBillingUpdate({ event: ev('customer.subscription.updated'), ws: { plan: 'free' }, subscription: sub(), priceMap: PRICE_MAP });
  assert.equal(up.action, 'apply');
  assert.equal(up.patch.plan, 'studio');
  assert.equal(up.patch.paidModelsEnabled, true);
  assert.equal(up.patch.stripeSubscriptionId, 'sub_1');
  assert.equal(up.audit.action, 'workspace.plan_changed');

  const down = computeBillingUpdate({
    event: ev('customer.subscription.updated', 101),
    ws: { plan: 'studio', stripeSubscriptionId: 'sub_1' },
    subscription: sub({ items: { data: [{ price: { id: 'price_solo' } }] } }),
    priceMap: PRICE_MAP,
  });
  assert.equal(down.patch.plan, 'solo');

  const cancelled = computeBillingUpdate({
    event: ev('customer.subscription.deleted', 102),
    ws: { plan: 'studio', stripeSubscriptionId: 'sub_1' },
    subscription: sub({ status: 'canceled' }),
    priceMap: PRICE_MAP,
  });
  assert.equal(cancelled.patch.plan, 'free');
  assert.equal(cancelled.patch.paidModelsEnabled, false);
  assert.equal(cancelled.patch.stripeSubscriptionId, null);

  assert.equal(computeBillingUpdate({ event: ev('customer.subscription.updated', 50), ws: { stripeEventCreated: 99 }, subscription: sub(), priceMap: PRICE_MAP }).reason, 'stale_event');
  assert.equal(computeBillingUpdate({ event: ev('customer.subscription.deleted'), ws: { stripeSubscriptionId: 'sub_new' }, subscription: sub({ status: 'canceled' }), priceMap: PRICE_MAP }).reason, 'superseded_subscription');
  assert.equal(computeBillingUpdate({ event: ev('customer.subscription.updated'), ws: {}, subscription: sub({ status: 'incomplete' }), priceMap: PRICE_MAP }).reason, 'payment_incomplete');
});

test('Stripe applyStripeEvent: checkout upgrades, subscription.deleted reverts to free, audited, idempotent', async () => {
  const firestore = fakeFirestore({ 'workspaces/ws1': { name: 'Acme', plan: 'free', members: { u1: 'owner' } } });
  const stripeClient = { subscriptions: { retrieve: async (id) => sub({ id }) } };
  const checkout = {
    id: 'evt_checkout',
    type: 'checkout.session.completed',
    created: 1000,
    data: { object: { mode: 'subscription', payment_status: 'paid', customer: 'cus_1', subscription: 'sub_1', client_reference_id: 'ws1' } },
  };
  const r1 = await applyStripeEvent({ event: checkout, stripeClient, firestore, priceMap: PRICE_MAP });
  assert.deepEqual(r1, { status: 'applied', workspaceId: 'ws1', plan: 'studio' });
  const ws = firestore.store.get('workspaces/ws1');
  assert.equal(ws.plan, 'studio');
  assert.equal(ws.stripeCustomerId, 'cus_1');
  assert.equal(ws.subscriptionStatus, 'active');
  assert.equal(ws.paidModelsEnabled, true);
  assert.deepEqual(firestore.store.get('stripeCustomers/cus_1'), { workspaceId: 'ws1' });
  const audits = [...firestore.store.entries()].filter(([k]) => k.startsWith('workspaces/ws1/auditLogs/'));
  assert.equal(audits.length, 1);
  assert.equal(audits[0][1].action, 'workspace.plan_changed');
  assert.equal(audits[0][1].actorUid, 'system:stripe');

  // Redelivery of the same event is a no-op.
  assert.equal((await applyStripeEvent({ event: checkout, stripeClient, firestore, priceMap: PRICE_MAP })).status, 'duplicate');

  // Cancellation is resolved through the customer mapping (not metadata) and reverts cleanly to free.
  const deleted = { id: 'evt_del', type: 'customer.subscription.deleted', created: 2000, data: { object: sub({ status: 'canceled', metadata: {} }) } };
  const r2 = await applyStripeEvent({ event: deleted, stripeClient, firestore, priceMap: PRICE_MAP });
  assert.equal(r2.plan, 'free');
  const after = firestore.store.get('workspaces/ws1');
  assert.equal(after.plan, 'free');
  assert.equal(after.paidModelsEnabled, false);
  assert.equal(after.stripeSubscriptionId, null);
  assert.equal(after.stripeCustomerId, 'cus_1', 'customer kept so the Portal and re-subscribe still work');

  // Unmapped customers with forged metadata pointing at a workspace linked elsewhere are ignored.
  const forged = { id: 'evt_forged', type: 'customer.subscription.updated', created: 3000, data: { object: sub({ customer: 'cus_attacker' }) } };
  assert.equal((await applyStripeEvent({ event: forged, stripeClient, firestore, priceMap: PRICE_MAP })).reason, 'workspace_not_mapped');
  assert.equal(firestore.store.get('workspaces/ws1').plan, 'free');

  // Unhandled and unpaid checkouts are ignored.
  assert.equal((await applyStripeEvent({ event: { id: 'e', type: 'invoice.created' }, firestore })).status, 'unhandled');
  const unpaid = { ...checkout, id: 'evt_unpaid', data: { object: { ...checkout.data.object, payment_status: 'unpaid' } } };
  assert.equal((await applyStripeEvent({ event: unpaid, stripeClient, firestore, priceMap: PRICE_MAP })).reason, 'payment_not_complete');
});

test('Stripe webhook signatures: raw-body verification accepts valid and rejects tampered payloads', () => {
  const stripe = new Stripe('sk_test_dummy');
  const secret = 'whsec_test_secret';
  const payload = JSON.stringify({ id: 'evt_sig', object: 'event', type: 'customer.subscription.updated', data: { object: sub() } });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  assert.equal(stripe.webhooks.constructEvent(Buffer.from(payload), header, secret).id, 'evt_sig');
  const tampered = payload.replace('price_studio', 'price_team');
  assert.throws(() => stripe.webhooks.constructEvent(Buffer.from(tampered), header, secret));
  assert.throws(() => stripe.webhooks.constructEvent(Buffer.from(payload), header, 'whsec_wrong'));
  assert.equal(typeof stripeWebhook, 'function', 'stripeWebhook is an onRequest handler');
});

test('Stripe callables: auth required, enterprise is contact-sales, redirects stay on DevBrief origins', async () => {
  for (const fn of [createStripeCheckoutSession, createStripePortalSession]) {
    assert.equal(typeof fn.run, 'function');
  }
  await assert.rejects(() => createStripeCheckoutSession.run({ auth: null, data: { workspaceId: 'ws1', plan: 'enterprise' } }), /contact sales/i);
  await assert.rejects(() => createStripeCheckoutSession.run({ auth: { uid: 'u1' }, data: { workspaceId: 'ws1', plan: 'pro' } }), /Choose one of/);
  await assert.rejects(() => createStripePortalSession.run({ auth: null, data: { workspaceId: 'ws1' } }), /Sign in/);

  const opts = { appUrl: 'https://devbrief.app', projectId: 'devsync-f6864' };
  const fb = 'https://devbrief.app/settings';
  assert.equal(safeRedirectUrl('https://devbrief.app/settings?x=1', fb, opts), 'https://devbrief.app/settings?x=1');
  assert.equal(safeRedirectUrl('https://devsync-f6864.web.app/settings', fb, opts), 'https://devsync-f6864.web.app/settings');
  assert.equal(safeRedirectUrl('http://localhost:5173/settings', fb, opts), 'http://localhost:5173/settings');
  assert.equal(safeRedirectUrl('https://evil.example/phish', fb, opts), fb);
  assert.equal(safeRedirectUrl('javascript:alert(1)', fb, opts), fb);
  assert.equal(safeRedirectUrl('https://devbrief.app.evil.example/', fb, opts), fb);
});

test('firestore.rules: clients cannot write workspace plan or Stripe billing fields; server-only billing collections', () => {
  const rules = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'firestore.rules'), 'utf8');
  const billingFn = rules.match(/function billingFields\(\) \{([\s\S]*?)\}/)?.[1] || '';
  for (const field of ['plan', 'stripeCustomerId', 'stripeSubscriptionId', 'subscriptionStatus', 'paidModelsEnabled']) {
    assert.ok(billingFn.includes(`'${field}'`), `billingFields() must list ${field}`);
  }
  const wsBlock = rules.slice(rules.indexOf('match /workspaces/{wsId} {'), rules.indexOf('match /members/{memberUid}'));
  const updateRule = wsBlock.slice(wsBlock.indexOf('allow update:'), wsBlock.indexOf('allow delete:'));
  assert.match(updateRule, /isSuperAdmin\(\) \|\| \(signedIn\(\) && isNotSuspended\(\) && request\.auth\.uid in resource\.data\.members\s+&& !touchesBillingFields\(\)/);
  // No client-editable allowlist on workspaces may include a billing field.
  for (const list of updateRule.matchAll(/onlyChanges\(\[([^\]]*)\]\)/g)) {
    for (const field of ['plan', 'stripeCustomerId', 'stripeSubscriptionId', 'subscriptionStatus']) {
      assert.ok(!list[1].includes(`'${field}'`), `onlyChanges list must not include ${field}`);
    }
  }
  const createRule = wsBlock.slice(wsBlock.indexOf('allow create:'), wsBlock.indexOf('allow update:'));
  assert.match(createRule, /request\.resource\.data\.plan == 'free'/);
  assert.doesNotMatch(createRule.slice(0, createRule.indexOf('])')), /stripe/i, 'create allowlist must not include Stripe fields');
  assert.match(rules, /match \/stripeCustomers\/\{customerId\} \{\s+allow read, write: if false;/);
  assert.match(rules, /match \/stripeEvents\/\{eventId\} \{\s+allow read, write: if false;/);
  assert.match(rules, /plan == 'team' \? 5/);
});
