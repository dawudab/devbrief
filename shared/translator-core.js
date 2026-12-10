/**
 * DevBrief translation core.
 *
 * Pure, dependency-free module shared by the web app (Demo Mode) and Cloud Functions.
 * - `heuristicTranslate` turns a normalized change into a plain-English summary without any AI.
 * - `buildTranslationPrompt` / `TRANSLATION_SCHEMA` / `coerceTranslation` are used by the Gemini integration.
 *
 * A normalized change looks like:
 * {
 *   kind: 'push' | 'pull_request_opened' | 'pull_request_merged',
 *   repo, branch, defaultBranch,
 *   commits: [{ sha, message, author, url, timestamp }],
 *   pr: { number, title, body, url, baseBranch, headBranch } | null,
 *   stats: { additions, deletions, filesChanged, files: [] },
 *   diffExcerpt?: string
 * }
 */

import { buildEvidenceBundle, hasMigrationExecutionReceipt, hasVerifiedProductionDeploy } from './evidence.js';
import { applyExplanationRepairs } from './repairRules.js';

export const IMPACT_LABELS = {
  feature: 'New feature',
  fix: 'Fix',
  improvement: 'Improvement',
  security: 'Security',
  maintenance: 'Behind the scenes',
};

const TYPE_TO_IMPACT = {
  feat: 'feature', feature: 'feature', add: 'feature', new: 'feature',
  fix: 'fix', bugfix: 'fix', hotfix: 'fix', bug: 'fix', patch: 'fix',
  perf: 'improvement', style: 'improvement', ux: 'improvement', ui: 'improvement', improve: 'improvement', enhance: 'improvement',
  security: 'security', sec: 'security',
  refactor: 'maintenance', chore: 'maintenance', docs: 'maintenance', doc: 'maintenance', test: 'maintenance',
  tests: 'maintenance', ci: 'maintenance', build: 'maintenance', deps: 'maintenance', revert: 'maintenance',
};

const IMPACT_PRIORITY = { security: 5, fix: 4, feature: 3, improvement: 2, maintenance: 1 };

/**
 * Splits camelCase / snake_case / kebab-case / path separators into words so every keyword match below can use
 * strict word boundaries. Without this, substrings caused fabricated claims (e.g. `/pay/` matched "display" and
 * "payload", `/date/` matched "update" and "validate").
 */
