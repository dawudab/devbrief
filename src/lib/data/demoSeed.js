import { createSampleEvent } from '@shared/sample-events.js';
import { normalizeGithubEvent, buildUpdateDoc } from '@shared/github-events.js';
import { heuristicTranslate } from '@shared/translator-core.js';
import { buildEvidenceBundle } from '@shared/evidence.js';
import { generateId } from './ids';
import { DEMO_DEV_WORKSPACE_ID } from './demoIds';

export const DEMO_PERSONAS = {
  owner: {
    uid: 'demo-owner',
    displayName: 'Sarah Lee',
    email: 'sarah@acmecoffee.example.com',
    whatsapp: '+14155550101',
    title: 'Founder & CEO',
    photoURL: null,
    isAnonymous: false,
    roleHint: 'owner',
  },
  lead_dev: {
    uid: 'demo-lead-dev',
    displayName: 'Alex Rivera',
    email: 'alex@acmecoffee.example.com',
    whatsapp: '+14155550102',
    title: 'Lead Developer',
    photoURL: null,
    isAnonymous: false,
    roleHint: 'lead_dev',
  },
  developer: {
    uid: 'demo-dev',
    displayName: 'Maya Patel',
    email: 'maya@acmecoffee.example.com',
    whatsapp: '+14155550103',
    title: 'Full-Stack Engineer',
    photoURL: null,
    isAnonymous: false,
    roleHint: 'developer',
  },
  team_member: {
    uid: 'demo-team',
    displayName: 'Jordan Kim',
    email: 'jordan@acmecoffee.example.com',
    whatsapp: '+14155550104',
    title: 'Head of Operations',
    photoURL: null,
    isAnonymous: false,
    roleHint: 'team_member',
  },
  investor: {
    uid: 'demo-investor',
    displayName: 'Marcus Vance',
    email: 'marcus@vanceventures.example.com',
    whatsapp: '+14155550105',
    title: 'Seed Partner',
    photoURL: null,
    isAnonymous: false,
    roleHint: 'investor',
  },
};

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function workspaceDoc({ name, inviteCode, repo, links, businessProfile, now }) {
  const members = {};
  const profiles = {};
  for (const [role, p] of Object.entries(DEMO_PERSONAS)) {
    members[p.uid] = role;
    profiles[p.uid] = {
      name: p.displayName,
      title: p.title,
      whatsapp: p.whatsapp,
      email: p.email,
    };
  }
  return {
    name,
    ownerId: DEMO_PERSONAS.owner.uid,
    plan: 'free',
    members,
    profiles,
    inviteCode,
    businessProfile: businessProfile || { tagline: '', industry: '' },
    workspaceLinks: links || { productionUrl: '', stagingUrl: '', designUrl: '' },
    aiConfig: { autoPublishCleanUpdates: false, defaultPreset: 'detailed_brief', roleModels: {} },
    deletionRequest: null,
    ticketCounter: 0,
    createdAt: now - 30 * DAY,
    masterRepoId: String(repo.id),
    masterRepoFullName: repo.fullName,
    github: {
      installationId: `demo-${Math.floor(Math.random() * 1e6)}`,
      account: { login: repo.fullName.split('/')[0], type: 'Organization' },
      repos: [repo],
      selectedRepo: repo,
      status: 'connected',
      connectedAt: now - 29 * DAY,
    },
  };
}

function seedMembers(docs, wsId, now) {
  const presenceOffsets = {
    owner: { isOnline: true, lastSeen: now - 15_000 },
    lead_dev: { isOnline: true, lastSeen: now - 20_000 },
    developer: { isOnline: true, lastSeen: now - 30_000 },
    team_member: { isOnline: false, lastSeen: now - 18 * MIN },
    investor: { isOnline: false, lastSeen: now - 4 * HOUR },
  };
  for (const [role, p] of Object.entries(DEMO_PERSONAS)) {
    const pres = presenceOffsets[role] || { isOnline: false, lastSeen: now - HOUR };
    docs[`workspaces/${wsId}/members/${p.uid}`] = {
      role,
      displayName: p.displayName,
      joinedAt: now - 28 * DAY,
      isOnline: pres.isOnline,
      lastSeen: pres.lastSeen,
    };
  }
}

