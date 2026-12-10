/**
 * Deterministic PR-explanation repair rules (EN / FR / AR). Zero tokens: pure regex rewrites keyed on the evidence
 * bundle from evidence.js. Generalized from the anti-claims in xinblack/devsync-registry-public
 * (fixtures/DGI-PR-REPAIRS-01.json): NO_UNPROVEN_RELEASE, NO_SHIPPED_WITHOUT_PROOF, NO_LIVE_FROM_PREVIEW,
 * NO_STAGING_MIGRATION_PROMOTION, NO_PRODUCTION_MIGRATION, NO_FALLBACK_PROMOTION.
 *
 * Runs AFTER translator-core's applyEvidenceGuardrails as a second layer. Every replacement is idempotent: it never
 * matches any rule's pattern, so re-running repairs on repaired text is a no-op.
 */

const LANGS = ['en', 'fr', 'ar'];
const MAX_RECORDED_REPAIRS = 12;

/** Latin-script phrase with Unicode-aware word boundaries (\b breaks on accented letters). */
const W = (src) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${src})(?![\\p{L}\\p{N}])`, 'giu');
/** Arabic phrase (attached prefixes make word boundaries unreliable). */
const A = (src) => new RegExp(src, 'gu');

const NOT_PREVIEW_EN = String.raw`(?!\s+(?:to|in|on)\s+(?:staging|preview|a\s+preview|test))`;
const NOT_PREVIEW_FR = String.raw`(?!\s+(?:en|sur)\s+(?:staging|préproduction|pré-production|préversion|test))`;

/** What the code state actually supports, per language. */
const STATE_PHRASE = {
  merged: {
    en: 'merged into the codebase (production deployment unverified)',
    fr: 'fusionné dans le code (déploiement en production non vérifié)',
    ar: 'تم دمجه في الشيفرة (النشر في الإنتاج غير مؤكد)',
  },
  'default-branch-push': {
    en: 'pushed to the main codebase (production deployment unverified)',
    fr: 'poussé dans le code principal (déploiement en production non vérifié)',
    ar: 'تم رفعه إلى الشيفرة الرئيسية (النشر في الإنتاج غير مؤكد)',
  },
  'open-pr': {
    en: 'proposed in an open pull request (not yet merged or deployed)',
    fr: 'proposé dans une pull request ouverte (ni fusionné ni déployé)',
    ar: 'مقترح في طلب دمج مفتوح (لم يُدمج أو يُنشر بعد)',
  },
  'branch-push': {
    en: 'pushed to a working branch (not yet released)',
    fr: 'poussé sur une branche de travail (pas encore publié)',
    ar: 'تم رفعه إلى فرع عمل (لم يُطلق بعد)',
  },
};

const STATE_LABEL = {
  merged: { en: 'Merged (not yet verified live)', fr: 'Fusionné (mise en ligne non vérifiée)', ar: 'تم الدمج (النشر غير مؤكد)' },
  'default-branch-push': { en: 'Code update (not yet verified live)', fr: 'Mise à jour du code (mise en ligne non vérifiée)', ar: 'تحديث للشيفرة (النشر غير مؤكد)' },
  'open-pr': { en: 'Proposed', fr: 'Proposé', ar: 'مقترح' },
  'branch-push': { en: 'In progress', fr: 'En cours', ar: 'قيد العمل' },
};

const PROD_UNVERIFIED = { en: 'production unverified', fr: 'production non vérifiée', ar: 'الإنتاج غير مؤكد' };

const MIGRATION_PHRASE = {
  en: 'migration prepared (production execution unverified)',
  fr: 'migration préparée (exécution en production non vérifiée)',
  ar: 'تم تجهيز الترحيل (التنفيذ في الإنتاج غير مؤكد)',
};

const NOT_MERGED_PHRASE = {
  'open-pr': {
    en: 'proposed in an open pull request (not yet merged)',
    fr: 'proposé dans une pull request ouverte (pas encore fusionné)',
    ar: 'مقترح في طلب دمج مفتوح (لم يُدمج بعد)',
  },
  'branch-push': {
    en: 'pushed to a working branch (not yet merged)',
    fr: 'poussé sur une branche de travail (pas encore fusionné)',
    ar: 'تم رفعه إلى فرع عمل (لم يُدمج بعد)',
  },
};

const DRAFT_HELD_PHRASE = {
  en: 'held as a draft for developer review',
  fr: 'conservé en brouillon pour revue',
  ar: 'محفوظ كمسودة بانتظار المراجعة',
};

const stateOf = (bundle) => STATE_PHRASE[bundle?.codeState] ? bundle.codeState : 'merged';
const withAux = (groups, phrase) => (groups?.aux ? `${groups.aux} ${phrase}` : phrase);

/**
 * Each rule: when(bundle) gates it on evidence; patterns[lang] = [{ re, to(lang, bundle, groups) }].
 */
export const REPAIR_RULES = [
  {
    id: 'unverified_release_claim',
    reason: 'No production deployment receipt for this revision; release/live wording replaced with verified code state.',
    when: (b) => !b?.hasProductionDeployEvidence,
    patterns: {
      en: [
        {
          re: W(String.raw`(?<aux>is|are|has\s+been|have\s+been|was|were)\s+(?:now\s+|already\s+)?(?:live|shipped|released|launched|deployed|rolled\s+out)(?:\s+(?:in|to|for)\s+(?:production|prod|customers|clients|(?:all\s+)?users|everyone))?${NOT_PREVIEW_EN}`),
          to: (l, b, g) => withAux(g, STATE_PHRASE[stateOf(b)][l]),
        },
        {
          re: W(String.raw`(?:shipped|released|rolled\s+out|deployed|launched)\s+(?:to|in|for)\s+(?:production|prod|customers|clients|(?:all\s+)?users|everyone)`),
          to: (l, b) => STATE_PHRASE[stateOf(b)][l],
        },
        {
          re: W(String.raw`(?:now\s+|already\s+)?live\s+(?:in\s+production|for\s+(?:all\s+)?(?:customers|clients|users)|on\s+the\s+(?:live\s+)?site)`),
          to: (l, b) => STATE_PHRASE[stateOf(b)][l],
        },
        { re: W(String.raw`production[-\s]verified|verified\s+in\s+production`), to: (l) => PROD_UNVERIFIED[l] },
        {
          re: W(String.raw`(?:now\s+live|shipped|released|launched)(?=\s*[:–—])`),
          to: (l, b) => STATE_LABEL[stateOf(b)][l],
        },
      ],
      fr: [
        {
          re: W(String.raw`(?<aux>est|sont|a\s+été|ont\s+été)\s+(?:maintenant\s+|désormais\s+|déjà\s+)?(?:en\s+ligne|livrée?s?|déployée?s?|lancée?s?)(?:\s+(?:en\s+production|aux\s+clients|(?:pour|à)\s+tous\s+les\s+utilisateurs))?${NOT_PREVIEW_FR}`),
          to: (l, b, g) => withAux(g, STATE_PHRASE[stateOf(b)][l]),
        },
        {
          re: W(String.raw`(?:livrée?s?|déployée?s?|lancée?s?)\s+(?:en\s+production|aux\s+clients|(?:pour|à)\s+tous\s+les\s+utilisateurs)`),
          to: (l, b) => STATE_PHRASE[stateOf(b)][l],
        },
        {
          re: W(String.raw`(?:maintenant\s+|désormais\s+)?(?:en\s+ligne\s+pour\s+(?:tous\s+)?les\s+(?:clients|utilisateurs)|disponibles?\s+(?:en\s+production|pour\s+tous\s+les\s+utilisateurs))`),
          to: (l, b) => STATE_PHRASE[stateOf(b)][l],
        },
        { re: W(String.raw`vérifiée?s?\s+en\s+production|production\s+vérifiée`), to: (l) => PROD_UNVERIFIED[l] },
      ],
      ar: [
        {
          re: A(String.raw`(?:(?:أصبح|أصبحت)\s+)?(?:متاح|متاحة)\s+الآن\s+(?:لجميع\s+)?(?:العملاء|المستخدمين)`),
          to: (l, b) => STATE_PHRASE[stateOf(b)][l],
        },
        { re: A(String.raw`(?:مباشر|مباشرة)\s+في\s+(?:بيئة\s+)?الإنتاج`), to: (l, b) => STATE_PHRASE[stateOf(b)][l] },
        {
          re: A(String.raw`تم\s+(?:إطلاقه|إطلاقها|الإطلاق|نشره|نشرها)\s+(?:للعملاء|للمستخدمين|في\s+(?:بيئة\s+)?الإنتاج)`),
          to: (l, b) => STATE_PHRASE[stateOf(b)][l],
        },
        { re: A(String.raw`تم\s+التحقق\s+(?:منه\s+|منها\s+)?في\s+(?:بيئة\s+)?الإنتاج`), to: (l) => PROD_UNVERIFIED[l] },
      ],
    },
  },
  {
    id: 'unverified_migration_claim',
    reason: 'No production migration-execution receipt; migration/schema-change wording replaced with "prepared, execution unverified".',
    when: (b) => !b?.hasMigrationExecutionEvidence,
    patterns: {
      en: [
        {
          re: W(String.raw`(?:the\s+)?(?:production\s+)?database\s+(?:has\s+been\s+|was\s+|is\s+)?(?:migrated|updated\s+in\s+production)`),
          to: (l) => MIGRATION_PHRASE[l],
        },
        {
          re: W(String.raw`(?:applied|ran|executed)\s+(?:the\s+)?(?:database\s+|production\s+)?migrations?(?:\s+in\s+production)?`),
          to: (l) => MIGRATION_PHRASE[l],
        },
        {
          re: W(String.raw`migrations?\s+(?:has\s+been\s+|have\s+been\s+|was\s+|were\s+|is\s+)?(?:executed|applied|completed|run)(?:\s+in\s+production)?`),
          to: (l) => MIGRATION_PHRASE[l],
        },
        {
          re: W(String.raw`(?:updated|migrated)\s+(?:the\s+)?production\s+(?:database|schema)|production\s+(?:database|schema)\s+(?:has\s+been\s+|was\s+)?(?:updated|migrated|changed)`),
          to: (l) => MIGRATION_PHRASE[l],
        },
      ],
      fr: [
        { re: W(String.raw`(?:la\s+)?base\s+de\s+données\s+(?:a\s+été\s+|est\s+)?migrée`), to: (l) => MIGRATION_PHRASE[l] },
        {
          re: W(String.raw`migrations?\s+(?:a\s+été\s+|ont\s+été\s+|est\s+)?(?:appliquée?s?|exécutée?s?)(?:\s+en\s+production)?`),
          to: (l) => MIGRATION_PHRASE[l],
        },
        {
          re: W(String.raw`schéma\s+(?:de\s+production\s+)?mis\s+à\s+jour\s+en\s+production|schéma\s+de\s+production\s+mis\s+à\s+jour`),
          to: (l) => MIGRATION_PHRASE[l],
        },
      ],
      ar: [
        { re: A(String.raw`تم\s+(?:تطبيق|تنفيذ)\s+(?:عملية\s+)?الترحيل`), to: (l) => MIGRATION_PHRASE[l] },
        { re: A(String.raw`تم\s+ترحيل\s+قاعدة\s+البيانات`), to: (l) => MIGRATION_PHRASE[l] },
        { re: A(String.raw`تم\s+تحديث\s+(?:مخطط|قاعدة\s+بيانات)\s+الإنتاج`), to: (l) => MIGRATION_PHRASE[l] },
      ],
    },
  },
  {
    id: 'unverified_merge_claim',
    reason: 'No merge receipt (open pull request or working branch); "merged" wording replaced with the actual code state.',
    when: (b) => b?.codeState === 'open-pr' || b?.codeState === 'branch-push',
    patterns: {
      en: [
        {
          re: W(String.raw`(?:(?<aux>has\s+been|was|is|got)\s+(?:now\s+)?)?merged\s+(?:in)?to\s+(?:the\s+)?(?:main(?:\s+branch)?|codebase|code\s*base|default\s+branch)`),
          to: (l, b, g) => withAux(g, NOT_MERGED_PHRASE[b.codeState][l]),
        },
      ],
      fr: [
        {
          re: W(String.raw`(?:(?<aux>a\s+été|est)\s+)?fusionnée?s?\s+dans\s+(?:la\s+branche\s+principale|le\s+code(?:\s+source)?)`),
          to: (l, b, g) => withAux(g, NOT_MERGED_PHRASE[b.codeState][l]),
        },
      ],
      ar: [
        {
          re: A(String.raw`تم\s+(?:الدمج|دمجه|دمجها|دمج\s+التغيير)\s+في\s+(?:قاعدة\s+الشيفرة|الشيفرة|الفرع\s+الرئيسي)`),
          to: (l, b) => NOT_MERGED_PHRASE[b.codeState][l],
        },
      ],
    },
  },
  {
    id: 'fallback_review_claim',
    reason: 'Generated by offline fallback: no Council review ran, so reviewed/verified/published wording is held as draft.',
    when: (b) => b?.generation === 'offline-fallback',
    patterns: {
      en: [
        {
          re: W(String.raw`(?:verified|approved|reviewed|checked)\s+by\s+(?:the\s+)?(?:AI\s+)?Council|Council[-\s](?:verified|approved|reviewed)|(?:Council\s+)?review\s+(?:has\s+been\s+|was\s+|is\s+)?(?:completed|complete|finished|passed)|published\s+to\s+(?:all\s+)?(?:clients|customers)`),
          to: (l) => DRAFT_HELD_PHRASE[l],
        },
      ],
      fr: [
        {
          re: W(String.raw`(?:vérifiée?s?|approuvée?s?|revue?s?)\s+par\s+le\s+Conseil|revue\s+(?:est\s+|a\s+été\s+)?(?:terminée|complétée|validée)|publiée?s?\s+(?:aux|pour\s+les)\s+clients`),
          to: (l) => DRAFT_HELD_PHRASE[l],
        },
      ],
      ar: [
        {
          re: A(String.raw`(?:تمت\s+مراجعته|تم\s+التحقق\s+منه)\s+من\s+قبل\s+المجلس|اكتملت\s+(?:مراجعة\s+المجلس|المراجعة)|(?:تم\s+)?نشره\s+للعملاء`),
          to: (l) => DRAFT_HELD_PHRASE[l],
        },
      ],
    },
  },
];

function matchCase(original, replacement) {
  const first = original.trimStart()[0];
  if (first && first !== first.toLowerCase() && replacement[0] === replacement[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/**
 * Repairs one string. Returns { text, repairs: [{ ruleId, lang, before, after, reason }] }.
 */
export function repairText(text, lang, bundle) {
  if (typeof text !== 'string' || !text.trim() || !LANGS.includes(lang)) return { text, repairs: [] };
  let out = text;
  const repairs = [];
  for (const rule of REPAIR_RULES) {
    if (!rule.when(bundle)) continue;
    for (const { re, to } of rule.patterns[lang] || []) {
      re.lastIndex = 0;
      out = out.replace(re, (...args) => {
        const match = args[0];
        const groups = typeof args[args.length - 1] === 'object' ? args[args.length - 1] : undefined;
        const after = lang === 'ar' ? to(lang, bundle, groups) : matchCase(match, to(lang, bundle, groups));
        repairs.push({ ruleId: rule.id, lang, before: match, after, reason: rule.reason });
        return after;
      });
    }
  }
  return { text: out, repairs };
}

function repairBlock(block, lang, bundle, sink) {
  if (!block || typeof block !== 'object') return block;
  const fix = (value) => {
    const { text, repairs } = repairText(value, lang, bundle);
    sink.push(...repairs);
    return text;
  };
  return {
    ...block,
    headline: fix(block.headline),
    bullets: Array.isArray(block.bullets) ? block.bullets.map(fix) : block.bullets,
    detailedBreakdown: Array.isArray(block.detailedBreakdown) ? block.detailedBreakdown.map(fix) : block.detailedBreakdown,
  };
}

/**
 * Applies every evidence-gated repair rule to { en, fr, ar } blocks ({ headline, bullets, detailedBreakdown }).
 * @returns {{ translations: object, repairsApplied: Array<{ ruleId, lang, before, after, reason }> }}
 */
export function applyExplanationRepairs(draft = {}, evidenceBundle = null) {
  const bundle = evidenceBundle || {};
  const all = [];
  const translations = { ...draft };
  for (const lang of LANGS) {
    if (draft?.[lang]) translations[lang] = repairBlock(draft[lang], lang, bundle, all);
  }
  const seen = new Set();
  const repairsApplied = [];
  for (const r of all) {
    const key = `${r.ruleId}|${r.lang}|${r.before.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    repairsApplied.push({ ...r, before: r.before.slice(0, 160), after: r.after.slice(0, 160) });
    if (repairsApplied.length >= MAX_RECORDED_REPAIRS) break;
  }
  return { translations, repairsApplied };
}
