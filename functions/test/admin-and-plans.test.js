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

// ---- Plan / billing field protection -------------------------------------------------------------------------

test('firestore.rules: clients cannot write workspace plan or billing fields; server-only contribution collections', () => {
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
  assert.match(rules, /match \/cryptoContributions\/\{contributionId\} \{\s+allow read, write: if false;/);
  assert.match(rules, /match \/rateLimits\/\{key\} \{\s+allow read, write: if false;/);
  assert.doesNotMatch(rules, /stripeCustomers|stripeEvents/);
  assert.match(rules, /plan == 'team' \? 5/);
});