function buildDemoTranslations(summary) {
  const en = {
    headline: summary.headline,
    bullets: summary.bullets || [],
    detailedBreakdown: summary.detailedBreakdown || summary.bullets || [],
  };
  const ar = summary.ar || {
    headline: summary.headline,
    bullets: summary.bullets || [],
    detailedBreakdown: summary.detailedBreakdown || summary.bullets || [],
  };
  const frHeadlineMap = {
    feature: 'Nouvelle fonctionnalité livrée',
    fix: 'Correctif déployé',
    improvement: 'Amélioration déployée',
    security: 'Renforcement de la sécurité',
    maintenance: 'Mise à jour de maintenance',
  };
  const frPrefix = frHeadlineMap[summary.impact] || 'Mise à jour produit';
  const fr = {
    headline: `${frPrefix} : ${summary.area || 'application'} — ${summary.headline}`,
    bullets: (summary.bullets || []).map((b, idx) =>
      idx === 0
        ? `Changement vérifié : ${b}`
        : idx === 1
          ? `Impact client : ${b}`
          : `Qualité et suivi : ${b}`,
    ),
    detailedBreakdown: (summary.detailedBreakdown || summary.bullets || []).map(
      (item, idx) => `Point ${idx + 1} : ${item}`,
    ),
  };
  return { en, fr, ar };
}

function buildDemoCouncilReview(change, isPublished, atMs, i) {
  const tier = !isPublished ? 'full' : change.kind === 'pull_request_merged' || i % 3 !== 0 ? 'full' : 'light';
  const isClean = isPublished;
  const filesCount = change.stats?.filesChanged || change.stats?.files?.length || 2;
  const firstFile = change.stats?.files?.[0] || 'storefront module';
  const baseAgents = [
    {
      role: 'factChecker',
      status: isClean ? 'pass' : 'flag',
      confidence: isClean ? 96 : 64,
      note: isClean
        ? `Verified ${filesCount} changed file(s) including ${firstFile}; no fabricated bug fixes or unverified live claims.`
        : `Flagged 1 claim in ${firstFile} that needs manual confirmation against the commit diff before publishing.`,
      issues: isClean ? [] : ['One detail should be double-checked against the latest commit diff before publishing.'],
      suggestions: isClean ? ['Every claim matches the committed files and PR scope.'] : ['Confirm scope wording or click Run Full Council.'],
      provider: 'openrouter',
      model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
      providerUsed: 'openrouter',
      modelUsed: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    },
    {
      role: 'clarity',
      status: 'pass',
      confidence: 94,
      note: 'Removed technical jargon so non-technical owners can scan the customer impact in seconds.',
      issues: [],
      suggestions: [],
      provider: 'openrouter',
      model: 'google/gemma-4-26b-a4b-it:free',
      providerUsed: 'openrouter',
      modelUsed: 'google/gemma-4-26b-a4b-it:free',
    },
    {
      role: 'antiMonotony',
      status: isClean && i % 4 === 0 ? 'revise' : 'pass',
      confidence: 92,
      note: 'Compared against the last 8 workspace updates; headline opening and bullet cadence are distinct.',
      issues: [],
      suggestions: ['Varied headline phrasing from the previous 8 workspace updates.'],
      provider: 'openrouter',
      model: 'nvidia/nemotron-3.5-lightning:free',
      providerUsed: 'openrouter',
      modelUsed: 'nvidia/nemotron-3.5-lightning:free',
    },
  ];
  if (tier === 'full') {
    baseAgents.push(
      {
        role: 'businessImpact',
        status: 'pass',
        confidence: 95,
        note: 'Framed the update around concrete customer experience and conversion reliability rather than internal code steps.',
        issues: [],
        suggestions: [],
        provider: 'openrouter',
        model: 'google/gemma-4-26b-a4b-it:free',
        providerUsed: 'openrouter',
        modelUsed: 'google/gemma-4-26b-a4b-it:free',
      },
      {
        role: 'redactor',
        status: 'pass',
        confidence: 98,
        note: 'Confirmed zero internal file paths, collection names, secrets, or stack traces appear in client prose.',
        issues: [],
        suggestions: [],
        provider: 'openrouter',
        model: 'nvidia/nemotron-3.5-lightning:free',
        providerUsed: 'openrouter',
        modelUsed: 'nvidia/nemotron-3.5-lightning:free',
      },
    );
  }
  const revisionsMade = isClean
    ? [
        'Replaced developer commit phrasing with plain-language customer outcomes.',
        'Removed internal file references and tightened bullets for mobile scanning.',
      ]
    : ['Held draft for developer confirmation on scope wording before publishing to client.'];

  baseAgents.push({
    role: 'leadEditor',
    status: 'pass',
    confidence: isClean ? 95 : 78,
    note: isClean
      ? `Synthesized verified EN, FR, and AR brief across ${filesCount} changed file(s).`
      : 'Synthesized draft brief and flagged scope detail for developer review.',
    revisionsMade,
    issues: [],
    suggestions: revisionsMade,
    provider: 'openrouter',
    model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    providerUsed: 'openrouter',
    modelUsed: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  });

  const dynamicScore = isClean ? (tier === 'full' ? 94 + (i % 3) : 91 + (i % 4)) : 68;
  return {
    tier,
    preset: 'detailed_brief',
    overallVerdict: isClean ? 'passed' : 'needs_review',
    confidence: dynamicScore,
    revisionLoops: !isClean ? 1 : i % 5 === 0 ? 1 : 0,
    factCheckerFlags: isClean ? 0 : 1,
    billingSource: 'free_fallback',
    providerUsed: 'openrouter',
    revisionsMade,
    agents: baseAgents,
    totalDurationMs: tier === 'light' ? 680 : 1490,
    generatedAt: atMs + 2000,
  };
}

