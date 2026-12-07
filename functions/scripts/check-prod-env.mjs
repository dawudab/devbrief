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
