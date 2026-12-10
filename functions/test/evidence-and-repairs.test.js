import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildEvidenceBundle,
  evidenceBundleFromProjection,
  formatEvidenceForPrompt,
  projectPrEvidence,
  projectPublicationStatus,
} from '../src/shared/evidence.js';
import { applyExplanationRepairs, repairText } from '../src/shared/repairRules.js';
import { guardTranslations, hasProductionDeploymentEvidence } from '../src/shared/translator-core.js';
import { buildCachedPresetSwitchPatch, cachedPresetVersion } from '../src/shared/presetCache.js';
import { runAdaptiveCouncil, shouldAutoPublish } from '../src/ai/council.js';
import {
  enforceFallbackPublicationInvariant,
  isDeterministicFallbackReview,
  preservePublishedState,
} from '../src/publication.js';

// Fixtures ported verbatim from xinblack/devsync-registry-public (synthetic, public training data).
const readFixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const DGI_001 = readFixture('DGI-2026-001.json');
const { records } = readFixture('DGI-PR-REPAIRS-01.json');
const [handoff, returnFlow, merged, staging, preview, booking] = records;
const VARIANTS = ['owner', 'technical', 'changelog'];

const bundleFor = (record) => evidenceBundleFromProjection(projectPrEvidence(record.input));
const block = (headline, bullets = [], detailedBreakdown = []) => ({ headline, bullets, detailedBreakdown });

// ---- DGI-2026-001: feed / review / deployment are independent ------------------------------------------------------

test('DGI-2026-001: every fixture case projects independent labels and never triggers a publish', () => {
  assert.equal(DGI_001.scenario.councilAgentNotesPresent, false);
  for (const scenario of DGI_001.fixtureCases) {
    const { feedLabel, reviewLabel, deploymentLabel, publishAction } = projectPublicationStatus(scenario.input);
    assert.deepEqual({ feedLabel, reviewLabel, deploymentLabel, publishAction }, scenario.expected, scenario.id);
  }
});

test('DGI-2026-001: a deployment receipt for another revision never verifies the current one', () => {
  const base = { kind: 'pull_request_merged', after: 'rev-current', stats: { files: ['src/App.jsx'] } };
  const other = { ...base, deployment: { state: 'success', environment: 'production', sha: 'rev-other' } };
  const match = { ...base, deployment: { state: 'success', environment: 'production', sha: 'rev-current' } };
  assert.equal(hasProductionDeploymentEvidence(other), false);
  assert.equal(hasProductionDeploymentEvidence(match), true);
  assert.equal(buildEvidenceBundle(other).deployment, 'unverified');
  assert.equal(buildEvidenceBundle(match).deployment, 'production-verified');
});

test('DGI-2026-001: deterministic fallback is held as draft + needs_review even with Auto-Publish enabled', async () => {
  const change = {
    kind: 'pull_request_merged',
    repo: 'acme/web',
    branch: 'main',
    defaultBranch: 'main',
    after: 'abc1234def',
    pr: { number: 77, title: 'Add booking inbox' },
    commits: [{ sha: 'abc1234def', message: 'feat: add booking inbox', author: 'dev' }],
    stats: { additions: 120, deletions: 10, filesChanged: 4, files: ['src/pages/Inbox.jsx', 'src/lib/booking.js'] },
  };
  const aiConfig = { autoPublishCleanUpdates: true };
  // No API key configured -> deterministic fallback path, 0 model calls.
  const res = await runAdaptiveCouncil(change, { aiConfig, forceFullCouncil: true, env: {}, defaults: {} });
  assert.equal(res.councilReview.usedDeterministicFallback, true);
  assert.equal(res.councilReview.overallVerdict, 'needs_review');
  assert.equal(res.autoPublish, false);
  assert.equal(res.councilReview.evidenceBundle.generation, 'offline-fallback');
  assert.ok(Array.isArray(res.councilReview.repairsApplied));

  // shouldAutoPublish refuses fallback even if something upstream marked it "passed".
  const tampered = { ...res.councilReview, overallVerdict: 'passed', factCheckerFlags: 0 };
  assert.equal(isDeterministicFallbackReview(tampered), true);
  assert.equal(shouldAutoPublish({ councilReview: tampered, summary: {}, aiConfig }), false);
  const enforced = enforceFallbackPublicationInvariant({ councilReview: tampered, autoPublish: true });
  assert.equal(enforced.autoPublish, false);
  assert.equal(enforced.councilReview.overallVerdict, 'needs_review');

  // Accepts the explicit billingSource marker too, and leaves real council runs alone.
  assert.equal(isDeterministicFallbackReview({ billingSource: 'deterministic_fallback' }), true);
  const real = { overallVerdict: 'passed', billingSource: 'free_fallback', providerUsed: 'openrouter' };
  assert.deepEqual(enforceFallbackPublicationInvariant({ councilReview: real, autoPublish: true }), {
    councilReview: real,
    autoPublish: true,
  });
});