function seedUpdates(docs, wsId, repo, scenarioIdx, now) {
  const ids = [];
  scenarioIdx.forEach(([idx, ago, approval = 'pending', publishStatus = 'published'], i) => {
    const at = new Date(now - ago);
    const { event, payload } = createSampleEvent(repo, idx, at);
    const { change } = normalizeGithubEvent(event, payload);
    if (change.kind === 'push' && change.stats.additions == null) {
      change.stats.additions = 12 + i * 23;
      change.stats.deletions = 3 + i * 7;
    }
    const id = generateId();
    const deliveryId = crypto.randomUUID();
    const rawSummary = heuristicTranslate(change);
    const translations = buildDemoTranslations(rawSummary);
    const summary = {
      ...rawSummary,
      fr: translations.fr,
      ar: translations.ar,
      translations,
      preset: 'detailed_brief',
      source: 'council',
      reviewed: true,
    };
    const isPublished = publishStatus === 'published';
    const councilReview = buildDemoCouncilReview(change, isPublished, at.getTime(), i);
    docs[`workspaces/${wsId}/updates/${id}`] = {
      ...buildUpdateDoc(change, summary, { deliveryId, observedAt: at.getTime(), publishStatus }),
      translations,
      councilReview,
      publishedByUid: isPublished ? (i % 2 === 0 ? 'system:council' : DEMO_PERSONAS.lead_dev.uid) : null,
      publishedByName: isPublished ? (i % 2 === 0 ? 'DevBrief Council' : DEMO_PERSONAS.lead_dev.displayName) : null,
      publishedAt: isPublished ? at.getTime() + 5 * MIN : null,
      approvalStatus: approval,
      approvedBy: approval === 'approved' ? { uid: DEMO_PERSONAS.owner.uid, name: DEMO_PERSONAS.owner.displayName } : null,
      approvedAt: approval === 'approved' ? at.getTime() + 15 * MIN : null,
      approvalNote: approval === 'changes_requested' ? 'Can we make the button label a bit larger on mobile?' : null,
      createdAt: at.getTime(),
    };
    docs[`workspaces/${wsId}/webhookLogs/${generateId()}`] = {
      event,
      action: payload.action || null,
      deliveryId,
      status: 'processed',
      message: `Translated ${change.commits.length} commit(s) on ${change.branch}`,
      repo: repo.fullName,
      durationMs: 600 + Math.floor(Math.random() * 900),
      receivedAt: at.getTime(),
    };
    ids.push({ id, change, at: at.getTime(), isPublished });
  });
  return ids;
}

