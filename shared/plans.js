/**
 * DevBrief 5-tier subscription model & entitlement helpers.
 * Shared single source of truth between frontend (`src/lib/plans.js`) and Cloud Functions (`functions/src/shared/plans.js`).
 *
 *   free        Free / Sample     $0       1 workspace   2 seats     1 lead dev   15 AI runs/mo   `:free` fleet
 *   solo        Solo              $24      2             3           1            100              paid fleet
 *   studio      Studio / Agency   $89      8             15          3            450              paid fleet
 *   team        Team / Scale      $249     25            unlimited   5            1,500            paid fleet
 *   enterprise  Enterprise        custom   unlimited     unlimited   unlimited    custom (quotaOverride / BYOK / ZDR)
 *
 * Deterministic fast-track runs never count against quota, and personal / workspace BYOK runs are unlimited on every tier.
 * Legacy ids are kept readable: 'pro' -> 'solo', 'agency' -> 'studio'.
 */

export const PLAN_IDS = ['free', 'solo', 'studio', 'team', 'enterprise'];
export const PAID_PLAN_IDS = ['solo', 'studio', 'team', 'enterprise'];
/** Plans purchasable through Stripe self-serve Checkout. Enterprise is contact-sales only. */
export const SELF_SERVE_PLAN_IDS = ['solo', 'studio', 'team'];
export const LEGACY_PLAN_ALIASES = { pro: 'solo', agency: 'studio' };
export const ACCOUNT_STATUSES = ['active', 'suspended'];

const PLAN_RANK = { free: 0, solo: 1, studio: 2, team: 3, enterprise: 4 };

/**
 * Default monthly managed AI Council runs. Enterprise has no fixed public quota: this is the default ceiling until a
 * Super Admin sets `aiConfig.quotaOverride` (or the workspace runs on BYOK / ZDR keys, which are uncapped).
 */
export const MONTHLY_MANAGED_AI_QUOTAS = {
  free: 15,
  solo: 100,
  studio: 450,
  team: 1500,
  enterprise: 5000,
};

const UNLIMITED = Infinity;

export const PLANS = {
  free: {
    id: 'free',
    name: 'Free',
    priceMonthly: 0,
    selfServe: false,
    comingSoon: false,
    maxWorkspaces: 1,
    maxMembersPerWorkspace: 2,
    maxLeadDevsPerWorkspace: 1,
    feedHistoryLimit: 15,
    monthlyManagedAiRuns: MONTHLY_MANAGED_AI_QUOTAS.free,
    aiFleet: 'free',
    unlimitedHistory: false,
    roadmapUnlocked: false,
    executiveDigestUnlocked: false,
    releaseSignOffsFull: true,
    customBranding: false,
    exportableReports: false,
  },
  solo: {
    id: 'solo',
    name: 'Solo',
    priceMonthly: 24,
    selfServe: true,
    comingSoon: false,
    maxWorkspaces: 2,
    maxMembersPerWorkspace: 3,
    maxLeadDevsPerWorkspace: 1,
    feedHistoryLimit: null,
    monthlyManagedAiRuns: MONTHLY_MANAGED_AI_QUOTAS.solo,
    aiFleet: 'paid',
    unlimitedHistory: true,
    roadmapUnlocked: true,
    executiveDigestUnlocked: true,
    releaseSignOffsFull: true,
    customBranding: false,
    exportableReports: false,
  },
  studio: {
    id: 'studio',
    name: 'Studio',
    priceMonthly: 89,
    selfServe: true,
    comingSoon: false,
    maxWorkspaces: 8,
    maxMembersPerWorkspace: 15,
    maxLeadDevsPerWorkspace: 3,
    feedHistoryLimit: null,
    monthlyManagedAiRuns: MONTHLY_MANAGED_AI_QUOTAS.studio,
    aiFleet: 'paid',
    unlimitedHistory: true,
    roadmapUnlocked: true,
    executiveDigestUnlocked: true,
    releaseSignOffsFull: true,
    customBranding: true,
    exportableReports: true,
  },
  team: {
    id: 'team',
    name: 'Team',
    priceMonthly: 249,
    selfServe: true,
    comingSoon: false,
    maxWorkspaces: 25,
    maxMembersPerWorkspace: UNLIMITED,
    maxLeadDevsPerWorkspace: 5,
    feedHistoryLimit: null,
    monthlyManagedAiRuns: MONTHLY_MANAGED_AI_QUOTAS.team,
    aiFleet: 'paid',
    unlimitedHistory: true,
    roadmapUnlocked: true,
    executiveDigestUnlocked: true,
    releaseSignOffsFull: true,
    customBranding: true,
    exportableReports: true,
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    priceMonthly: null, // custom contract ($750–$2,500+/mo)
    selfServe: false,
    comingSoon: false,
    maxWorkspaces: UNLIMITED,
    maxMembersPerWorkspace: UNLIMITED,
    maxLeadDevsPerWorkspace: UNLIMITED,
    feedHistoryLimit: null,
    monthlyManagedAiRuns: MONTHLY_MANAGED_AI_QUOTAS.enterprise,
    aiFleet: 'paid',
    unlimitedHistory: true,
    roadmapUnlocked: true,
    executiveDigestUnlocked: true,
    releaseSignOffsFull: true,
    customBranding: true,
    exportableReports: true,
  },
};