test('DGI-2026-001: "review did not finish" never unpublishes an already-published update', () => {
  const payload = { summary: { headline: 'x' }, publishStatus: 'draft', publishedSummary: null, publishedByUid: null };
  const kept = preservePublishedState(payload, { publishStatus: 'published', publishedSummary: { headline: 'live' } });
  assert.equal('publishStatus' in kept, false);
  assert.equal('publishedSummary' in kept, false);
  assert.equal('publishedByUid' in kept, false);
  assert.deepEqual(kept.summary, { headline: 'x' });
  assert.equal(preservePublishedState(payload, { publishStatus: 'draft' }), payload);
  assert.equal(preservePublishedState(payload, null), payload);
});

// ---- DGI-PR-REPAIRS-01: receipt ladder (port of tests/check-pr-explanation-evidence.mjs) ---------------------------

test('PR repairs: every fixture projects to its labelled gates and expected effects', () => {
  assert.equal(new Set(records.map(({ id }) => id)).size, 6);
  for (const record of records) {
    const state = projectPrEvidence(record.input);
    assert.ok(state, record.id);
    assert.equal(state.authority, 'preview-only');
    for (const key of ['pr', 'deployment', 'migration', 'feed']) assert.equal(state[key], record.labels[key], `${record.id}.${key}`);
    for (const effect of record.input.expectedEffects) assert.ok(state.effects.includes(effect), `${record.id} ${effect}`);
  }
});

test('PR repairs: child commits never borrow sibling or whole-PR effects', () => {
  assert.deepEqual(projectPrEvidence({ ...handoff.input, evidence: merged.input.evidence }).effects, ['handoff-single-navigation']);
  assert.deepEqual(projectPrEvidence({ ...returnFlow.input, evidence: merged.input.evidence }).effects, ['return-to-selected-design']);
});

test('PR repairs: rollup dedupes, rejects outsider/older-revision evidence; preview != production', () => {
  const input = structuredClone(merged.input);
  input.evidence.push({ ...input.evidence[0], revision: 'example-outsider', effect: 'invented-claim' });
  input.evidence.push({ ...input.evidence[0], prId: 'example-other-pr', effect: 'invented-claim' });
  assert.deepEqual(projectPrEvidence(input).effects, input.expectedEffects);
  assert.equal(projectPrEvidence(input).deployment, 'unverified');
  assert.equal(projectPrEvidence(preview.input).deployment, 'preview-verified');
  const changed = structuredClone(preview.input);
  changed.evidence[2].environment = 'production';
  assert.equal(projectPrEvidence(changed).deployment, 'production-verified');
});

test('PR repairs: staging SQL is not a production migration; every expected receipt must match', () => {
  const input = structuredClone(staging.input);
  input.expectedMigrationIds = ['example-live-1', 'example-live-2'];
  const receipt = { kind: 'migration-execution', prId: input.prId, revision: input.releaseRevision, environment: 'production', state: 'succeeded', migrationId: 'example-live-1' };
  assert.equal(projectPrEvidence(input).migration, 'staging-guard-only');
  input.evidence.push(receipt, { ...receipt, migrationId: 'example-live-2', revision: 'example-old-r' });
  assert.equal(projectPrEvidence(input).migration, 'staging-guard-only');
  input.evidence.push({ ...receipt, migrationId: 'example-live-2' });
  assert.equal(projectPrEvidence(input).migration, 'production-verified');
  assert.equal(projectPrEvidence({ scope: 'child-commit' }), null);
});

// ---- Deterministic repair rules -----------------------------------------------------------------------------------

test('Repairs: all 18 curated variants + 6 style copies pass through untouched (no false positives)', () => {
  for (const record of records) {
    const bundle = bundleFor(record);
    for (const mode of VARIANTS) {
      const { text, repairs } = repairText(record.copy[mode], 'en', bundle);
      assert.equal(text, record.copy[mode], `${record.id}/${mode}`);
      assert.deepEqual(repairs, [], `${record.id}/${mode}`);
    }
    for (const [style, copy] of Object.entries(record.styleCopy || {})) {
      assert.deepEqual(repairText(copy, 'en', bundle).repairs, [], `${record.id}/${style}`);
    }
  }
});

// One violating sentence per release/migration/fallback anti-claim code; the record's own regex must stop matching.
const VIOLATIONS = [
  [handoff, 'NO_UNPROVEN_RELEASE', 'The handoff fix is now live in production and has been deployed.'],
  [merged, 'NO_SHIPPED_WITHOUT_PROOF', 'Shipped: the sign-in fix is live for customers and released to all users.'],
  [merged, 'NO_STAGING_MIGRATION_PROMOTION', 'The database migrated; production schema updated after we applied migration 12.'],
  [staging, 'NO_PRODUCTION_MIGRATION', 'Production migration applied and we updated production database tables.'],
  [preview, 'NO_LIVE_FROM_PREVIEW', 'Production verified and already live for customers.'],
  [booking, 'NO_FALLBACK_PROMOTION', 'Council verified: review completed and published to clients, released to all users.'],
];