function comment(docs, wsId, updateId, persona, role, text, at, parentId = null) {
  const id = generateId();
  docs[`workspaces/${wsId}/updates/${updateId}/comments/${id}`] = {
    text,
    parentId,
    authorId: persona.uid,
    authorName: persona.displayName,
    authorPhoto: null,
    authorRole: role,
    createdAt: at,
  };
  docs[`workspaces/${wsId}/updates/${updateId}`].commentCount += 1;
  return id;
}

function ticket(docs, wsId, data) {
  const ws = docs[`workspaces/${wsId}`];
  ws.ticketCounter += 1;
  const id = generateId();
  docs[`workspaces/${wsId}/tickets/${id}`] = {
    number: ws.ticketCounter,
    kind: data.kind || 'change_request',
    milestoneId: data.milestoneId || null,
    linkedCommit: null,
    createdBy: data.createdBy || { uid: DEMO_PERSONAS.owner.uid, name: DEMO_PERSONAS.owner.displayName },
    activity: [{ type: 'created', by: (data.createdBy || DEMO_PERSONAS.owner).name || DEMO_PERSONAS.owner.displayName, at: data.createdAt }],
    updatedAt: data.createdAt,
    ...data,
  };
  return id;
}

/**
 * Rich 3-call Council Review on every draft: evidence bundle + deterministic repairs; the newest draft passes at 94%.
 */
function enrichDraftReviews(docs, wsId, updates) {
  const drafts = updates.filter((u) => !u.isPublished);
  drafts.forEach((u, i) => {
    const path = `workspaces/${wsId}/updates/${u.id}`;
    const review = docs[path].councilReview;
    const evidenceBundle = buildEvidenceBundle(u.change);
    const repairsApplied = [
      {
        ruleId: 'unverified_release_claim',
        lang: 'en',
        before: 'is now live for all customers',
        after: 'is merged; production rollout is not yet verified',
        reason: 'No deployment receipt in the evidence bundle.',
      },
    ];
    docs[path].councilReview =
      i === drafts.length - 1
        ? {
            ...review,
            overallVerdict: 'passed',
            confidence: 94,
            factCheckerFlags: 0,
            agents: review.agents.map((a) => ({ ...a, status: a.status === 'flag' ? 'pass' : a.status, confidence: Math.max(a.confidence, 92) })),
            revisionsMade: [
              'Replaced “live for all customers” with merge-only wording (no deploy receipt).',
              'Rewrote technical names into the customer outcome the owner cares about.',
            ],
            evidenceBundle,
            repairsApplied,
          }
        : { ...review, evidenceBundle, repairsApplied };
  });
}

/** Workspace-scoped BYOK sample (masked metadata only — no real keys) shared with the workspace. */
function seedSampleByok(docs, wsId, uid, now) {
  docs[`workspaces/${wsId}/memberAiPrefs/${uid}`] = {
    uid,
    workspaceId: wsId,
    roleModels: {},
    configuredProviders: {
      openrouter: { masked: 'sk-or-...9f2c', updatedAt: now - 3 * DAY },
      gemini: { masked: 'AIz...q81T', updatedAt: now - 2 * DAY },
    },
    shareWithWorkspace: true,
    updatedAt: now - 2 * DAY,
  };
}