/** Canonical plan id; maps legacy 'pro'/'agency' and anything unknown ('free'). */
export function normalizePlan(plan) {
  if (PLAN_IDS.includes(plan)) return plan;
  if (Object.hasOwn(LEGACY_PLAN_ALIASES, plan)) return LEGACY_PLAN_ALIASES[plan];
  return 'free';
}

export function isPaidPlan(plan) {
  return PAID_PLAN_IDS.includes(normalizePlan(plan));
}

export function normalizeAccountStatus(status) {
  return ACCOUNT_STATUSES.includes(status) ? status : 'active';
}

export function getPlanEntitlements(plan) {
  return PLANS[normalizePlan(plan)];
}

export function getMonthlyAiQuota(plan) {
  return MONTHLY_MANAGED_AI_QUOTAS[normalizePlan(plan)];
}

export function getMaxLeadDevs(plan) {
  return getPlanEntitlements(plan).maxLeadDevsPerWorkspace;
}

/**
 * Resolves the highest effective tier across one or more plan sources
 * (e.g. signed-in user's account plan + workspace owner's plan).
 */
export function resolveEffectivePlan(...candidates) {
  let best = 'free';
  for (const c of candidates) {
    const clean = normalizePlan(c);
    if (PLAN_RANK[clean] > PLAN_RANK[best]) best = clean;
  }
  return best;
}

/** Counts workspaces created or owned by the user (roles 'owner' or 'lead_dev'). */
export function countOwnedWorkspaces(workspaces = []) {
  if (!Array.isArray(workspaces)) return 0;
  return workspaces.filter((w) => w && (w.role === 'owner' || w.role === 'lead_dev')).length;
}

export function canCreateWorkspace(plan, ownedWorkspaceCount) {
  return ownedWorkspaceCount < getPlanEntitlements(plan).maxWorkspaces;
}

export function canAddWorkspaceMember(plan, currentMemberCount) {
  return currentMemberCount < getPlanEntitlements(plan).maxMembersPerWorkspace;
}

/** True if one more Lead Developer fits under the plan's per-workspace limit. */
export function canAddLeadDev(plan, currentLeadDevCount) {
  return currentLeadDevCount < getMaxLeadDevs(plan);
}

/** Human-readable limit message for server/client errors. */
export function planLimitMessage(plan, kind) {
  const p = getPlanEntitlements(plan);
  if (kind === 'members') return `The ${p.name} plan allows ${p.maxMembersPerWorkspace} members per workspace. Upgrade to add more.`;
  if (kind === 'workspaces') return `The ${p.name} plan allows ${p.maxWorkspaces} workspace(s). Upgrade to create more.`;
  if (kind === 'leadDevs') return `The ${p.name} plan allows ${p.maxLeadDevsPerWorkspace} Lead Developer(s) per workspace. Upgrade to add more.`;
  return `This action exceeds the ${p.name} plan limits.`;
}