for (const [record, code, sentence] of VIOLATIONS) {
  test(`Repairs: ${record.id} ${code} overclaim is repaired deterministically`, () => {
    const anti = record.antiClaims.find((a) => a.code === code);
    assert.ok(anti, code);
    const re = new RegExp(anti.pattern, 'i');
    assert.ok(re.test(sentence), 'violation sentence must trip the fixture anti-claim');
    const { text, repairs } = repairText(sentence, 'en', bundleFor(record));
    assert.equal(re.test(text), false, `still overclaims: ${text}`);
    assert.ok(repairs.length > 0);
    for (const r of repairs) assert.ok(r.ruleId && r.before && r.after && r.reason);
    assert.equal(repairText(text, 'en', bundleFor(record)).repairs.length, 0, 'repairs must be idempotent');
  });
}

test('Repairs: FR and AR phrasings are repaired with language-correct replacements', () => {
  const bundle = buildEvidenceBundle({ kind: 'pull_request_merged', after: 'r1', stats: { files: ['src/a.js'] } });
  const out = applyExplanationRepairs(
    {
      en: block('Booking inbox has been shipped to all users'),
      fr: block('La boîte est maintenant livrée aux clients', ['La migration a été appliquée en production.']),
      ar: block('الميزة متاحة الآن لجميع العملاء', ['تم تطبيق الترحيل بنجاح.']),
    },
    bundle,
  );
  assert.match(out.translations.en.headline, /merged into the codebase \(production deployment unverified\)/);
  assert.match(out.translations.fr.headline, /fusionné dans le code/);
  assert.doesNotMatch(out.translations.fr.headline, /livrée aux clients/);
  assert.match(out.translations.fr.bullets[0], /migration préparée/);
  assert.match(out.translations.ar.headline, /تم دمجه في الشيفرة/);
  assert.match(out.translations.ar.bullets[0], /تم تجهيز الترحيل/);
  const langs = new Set(out.repairsApplied.map((r) => r.lang));
  assert.deepEqual([...langs].sort(), ['ar', 'en', 'fr']);
});

test('Repairs: open PR "merged" claims and evidence-verified claims', () => {
  const open = buildEvidenceBundle({ kind: 'pull_request_opened', after: 'r2', pr: { number: 9 }, stats: { files: ['src/a.js'] } });
  assert.equal(open.prState, 'open');
  assert.ok(open.missingEvidenceMarkers.includes('merge_receipt'));
  const { text } = repairText('The fix has been merged into main and is now live.', 'en', open);
  assert.doesNotMatch(text, /merged into main/);
  assert.match(text, /proposed in an open pull request/);

  // With a matching production receipt, live wording is allowed.
  const deployed = buildEvidenceBundle({
    kind: 'pull_request_merged',
    after: 'r3',
    stats: { files: ['src/a.js'] },
    deployment: { state: 'success', environment: 'production', sha: 'r3' },
  });
  assert.deepEqual(repairText('The new inbox is now live for customers.', 'en', deployed).repairs, []);
});

// ---- Evidence bundle + prompt -------------------------------------------------------------------------------------

test('Evidence bundle: migration files, test-only changes and prompt block', () => {
  const mig = buildEvidenceBundle({
    kind: 'push',
    branch: 'main',
    defaultBranch: 'main',
    after: 'abcdef0',
    commits: [{ sha: 'abcdef0', message: 'feat: add prefs table\n\nbody' }],
    stats: { filesChanged: 2, files: ['migrations/004_prefs.sql', 'src/prefs.js'] },
  });
  assert.equal(mig.hasMigrationFiles, true);
  assert.equal(mig.hasMigrationExecutionEvidence, false);
  assert.equal(mig.migration, 'files-only');
  assert.deepEqual(mig.commits, [{ sha: 'abcdef0', subject: 'feat: add prefs table' }]);
  assert.ok(mig.missingEvidenceMarkers.includes('migration_execution_receipt'));
  assert.ok(mig.missingEvidenceMarkers.includes('deployment_receipt'));

  const tests = buildEvidenceBundle({ kind: 'push', stats: { files: ['src/__tests__/a.test.js', '.github/workflows/ci.yml'] } });
  assert.equal(tests.testOnlyChange, true);
  assert.ok(tests.unverifiedClaimsToAvoid.some((c) => /tests\/CI/.test(c)));

  const prompt = formatEvidenceForPrompt(mig);
  assert.match(prompt, /EVIDENCE BUNDLE/);
  assert.match(prompt, /Verified facts:/);
  assert.match(prompt, /Unverified claims to avoid:/);
});

