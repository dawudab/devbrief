/**
 * Multi-commit compiler and adaptive complexity classifier for the DevBrief AI Council.
 */

const TRIVIAL_FILE_RE =
  /\.(css|scss|sass|less|styl|svg|md|mdx|txt|rst|json|ya?ml|toml|ini|po|pot|xliff|lock)$/i;
const TRIVIAL_PATH_RE =
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|\.editorconfig|\.gitignore|\.prettierrc[^/]*|\.eslintrc[^/]*|locales?\/.*|translations?\/.*)$/i;
const COPY_OR_STYLE_MSG_RE =
  /\b(typo|copy|wording|text|label|color|colour|css|style|styling|padding|margin|spacing|font|icon|readme|docs?|comment|translation|translations|i18n|l10n|locale|lockfile|config)\b/i;

function moduleKey(filepath = '') {
  const clean = String(filepath).replace(/^\/+/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length <= 1) return parts[0] || 'root';
  return `${parts[0]}/${parts[1]}`;
}

/**
 * Compiles one or more normalized GitHub changes (e.g. a multi-commit push or burst of
 * commits on the same branch) into a single cohesive change payload so the council
 * produces one rich, unified update instead of fragmented duplicate cards.
 */
export function compileMultiCommitChange(input) {
  const list = Array.isArray(input) ? input.filter(Boolean) : input ? [input] : [];
  if (list.length === 0) return null;

  const primary = list[list.length - 1];
  const commitMap = new Map();
  const fileSet = new Set();
  let additions = 0;
  let deletions = 0;
  let hasLineStats = false;
  const diffParts = [];

  for (const item of list) {
    for (const c of item.commits || []) {
      const key = c?.sha || `${c?.timestamp || ''}:${c?.message || ''}`;
      if (!commitMap.has(key)) commitMap.set(key, c);
    }
    for (const f of item.stats?.files || []) {
      if (f) fileSet.add(f);
    }
    if (typeof item.stats?.additions === 'number') {
      additions += item.stats.additions;
      hasLineStats = true;
    }
    if (typeof item.stats?.deletions === 'number') {
      deletions += item.stats.deletions;
      hasLineStats = true;
    }
    if (item.diffExcerpt) {
      diffParts.push(String(item.diffExcerpt));
    }
  }

  const commits = [...commitMap.values()];
  const files = [...fileSet].slice(0, 100);
  const filesChanged =
    files.length > 0
      ? files.length
      : list.reduce((sum, item) => sum + (Number(item.stats?.filesChanged) || 0), 0);

  const combinedDiff = diffParts.join('\n').slice(0, 12_000);
  const firstWithPr = list.find((item) => item.pr) || null;

  return {
    ...primary,
    pr: primary.pr || firstWithPr?.pr || null,
    commits,
    stats: {
      additions: hasLineStats ? additions : (primary.stats?.additions ?? null),
      deletions: hasLineStats ? deletions : (primary.stats?.deletions ?? null),
      filesChanged,
      files,
    },
    ...(combinedDiff ? { diffExcerpt: combinedDiff } : {}),
    compiledCommitCount: commits.length,
    isCompiledMultiCommit: commits.length > 1 || list.length > 1,
  };
}

/**
 * Classifies an incoming normalized push/PR payload into complexity tiers:
 * - 'deterministic' ('trivial') : Automatic single-commit push with <= 2 files & <= 25 lines (or pure CSS/copy/lockfile/config tweaks), never a PR or manual trigger.
 * - 'light' ('standard')        : Small non-trivial update (Drafter -> Fact-Checker, Clarity, Anti-Monotony -> Lead Editor).
 * - 'full' ('complex')          : Multi-commit pushes, > 2 files or > 25 lines, all PRs, or manual triggers.
 */
export function classifyUpdateComplexity(eventPayload = {}, { isManualTrigger = false } = {}) {
  const commits = Array.isArray(eventPayload.commits) ? eventPayload.commits : [];
  const commitCount = Math.max(1, commits.length);
  const files = Array.isArray(eventPayload.stats?.files) ? eventPayload.stats.files.filter(Boolean) : [];
  const filesChanged =
    typeof eventPayload.stats?.filesChanged === 'number' && eventPayload.stats.filesChanged > 0
      ? eventPayload.stats.filesChanged
      : files.length;
  const additions = Number(eventPayload.stats?.additions) || 0;
  const deletions = Number(eventPayload.stats?.deletions) || 0;
  const linesChanged = additions + deletions;
  const isMergedPr = eventPayload.kind === 'pull_request_merged';
  const isPr = isMergedPr || eventPayload.kind === 'pull_request_opened' || Boolean(eventPayload.pr);
  const moduleCount = new Set(files.map(moduleKey)).size;

  const allTrivialFiles =
    files.length > 0 && files.every((f) => TRIVIAL_FILE_RE.test(f) || TRIVIAL_PATH_RE.test(f));
  const combinedMessages = [eventPayload.pr?.title, ...commits.map((c) => c?.message)].filter(Boolean).join(' ');
  const isTrivialStylingOrCopy = allTrivialFiles || (filesChanged <= 2 && linesChanged < 30 && COPY_OR_STYLE_MSG_RE.test(combinedMessages));

  const reasons = [];
  let score = 0;

  if (isMergedPr) {
    score += 40;
    reasons.push('merged_pr');
  } else if (isPr) {
    score += 20;
    reasons.push('pull_request');
  }

  if (commitCount >= 3) {
    score += 35;
    reasons.push(`multi_commit(${commitCount})`);
  } else if (commitCount === 2) {
    score += 15;
    reasons.push('two_commits');
  }

  if (filesChanged >= 8) {
    score += 35;
    reasons.push(`many_files(${filesChanged})`);
  } else if (filesChanged >= 3) {
    score += 15;
    reasons.push(`moderate_files(${filesChanged})`);
  }

  if (linesChanged >= 200) {
    score += 35;
    reasons.push(`large_diff(${linesChanged})`);
  } else if (linesChanged >= 30) {
    score += 15;
    reasons.push(`medium_diff(${linesChanged})`);
  }

  if (moduleCount >= 3) {
    score += 25;
    reasons.push(`multi_module(${moduleCount})`);
  }

  if (isTrivialStylingOrCopy && !isMergedPr && commitCount === 1 && filesChanged <= 2 && linesChanged < 30) {
    score = Math.min(score, 10);
    reasons.push('trivial_styling_or_copy');
  }

  const isTrivial =
    !isManualTrigger &&
    !isPr &&
    commitCount === 1 &&
    ((filesChanged <= 2 && linesChanged <= 25) ||
      (filesChanged <= 2 && allTrivialFiles) ||
      (filesChanged <= 2 && linesChanged < 30 && isTrivialStylingOrCopy));

  if (isTrivial && !reasons.includes('trivial_fast_track')) {
    reasons.push('trivial_fast_track');
  }

  const isLightCandidate =
    !isPr &&
    commitCount === 1 &&
    filesChanged <= 2 &&
    linesChanged < 30 &&
    moduleCount <= 1 &&
    (isTrivialStylingOrCopy || linesChanged <= 15);

  const tier = isTrivial ? 'deterministic' : isLightCandidate ? 'light' : 'full';
  const complexity = isTrivial ? 'trivial' : tier === 'full' ? 'complex' : 'standard';

  return {
    tier,
    complexity,
    isTrivial,
    score,
    reasons,
    metrics: {
      commitCount,
      filesChanged,
      linesChanged,
      moduleCount,
      isTrivialStylingOrCopy,
    },
  };
}
