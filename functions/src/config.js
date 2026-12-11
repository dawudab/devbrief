import { setGlobalOptions } from 'firebase-functions/v2';
import { defineBoolean, defineSecret, defineString } from 'firebase-functions/params';

setGlobalOptions({ region: 'us-central1', maxInstances: 20 });

// Plain parameters (functions/.env or prompted at deploy time)
export const GITHUB_APP_ID = defineString('GITHUB_APP_ID', { description: 'Numeric GitHub App ID' });
export const GITHUB_APP_SLUG = defineString('GITHUB_APP_SLUG', { description: 'GitHub App slug, as in github.com/apps/<slug>' });
export const GITHUB_CLIENT_ID = defineString('GITHUB_CLIENT_ID', { description: 'GitHub App OAuth client ID' });
export const APP_URL = defineString('APP_URL', { default: 'https://devbrief.app', description: 'Public URL of the DevBrief web app' });
export const GEMINI_MODEL = defineString('GEMINI_MODEL', { default: 'gemini-2.5-flash' });
export const GEMINI_FAST_MODEL = defineString('GEMINI_FAST_MODEL', { default: 'gemini-2.5-flash' });
export const GEMINI_STRONG_MODEL = defineString('GEMINI_STRONG_MODEL', { default: 'gemini-2.5-pro' });
export const ALLOW_SIMULATION = defineBoolean('ALLOW_SIMULATION', { default: false });
export const AI_INCLUDE_DIFFS = defineBoolean('AI_INCLUDE_DIFFS', { default: true });
export const ADMIN_USERNAME = defineString('ADMIN_USERNAME', { default: 'admin', description: 'Super Admin login username' });

export function isEmulatorRuntime(env = process.env) {
  return env?.FUNCTIONS_EMULATOR === 'true' || Boolean(env?.FIREBASE_EMULATOR_HUB);
}

/**
 * Throws if simulation is called in production (unless running in local emulator mode)
 * or if ALLOW_SIMULATION is not explicitly enabled.
 */
export function assertSimulationAllowed({ allowSimulation = ALLOW_SIMULATION.value(), env = process.env } = {}) {
  if (env?.NODE_ENV === 'production' && !isEmulatorRuntime(env)) {
    throw new Error('Simulation endpoints are strictly disabled in production.');
  }
  if (!allowSimulation) {
    throw new Error('Simulation is disabled. Set ALLOW_SIMULATION=true in functions/.env for local emulator use.');
  }
}

// Secrets (Cloud Secret Manager; functions/.secret.local for the emulator)
export const GITHUB_PRIVATE_KEY = defineSecret('GITHUB_PRIVATE_KEY');
export const GITHUB_CLIENT_SECRET = defineSecret('GITHUB_CLIENT_SECRET');
export const GITHUB_WEBHOOK_SECRET = defineSecret('GITHUB_WEBHOOK_SECRET');
export const STATE_SECRET = defineSecret('STATE_SECRET');
export const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
export const OPENROUTER_API_KEY = defineSecret('OPENROUTER_API_KEY');
export const OPENCODE_API_KEY = defineSecret('OPENCODE_API_KEY');
export const DEEPSEEK_API_KEY = defineSecret('DEEPSEEK_API_KEY');
export const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');
export const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');
export const BYOK_ENCRYPTION_KEY = defineSecret('BYOK_ENCRYPTION_KEY');
export const ADMIN_PASSWORD = defineSecret('ADMIN_PASSWORD');

// Stripe self-serve billing. Price IDs are plain params (not secret); keys are Secret Manager secrets.
// Prefer a restricted key (rk_...) scoped to Customers, Checkout Sessions, Billing Portal and Subscriptions (read).
export const STRIPE_SECRET_KEY = defineSecret('STRIPE_SECRET_KEY');
export const STRIPE_WEBHOOK_SECRET = defineSecret('STRIPE_WEBHOOK_SECRET');
export const STRIPE_PRICE_SOLO_MONTHLY = defineString('STRIPE_PRICE_SOLO_MONTHLY', { default: '', description: 'Stripe Price ID for Solo ($24/mo)' });
export const STRIPE_PRICE_STUDIO_MONTHLY = defineString('STRIPE_PRICE_STUDIO_MONTHLY', { default: '', description: 'Stripe Price ID for Studio ($89/mo)' });
export const STRIPE_PRICE_TEAM_MONTHLY = defineString('STRIPE_PRICE_TEAM_MONTHLY', { default: '', description: 'Optional Stripe Price ID for Team ($249/mo)' });

export const AI_SECRETS = [
  GEMINI_API_KEY,
  OPENROUTER_API_KEY,
  OPENCODE_API_KEY,
  DEEPSEEK_API_KEY,
  OPENAI_API_KEY,
  ANTHROPIC_API_KEY,
  BYOK_ENCRYPTION_KEY,
];