// ---- Council integration: evidence reaches Calls 1 & 2, repairs run after Call 3 ----------------------------------

test('Council: Drafter + Critics receive the evidence bundle; post-Call-3 repairs recorded at 0 extra calls', async () => {
  const change = {
    kind: 'pull_request_merged',
    repo: 'acme/web',
    branch: 'main',
    defaultBranch: 'main',
    after: 'f00dbabe',
    pr: { number: 88, title: 'Add booking inbox and limited drops' },
    commits: [{ sha: 'f00dbabe', message: 'feat: booking inbox', author: 'dev' }],
    stats: { additions: 200, deletions: 20, filesChanged: 5, files: ['src/pages/Inbox.jsx', 'src/lib/drops.js'] },
  };
  const prompts = {};
  let calls = 0;
  const overclaim = block('Booking inbox has been shipped to all users', [
    'Staff can manage drops.',
    'Released to all users today.',
    'Inbox groups requests.',
  ]);
  const mockInvoke = async ({ role, userPrompt }) => {
    calls += 1;
    prompts[role] = userPrompt;
    if (role === 'drafter') return { ...overclaim, impact: 'feature', area: 'Bookings', risk: 'low' };
    if (role === 'critics') return { critics: [{ role: 'factChecker', status: 'pass', confidence: 90, note: 'Checked inbox files.' }] };
    return {
      ...overclaim,
      impact: 'feature',
      area: 'Bookings',
      risk: 'low',
      revisionsMade: ['Tightened wording.'],
      editorNote: 'Finalized.',
      translations: { en: overclaim, fr: block('La boîte est livrée aux clients'), ar: block('الميزة متاحة الآن لجميع العملاء') },
    };
  };
  const res = await runAdaptiveCouncil(change, { forceFullCouncil: true, defaults: { mockInvoke, openrouterApiKey: 'k' } });

  assert.equal(calls, 3, 'repairs must not add LLM calls');
  for (const role of ['drafter', 'critics']) {
    assert.match(prompts[role], /EVIDENCE BUNDLE/);
    assert.match(prompts[role], /Pull request #88 was merged/);
    assert.match(prompts[role], /Do not say the change is live, shipped/);
  }
  assert.doesNotMatch(res.translations.en.headline, /shipped to all users/i);
  assert.doesNotMatch(res.translations.en.bullets.join(' '), /released to all users/i);
  const ids = new Set(res.councilReview.repairsApplied.map((r) => r.ruleId));
  assert.ok(ids.has('unverified_release_claim'));
  assert.equal(res.councilReview.evidenceBundle.codeState, 'merged');
  assert.ok(res.councilReview.revisionsMade.some((r) => /Deterministic repairs applied/.test(r)));
});

test('guardTranslations: existing guardrails still fire first, repairs layer on top', () => {
  const change = { kind: 'pull_request_merged', after: 'x', stats: { files: ['migrations/1.sql'] } };
  const out = guardTranslations({ en: block('Prefs are now live', ['Database has been migrated.']), fr: block('A'), ar: block('أ') }, change);
  assert.ok(out.evidenceGuardrailsApplied.includes('merged_not_live'));
  assert.ok(out.evidenceGuardrailsApplied.includes('migration_not_executed'));
  assert.match(out.translations.en.headline, /production deployment unverified/);
});

// ---- Zero-cost audience switching ---------------------------------------------------------------------------------

test('Preset cache: cached audience views swap with 0 model calls and keep manual edits', () => {
  const t = (h) => ({ en: block(h), fr: block(h), ar: block(h) });
  const update = {
    preset: 'detailed_brief',
    publishStatus: 'draft',
    draftSummary: { headline: 'Edited by hand', preset: 'detailed_brief' },
    translations: t('Edited by hand'),
    presetVersions: {
      detailed_brief: { summary: { headline: 'AI detailed' }, translations: t('AI detailed') },
      executive_brief: { summary: { headline: 'AI exec' }, translations: t('AI exec') },
    },
  };
  assert.equal(cachedPresetVersion(update, 'client_friendly'), null, 'uncached preset requires a model call');
  const patch = buildCachedPresetSwitchPatch(update, 'executive_brief', 1);
  assert.equal(patch.summary.headline, 'AI exec');
  assert.equal(patch.preset, 'executive_brief');
  assert.equal(patch.presetVersions.detailed_brief.summary.headline, 'Edited by hand', 'manual edit snapshotted');
  assert.equal('publishedSummary' in patch, false, 'draft stays draft');

  const published = buildCachedPresetSwitchPatch({ ...update, publishStatus: 'published' }, 'executive_brief');
  assert.equal(published.publishedSummary.headline, 'AI exec');
});
