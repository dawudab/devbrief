import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyWebhookSignature, signState, verifyState, createAppJwt, toRepoMeta } from '../src/github.js';
import { assertSimulationAllowed } from '../src/config.js';
import { buildUpdateDoc, normalizeGithubEvent } from '../src/shared/github-events.js';
import { getMasterRepo, isFromMasterRepo, masterRepoFields, matchesMasterRepo } from '../src/shared/master-repo.js';
import { ALL_ROLES, MAX_LEAD_DEVS, countLeadDevs, creatorRoleFor, invitableRoles, validateRoleAssignment, validateSelfRoleChange } from '../src/shared/roles.js';
import { createSampleEvent } from '../src/shared/sample-events.js';
import { classifyInternalChange, detectSemanticMismatch, heuristicTranslate, coerceTranslation, localizedSummary } from '../src/shared/translator-core.js';

const SECRET = 'test-secret';
const sign = (body, secret = SECRET) => `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;

test('webhook signature: accepts valid, rejects tampered / wrong secret / missing', () => {
  const body = Buffer.from(JSON.stringify({ hello: 'world' }));
  assert.equal(verifyWebhookSignature(body, sign(body), SECRET), true);
  assert.equal(verifyWebhookSignature(Buffer.from('{"hello":"w0rld"}'), sign(body), SECRET), false);
  assert.equal(verifyWebhookSignature(body, sign(body, 'other'), SECRET), false);
  assert.equal(verifyWebhookSignature(body, undefined, SECRET), false);
  assert.equal(verifyWebhookSignature(body, 'sha1=abc', SECRET), false);
  assert.equal(verifyWebhookSignature(body, sign(body), ''), false);
});

test('state token: round-trips, rejects tampering and expiry', () => {
  const token = signState({ ws: 'ws1', uid: 'u1' }, SECRET);
  assert.deepEqual({ ws: verifyState(token, SECRET).ws, uid: verifyState(token, SECRET).uid }, { ws: 'ws1', uid: 'u1' });
  assert.equal(verifyState(token, 'wrong'), null);
  const [body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), ws: 'victim' })).toString('base64url');
  assert.equal(verifyState(`${forged}.${sig}`, SECRET), null);
  assert.equal(verifyState(signState({ ws: 'ws1', uid: 'u1' }, SECRET, -1), SECRET), null);
  assert.equal(verifyState('garbage', SECRET), null);
});

test('app JWT is RS256-signed and verifiable', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs1', format: 'pem' });
  const jwt = createAppJwt(12345, pem.replace(/\n/g, '\\n'));
  const [h, p, s] = jwt.split('.');
  assert.equal(crypto.createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, s, 'base64url'), true);
  const payload = JSON.parse(Buffer.from(p, 'base64url'));
  assert.equal(payload.iss, '12345');
  assert.ok(payload.exp - payload.iat <= 600);
});

test('normalizer: push, merged PR, and skipped events', () => {
  const repo = { fullName: 'acme/shop', id: 7 };
  const push = createSampleEvent(repo, 0);
  const { change } = normalizeGithubEvent(push.event, push.payload);
  assert.equal(change.kind, 'push');
  assert.equal(change.branch, 'main');
  assert.equal(change.commits.length, 1);

  const pr = createSampleEvent(repo, 1);
  assert.equal(normalizeGithubEvent(pr.event, pr.payload).change.kind, 'pull_request_merged');

  assert.ok(normalizeGithubEvent('push', { ...push.payload, ref: 'refs/tags/v1' }).skipReason);
  assert.ok(normalizeGithubEvent('push', { ...push.payload, commits: [] }).skipReason);
  assert.ok(normalizeGithubEvent('pull_request', { ...pr.payload, action: 'labeled' }).skipReason);
  assert.ok(normalizeGithubEvent('issues', {}).skipReason);
});

test('translator: spec example and model-output coercion', () => {
  const change = { kind: 'push', branch: 'main', defaultBranch: 'main', commits: [{ message: 'fix(auth): resolve JWT expiration bug in OAuth middleware' }], stats: {} };
  const out = heuristicTranslate(change);
  assert.equal(out.headline, 'We fixed an issue where customers were getting randomly logged out when trying to sign in.');
  assert.equal(out.bullets.length, 3);
  const coerced = coerceTranslation({ headline: 'Hi', bullets: ['one'], impact: 'bogus' }, change);
  assert.equal(coerced.bullets.length, 3);
  assert.equal(coerced.impact, 'fix');
  assert.equal(coerced.source, 'gemini');
  assert.ok(/[\u0600-\u06FF]/.test(out.ar.headline));
  assert.equal(out.ar.bullets.length, 3);
  assert.ok(out.detailedBreakdown.length >= 1);
  assert.ok(out.ar.detailedBreakdown.length >= 1);
  const arView = localizedSummary(coerced, change, 'ar');
  assert.ok(/[\u0600-\u06FF]/.test(arView.headline));
  assert.equal(arView.bullets.length, 3);
  assert.ok(arView.detailedBreakdown.length >= 1);
});

test('5-role RBAC: creator role, self-role escalation block, and max 3 lead_dev cap', () => {
  assert.deepEqual(ALL_ROLES, ['owner', 'lead_dev', 'developer', 'team_member', 'investor']);
  assert.equal(creatorRoleFor('owner'), 'owner');
  assert.equal(creatorRoleFor('developer'), 'lead_dev');
  assert.equal(creatorRoleFor('lead_dev'), 'lead_dev');

  // Self-role switching allowed only between developer, team_member, investor
  assert.equal(validateSelfRoleChange({ currentRole: 'developer', newRole: 'team_member' }), null);
  assert.equal(validateSelfRoleChange({ currentRole: 'team_member', newRole: 'investor' }), null);
  assert.equal(validateSelfRoleChange({ currentRole: 'investor', newRole: 'developer' }), null);
  assert.ok(validateSelfRoleChange({ currentRole: 'developer', newRole: 'owner' }));
  assert.ok(validateSelfRoleChange({ currentRole: 'developer', newRole: 'lead_dev' }));
  assert.ok(validateSelfRoleChange({ currentRole: 'owner', newRole: 'developer' }));

  // Admin role assignment & max 3 lead_dev limit
  const members = { uOwner: 'owner', uLead1: 'lead_dev', uLead2: 'lead_dev', uLead3: 'lead_dev', uDev: 'developer' };
  assert.equal(countLeadDevs(members), MAX_LEAD_DEVS);
  assert.ok(validateRoleAssignment({ members, actorUid: 'uOwner', targetUid: 'uDev', newRole: 'lead_dev' }));
  assert.equal(validateRoleAssignment({ members, actorUid: 'uLead1', targetUid: 'uDev', newRole: 'investor' }), null);
  assert.ok(validateRoleAssignment({ members, actorUid: 'uLead1', targetUid: 'uOwner', newRole: 'developer' }));
  assert.ok(validateRoleAssignment({ members, actorUid: 'uLead1', targetUid: 'uDev', newRole: 'owner' }));

  // Invite permissions: only lead_dev can invite owner; normal developer can invite developer, team_member, investor
  assert.deepEqual(invitableRoles('lead_dev'), ALL_ROLES);
  assert.deepEqual(invitableRoles('owner'), ['lead_dev', 'developer', 'team_member', 'investor']);
  assert.deepEqual(invitableRoles('developer'), ['developer', 'team_member', 'investor']);
  assert.deepEqual(invitableRoles('team_member'), []);
  assert.deepEqual(invitableRoles('investor'), []);
});

test('strict single master repo lock & private repository metadata', () => {
  const privateRepo = toRepoMeta({
    id: 42,
    full_name: 'Acme-Corp/Private-App',
    private: true,
    default_branch: 'main',
    html_url: 'https://github.com/Acme-Corp/Private-App',
  });
  assert.equal(privateRepo.private, true);
  assert.equal(privateRepo.id, 42);

  const ws = { ...masterRepoFields(privateRepo, 777), github: { selectedRepo: privateRepo } };
  assert.deepEqual(getMasterRepo(ws), { id: '42', fullName: 'Acme-Corp/Private-App' });
  assert.equal(ws.masterRepoPrivate, true);
  assert.equal(ws.githubInstallationId, 777);
  assert.equal(matchesMasterRepo(ws, 42, 'acme-corp/private-app'), true);
  assert.equal(matchesMasterRepo(ws, 99, 'Acme-Corp/Private-App'), false);
  assert.equal(matchesMasterRepo(ws, 42, 'Acme-Corp/Other-Repo'), false);
  assert.equal(isFromMasterRepo(ws, { repoId: 42, repo: 'Acme-Corp/Private-App' }), true);
  assert.equal(isFromMasterRepo(ws, { repoId: 99, repo: 'Acme-Corp/Private-App' }), false);
});

test('global 1-repo-per-workspace lock, release on disconnect/delete, and strict webhook routing', () => {
  const repoLocks = new Map();
  const workspaces = new Map([
    ['wsA', { id: 'wsA', ...masterRepoFields(null, null) }],
    ['wsB', { id: 'wsB', ...masterRepoFields(null, null) }],
  ]);
  const feeds = new Map([
    ['wsA', []],
    ['wsB', []],
  ]);

  const claimRepo = (wsId, repo, installationId, uid) => {
    const repoId = String(repo.id);
    const existing = repoLocks.get(repoId);
    if (existing && existing.workspaceId !== wsId && workspaces.has(existing.workspaceId)) {
      throw new Error('This repository is already connected to another workspace. Each repository can only be linked to one workspace at a time.');
    }
    const ws = workspaces.get(wsId);
    const prev = getMasterRepo(ws);
    if (prev && prev.id !== repoId) {
      if (repoLocks.get(prev.id)?.workspaceId === wsId) repoLocks.delete(prev.id);
      feeds.set(wsId, []);
    }
    repoLocks.set(repoId, { workspaceId: wsId, repoFullName: repo.fullName, lockedByUid: uid });
    workspaces.set(wsId, { ...ws, ...masterRepoFields(repo, installationId) });
  };

  const releaseRepo = (wsId, deleteWs = false) => {
    const ws = workspaces.get(wsId);
    const prev = getMasterRepo(ws);
    if (prev && repoLocks.get(prev.id)?.workspaceId === wsId) repoLocks.delete(prev.id);
    if (deleteWs) {
      workspaces.delete(wsId);
      feeds.delete(wsId);
    } else {
      workspaces.set(wsId, { ...ws, ...masterRepoFields(null, null) });
      feeds.set(wsId, []);
    }
  };

  const routeWebhook = (repoId, repoFullName, eventId) => {
    const lock = repoLocks.get(String(repoId));
    if (!lock) return null;
    const ws = workspaces.get(lock.workspaceId);
    if (!ws || !matchesMasterRepo(ws, repoId, repoFullName)) return null;
    feeds.get(lock.workspaceId).push({ id: eventId, repoId, repo: repoFullName });
    return lock.workspaceId;
  };

  const repo1 = toRepoMeta({ id: 501, full_name: 'org/alpha', private: true, default_branch: 'main', html_url: 'https://github.com/org/alpha' });
  const repo2 = toRepoMeta({ id: 502, full_name: 'org/beta', private: false, default_branch: 'main', html_url: 'https://github.com/org/beta' });

  // 1. Workspace A claims repo1; Workspace B trying to claim repo1 must fail
  claimRepo('wsA', repo1, 9001, 'lead-1');
  assert.throws(() => claimRepo('wsB', repo1, 9001, 'lead-1'), /already connected to another workspace/);

  // 2. Webhook for repo1 routes ONLY to wsA; unlocked repo2 is ignored (never writes to wsA or wsB)
  assert.equal(routeWebhook(repo1.id, repo1.fullName, 'ev-1'), 'wsA');
  assert.equal(routeWebhook(repo2.id, repo2.fullName, 'ev-2'), null);
  assert.equal(feeds.get('wsA').length, 1);
  assert.equal(feeds.get('wsB').length, 0);

  // 3. Disconnecting wsA releases repo1 lock so wsB can claim it
  releaseRepo('wsA', false);
  assert.equal(repoLocks.has('501'), false);
  claimRepo('wsB', repo1, 9001, 'lead-1');
  assert.equal(routeWebhook(501, 'org/alpha', 'ev-3'), 'wsB');
  assert.equal(feeds.get('wsA').length, 0);
  assert.equal(feeds.get('wsB').length, 1);

  // 4. Deleting wsB releases repo1 lock so another workspace can claim it
  releaseRepo('wsB', true);
  assert.equal(repoLocks.has('501'), false);
  claimRepo('wsA', repo1, 9001, 'lead-1');
  assert.equal(repoLocks.get('501')?.workspaceId, 'wsA');
});

test('Phase 1 P0: incoming webhooks default to publishStatus=draft with full event provenance', () => {
  const repo = { fullName: 'acme/nexus', id: 309 };
  const prEvent = createSampleEvent(repo, 1);
  const { change: prChange } = normalizeGithubEvent(prEvent.event, prEvent.payload);
  const prSummary = heuristicTranslate(prChange);
  const prDoc = buildUpdateDoc(prChange, prSummary, { deliveryId: 'del-pr-1', observedAt: 1700000000000 });

  assert.equal(prDoc.publishStatus, 'draft');
  assert.equal(prDoc.sourceType, 'pr');
  assert.equal(prDoc.sourceNumber, prChange.pr.number);
  assert.equal(prDoc.sourceTitle, prChange.pr.title);
  assert.equal(prDoc.sourceUrl, prChange.pr.url);
  assert.equal(prDoc.observedAt, 1700000000000);
  assert.deepEqual(prDoc.draftSummary, prSummary);
  assert.equal(prDoc.publishedSummary, null);
  assert.equal(prDoc.publishedByUid, null);
  assert.equal(prDoc.publishedByName, null);
  assert.equal(prDoc.publishedAt, null);

  const pushEvent = createSampleEvent(repo, 0);
  const { change: pushChange } = normalizeGithubEvent(pushEvent.event, pushEvent.payload);
  const pushSummary = heuristicTranslate(pushChange);
  const pushDoc = buildUpdateDoc(pushChange, pushSummary, { deliveryId: 'del-push-1' });
  assert.equal(pushDoc.publishStatus, 'draft');
  assert.equal(pushDoc.sourceType, 'push');
  assert.equal(pushDoc.sourceNumber, null);
  assert.ok(pushDoc.sourceTitle.length > 0);
  assert.ok(typeof pushDoc.observedAt === 'number');
});

test('Phase 1 P0: PR #309 regression stays strictly grounded and never fabricates payment or date/time bugs', () => {
  const pr309 = {
    kind: 'pull_request_merged',
    repo: 'acme/nexus',
    branch: 'main',
    defaultBranch: 'main',
    pr: {
      number: 309,
      title: 'Fix stale Nexus approval regression assertions',
      body: 'Update stale expected payload assertions in the Nexus approval regression suite.',
      url: 'https://github.com/acme/nexus/pull/309',
      baseBranch: 'main',
      headBranch: 'fix/nexus-assertions',
    },
    commits: [{ sha: 'abc1234', message: 'Fix stale Nexus approval regression assertions' }],
    stats: {
      additions: 14,
      deletions: 12,
      filesChanged: 1,
      files: ['tests/nexus-approval.test.js'],
    },
  };

  assert.equal(classifyInternalChange(pr309), 'testing');
  const out = heuristicTranslate(pr309);
  assert.equal(out.impact, 'maintenance');
  assert.equal(out.hasSemanticWarning, false);
  assert.deepEqual(out.semanticWarnings, []);
  const combinedEn = [out.headline, ...out.bullets, ...out.detailedBreakdown].join(' ').toLowerCase();
  assert.doesNotMatch(combinedEn, /\b(payment|billing|checkout|refund|dates? and times?|timezone)\b/);
  const combinedAr = [out.ar.headline, ...out.ar.bullets, ...out.ar.detailedBreakdown].join(' ');
  assert.doesNotMatch(combinedAr, /(الدفع|المدفوعات|التواريخ|الأوقات)/);
});

test('Phase 1 P0: semantic mismatch detector flags unsupported claims and clears when grounded or edited', () => {
  const pr309 = {
    kind: 'pull_request_merged',
    repo: 'acme/nexus',
    branch: 'main',
    defaultBranch: 'main',
    pr: { number: 309, title: 'Fix stale Nexus approval regression assertions', body: '' },
    commits: [{ sha: 'abc1234', message: 'Fix stale Nexus approval regression assertions' }],
    stats: { files: ['tests/nexus-approval.test.js'] },
  };

  // Hallucinated AI output mentioning payment + date/time bugs with zero source evidence
  const hallucinated = coerceTranslation(
    {
      headline: 'We fixed an issue where customers had trouble completing a payment.',
      bullets: [
        'Resolved a checkout failure affecting card charges.',
        'Fixed a bug where some dates and times were showing incorrectly.',
        'Updated internal checks.',
      ],
      detailedBreakdown: ['Fixed payment completion and timezone display.'],
      headlineAr: 'أصلحنا مشكلة حيث واجه بعض العملاء صعوبة في إتمام الدفع.',
      bulletsAr: ['إصلاح الدفع', 'إصلاح التواريخ والأوقات', 'تحديث داخلي'],
      detailedBreakdownAr: ['إصلاح المدفوعات'],
      impact: 'fix',
      area: 'payments & checkout',
      risk: 'medium',
    },
    pr309,
  );

  assert.equal(hallucinated.hasSemanticWarning, true);
  const domains = hallucinated.semanticWarnings.map((w) => w.domain);
  assert.ok(domains.includes('payments'));
  assert.ok(domains.includes('checkout'));
  assert.ok(domains.includes('datetime'));

  // Editing the summary to remove unsupported claims clears the warning
  const cleaned = detectSemanticMismatch(
    {
      headline: 'We updated the automated tests for the Nexus approval flow — an internal testing improvement.',
      bullets: ['Updated stale regression assertions.', 'Only test files changed.', 'Nothing changes for customers.'],
    },
    pr309,
  );
  assert.equal(cleaned.hasSemanticWarning, false);
  assert.deepEqual(cleaned.semanticWarnings, []);

  // When the source PR actually mentions payments/Stripe, payment claims are grounded (no warning)
  const realPaymentPr = {
    kind: 'pull_request_merged',
    pr: { number: 310, title: 'Fix Stripe payment checkout retry', body: '' },
    commits: [{ sha: 'def5678', message: 'fix(billing): handle declined Stripe card payment' }],
    stats: { files: ['src/payments/checkout.js'] },
  };
  const groundedCheck = detectSemanticMismatch(
    {
      headline: 'We fixed an issue where customers had trouble completing a payment at checkout.',
      bullets: ['Fixed card payment retries.', 'Improved checkout reliability.', 'No extra steps needed.'],
    },
    realPaymentPr,
  );
  assert.equal(groundedCheck.hasSemanticWarning, false);
});

test('Phase 2: assertSimulationAllowed blocks production and defaults to disabled', () => {
  // Disabled by default
  assert.throws(() => assertSimulationAllowed({ allowSimulation: false, env: { NODE_ENV: 'development' } }), /Simulation is disabled/);
  // Strictly blocked in production even if allowSimulation is true
  assert.throws(() => assertSimulationAllowed({ allowSimulation: true, env: { NODE_ENV: 'production' } }), /disabled in production/);
  // Allowed in local emulator mode when explicitly enabled
  assert.doesNotThrow(() =>
    assertSimulationAllowed({ allowSimulation: true, env: { NODE_ENV: 'production', FUNCTIONS_EMULATOR: 'true' } }),
  );
  assert.doesNotThrow(() =>
    assertSimulationAllowed({ allowSimulation: true, env: { NODE_ENV: 'development' } }),
  );
});