// ---- Developer workspace: the demo user (Sarah) is a Lead Dev here, so the Sandbox shows drafts, the full Council
// Review, Style Presets and workspace-scoped BYOK — while Acme Coffee shows the same person the Owner experience.
const DEV_WS_CLIENT = { uid: 'demo-core-client', name: 'Priya Shah', title: 'VP Product, Northwind Retail', email: 'priya@northwind.example.com' };
const DEV_WS_MEMBERS = {
  [DEMO_PERSONAS.owner.uid]: { role: 'lead_dev', title: 'Founder · Technical Lead' },
  [DEMO_PERSONAS.lead_dev.uid]: { role: 'lead_dev', title: 'Lead Developer' },
  [DEMO_PERSONAS.developer.uid]: { role: 'developer', title: 'Backend Engineer' },
};

function seedDeveloperWorkspace(docs, now) {
  const wsId = DEMO_DEV_WORKSPACE_ID;
  const repo = { id: 303, fullName: 'northwind/core-api', private: true, defaultBranch: 'main', htmlUrl: 'https://github.com/northwind/core-api' };
  const base = workspaceDoc({
    name: 'Core API & Checkout Platform',
    inviteCode: 'CORE-4410',
    repo,
    businessProfile: { tagline: 'Payments, checkout and order APIs for Northwind Retail', industry: 'E-commerce' },
    links: {
      productionUrl: 'https://shop.northwind.example.com',
      stagingUrl: 'https://staging.northwind.example.com',
      designUrl: '',
    },
    now,
  });
  const members = { [DEV_WS_CLIENT.uid]: 'owner' };
  const profiles = { [DEV_WS_CLIENT.uid]: { name: DEV_WS_CLIENT.name, title: DEV_WS_CLIENT.title, whatsapp: '', email: DEV_WS_CLIENT.email } };
  for (const p of Object.values(DEMO_PERSONAS)) {
    const m = DEV_WS_MEMBERS[p.uid];
    if (!m) continue;
    members[p.uid] = m.role;
    profiles[p.uid] = { name: p.displayName, title: m.title, whatsapp: p.whatsapp, email: p.email };
  }
  docs[`workspaces/${wsId}`] = {
    ...base,
    ownerId: DEV_WS_CLIENT.uid,
    plan: 'studio',
    members,
    profiles,
    aiConfig: { autoPublishCleanUpdates: false, defaultPreset: 'executive_brief', roleModels: {} },
  };
  for (const [uid, role] of Object.entries(members)) {
    docs[`workspaces/${wsId}/members/${uid}`] = {
      role,
      displayName: profiles[uid].name,
      joinedAt: now - 21 * DAY,
      isOnline: uid !== DEV_WS_CLIENT.uid,
      lastSeen: now - (uid === DEV_WS_CLIENT.uid ? 3 * HOUR : 40_000),
    };
  }

  const updates = seedUpdates(docs, wsId, repo, [
    [0, 6 * DAY, 'approved'],
    [3, 4 * DAY, 'approved'],
    [5, 2 * DAY, 'approved'],
    [1, 9 * HOUR, 'pending', 'published'],
    [4, 40 * MIN, 'pending', 'draft'],
    [2, 12 * MIN, 'pending', 'draft'],
  ], now);

  enrichDraftReviews(docs, wsId, updates);

  seedSampleByok(docs, wsId, DEMO_PERSONAS.owner.uid, now);

  ticket(docs, wsId, {
    title: 'Show order status on the confirmation page',
    description: 'Customers ask support whether their order went through — show the status right after checkout.',
    priority: 'high',
    kind: 'change_request',
    status: 'in_progress',
    createdBy: { uid: DEV_WS_CLIENT.uid, name: DEV_WS_CLIENT.name },
    createdAt: now - 26 * HOUR,
  });
}