export function normalizeForMatch(text = '') {
  return String(text || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_/\\.\-:#()[\]{}<>=+*,;'"`|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Every pattern is word-bounded and matched against `normalizeForMatch(text)`.
const AREAS = [
  [/\b(auth|authentication|authenticate|login|logins|log in|logout|log out|sign in|signin|sign out|session|sessions|jwt|oauth|sso|password|passwords|2fa|mfa)\b/i, 'sign-in'],
  [/\b(pay|payment|payments|billing|checkout|check out|stripe|invoice|invoices|subscription|subscriptions|cart|refund|refunds|paypal)\b/i, 'payments & checkout'],
  [/\b(onboarding|onboard|sign up|signup|register|registration)\b/i, 'sign-up'],
  [/\b(e ?mail|emails|mailer|notification|notifications|notify|sms)\b/i, 'notifications'],
  [/\b(search|filter|filters|sort|sorting)\b/i, 'search'],
  [/\b(orders|product|products|inventory|catalog|shipping)\b/i, 'products & orders'],
  [/\b(profile|profiles|account|accounts|preferences)\b/i, 'customer accounts'],
  [/\b(dashboard|admin|backoffice)\b/i, 'the admin dashboard'],
  [/\b(upload|uploads|image|images|photo|photos|media|avatar|avatars|attachment|attachments)\b/i, 'file & photo uploads'],
  [/\b(report|reports|analytics|chart|charts|metric|metrics|tracking)\b/i, 'reports & analytics'],
  [/\b(i18n|l10n|translation|translations|locale|locales|language|languages)\b/i, 'language support'],
  [/\b(perf|performance|speed|cache|caching|slow|latency|lazy)\b/i, 'speed'],
  [/\b(ui|ux|css|style|styles|layout|design|theme|button|buttons|modal|navbar|mobile|responsive|tailwind)\b/i, "the app's look and feel"],
  [/\b(db|database|migration|migrations|schema|sql|firestore|postgres|mongo)\b/i, 'how data is stored'],
  [/\b(api|endpoint|endpoints|server|backend|graphql|webhook|webhooks)\b/i, 'the behind-the-scenes systems'],
  [/\b(deploy|deployment|docker|infra|k8s|terraform|workflow|workflows|ci)\b/i, 'the release process'],
  [/\b(test|tests|testing|spec|specs|e2e|jest|vitest|cypress|playwright|assertion|assertions)\b/i, 'automated quality checks'],
  [/\b(deps|dependency|dependencies|upgrade|bump)\b/i, 'the software building blocks'],
];

const AREA_AR = {
  'sign-in': 'تسجيل الدخول',
  'payments & checkout': 'المدفوعات وإتمام الطلب',
  'sign-up': 'إنشاء الحساب',
  notifications: 'الإشعارات',
  search: 'البحث',
  'products & orders': 'المنتجات والطلبات',
  'customer accounts': 'حسابات العملاء',
  'the admin dashboard': 'لوحة الإدارة',
  'file & photo uploads': 'رفع الملفات والصور',
  'reports & analytics': 'التقارير والتحليلات',
  'language support': 'دعم اللغات',
  speed: 'سرعة التطبيق',
  "the app's look and feel": 'شكل التطبيق وتجربة الاستخدام',
  'how data is stored': 'طريقة حفظ البيانات',
  'the behind-the-scenes systems': 'الأنظمة الخلفية',
  'the release process': 'عملية النشر والتحديث',
  'automated quality checks': 'فحوصات الجودة التلقائية',
  'the software building blocks': 'المكونات البرمجية الأساسية',
  'the app': 'التطبيق',
  'internal documentation': 'التوثيق الداخلي',
  'code organization': 'تنظيم الشيفرة البرمجية',
};

const SYMPTOMS_AR = {
  'customers were getting randomly logged out when trying to sign in': 'كان بعض العملاء يُسجَّل خروجهم بشكل عشوائي عند محاولة تسجيل الدخول',
  'some people got stuck in a loop while signing in': 'كان بعض المستخدمين يعلقون في حلقة متكررة أثناء تسجيل الدخول',
  'resetting a password was not working reliably': 'إعادة تعيين كلمة المرور لم تكن تعمل بشكل موثوق',
  'some customers had trouble completing a payment': 'واجه بعض العملاء صعوبة في إتمام الدفع',
  "some emails or notifications weren't reaching customers": 'لم تكن بعض الرسائل أو الإشعارات تصل إلى العملاء',
  'part of the app could show an error or stop working': 'كان جزء من التطبيق قد يُظهر خطأ أو يتوقف عن العمل',
  'some pages were loading slower than they should': 'كانت بعض الصفحات تُحمَّل أبطأ من المعتاد',
  'some text on screen was wrong or confusing': 'كانت بعض النصوص على الشاشة غير صحيحة أو مربكة',
  'some screens looked broken, especially on phones': 'كانت بعض الشاشات تبدو غير متناسقة، خاصة على الهواتف',
  'some items were showing up twice': 'كانت بعض العناصر تظهر مكررة',
  "some notifications weren't being sent correctly": 'لم تكن بعض الإشعارات تُرسَل بشكل صحيح',
  'uploading files or photos sometimes failed': 'كان رفع الملفات أو الصور يفشل أحياناً',
  "search results weren't always accurate": 'لم تكن نتائج البحث دقيقة دائماً',
  'some dates and times were showing incorrectly': 'كانت بعض التواريخ والأوقات تظهر بشكل غير صحيح',
};

// Symptoms are only used for user-facing fixes, and only when the exact keyword is present (word-bounded) in the
// change's own title/subject/body. They never fire for internal (tests / CI / docs / refactor / deps) changes.
const SYMPTOMS = [
  { area: 'sign-in', re: /\b(expire|expired|expires|expiry|expiration|expiring|timeout|timeouts|time out|logged out|logout|log out)\b/i, text: 'customers were getting randomly logged out when trying to sign in' },
  { area: 'sign-in', re: /\b(redirect loop|login loop|sign in loop|infinite redirect)\b/i, text: 'some people got stuck in a loop while signing in' },
  { area: 'sign-in', re: /\b(password reset|reset password|forgot password)\b/i, text: 'resetting a password was not working reliably' },
  { area: 'payments & checkout', re: /\b(declined|decline|declines|charge|charges|charged|card|cards|coupon|coupons|discount|discounts)\b/i, text: 'some customers had trouble completing a payment' },
  { area: 'notifications', re: /\b(not sent|not delivered|delivery|bounce|bounced|spam)\b/i, text: "some emails or notifications weren't reaching customers" },
];

const GENERIC_SYMPTOMS = [
  [/\b(crash|crashes|crashed|crashing|exception|exceptions|500 error|white screen|blank screen)\b/i, 'part of the app could show an error or stop working'],
  [/\b(slow|slowness|latency|hang|hangs|hanging)\b/i, 'some pages were loading slower than they should'],
  [/\b(typo|typos|wording|copy text)\b/i, 'some text on screen was wrong or confusing'],
  [/\b(mobile|small screen|small screens|responsive|overflow|overlap|overlapping|misaligned|alignment)\b/i, 'some screens looked broken, especially on phones'],
  [/\b(duplicate|duplicates|duplicated|twice)\b/i, 'some items were showing up twice'],
  [/\b(email|emails|notification|notifications|sms)\b/i, "some notifications weren't being sent correctly"],
  [/\b(upload|uploads|uploading)\b/i, 'uploading files or photos sometimes failed'],
  [/\b(search results|search)\b/i, "search results weren't always accurate"],
  [/\b(date|dates|timezone|timezones|time zone|time zones)\b/i, 'some dates and times were showing incorrectly'],
];

// ---- Internal-change classification ---------------------------------------------------------------------------
// Tests, CI, docs, refactors and dependency bumps must be described plainly as internal improvements — never as
// user-facing bug fixes.

const TEST_PATH = /(^|\/)(__tests__|__mocks__|tests?|specs?|e2e|cypress|playwright|fixtures|testdata)(\/|$)|\.(test|spec|e2e)\.[cm]?[jt]sx?$|_test\.(go|py|rb|exs?)$|(^|\/)test_[^/]+\.py$|\.snap$/i;
const CI_PATH = /(^|\/)(\.github\/|\.circleci\/|\.gitlab-ci|jenkinsfile|\.husky\/|\.eslintrc|eslint\.config|\.prettierrc|prettier\.config|vitest\.config|jest\.config|playwright\.config|cypress\.config|firebase\.json$|vercel\.json$|dockerfile$)/i;
const DOC_PATH = /\.(md|mdx|rst|txt|adoc)$|(^|\/)docs?\//i;
const DEPS_PATH = /(^|\/)(package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|requirements\.txt|poetry\.lock|gemfile(\.lock)?|go\.(mod|sum)|cargo\.(toml|lock))$/i;

const INTERNAL_SUBJECT = {
  testing: /\b(test|tests|testing|spec|specs|assertion|assertions|e2e|snapshot|snapshots|fixture|fixtures|mock|mocks|flaky|test suite|regression tests?|regression suite|regression assertions?|regression checks?)\b/i,
  ci: /\b(ci|github actions?|workflow|workflows|lint|linting|eslint|prettier|build script|build scripts)\b/i,
  docs: /\b(docs|documentation|readme|changelog)\b/i,
  refactor: /\b(refactor|refactors|refactored|refactoring|cleanup|clean up|dead code)\b/i,
  deps: /\b(bump|bumps|bumped|deps|dependency|dependencies|lockfile)\b/i,
};

const TYPE_TO_INTERNAL = { test: 'testing', tests: 'testing', ci: 'ci', build: 'ci', docs: 'docs', doc: 'docs', refactor: 'refactor', deps: 'deps', style: 'refactor' };

const INTERNAL_AREA = {
  testing: 'automated quality checks',
  ci: 'the release process',
  docs: 'internal documentation',
  refactor: 'code organization',
  deps: 'the software building blocks',
};

function fileKind(f) {
  if (TEST_PATH.test(f)) return 'testing';
  if (CI_PATH.test(f)) return 'ci';
  if (DOC_PATH.test(f)) return 'docs';
  if (DEPS_PATH.test(f)) return 'deps';
  return null;
}

/** Returns 'testing' | 'ci' | 'docs' | 'refactor' | 'deps' when the change is internal-only, otherwise null. */
export function classifyInternalChange(change = {}, primary = null) {
  const p = primary || pickPrimary(change);
  const files = (change.stats?.files || []).filter(Boolean);
  const kinds = files.map(fileKind);
  const subject = normalizeForMatch([change.pr?.title, p?.subject].filter(Boolean).join(' '));

  // 1. Every changed file is internal (tests / CI / docs / dependency manifests).
  if (files.length && kinds.every(Boolean)) {
    for (const k of ['testing', 'ci', 'deps', 'docs']) if (kinds.includes(k)) return k;
  }
  // 2. Conventional-commit type explicitly marks it as internal.
  if (TYPE_TO_INTERNAL[p?.type]) return TYPE_TO_INTERNAL[p.type];
  // 3. Subject clearly describes internal work and (when files are known) most files agree.
  const testShare = files.length ? kinds.filter((k) => k === 'testing').length / files.length : null;
  if (INTERNAL_SUBJECT.testing.test(subject) && (testShare === null || testShare >= 0.5)) return 'testing';
  if (!files.length || kinds.every(Boolean)) {
    for (const k of ['ci', 'docs', 'refactor', 'deps']) if (INTERNAL_SUBJECT[k].test(subject)) return k;
  }
  return null;
}

const INTERNAL_HEADLINE = {
  testing: "We updated the app's automated tests — an internal reliability and testing improvement with no change to how the app works for customers.",
  ci: 'We improved how new versions of the app are built and checked — an internal improvement with no visible change for customers.',
  docs: "We updated the project's internal documentation — nothing changes for customers.",
  refactor: 'We reorganized some code behind the scenes — an internal improvement with no visible change for customers.',
  deps: 'We updated the software building blocks the app relies on — an internal maintenance update.',
};

const INTERNAL_HEADLINE_AR = {
  testing: 'حدّثنا الاختبارات التلقائية للتطبيق — وهو تحسين داخلي للموثوقية والاختبار دون أي تغيير في طريقة عمل التطبيق للعملاء.',
  ci: 'حسّنا طريقة بناء وفحص النسخ الجديدة من التطبيق — وهو تحسين داخلي دون أي تغيير ظاهر للعملاء.',
  docs: 'حدّثنا التوثيق الداخلي للمشروع — لا يتغير شيء بالنسبة للعملاء.',
  refactor: 'أعدنا تنظيم جزء من الشيفرة البرمجية خلف الكواليس — وهو تحسين داخلي دون أي تغيير ظاهر للعملاء.',
  deps: 'حدّثنا المكونات البرمجية التي يعتمد عليها التطبيق — وهو تحديث صيانة داخلي.',
};

const INTERNAL_FILE_NOUN = { testing: 'automated test', ci: 'build/configuration', docs: 'documentation', deps: 'dependency', refactor: 'source' };
const INTERNAL_FILE_NOUN_AR = { testing: 'ملفات اختبار تلقائي', ci: 'ملفات بناء/إعداد', docs: 'ملفات توثيق', deps: 'ملفات مكونات برمجية', refactor: 'ملفات برمجية' };

const NO_CUSTOMER_CHANGE = 'No customer-facing features or behavior changed in this update.';
const NO_CUSTOMER_CHANGE_AR = 'لم تتغير أي ميزة أو سلوك يراه العملاء في هذا التحديث.';

const JARGON = [
  [/\bJWTs?\b/gi, 'login session'],
  [/\b(access|refresh|auth) tokens?\b/gi, 'login session'],
  [/\bOAuth2?\b/gi, 'sign-in'],
  [/\bmiddleware\b/gi, 'system'],
  [/\bendpoints?\b/gi, 'feature'],
  [/\bAPIs?\b/g, 'system'],
  [/\bUI\b/g, 'screen'],
  [/\bUX\b/g, 'experience'],
  [/\bDB\b/g, 'database'],
  [/\bbugs?\b/gi, 'issue'],
  [/\bdeps\b/gi, 'building blocks'],
  [/\bcomponents?\b/gi, 'screen element'],
  [/\b(null|undefined)\b/gi, 'missing value'],
  [/\bconfig\b/gi, 'settings'],
  [/\brepo\b/gi, 'project'],
  [/\bimpl\b/gi, 'implement'],
  [/\bperf\b/gi, 'performance'],
  [/\bi18n\b/gi, 'translations'],
  [/\bCTA\b/g, 'call-to-action button'],
  [/\b(LCP|TTFB|FCP)\b/g, 'load time'],
  [/\bSSR\b/g, 'page loading'],
  [/\bCRUD\b/g, 'create and edit'],
  [/\brefactor(ed|ing|s)?\b/gi, 'reorganized'],
  [/\bschemas?\b/gi, 'data structure'],
  [/\bwebhooks?\b/gi, 'automatic notifications'],
  [/\bfirestore\b/gi, 'data storage'],
  [/\bbackend\b/gi, 'behind-the-scenes system'],
  [/\bfrontend\b/gi, 'screen'],
  [/\b(eslint|lint(ing|ed)?)\b/gi, 'code quality checks'],
  [/\bcache(d|s|ing)?\b/gi, 'saved copy'],
  [/\bqueries\b/gi, 'lookups'],
  [/\bquery\b/gi, 'lookup'],
  [/\bcommits?\b/gi, 'update'],
  [/\bbranch(es)?\b/gi, 'workspace copy'],
  [/\bmerged?\b/gi, 'combined'],
  [/\bPRs?\b/g, 'update review'],
  [/\b(JSON|DOM|SDK|HTML|CSS|JSX|TSX)\b/g, 'internal format'],
  [/\bhooks?\b/gi, 'automatic behavior'],
  [/\bprops?\b/gi, 'options'],
  [/`([^`]+)`/g, '$1'],
  [/\s*\(#\d+\)\s*$/g, ''],
  [/\s*#\d+\b/g, ''],
];

const LEADING_VERBS = /^(add(ed|s)?|implement(ed|s)?|introduc(e|ed|es)|creat(e|ed|es)|support(s|ed)?|build|built|new|initial)\s+/i;
const FIX_VERBS = /^(fix(ed|es)?|resolv(e|ed|es)|correct(ed|s)?|patch(ed|es)?|repair(ed|s)?|handle[ds]?)\s+/i;

const CONVENTIONAL = /^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/;

export function parseCommitMessage(message = '') {
  const firstLine = String(message).split('\n')[0].trim();
  const body = String(message).split('\n').slice(1).join('\n').trim();
  const m = firstLine.match(CONVENTIONAL);
  if (m) {
    const type = m[1].toLowerCase();
    return { type, scope: m[2] || '', breaking: Boolean(m[3]), subject: m[4].trim(), body, isMerge: false };
  }
  const isMerge = /^merge (pull request|branch|remote)/i.test(firstLine);
  const lower = firstLine.toLowerCase();
  let type = 'chore';
  if (/^(fix|resolve|correct|patch|repair|hotfix)/.test(lower) || /\bfix(es|ed)?\b|\bbug\b/.test(lower)) type = 'fix';
  else if (/^(add|implement|introduce|create|support|new)\b/.test(lower)) type = 'feat';
  else if (/^(improve|optimi[sz]e|speed|enhance|polish|tweak)/.test(lower)) type = 'perf';
  else if (/^(refactor|clean|rename|move|restructure)/.test(lower)) type = 'refactor';
  else if (/^(update|bump|upgrade)\b.*(dep|package|version)/.test(lower)) type = 'deps';
  else if (/secur|vulnerab|xss|csrf|cve/.test(lower)) type = 'security';
  else if (/^(doc|readme)/.test(lower)) type = 'docs';
  else if (/^test/.test(lower)) type = 'test';
  return { type, scope: '', breaking: false, subject: firstLine, body, isMerge };
}

function detectArea(text) {
  const normalized = normalizeForMatch(text);
  for (const [re, label] of AREAS) if (re.test(normalized)) return label;
  return 'the app';
}

function cleanSubject(subject) {
  let s = subject;
  for (const [re, rep] of JARGON) s = s.replace(re, rep);
  return s.replace(/\s{2,}/g, ' ').replace(/[.\s]+$/, '').trim();
}

/** Sentence-case the first word unless it looks like a proper noun or acronym ("Apple Pay", "iOS", "SMS"). */
function lowerFirst(s) {
  if (!s) return s;
  const [first, second = ''] = s.split(/\s+/);
  if (!/^[A-Z][a-z'-]*$/.test(first)) return s;
  if (/^[A-Z]/.test(second)) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function firstSentence(text) {
  const line = String(text || '')
    .split('\n')
    .map((l) => l.replace(/^[-*#>\s]+/, '').trim())
    .find((l) => l && !/^(closes|fixes|resolves|co-authored-by|signed-off-by)\b/i.test(l));
  if (!line) return null;
  const sentence = cleanSubject(line.split(/(?<=[.!?])\s/)[0]);
  return sentence.length > 12 ? `${upperFirst(sentence)}.` : null;
}

function upperFirst(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function findSymptom(area, text) {
  const normalized = normalizeForMatch(text);
  const specific = SYMPTOMS.find((s) => s.area === area && s.re.test(normalized));
  if (specific) return specific.text;
  const generic = GENERIC_SYMPTOMS.find(([re]) => re.test(normalized));
  return generic ? generic[1] : null;
}

function sizeOf(stats = {}) {
  const lines = (stats.additions || 0) + (stats.deletions || 0);
  const files = stats.filesChanged || 0;
  if (lines > 600 || files > 25) return 'large';
  if (lines > 120 || files > 8) return 'medium';
  return 'small';
}

function statusSentence(change) {
  if (hasProductionDeploymentEvidence(change)) return 'This update has been deployed and verified in production.';
  const branch = change.branch || change.pr?.headBranch;
  const isDefault = branch && change.defaultBranch && branch === change.defaultBranch;
  if (change.kind === 'pull_request_opened') return 'This update is waiting for review and is not live yet.';
  if (change.kind === 'pull_request_merged') return 'Merged to codebase; production deployment unverified.';
  if (isDefault) return 'Merged to codebase; production deployment unverified.';
  return 'This update is still in progress on a test version and is not live yet.';
}

function whySentence(impact, area, symptom) {
  switch (impact) {
    case 'fix':
      return symptom ? "Customers shouldn't run into this problem anymore." : `${upperFirst(area)} should now work reliably for your customers.`;
    case 'feature':
      return `This gives your customers more they can do in ${area}.`;
    case 'improvement':
      return area === 'speed' ? 'Pages should feel quicker and smoother.' : `${upperFirst(area)} should feel smoother and more polished.`;
    case 'security':
      return "This helps keep your business and your customers' data safe.";
    default:
      return "Nothing changes for customers today, but it keeps the app healthy and makes future updates faster and safer.";
  }
}

function headlineFor(impact, parsed, area, symptom) {
  const subject = cleanSubject(parsed.subject);
  switch (impact) {
    case 'fix':
      if (symptom) return `We fixed an issue where ${symptom}.`;
      return `We fixed an issue with ${area}: ${lowerFirst(subject.replace(FIX_VERBS, ''))}.`;
    case 'feature': {
      const what = lowerFirst(subject.replace(LEADING_VERBS, ''));
      return area === 'the app' || /\b(to|for|in|on)\b/.test(what) ? `We added ${what}.` : `We added ${what} to ${area}.`;
    }
    case 'improvement':
      return area === 'speed' ? 'We made the app faster.' : `We improved ${area}: ${lowerFirst(subject)}.`;
    case 'security':
      return `We strengthened security around ${area}.`;
    default:
      if (parsed.type === 'docs' || parsed.type === 'doc') return "We updated the project's internal documentation.";
      if (parsed.type === 'test' || parsed.type === 'tests') return 'We added automated checks that catch problems before customers do.';
      if (parsed.type === 'deps' || /bump|upgrade|dependenc/i.test(parsed.subject)) return 'We updated the software building blocks the app relies on.';
      if (parsed.type === 'ci' || parsed.type === 'build') return 'We improved how new versions of the app are built and released.';
      return `We did some behind-the-scenes housekeeping on ${area}.`;
  }
}

function pickPrimary(change) {
  const candidates = [];
  if (change.pr?.title) candidates.push({ message: `${change.pr.title}\n\n${change.pr.body || ''}` });
  for (const c of change.commits || []) candidates.push(c);
  const parsed = candidates
    .map((c) => ({ c, p: parseCommitMessage(c.message) }))
    .filter(({ p }) => !p.isMerge);
  if (!parsed.length) return parseCommitMessage(candidates[0]?.message || 'Update');
  if (change.pr?.title) return parsed[0].p;
  parsed.sort((a, b) => (IMPACT_PRIORITY[impactOf(b.p)] || 0) - (IMPACT_PRIORITY[impactOf(a.p)] || 0));
  return parsed[0].p;
}

function impactOf(parsed) {
  return TYPE_TO_IMPACT[parsed.type] || 'maintenance';
}

/** Per-commit impact: commits whose own subject is clearly internal (tests, CI, ...) are never shown as fixes. */
function commitImpact(parsed) {
  if (TYPE_TO_INTERNAL[parsed.type] || INTERNAL_SUBJECT.testing.test(normalizeForMatch(parsed.subject))) return 'maintenance';
  return impactOf(parsed);
}

function statusSentenceAr(change) {
  if (hasProductionDeploymentEvidence(change)) return 'تم نشر هذا التحديث والتحقق منه في بيئة الإنتاج.';
  const branch = change.branch || change.pr?.headBranch;
  const isDefault = branch && change.defaultBranch && branch === change.defaultBranch;
  if (change.kind === 'pull_request_opened') return 'هذا التحديث بانتظار المراجعة ولم يُنشر بعد.';
  if (change.kind === 'pull_request_merged') return 'تم الدمج في قاعدة الشيفرة؛ النشر في بيئة الإنتاج غير مؤكد.';
  if (isDefault) return 'تم الدمج في قاعدة الشيفرة؛ النشر في بيئة الإنتاج غير مؤكد.';
  return 'هذا التحديث لا يزال قيد العمل على نسخة تجريبية ولم يُنشر بعد.';
}

function statusSentenceFr(change) {
  if (hasProductionDeploymentEvidence(change)) return 'Cette mise à jour a été déployée et vérifiée en production.';
  const branch = change.branch || change.pr?.headBranch;
  const isDefault = branch && change.defaultBranch && branch === change.defaultBranch;
  if (change.kind === 'pull_request_opened') return 'Cette mise à jour est en attente de relecture et n’est pas encore en ligne.';
  if (change.kind === 'pull_request_merged') return 'Fusionné dans le code source ; déploiement en production non vérifié.';
  if (isDefault) return 'Fusionné dans le code source ; déploiement en production non vérifié.';
  return 'Cette mise à jour est en cours sur une branche de test et n’est pas encore en ligne.';
}

function whySentenceAr(impact, areaAr, symptomEn) {
  switch (impact) {
    case 'fix':
      return symptomEn ? 'لن يواجه العملاء هذه المشكلة بعد الآن.' : `من المفترض أن يعمل قسم ${areaAr} الآن بشكل موثوق لعملائك.`;
    case 'feature':
      return `يمنح هذا التحديث عملاءك إمكانيات جديدة في ${areaAr}.`;
    case 'improvement':
      return areaAr === 'سرعة التطبيق' ? 'ستبدو الصفحات أسرع وأكثر سلاسة.' : `سيبدو قسم ${areaAr} أكثر سلاسة وجودة.`;
    case 'security':
      return 'يساعد هذا في حماية عملك وبيانات عملائك.';
    default:
      return 'لا يتغير شيء على العملاء اليوم، لكنه يحافظ على صحة التطبيق ويجعل التحديثات القادمة أسرع وأكثر أماناً.';
  }
}

function headlineArFor(impact, parsed, areaAr, symptomEn, meaningfulCount) {
  switch (impact) {
    case 'fix':
      if (symptomEn && SYMPTOMS_AR[symptomEn]) return `أصلحنا مشكلة حيث ${SYMPTOMS_AR[symptomEn]}.`;
      return `أصلحنا مشكلة في ${areaAr}.`;
    case 'feature':
      return areaAr === 'التطبيق' ? 'أضفنا ميزة جديدة في التطبيق.' : `أضفنا ميزة جديدة في ${areaAr}.`;
    case 'improvement':
      return areaAr === 'سرعة التطبيق' ? 'جعلنا التطبيق أسرع.' : `حسّنا ${areaAr} لتقديم تجربة أفضل.`;
    case 'security':
      return `عزّزنا الأمان حول ${areaAr}.`;
    default:
      if (parsed.type === 'docs' || parsed.type === 'doc') return 'حدّثنا التوثيق الداخلي للمشروع.';
      if (parsed.type === 'test' || parsed.type === 'tests') return 'أضفنا فحوصات تلقائية تكتشف المشاكل قبل وصولها للعملاء.';
      if (parsed.type === 'deps' || /bump|upgrade|dependenc/i.test(parsed.subject)) return 'حدّثنا المكونات البرمجية التي يعتمد عليها التطبيق.';
      if (parsed.type === 'ci' || parsed.type === 'build') return 'حسّنا طريقة بناء ونشر النسخ الجديدة من التطبيق.';
      if (meaningfulCount > 1) return `قمنا بتنظيم وتحسين ${meaningfulCount} تغييرات خلف الكواليس في ${areaAr}.`;
      return `قمنا بتحسينات تنظيمية خلف الكواليس في ${areaAr}.`;
  }
}

function buildArabicSummary(change, { primary, impact, area, symptom, meaningfulCount }) {
  const areaAr = AREA_AR[area] || 'التطبيق';
  const headline = headlineArFor(impact, primary, areaAr, symptom, meaningfulCount);
  const detailed = buildDetailedBreakdownAr(change, { area, areaAr });
  // Use the real, concrete breakdown points for the 3 quick bullets instead of generic filler.
  const concrete = detailed.filter((line) => !line.startsWith('السياق:') && !line.startsWith('هذا التحديث'));
  const bullets = concrete.slice(0, 3);
  while (bullets.length < 3) {
    if (bullets.length === 0) {
      bullets.push(
        symptom && SYMPTOMS_AR[symptom]
          ? `تم حل مشكلة في ${areaAr}: ${SYMPTOMS_AR[symptom]}.`
          : `تم تحديث ${areaAr} (${AREA_CONTEXT_AR[area] || AREA_CONTEXT_AR['the app']}).`,
      );
    } else if (bullets.length === 1) {
      bullets.push(whySentenceAr(impact, areaAr, symptom));
    } else {
      bullets.push(statusSentenceAr(change));
    }
  }
  return {
    headline,
    bullets,
    detailedBreakdown: detailed,
  };
}

function extractBodyPoints(body = '') {
  return String(body || '')
    .split('\n')
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length > 8 && !/^(closes|fixes|resolves|co-authored-by|signed-off-by)\b/i.test(l))
    .map((l) => upperFirst(cleanSubject(l)))
    .filter(Boolean);
}

function touchedProductAreas(files = []) {
  const seen = new Set();
  for (const f of files) {
    const a = detectArea(f);
    if (a && a !== 'the app') seen.add(a);
  }
  return [...seen];
}

const AREA_CONTEXT = {
  'sign-in': 'where customers and team members verify their identity and stay signed into their accounts',
  'payments & checkout': 'where customers review their cart, enter payment details, and complete orders',
  'sign-up': 'where new users create an account and set up their access for the first time',
  notifications: 'how alerts, emails, and updates are delivered to customers and staff',
  search: 'how users find products, records, or updates quickly',
  'products & orders': 'how items, pricing, inventory, and customer orders are managed and displayed',
  'customer accounts': 'where users view and update their personal profile, contact details, and preferences',
  'the admin dashboard': 'where workspace admins manage team permissions, settings, and oversight',
  'file & photo uploads': 'how images, documents, and attachments are uploaded and stored',
  'reports & analytics': 'where activity metrics, summaries, and progress reports are calculated and shown',
  'language support': 'how the app displays text and formatting across different languages such as English and Arabic',
  speed: 'how fast pages load and respond when users click or scroll',
  "the app's look and feel": 'the layout, buttons, menus, and visual presentation on desktop and mobile screens',
  'how data is stored': 'the background data storage that keeps saved records accurate and up to date',
  'the behind-the-scenes systems': 'the background rules and connections that keep the app running smoothly and securely',
  'the release process': 'how new updates are packaged, checked, and published safely',
  'automated quality checks': 'automated tests that verify changes work properly before reaching users',
  'the software building blocks': 'the underlying third-party tools and libraries the app relies on',
  'the app': 'the core application experience',
  'internal documentation': "the project's internal notes and guides for the development team",
  'code organization': 'how the code is structured internally, without changing what the app does',
};

const AREA_CONTEXT_AR = {
  'sign-in': 'وهو الجزء المسؤول عن التحقق من هوية العملاء وأعضاء الفريق وإبقائهم مسجلين الدخول بأمان',
  'payments & checkout': 'وهو الجزء الذي يراجع فيه العملاء سلة المشتريات ويدخلون بيانات الدفع لإتمام الطلبات',
  'sign-up': 'وهو الجزء الذي ينشئ فيه المستخدمون الجدد حساباتهم ويبدؤون استخدام التطبيق',
  notifications: 'وهو الجزء المسؤول عن إرسال التنبيهات والرسائل والإشعارات للعملاء والفريق',
  search: 'وهو الجزء الذي يساعد المستخدمين على العثور على المنتجات أو السجلات بسرعة',
  'products & orders': 'وهو الجزء المسؤول عن إدارة وعرض المنتجات والأسعار والمخزون وطلبات العملاء',
  'customer accounts': 'وهو الجزء الذي يحدّث فيه المستخدمون ملفاتهم الشخصية وبيانات التواصل والتفضيلات',
  'the admin dashboard': 'وهو الجزء الذي يدير فيه المشرفون صلاحيات الفريق والإعدادات والرقابة',
  'file & photo uploads': 'وهو الجزء المسؤول عن رفع الصور والملفات والمرفقات وحفظها',
  'reports & analytics': 'وهو الجزء الذي تُحسب وتُعرض فيه الإحصائيات والملخصات وتقارير التقدم',
  'language support': 'وهو الجزء المسؤول عن عرض النصوص وتنسيق الواجهة باللغتين العربية والإنجليزية',
  speed: 'وهو ما يؤثر على سرعة فتح الصفحات واستجابة الأزرار',
  "the app's look and feel": 'وهو التصميم والأزرار والقوائم وتناسق العرض على أجهزة الكمبيوتر والهواتف',
  'how data is stored': 'وهي قاعدة البيانات الخلفية التي تحفظ السجلات وتضمن دقتها',
  'the behind-the-scenes systems': 'وهي الأنظمة والقواعد الخلفية التي تربط أجزاء التطبيق وتحميه',
  'the release process': 'وهي الآلية التي يتم بها تجهيز التحديثات وفحصها ونشرها بأمان',
  'automated quality checks': 'وهي الفحوصات التلقائية التي تتأكد من عمل التغييرات بشكل سليم قبل وصولها للمستخدمين',
  'the software building blocks': 'وهي الأدوات البرمجية الأساسية التي يعتمد عليها التطبيق في عمله',
  'the app': 'وهي التجربة الأساسية للتطبيق',
  'internal documentation': 'وهي الملاحظات والأدلة الداخلية لفريق التطوير',
  'code organization': 'وهي طريقة تنظيم الشيفرة داخلياً دون تغيير ما يفعله التطبيق',
};

function buildDetailedBreakdown(change, { area, symptom }) {
  const meaningful = (change.commits || []).filter((c) => !parseCommitMessage(c.message).isMerge);
  const items = [];
  const contextLine = AREA_CONTEXT[area];
  if (contextLine) {
    items.push(`Context: This update focuses on ${area} (${contextLine}).`);
  }
  for (const c of meaningful) {
    const p = parseCommitMessage(c.message);
    const cImpact = commitImpact(p);
    const cArea = detectArea(p.scope || p.subject) || area;
    const cContext = AREA_CONTEXT[cArea];
    const cleaned = cleanSubject(p.subject);
    const prefix = { feature: 'Added', fix: 'Fixed', improvement: 'Improved', security: 'Protected', maintenance: 'Organized' }[cImpact] || 'Updated';
    const whySuffix =
      cImpact === 'security'
        ? 'to keep accounts, permissions, and stored information protected'
        : cContext && cArea !== 'the app'
          ? `affecting ${cArea} (${cContext})`
          : '';
    items.push(whySuffix ? `${prefix} in ${cArea}: ${cleaned} — ${whySuffix}.` : `${prefix} in ${cArea}: ${cleaned}.`);
    for (const extra of extractBodyPoints(p.body)) {
      items.push(extra.endsWith('.') ? extra : `${extra}.`);
    }
  }
  if (change.pr?.body) {
    for (const extra of extractBodyPoints(change.pr.body)) {
      const line = extra.endsWith('.') ? extra : `${extra}.`;
      if (!items.includes(line)) items.push(line);
    }
  }
  const extraAreas = touchedProductAreas(change.stats?.files || []);
  if (extraAreas.length > 1) {
    items.push(`Related areas updated together: ${extraAreas.join(', ')}, ensuring everything stays consistent across those workflows.`);
  }
  if (items.length <= 1) {
    items.push(symptom ? `Resolved an issue in ${area} where ${symptom}.` : `Updated ${area}: ${lowerFirst(cleanSubject(pickPrimary(change).subject))}.`);
  }
  items.push(statusSentence(change));
  return items;
}

function buildDetailedBreakdownAr(change, { area, areaAr }) {
  const meaningful = (change.commits || []).filter((c) => !parseCommitMessage(c.message).isMerge);
  const items = [];
  const contextAr = AREA_CONTEXT_AR[area] || AREA_CONTEXT_AR['the app'];
  items.push(`السياق: يركّز هذا التحديث على ${areaAr} (${contextAr}).`);
  const prefixAr = {
    feature: 'إضافة جديدة',
    fix: 'إصلاح مشكلة',
    improvement: 'تحسين',
    security: 'تعزيز الأمان',
    maintenance: 'تنظيم داخلي',
  };
  for (const c of meaningful) {
    const p = parseCommitMessage(c.message);
    const cImpact = commitImpact(p);
    const cAreaEn = detectArea(p.scope || p.subject);
    const cAreaAr = AREA_AR[cAreaEn] || areaAr;
    const cContextAr = AREA_CONTEXT_AR[cAreaEn] || '';
    const cSymptom = cImpact === 'fix' ? findSymptom(cAreaEn, `${p.scope} ${p.subject}`) : null;
    if (cSymptom && SYMPTOMS_AR[cSymptom]) {
      items.push(`${prefixAr[cImpact]} في ${cAreaAr}: ${SYMPTOMS_AR[cSymptom]}، وتمت معالجة السبب ليواصل المستخدمون عملهم دون انقطاع.`);
    } else if (cImpact === 'feature') {
      items.push(`${prefixAr[cImpact]} في ${cAreaAr}: أُضيفت وظيفة جديدة في ${cAreaAr}${cContextAr ? ` (${cContextAr})` : ''} لتوسيع ما يمكن للفريق والعملاء إنجازه.`);
    } else if (cImpact === 'fix') {
      items.push(`${prefixAr[cImpact]} في ${cAreaAr}: تم إصلاح خلل كان يؤثر على ${cAreaAr}${cContextAr ? ` (${cContextAr})` : ''} لضمان عمله بشكل موثوق.`);
    } else if (cImpact === 'improvement') {
      items.push(`${prefixAr[cImpact]} في ${cAreaAr}: تم تحسين الأداء وتجربة الاستخدام في ${cAreaAr}${cContextAr ? ` (${cContextAr})` : ''} ليصبح أسهل وأسرع.`);
    } else if (cImpact === 'security') {
      items.push(`${prefixAr[cImpact]} في ${cAreaAr}: تم تقوية قواعد الحماية والتحقق من الصلاحيات في ${cAreaAr} لحماية بيانات العمل والعملاء.`);
    } else {
      items.push(`${prefixAr[cImpact]} في ${cAreaAr}: تم تحديث وتنظيم آلية العمل الداخلية في ${cAreaAr}${cContextAr ? ` (${cContextAr})` : ''} للحفاظ على استقرار التطبيق.`);
    }
  }
  const extraAreasAr = touchedProductAreas(change.stats?.files || []).map((a) => AREA_AR[a] || a);
  if (extraAreasAr.length > 1) {
    items.push(`الأقسام المرتبطة التي شملها هذا التحديث معاً: ${[...new Set(extraAreasAr)].join('، ')}، لضمان تناسق التجربة عبر جميع هذه الشاشات.`);
  }
  items.push(statusSentenceAr(change));
  return items;
}

const AREA_FR = {
  'sign-in': 'la connexion',
  'payments & checkout': 'les paiements et le passage en caisse',
  'sign-up': 'l’inscription',
  notifications: 'les notifications',
  search: 'la recherche',
  'products & orders': 'les produits et commandes',
  'customer accounts': 'les comptes clients',
  'the admin dashboard': 'le tableau de bord administrateur',
  'file & photo uploads': 'l’envoi de fichiers et photos',
  'reports & analytics': 'les rapports et analyses',
  'language support': 'la gestion des langues',
  speed: 'la vitesse de l’application',
  "the app's look and feel": 'l’apparence de l’application',
  'how data is stored': 'le stockage des données',
  'the behind-the-scenes systems': 'les systèmes internes',
  'the release process': 'le processus de publication',
  'automated quality checks': 'les tests automatisés',
  'the software building blocks': 'les composants logiciels',
  'the app': 'l’application',
  'internal documentation': 'la documentation interne',
  'code organization': 'l’organisation du code',
};

function buildFrenchSummary(change, { impact, area, meaningfulCount }) {
  const areaFr = AREA_FR[area] || 'l’application';
  const headlineByImpact = {
    fix: `Nous avons corrigé un problème concernant ${areaFr}.`,
    feature: `Nous avons ajouté une nouvelle fonctionnalité dans ${areaFr}.`,
    improvement: area === 'speed' ? 'Nous avons amélioré la rapidité de l’application.' : `Nous avons amélioré ${areaFr}.`,
    security: `Nous avons renforcé la sécurité autour de ${areaFr}.`,
    maintenance: `Nous avons effectué une maintenance interne sur ${areaFr}.`,
  };
  const whyByImpact = {
    fix: `Le fonctionnement de ${areaFr} est désormais plus fiable pour les utilisateurs.`,
    feature: `Cela offre de nouvelles possibilités dans ${areaFr}.`,
    improvement: `${areaFr.charAt(0).toUpperCase() + areaFr.slice(1)} gagne en fluidité et en clarté.`,
    security: 'Cela contribue à protéger les comptes et les données.',
    maintenance: 'Aucun changement visible pour les clients aujourd’hui, mais la stabilité est renforcée.',
  };
  const filesCount = (change.stats?.files || []).length || change.stats?.filesChanged || 0;
  const scopeFr = filesCount
    ? `${filesCount} fichier${filesCount > 1 ? 's' : ''} modifié${filesCount > 1 ? 's' : ''} (${meaningfulCount || 1} mise${meaningfulCount > 1 ? 's' : ''} à jour).`
    : `Mise à jour portée sur ${areaFr}.`;
  const statusFr = statusSentenceFr(change);
  return {
    headline: headlineByImpact[impact] || headlineByImpact.maintenance,
    bullets: [scopeFr, whyByImpact[impact] || whyByImpact.maintenance, statusFr],
    detailedBreakdown: [scopeFr, whyByImpact[impact] || whyByImpact.maintenance, statusFr],
  };
}

/** Deterministic, offline translation. Always returns English, French + Arabic (3 bullets each). */
export function heuristicTranslate(change) {
  const primary = pickPrimary(change);
  const internalKind = classifyInternalChange(change, primary);
  if (internalKind) return withSemanticCheck(internalTranslate(change, primary, internalKind), change);
  const impact = impactOf(primary);
  const area =
    primary.type === 'perf'
      ? 'speed'
      : [primary.scope, primary.subject, (change.stats?.files || []).slice(0, 10).join(' ')]
          .map((text) => (text ? detectArea(text) : 'the app'))
          .find((a) => a !== 'the app') || 'the app';
  // Symptoms are only inferred from the change's own title/subject — never from the PR body or file paths.
  const symptom = impact === 'fix' ? findSymptom(area, `${primary.scope} ${primary.subject}`) : null;
  const size = sizeOf(change.stats);
  const headline = headlineFor(impact, primary, area, symptom);

  const meaningful = (change.commits || []).filter((c) => !parseCommitMessage(c.message).isMerge);
  const detail = firstSentence(change.pr?.body) || firstSentence(primary.body);
  const detailedBreakdown = buildDetailedBreakdown(change, { area, symptom });
  if (hasMigrationFiles(change) && !hasMigrationExecutionReceipt(change)) {
    detailedBreakdown.push('Database migration file added; production execution unverified.');
  }
  // Quick breakdown: pick the top 3 concrete change points (never obvious status boilerplate or generic filler).
  const concrete = detailedBreakdown.filter((line) => !line.startsWith('Context:') && !line.startsWith('This update'));
  const quickBullets = concrete.slice(0, 3);
  while (quickBullets.length < 3) {
    if (quickBullets.length === 0) {
      quickBullets.push(detail || `${upperFirst(area)} updated: ${lowerFirst(cleanSubject(primary.subject))}.`);
    } else if (quickBullets.length === 1) {
      quickBullets.push(whySentence(impact, area, symptom));
    } else {
      quickBullets.push(
        AREA_CONTEXT[area]
          ? `Affects ${area} (${AREA_CONTEXT[area]}).`
          : statusSentence(change),
      );
    }
  }

  const ar = buildArabicSummary(change, { primary, impact, area, symptom, meaningfulCount: meaningful.length });
  const fr = buildFrenchSummary(change, { impact, area, meaningfulCount: meaningful.length });
  if (hasMigrationFiles(change) && !hasMigrationExecutionReceipt(change)) {
    fr.detailedBreakdown.push('Fichier de migration de base de données ajouté ; exécution en production non vérifiée.');
    ar.detailedBreakdown.push('تمت إضافة ملف ترحيل قاعدة البيانات؛ التنفيذ في بيئة الإنتاج غير مؤكد.');
  }

  return withSemanticCheck(
    {
      headline,
      bullets: quickBullets,
      detailedBreakdown,
      fr,
      ar,
      impact,
      area,
      risk: size === 'large' ? 'high' : size === 'medium' ? 'medium' : 'low',
      breaking: primary.breaking,
      source: 'heuristic',
    },
    change,
  );
}

/** Plain, grounded summary for internal-only changes (tests, CI, docs, refactors, dependency bumps). */
function internalTranslate(change, primary, kind) {
  const area = INTERNAL_AREA[kind];
  const areaAr = AREA_AR[area] || 'التطبيق';
  const files = (change.stats?.files || []).filter(Boolean);
  const internalFiles = files.filter((f) => fileKind(f));
  const subject = cleanSubject(primary.subject);
  const n = files.length || change.stats?.filesChanged || 0;

  let scopeEn = null;
  let scopeAr = null;
  if (files.length && internalFiles.length === files.length) {
    scopeEn = `Only ${INTERNAL_FILE_NOUN[kind]} files were changed (${n} file${n === 1 ? '' : 's'}).`;
    scopeAr = `تم تعديل ${INTERNAL_FILE_NOUN_AR[kind]} فقط (${n} ${n === 1 ? 'ملف' : 'ملفات'}).`;
  } else if (n) {
    scopeEn = `${n} file${n === 1 ? ' was' : 's were'} changed as part of this internal update.`;
    scopeAr = `تم تعديل ${n} ${n === 1 ? 'ملف' : 'ملفات'} ضمن هذا التحديث الداخلي.`;
  }
  const detail = firstSentence(change.pr?.body) || firstSentence(primary.body);

  const bullets = [`What changed: ${upperFirst(subject)}.`, scopeEn || detail || statusSentence(change), NO_CUSTOMER_CHANGE];
  const detailedBreakdown = buildDetailedBreakdown(change, { area, symptom: null });
  if (!detailedBreakdown.includes(NO_CUSTOMER_CHANGE)) detailedBreakdown.splice(detailedBreakdown.length - 1, 0, NO_CUSTOMER_CHANGE);

  const arDetailed = buildDetailedBreakdownAr(change, { area, areaAr });
  arDetailed.splice(arDetailed.length - 1, 0, NO_CUSTOMER_CHANGE_AR);

  const fr = buildFrenchSummary(change, { impact: 'maintenance', area, meaningfulCount: (change.commits || []).length });

  return {
    headline: INTERNAL_HEADLINE[kind],
    bullets,
    detailedBreakdown,
    fr,
    ar: {
      headline: INTERNAL_HEADLINE_AR[kind],
      bullets: [`ما الذي تغيّر: ${upperFirst(subject)}.`, scopeAr || statusSentenceAr(change), NO_CUSTOMER_CHANGE_AR],
      detailedBreakdown: arDetailed,
    },
    impact: 'maintenance',
    area,
    internalKind: kind,
    risk: 'low',
    breaking: primary.breaking,
    source: 'heuristic',
  };
}

export const TRANSLATION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    headline: { type: 'STRING', description: 'One friendly English sentence (max 25 words) describing ONLY what the provided PR title / commits / files / diff show. Internal changes (tests, CI, refactors, docs, dependencies) must be described as internal improvements, never as customer-facing fixes.' },
    bullets: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 3, maxItems: 3, description: 'Three plain-English takeaways, each directly supported by the PR title, commit messages, file paths or diff. Never invent symptoms, user complaints or product areas.' },
    detailedBreakdown: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 2, maxItems: 20, description: 'Jargon-free English breakdown of every change that is actually visible in the source. Use as few points as the evidence supports — never pad with guesses.' },
    headlineAr: { type: 'STRING', description: 'Natural Modern Standard Arabic version of the headline with exactly the same meaning (no added claims).' },
    bulletsAr: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 3, maxItems: 3, description: 'Modern Standard Arabic versions of the three bullets with exactly the same meaning (no added claims).' },
    detailedBreakdownAr: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 2, maxItems: 20, description: 'Modern Standard Arabic version of detailedBreakdown with exactly the same meaning (no added claims).' },
    impact: { type: 'STRING', enum: ['feature', 'fix', 'improvement', 'security', 'maintenance'], description: 'Use "maintenance" for tests, CI, refactors, docs and dependency updates.' },
    area: { type: 'STRING', description: 'Short product area in plain language taken from the source, e.g. "automated tests", "sign-in". Never guess an area that the source does not mention.' },
    risk: { type: 'STRING', enum: ['low', 'medium', 'high'] },
  },
  required: ['headline', 'bullets', 'detailedBreakdown', 'headlineAr', 'bulletsAr', 'detailedBreakdownAr', 'impact', 'area', 'risk'],
};

const GROUNDING_RULES = `GROUNDING RULES (these override every other instruction):
1. Derive the headline, bullets and breakdown STRICTLY from the PR title, PR description, commit messages, changed file paths and diff provided below. Every sentence must be traceable to that source.
2. NEVER invent symptoms, customer complaints, bug reports, affected screens or business areas. If the source does not literally mention payments, billing, checkout, refunds, dates/times, login/sign-in, passwords or security, you MUST NOT mention them.
3. If the change only touches automated tests, regression assertions, CI/build tooling, linting, refactoring, documentation or dependency versions, say plainly that it is an internal reliability/testing improvement and that nothing changes for customers. Never describe it as a user-facing bug fix, even if the title starts with "Fix".
4. If the source is too thin to explain why or how something affects customers, say less — do not guess. A short, accurate summary is always better than a detailed, invented one.
5. The Arabic fields must say exactly the same thing as the English fields — no extra claims.`;

function sourceBlock(change, { maxDiffChars, maxCommits = 30, maxFiles = 60 }) {
  const commits = (change.commits || [])
    .slice(0, maxCommits)
    .map((c) => `- ${c.sha ? c.sha.slice(0, 7) : ''} ${String(c.message).slice(0, 500)}`)
    .join('\n');
  const stats = change.stats || {};
  const diff = change.diffExcerpt ? String(change.diffExcerpt).slice(0, maxDiffChars) : '(not available)';
  const internalKind = classifyInternalChange(change);
  return `Repository: ${change.repo || 'unknown'}
Branch: ${change.branch || change.pr?.headBranch || 'unknown'} (main branch: ${change.defaultBranch || 'main'})
${change.pr ? `Pull request #${change.pr.number} title: ${change.pr.title}\nPull request description:\n${String(change.pr.body || '(empty)').slice(0, 1500)}` : 'Pull request: (none — direct push)'}
Commits:
${commits || '(none)'}
Stats: ${stats.filesChanged ?? '?'} files changed, +${stats.additions ?? '?'} / -${stats.deletions ?? '?'} lines
Changed files: ${(stats.files || []).slice(0, maxFiles).join(', ') || '(not available)'}
Automatic pre-classification: ${internalKind ? `INTERNAL-ONLY change (${internalKind}) — describe it as an internal reliability/testing improvement with no customer-facing change.` : 'may be customer-facing — describe only what the source shows.'}

Diff excerpt:
${diff}`;
}

export function buildTranslationPrompt(change, { maxDiffChars = 12000 } = {}) {
  return `You are DevBrief, an assistant that explains software changes to non-technical small-business owners in both English and Arabic.

${GROUNDING_RULES}

Style:
- Plain, everyday language for someone with zero programming knowledge. Use "we" (and plural first person in Arabic) for the development team.
- If a technical term is unavoidable, define it in plain words in parentheses right after it.
- Bullets: 3 specific points about what actually changed. No status filler such as "It has been added to the main version of the app" (the card shows a status badge separately).
- Detailed breakdown: one point per real change visible in the source (2 to 20 points). Do not pad.
- Event status: ${describeKind(change)}.

Examples:
Raw: "fix(auth): resolve JWT expiration bug in OAuth middleware"
Headline: "We fixed an issue where customers were getting randomly logged out when trying to sign in."
Raw: "Fix stale Nexus approval regression assertions" (only test files changed)
Headline: "We updated the automated tests for the Nexus approval flow — an internal reliability and testing improvement; nothing changes for customers."

SOURCE:
${sourceBlock(change, { maxDiffChars })}`;
}

/**
 * Second-pass AI review prompt: removes anything not supported by the source (grounding first),
 * then fixes clarity, filler and Arabic quality.
 */
export function buildReviewPrompt(draft, change, { maxDiffChars = 6000 } = {}) {
  return `You are a senior product editor fact-checking a draft update summary before it is shown to a non-technical business owner.

${GROUNDING_RULES}

Review the draft JSON below against the SOURCE and return a corrected version:
1. Grounding (most important): delete or rewrite every claim that is not directly supported by the SOURCE — especially any mention of payments, billing, checkout, refunds, dates/times, login, passwords or security that the SOURCE does not contain. If the SOURCE is internal-only (tests, CI, refactor, docs, dependencies), the summary must say it is an internal reliability/testing improvement with no customer-facing change.
2. Clarity: every sentence must make sense and match the SOURCE.
3. No filler: remove vague status filler ("It's been added to the main version", "This gives customers more they can do").
4. Plain language: define any unavoidable technical term in parentheses.
5. Arabic: headlineAr, bulletsAr and detailedBreakdownAr must be natural Modern Standard Arabic with exactly the English meaning.

SOURCE:
${sourceBlock(change, { maxDiffChars, maxCommits: 20 })}

Draft to review:
${JSON.stringify(draft)}`;
}

function describeKind(change) {
  const isDefault = change.branch && change.branch === change.defaultBranch;
  if (change.kind === 'pull_request_opened') return 'proposed and waiting for review, NOT live yet';
  if (change.kind === 'pull_request_merged') return 'approved and merged into the main version';
  return isDefault ? 'pushed directly to the main version' : 'work in progress on a separate branch, NOT live yet';
}

/** Validate a model response; fall back to the grounded heuristic for anything missing. */
export function coerceTranslation(raw, change) {
  const fallback = heuristicTranslate(change);
  if (!raw || typeof raw !== 'object') return fallback;
  const str = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const bullets = Array.isArray(raw.bullets) ? raw.bullets.map((b) => str(b, 280)).filter(Boolean) : [];
  while (bullets.length < 3) bullets.push(fallback.bullets[bullets.length]);
  const bulletsAr = Array.isArray(raw.bulletsAr) ? raw.bulletsAr.map((b) => str(b, 320)).filter(Boolean) : [];
  while (bulletsAr.length < 3) bulletsAr.push(fallback.ar.bullets[bulletsAr.length]);
  const detailed = Array.isArray(raw.detailedBreakdown) ? raw.detailedBreakdown.map((b) => str(b, 400)).filter(Boolean) : [];
  const detailedAr = Array.isArray(raw.detailedBreakdownAr) ? raw.detailedBreakdownAr.map((b) => str(b, 450)).filter(Boolean) : [];
  return withSemanticCheck(
    {
      headline: str(raw.headline, 200) || fallback.headline,
      bullets: bullets.slice(0, 3),
      detailedBreakdown: detailed.length ? detailed.slice(0, 20) : fallback.detailedBreakdown,
      ar: {
        headline: str(raw.headlineAr, 240) || fallback.ar.headline,
        bullets: bulletsAr.slice(0, 3),
        detailedBreakdown: detailedAr.length ? detailedAr.slice(0, 20) : fallback.ar.detailedBreakdown,
      },
      impact: IMPACT_LABELS[raw.impact] ? raw.impact : fallback.impact,
      area: str(raw.area, 60) || fallback.area,
      risk: ['low', 'medium', 'high'].includes(raw.risk) ? raw.risk : fallback.risk,
      breaking: fallback.breaking,
      source: 'gemini',
    },
    change,
  );
}

// ---- Semantic mismatch detector ------------------------------------------------------------------------------
// Post-generation guard: every high-impact domain claim in the generated prose (EN + AR) must have at least one
// piece of evidence in the source (PR title/body, commit messages, file paths, diff). Claims with zero evidence
// flag the draft with `hasSemanticWarning: true` so it cannot be published without developer review.

export const SEMANTIC_DOMAINS = [
  {
    domain: 'payments',
    label: 'Payments / billing',
    prose: /\b(payments?|paying|paid|billing|billed|invoices?|invoicing|charges?|charged|credit cards?|card payments?|subscriptions?|stripe|paypal)\b/i,
    proseAr: /(الدفع|المدفوعات|مدفوعات|الفواتير|فاتورة|فواتير|الاشتراكات|بطاقة الائتمان|بطاقات الدفع)/,
    evidence: /\b(pay|payment|payments|paid|paying|payout|payouts|billing|bill|bills|invoice\w*|charge\w*|stripe|paypal|subscription\w*|card|cards|price\w*|pricing|amount|amounts|currency|money|wallet)\b/i,
  },
  {
    domain: 'checkout',
    label: 'Checkout / cart',
    prose: /\b(checkout|check-out|shopping carts?|carts?|baskets?|purchases?|purchasing)\b/i,
    proseAr: /(إتمام الطلب|إتمام الشراء|سلة المشتريات|سلة التسوق|عملية الشراء)/,
    evidence: /\b(checkout|check out|cart|carts|basket|baskets|purchase\w*|order|orders)\b/i,
  },
  {
    domain: 'refund',
    label: 'Refunds',
    prose: /\brefund(s|ed|ing)?\b/i,
    proseAr: /(استرداد|استرجاع المبلغ|إرجاع المبلغ)/,
    evidence: /\b(refund\w*|chargeback\w*|reversal\w*)\b/i,
  },
  {
    domain: 'datetime',
    label: 'Dates / times',
    prose: /\b(dates?|date\/time|time ?zones?|timezones?|timestamps?|calendars?|times? (?:were|was|are|is|showing|shown|displayed|display))\b/i,
    proseAr: /(التاريخ|التواريخ|تواريخ|الأوقات|المنطقة الزمنية|التقويم)/,
    evidence: /\b(date|dates|datetime|time|times|timezone\w*|tz|timestamp\w*|clock|calendar\w*|schedul\w*|moment|dayjs|luxon|iso string|to locale\w*)\b/i,
  },
  {
    domain: 'login',
    label: 'Login / sign-in',
    prose: /\b(log(?:ged|ging)?[ -]?(?:in|out)|logins?|logouts?|sign(?:ed|ing)?[ -]?(?:in|out)|authenticat\w*|login sessions?)\b/i,
    proseAr: /(تسجيل الدخول|تسجيل الخروج|المصادقة)/,
    evidence: /\b(auth\w*|login\w*|logout\w*|log in|log out|sign in|signin|sign out|signout|session\w*|jwt|oauth|sso|token\w*|credential\w*)\b/i,
  },
  {
    domain: 'password',
    label: 'Passwords',
    prose: /\bpass(?:words?|codes?)\b/i,
    proseAr: /(كلمة المرور|كلمات المرور)/,
    evidence: /\b(password\w*|passwd|passphrase\w*|passcode\w*|credential\w*)\b/i,
  },
  {
    domain: 'security',
    label: 'Security',
    prose: /\b(secur(?:e|ity|ed|ing)|vulnerab\w*|exploits?|breach\w*|hack(?:ers?|ed|ing)?|encrypt\w*|attacks?|xss|csrf)\b/i,
    proseAr: /(الأمان|الأمن|ثغرة|ثغرات|اختراق|التشفير|تشفير)/,
    evidence: /\b(secur\w*|vulnerab\w*|cve|xss|csrf|inject\w*|sanitiz\w*|escap\w*|encrypt\w*|permission\w*|rbac|exploit\w*|hash\w*|rules|auth\w*)\b/i,
  },
];

/** All source text the summary is allowed to draw from. */
export function collectSourceText(change = {}) {
  return [
    change.pr?.title,
    change.pr?.body,
    change.sourceTitle,
    ...(change.commits || []).map((c) => c?.message),
    ...(change.stats?.files || []),
    change.diffExcerpt,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Domains that have at least one piece of evidence in the source change. */
export function detectEvidenceDomains(change = {}) {
  const text = normalizeForMatch(collectSourceText(change));
  const found = new Set(SEMANTIC_DOMAINS.filter((d) => d.evidence.test(text)).map((d) => d.domain));
  // Evidence computed earlier (e.g. with the full diff, before it was stripped from the stored doc) still counts.
  for (const d of change.evidenceDomains || []) found.add(d);
  return [...found];
}

function proseFields(summary = {}) {
  const out = [];
  const push = (field, v) => typeof v === 'string' && v.trim() && out.push([field, v]);
  push('headline', summary.headline);
  (summary.bullets || []).forEach((b, i) => push(`bullets.${i}`, b));
  (summary.detailedBreakdown || []).forEach((b, i) => push(`detailedBreakdown.${i}`, b));
  push('ar.headline', summary.ar?.headline);
  (summary.ar?.bullets || []).forEach((b, i) => push(`ar.bullets.${i}`, b));
  (summary.ar?.detailedBreakdown || []).forEach((b, i) => push(`ar.detailedBreakdown.${i}`, b));
  return out;
}

/**
 * Compares high-impact domain claims in the generated prose against the source.
 * `source` is either a change/update object or `{ evidenceDomains: [...] }`.
 * @returns {{ hasSemanticWarning: boolean, semanticWarnings: Array<{domain,label,term,field}>, evidenceDomains: string[] }}
 */
export function detectSemanticMismatch(summary, source = {}) {
  const evidenceDomains = detectEvidenceDomains(source);
  const evidence = new Set(evidenceDomains);
  const warnings = [];
  for (const d of SEMANTIC_DOMAINS) {
    if (evidence.has(d.domain)) continue;
    for (const [field, text] of proseFields(summary)) {
      const m = field.startsWith('ar.') ? text.match(d.proseAr) || text.match(d.prose) : text.match(d.prose);
      if (m) {
        warnings.push({ domain: d.domain, label: d.label, term: m[0], field });
        break;
      }
    }
  }
  return { hasSemanticWarning: warnings.length > 0, semanticWarnings: warnings, evidenceDomains };
}

/** Attaches `hasSemanticWarning`, `semanticWarnings` and `evidenceDomains` to a summary. */
export function withSemanticCheck(summary, source) {
  if (!summary) return summary;
  return { ...summary, ...detectSemanticMismatch(summary, source) };
}


/** Returns `{ headline, bullets, detailedBreakdown, ... }` in the requested UI language (`'en'`, `'fr'`, or `'ar'`). */
export function localizedSummary(summary, changeOrUpdate, lang = 'en') {
  if (!summary) return null;
  const translations = summary.translations || changeOrUpdate?.translations || null;
  const tr = translations?.[lang];
  if (tr?.headline && Array.isArray(tr?.bullets) && tr.bullets.length) {
    return {
      ...summary,
      headline: tr.headline,
      bullets: tr.bullets,
      detailedBreakdown:
        Array.isArray(tr.detailedBreakdown) && tr.detailedBreakdown.length
          ? tr.detailedBreakdown
          : tr.bullets,
    };
  }
  const fallback = changeOrUpdate ? heuristicTranslate(changeOrUpdate) : null;
  if (lang === 'ar') {
    if (summary.ar?.headline && Array.isArray(summary.ar?.bullets) && summary.ar.bullets.length) {
      return {
        ...summary,
        headline: summary.ar.headline,
        bullets: summary.ar.bullets,
        detailedBreakdown:
          Array.isArray(summary.ar.detailedBreakdown) && summary.ar.detailedBreakdown.length
            ? summary.ar.detailedBreakdown
            : fallback?.ar?.detailedBreakdown || summary.ar.bullets,
      };
    }
    if (fallback) {
      return {
        ...summary,
        headline: fallback.ar.headline,
        bullets: fallback.ar.bullets,
        detailedBreakdown: fallback.ar.detailedBreakdown,
      };
    }
    return summary;
  }
  if (lang === 'fr' && summary.fr?.headline && Array.isArray(summary.fr?.bullets) && summary.fr.bullets.length) {
    return {
      ...summary,
      headline: summary.fr.headline,
      bullets: summary.fr.bullets,
      detailedBreakdown:
        Array.isArray(summary.fr.detailedBreakdown) && summary.fr.detailedBreakdown.length
          ? summary.fr.detailedBreakdown
          : summary.fr.bullets,
    };
  }
  return {
    ...summary,
    detailedBreakdown:
      Array.isArray(summary.detailedBreakdown) && summary.detailedBreakdown.length
        ? summary.detailedBreakdown
        : fallback?.detailedBreakdown || summary.bullets || [],
  };
}

// ---- Hard Evidence Guardrails --------------------------------------------------------------------------------
// Deterministic post-check veto: prevents hallucinated live/deployed, migration-executed, or business-result claims.

const MIGRATION_FILE_RE = /(^|\/)(migrations?\/|firestore\.rules$|firestore\.indexes\.json$|schema\.[^/]+$)|\.sql$/i;
const TEST_OR_CI_FILE_RE = /(^|\/)(__tests__\/|\.github\/workflows\/)|\.test\.|\.spec\./i;

/** Production deploy receipt for this exact revision (a receipt for another revision never counts). */
export function hasProductionDeploymentEvidence(change = {}) {
  return hasVerifiedProductionDeploy(change);
}

export function hasMigrationFiles(change = {}) {
  const files = Array.isArray(change?.stats?.files) ? change.stats.files : [];
  return files.some((f) => MIGRATION_FILE_RE.test(String(f || '')));
}

function hasTestOrCiFiles(change = {}) {
  const files = Array.isArray(change?.stats?.files) ? change.stats.files : [];
  if (files.length > 0 && files.every((f) => TEST_OR_CI_FILE_RE.test(String(f || '')) || Boolean(fileKind(String(f || ''))))) {
    return true;
  }
  const internalKind = classifyInternalChange(change);
  return internalKind === 'testing' || internalKind === 'ci';
}

const LIVE_CLAIM_RE = {
  en: /\b(?:is\s+now\s+live(?:\s+on\s+the\s+(?:main\s+app|live\s+site|site))?|now\s+live(?:\s+on\s+the\s+(?:main\s+app|live\s+site|site))?|live\s+in\s+production|now\s+available\s+on\s+the\s+live\s+site|deployed\s+to\s+(?:production|users|customers)|in\s+production\s+now)\b/gi,
  fr: /\b(?:est\s+maintenant\s+en\s+ligne|maintenant\s+en\s+ligne|en\s+production\s+maintenant|déployé\s+en\s+production|disponible\s+en\s+production|déployé\s+pour\s+les\s+utilisateurs)\b/gi,
  ar: /(?:متاح الآن على التطبيق الرئيسي|متاح الآن في الإنتاج|منشور الآن للمستخدمين|تم النشر في الإنتاج)/g,
};

const LIVE_REPLACEMENT = {
  en: 'Merged to codebase; production deployment unverified',
  fr: 'Fusionné dans le code source ; déploiement en production non vérifié',
  ar: 'تم الدمج في قاعدة الشيفرة؛ النشر في بيئة الإنتاج غير مؤكد',
};

const MIGRATION_CLAIM_RE = {
  en: /\b(?:database\s+(?:has\s+been\s+)?migrated|schema\s+(?:has\s+been\s+)?updated\s+in\s+production|migration\s+(?:completed|executed|applied)\s+in\s+production|live\s+database\s+updated)\b/gi,
  fr: /\b(?:base\s+de\s+données\s+migrée|schéma\s+mis\s+à\s+jour\s+en\s+production|migration\s+exécutée\s+en\s+production)\b/gi,
  ar: /(?:تم ترحيل قاعدة البيانات|تم تحديث المخطط في الإنتاج|تم تنفيذ الترحيل في الإنتاج)/g,
};

const MIGRATION_REPLACEMENT = {
  en: 'Database migration file added; production execution unverified',
  fr: 'Fichier de migration de base de données ajouté ; exécution en production non vérifiée',
  ar: 'تمت إضافة ملف ترحيل قاعدة البيانات؛ التنفيذ في بيئة الإنتاج غير مؤكد',
};

const TEST_BUSINESS_CLAIM_RE = {
  en: /\b(?:improv(?:e|ed|es|ing)\s+(?:customer\s+)?(?:conversion|revenue|sales)|boost(?:s|ed|ing)?\s+(?:conversion|revenue|sales)|(?:faster|better)\s+live\s+performance|increas(?:e|ed|es|ing)\s+(?:revenue|conversion))\b/gi,
  fr: /\b(?:améliore(?:r|nt)?\s+(?:la\s+conversion|le\s+chiffre\s+d'affaires|les\s+ventes)|meilleure\s+performance\s+en\s+production)\b/gi,
  ar: /(?:تحسين\s+(?:معدل\s+التحويل|الإيرادات|المبيعات)|أداء\s+أفضل\s+في\s+الإنتاج)/g,
};

const TEST_BUSINESS_REPLACEMENT = {
  en: 'verified automated checks only; no direct live business or performance impact',
  fr: 'vérification des tests automatisés uniquement ; aucun impact direct en production',
  ar: 'تحقق من الاختبارات التلقائية فقط؛ دون تأثير مباشر على الأداء أو النتائج التجارية في الإنتاج',
};

function rewriteBlockWithGuardrails(block, lang, { checkLive, checkMigration, checkTestBusiness }, appliedSet) {
  if (!block || typeof block !== 'object') return block;

  const scrub = (text) => {
    if (typeof text !== 'string' || !text.trim()) return text;
    let out = text;
    if (checkLive && LIVE_CLAIM_RE[lang]?.test(out)) {
      LIVE_CLAIM_RE[lang].lastIndex = 0;
      out = out.replace(LIVE_CLAIM_RE[lang], LIVE_REPLACEMENT[lang]);
      appliedSet.add('merged_not_live');
    }
    if (checkMigration && MIGRATION_CLAIM_RE[lang]?.test(out)) {
      MIGRATION_CLAIM_RE[lang].lastIndex = 0;
      out = out.replace(MIGRATION_CLAIM_RE[lang], MIGRATION_REPLACEMENT[lang]);
      appliedSet.add('migration_not_executed');
    }
    if (checkTestBusiness && TEST_BUSINESS_CLAIM_RE[lang]?.test(out)) {
      TEST_BUSINESS_CLAIM_RE[lang].lastIndex = 0;
      out = out.replace(TEST_BUSINESS_CLAIM_RE[lang], TEST_BUSINESS_REPLACEMENT[lang]);
      appliedSet.add('test_pass_not_business_result');
    }
    return out;
  };

  return {
    ...block,
    headline: scrub(block.headline),
    bullets: Array.isArray(block.bullets) ? block.bullets.map(scrub) : block.bullets,
    detailedBreakdown: Array.isArray(block.detailedBreakdown)
      ? block.detailedBreakdown.map(scrub)
      : block.detailedBreakdown,
  };
}

/**
 * Enforces hard evidence guardrails across EN/FR/AR translations:
 *   1. Merged != Live (unless deploymentVerified / deployment_status success)
 *   2. Migration File != Migration Executed (unless migrationExecuted === true)
 *   3. Test Pass != Business Result
 */
export function applyEvidenceGuardrails(translations = {}, change = {}) {
  const checkLive = !hasProductionDeploymentEvidence(change);
  const checkMigration = hasMigrationFiles(change) && !hasMigrationExecutionReceipt(change);
  const checkTestBusiness = hasTestOrCiFiles(change);
  const appliedSet = new Set();

  const opts = { checkLive, checkMigration, checkTestBusiness };
  const en = rewriteBlockWithGuardrails(translations.en, 'en', opts, appliedSet);
  const fr = rewriteBlockWithGuardrails(translations.fr, 'fr', opts, appliedSet);
  const ar = rewriteBlockWithGuardrails(translations.ar, 'ar', opts, appliedSet);

  // If migration files exist without execution proof, flag migration_not_executed and ensure explicit note
  if (checkMigration) {
    appliedSet.add('migration_not_executed');
    const noteEn = `${MIGRATION_REPLACEMENT.en}.`;
    const noteFr = `${MIGRATION_REPLACEMENT.fr}.`;
    const noteAr = `${MIGRATION_REPLACEMENT.ar}.`;
    if (en?.detailedBreakdown && !en.detailedBreakdown.some((l) => /migration file added/i.test(l))) {
      en.detailedBreakdown = [...en.detailedBreakdown, noteEn];
    }
    if (fr?.detailedBreakdown && !fr.detailedBreakdown.some((l) => /fichier de migration/i.test(l))) {
      fr.detailedBreakdown = [...fr.detailedBreakdown, noteFr];
    }
    if (ar?.detailedBreakdown && !ar.detailedBreakdown.some((l) => /ملف ترحيل قاعدة البيانات/.test(l))) {
      ar.detailedBreakdown = [...ar.detailedBreakdown, noteAr];
    }
  }

  return {
    translations: { en, fr, ar },
    evidenceGuardrailsApplied: [...appliedSet],
  };
}

/**
 * Full zero-token post-check used on deterministic and Council output alike:
 *   1. applyEvidenceGuardrails (hard vetoes, unchanged), then
 *   2. applyExplanationRepairs (evidence-gated EN/FR/AR repair rules from repairRules.js).
 * @returns {{ translations, evidenceGuardrailsApplied: string[], repairsApplied: object[], evidenceBundle: object }}
 */
export function guardTranslations(translations = {}, change = {}, { evidenceBundle = null, generation = null } = {}) {
  const bundle = evidenceBundle || buildEvidenceBundle(change, { generation });
  const guarded = applyEvidenceGuardrails(translations, change);
  const repaired = applyExplanationRepairs(guarded.translations, bundle);
  return {
    translations: repaired.translations,
    evidenceGuardrailsApplied: guarded.evidenceGuardrailsApplied,
    repairsApplied: repaired.repairsApplied,
    evidenceBundle: bundle,
  };
}
