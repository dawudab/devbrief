#!/usr/bin/env node
/**
 * Pre-deploy guard: fails if ALLOW_SIMULATION=true is set in production environment or functions/.env*.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FUNCTIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const ALLOW_TRUE_RE = /^\s*ALLOW_SIMULATION\s*=\s*["']?true["']?\s*(?:#.*)?$/im;

const violations = [];

if (String(process.env.ALLOW_SIMULATION || '').trim().toLowerCase() === 'true') {
  violations.push('process.env.ALLOW_SIMULATION=true');
}

const envFiles = readdirSync(FUNCTIONS_DIR).filter(
  (name) =>
    (name === '.env' || name.startsWith('.env.')) &&
    !name.endsWith('.example') &&
    !name.endsWith('.local'),
);

for (const file of envFiles) {
  const fullPath = join(FUNCTIONS_DIR, file);
  if (!existsSync(fullPath)) continue;
  const content = readFileSync(fullPath, 'utf8');
  if (ALLOW_TRUE_RE.test(content)) {
    violations.push(`functions/${file} sets ALLOW_SIMULATION=true`);
  }
}

if (violations.length > 0) {
  console.error('[predeploy] Blocked: ALLOW_SIMULATION=true must NOT be enabled in production:');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log('[predeploy] Production environment check passed (ALLOW_SIMULATION is disabled).');

// ---- Stripe billing: warn only (never blocks a deploy while billing is still in test / pilot mode) ----------------
const STRIPE_PRICE_PARAMS = ['STRIPE_PRICE_SOLO_MONTHLY', 'STRIPE_PRICE_STUDIO_MONTHLY'];
const STRIPE_SECRETS = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'];

function readEnvValue(name) {
  if (String(process.env[name] || '').trim()) return String(process.env[name]).trim();
  for (const file of envFiles) {
    const content = readFileSync(join(FUNCTIONS_DIR, file), 'utf8');
    const m = content.match(new RegExp(`^\\s*${name}\\s*=\\s*["']?([^"'#\\s]*)`, 'm'));
    if (m && m[1]) return m[1];
  }
  return '';
}

const stripeWarnings = [];
for (const name of STRIPE_PRICE_PARAMS) {
  const value = readEnvValue(name);
  if (!value) stripeWarnings.push(`${name} is not set in functions/.env (self-serve checkout for that plan will be disabled)`);
  else if (!value.startsWith('price_')) stripeWarnings.push(`${name} does not look like a Stripe Price ID (expected "price_...")`);
}
if (!readEnvValue('STRIPE_PRICE_TEAM_MONTHLY')) {
  stripeWarnings.push('STRIPE_PRICE_TEAM_MONTHLY is not set (optional: Team stays contact-sales)');
}
if (stripeWarnings.length > 0) {
  console.warn('[predeploy] Stripe billing warnings (deploy continues):');
  for (const w of stripeWarnings) console.warn(`  - ${w}`);
}
console.warn(
  `[predeploy] Reminder: billing functions bind the secrets ${STRIPE_SECRETS.join(', ')}. ` +
    'Create them once with `firebase functions:secrets:set <NAME>` (test-mode values are fine while piloting).',
);