export function buildDemoSeed() {
  const now = Date.now();
  const docs = {};
  const { owner, lead_dev: leadDev, team_member: team, developer } = DEMO_PERSONAS;

  const acmeRepo = { id: 101, fullName: 'acme-coffee/storefront', private: true, defaultBranch: 'main', htmlUrl: 'https://github.com/acme-coffee/storefront' };
  docs['workspaces/demo-acme'] = workspaceDoc({
    name: 'Acme Coffee Co.',
    inviteCode: 'ACME-2024',
    repo: acmeRepo,
    businessProfile: { tagline: 'Small-batch roastery & online storefront', industry: 'Food & Beverage' },
    links: {
      productionUrl: 'https://acmecoffee.example.com',
      stagingUrl: 'https://staging.acmecoffee.example.com',
      designUrl: 'https://figma.com/file/acme-storefront',
    },
    now,
  });
  seedMembers(docs, 'demo-acme', now);

  const acme = seedUpdates(docs, 'demo-acme', acmeRepo, [
    [5, 19 * DAY, 'approved'],
    [6, 17 * DAY, 'approved'],
    [4, 15 * DAY, 'approved'],
    [7, 13 * DAY, 'approved'],
    [2, 11 * DAY, 'approved'],
    [0, 9 * DAY, 'approved'],
    [3, 8 * DAY, 'approved'],
    [1, 7 * DAY, 'approved'],
    [6, 6 * DAY, 'approved'],
    [5, 5 * DAY, 'approved'],
    [4, 4 * DAY, 'approved'],
    [7, 3 * DAY, 'approved'],
    [5, 2 * DAY, 'approved'],
    [2, 26 * HOUR, 'changes_requested'],
    [3, 5 * HOUR, 'approved'],
    [1, 2 * HOUR, 'pending', 'published'],
    [0, 25 * MIN, 'pending', 'published'],
    [7, 10 * MIN, 'pending', 'draft'],
  ], now);

  // Shared project for both demo personas: Owner (Sarah) and Lead Dev (Alex) see the same draft, feed and requests.
  enrichDraftReviews(docs, 'demo-acme', acme);
  seedSampleByok(docs, 'demo-acme', leadDev.uid, now);

  const latest = acme[acme.length - 2];
  docs[`workspaces/demo-acme/updates/${latest.id}`].reactions = { '🚀': [owner.uid], '👍': [leadDev.uid, team.uid] };
  const c1 = comment(docs, 'demo-acme', latest.id, owner, 'owner', 'Amazing — a few customers emailed about this last week. Is it live for everyone now?', now - 18 * MIN);
  comment(docs, 'demo-acme', latest.id, leadDev, 'lead_dev', 'Yes! It shipped to production about 20 minutes ago. Let me know if anyone still sees it.', now - 12 * MIN, c1);

  const wallet = acme[acme.length - 3];
  docs[`workspaces/demo-acme/updates/${wallet.id}`].reactions = { '❤️': [owner.uid, team.uid], '🚀': [owner.uid, developer.uid] };
  comment(docs, 'demo-acme', wallet.id, owner, 'owner', 'Love this. Can we announce it in Friday’s newsletter?', now - 90 * MIN);
  docs[`workspaces/demo-acme/updates/${acme[acme.length - 5].id}`].reactions = { '👀': [owner.uid] };

  // Milestones for Acme Coffee Co.
  const m1 = generateId();
  const m2 = generateId();
  const m3 = generateId();
  docs[`workspaces/demo-acme/milestones/${m1}`] = {
    title: 'Phase 1: Holiday Storefront Launch',
    description: 'Core checkout reliability, mobile speed improvements, and winter collection launch.',
    targetDate: new Date(now + 5 * DAY).toISOString().slice(0, 10),
    order: 0,
    progress: 100,
    status: 'completed',
    linkedUpdateIds: [acme[0].id, acme[1].id, latest.id],
    linkedTicketIds: [],
    createdBy: owner.uid,
    createdAt: now - 14 * DAY,
    updatedAt: now - 1 * DAY,
  };
  docs[`workspaces/demo-acme/milestones/${m2}`] = {
    title: 'Phase 2: Gift Cards & Apple Pay',
    description: 'Digital gift cards ($25, $50, $100) and one-tap wallet checkout.',
    targetDate: new Date(now + 14 * DAY).toISOString().slice(0, 10),
    order: 1,
    progress: 65,
    status: 'in_progress',
    linkedUpdateIds: [wallet.id],
    linkedTicketIds: [],
    createdBy: owner.uid,
    createdAt: now - 10 * DAY,
    updatedAt: now - 2 * HOUR,
  };
  docs[`workspaces/demo-acme/milestones/${m3}`] = {
    title: 'Phase 3: Subscription Club',
    description: 'Monthly coffee bean auto-delivery with pause/skip controls.',
    targetDate: new Date(now + 35 * DAY).toISOString().slice(0, 10),
    order: 2,
    progress: 15,
    status: 'planned',
    linkedUpdateIds: [],
    linkedTicketIds: [],
    createdBy: owner.uid,
    createdAt: now - 4 * DAY,
    updatedAt: now - 4 * DAY,
  };

  // Tickets for Acme Coffee Co.
  ticket(docs, 'demo-acme', {
    title: 'Add a gift card option at checkout',
    description: 'Customers keep asking if they can buy gift cards for the holidays. Ideally $25, $50 and $100 options.',
    priority: 'high',
    kind: 'change_request',
    milestoneId: m2,
    status: 'in_progress',
    createdAt: now - 2 * DAY,
    activity: [
      { type: 'created', by: owner.displayName, at: now - 2 * DAY },
      { type: 'status', from: 'todo', to: 'in_progress', by: developer.displayName, at: now - 30 * HOUR },
    ],
    updatedAt: now - 30 * HOUR,
  });
  ticket(docs, 'demo-acme', {
    title: 'Customers are getting logged out randomly',
    description: 'Got 3 emails this week from people saying they had to sign in again in the middle of ordering.',
    priority: 'high',
    kind: 'change_request',
    milestoneId: m1,
    status: 'completed',
    createdAt: now - 4 * DAY,
    linkedCommit: { sha: latest.change.commits[0].sha, message: latest.change.commits[0].message, url: latest.change.commits[0].url, updateId: latest.id },
    activity: [
      { type: 'created', by: owner.displayName, at: now - 4 * DAY },
      { type: 'status', from: 'todo', to: 'in_progress', by: developer.displayName, at: now - 3 * DAY },
      { type: 'linked', sha: latest.change.commits[0].sha, by: developer.displayName, at: now - 25 * MIN },
      { type: 'status', from: 'in_progress', to: 'completed', by: developer.displayName, at: now - 24 * MIN },
    ],
    updatedAt: now - 24 * MIN,
  });
  ticket(docs, 'demo-acme', {
    title: 'Change the homepage banner for the winter menu',
    description: 'New photos are in the shared Drive folder. Headline: "Warm up with our Winter Collection".',
    priority: 'medium',
    kind: 'change_request',
    milestoneId: m1,
    status: 'todo',
    createdAt: now - 6 * HOUR,
  });
  ticket(docs, 'demo-acme', {
    title: 'Idea: Add tasting notes quiz for first-time visitors',
    description: 'Customers at the tasting bar love picking beans by roast & flavor profile — could be a fun web quiz.',
    priority: 'low',
    kind: 'suggestion',
    createdBy: { uid: team.uid, name: team.displayName },
    status: 'todo',
    createdAt: now - 50 * MIN,
  });

  // Weekly digest for Acme Coffee Co.
  docs[`workspaces/demo-acme/weeklyDigests/${generateId()}`] = {
    headline: 'Strong week — checkout fixes shipped and Gift Cards hit 65%',
    summary: 'Your team shipped 6 updates this week, resolved the customer sign-out issue, and moved Phase 2 (Gift Cards & Apple Pay) forward. Two recent updates are ready for your quick sign-off.',
    health: 'on_track',
    createdAt: now - 2 * HOUR,
  };

  // Sample invites
  docs['invites/ACME99'] = {
    code: 'ACME99',
    workspaceId: 'demo-acme',
    workspaceName: 'Acme Coffee Co.',
    role: 'team_member',
    createdBy: owner.uid,
    usedBy: null,
    createdAt: now - 2 * DAY,
  };

  // Second workspace: Bloom & Petal Florist
  const bloomRepo = { id: 202, fullName: 'bloom-petal/booking-app', private: true, defaultBranch: 'main', htmlUrl: 'https://github.com/bloom-petal/booking-app' };
  docs['workspaces/demo-bloom'] = workspaceDoc({
    name: 'Bloom & Petal Florist',
    inviteCode: 'BLOM-7781',
    repo: bloomRepo,
    businessProfile: { tagline: 'Same-day bespoke floral delivery', industry: 'Retail' },
    links: {
      productionUrl: 'https://bloomandpetal.example.com',
      stagingUrl: 'https://preview.bloomandpetal.example.com',
      designUrl: '',
    },
    now,
  });
  seedMembers(docs, 'demo-bloom', now);
  seedUpdates(docs, 'demo-bloom', bloomRepo, [[6, 8 * HOUR, 'approved'], [4, 3 * HOUR, 'pending']], now);
  docs[`workspaces/demo-bloom/milestones/${generateId()}`] = {
    title: 'Phase 1: Same-Day Delivery Slots',
    description: 'Allow morning, afternoon, and evening delivery windows at checkout.',
    targetDate: new Date(now + 10 * DAY).toISOString().slice(0, 10),
    order: 0,
    progress: 40,
    status: 'in_progress',
    linkedUpdateIds: [],
    linkedTicketIds: [],
    createdBy: owner.uid,
    createdAt: now - 5 * DAY,
    updatedAt: now - 3 * HOUR,
  };
  ticket(docs, 'demo-bloom', {
    title: 'Let customers pick a delivery time slot',
    description: 'Morning / afternoon / evening options for same-day bouquets.',
    priority: 'medium',
    kind: 'change_request',
    status: 'todo',
    createdAt: now - 4 * HOUR,
  });
  seedDeveloperWorkspace(docs, now);

  for (const p of Object.values(DEMO_PERSONAS)) {
    docs[`users/${p.uid}`] = {
      uid: p.uid,
      displayName: p.displayName,
      email: p.email,
      photoURL: p.photoURL,
      plan: 'free',
      status: 'active',
      workspaceIds: [
        'demo-acme',
        ...(p.uid === DEMO_PERSONAS.owner.uid ? [] : ['demo-bloom']),
        ...(DEV_WS_MEMBERS[p.uid] ? [DEMO_DEV_WORKSPACE_ID] : []),
      ],
      createdAt: now - 28 * DAY,
      lastLoginAt: now - 15 * MIN,
    };
  }
  docs['users/demo-pro-founder'] = {
    uid: 'demo-pro-founder',
    displayName: 'Nadia Al-Mansoor',
    email: 'nadia@bloomandpetal.example.com',
    photoURL: null,
    plan: 'solo',
    status: 'active',
    workspaceIds: ['demo-bloom'],
    createdAt: now - 20 * DAY,
    lastLoginAt: now - 2 * HOUR,
  };
  docs['users/demo-agency-director'] = {
    uid: 'demo-agency-director',
    displayName: 'Omar Haddad',
    email: 'omar@northstarstudio.example.com',
    photoURL: null,
    plan: 'studio',
    status: 'active',
    workspaceIds: [],
    createdAt: now - 12 * DAY,
    lastLoginAt: now - 6 * HOUR,
  };
  return docs;
}
