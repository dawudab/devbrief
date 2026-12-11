/**
 * Stripe self-serve billing for DevBrief workspaces.
 *
 *   createStripeCheckoutSession  owner / lead_dev -> Stripe Checkout (mode: subscription) for solo | studio | team
 *   createStripePortalSession    owner / lead_dev -> Stripe Customer Portal (cards, invoices, plan changes, cancel)
 *   stripeWebhook                signed webhook -> workspace plan / subscription sync + immutable audit log
 *
 * Billing is per workspace: one Stripe Customer per workspace (`workspaces/{id}.stripeCustomerId`), mapped back via
 * the server-only `stripeCustomers/{customerId}` index. Events are resolved through that mapping (Stripe object graph);
 * metadata is only a fallback. The plan is always derived from the subscription's Price ID, never from metadata, so
 * plan changes made in the Customer Portal sync correctly. Only Cloud Functions write billing fields (see firestore.rules).
 */
import crypto from 'node:crypto';
import { logger } from 'firebase-functions';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import Stripe from 'stripe';
import { db } from './admin.js';
import { normalizeAccountStatus, normalizePlan, SELF_SERVE_PLAN_IDS } from './shared/plans.js';
import {
  APP_URL,
  STRIPE_PRICE_SOLO_MONTHLY,
  STRIPE_PRICE_STUDIO_MONTHLY,
  STRIPE_PRICE_TEAM_MONTHLY,
  STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET,
} from './config.js';

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const BILLING_ROLES = ['owner', 'lead_dev'];

/** Subscription statuses that keep the paid plan. `past_due` is a grace period while Stripe retries payment. */
export const ACTIVE_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due'];
/** Statuses that end the paid plan and revert the workspace to Free. */
export const TERMINAL_SUBSCRIPTION_STATUSES = ['canceled', 'unpaid', 'incomplete_expired', 'paused'];
export const HANDLED_STRIPE_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
];

// ---- Pure helpers ---------------------------------------------------------------------------------------------------

export function getPriceMap() {
  const read = (param) => {
    try {
      return String(param.value() || '').trim();
    } catch {
      return '';
    }
  };
  return {
    solo: read(STRIPE_PRICE_SOLO_MONTHLY),
    studio: read(STRIPE_PRICE_STUDIO_MONTHLY),
    team: read(STRIPE_PRICE_TEAM_MONTHLY),
  };
}

export function planForPriceId(priceId, priceMap) {
  if (!priceId) return null;
  for (const [plan, id] of Object.entries(priceMap || {})) {
    if (id && id === priceId) return plan;
  }
  return null;
}

function idOf(value) {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id || null;
}

/** Plan + status a subscription grants. `plan: 'free'` when the subscription no longer entitles a paid tier. */
export function entitlementForSubscription(subscription, priceMap) {
  const status = String(subscription?.status || '');
  const item = subscription?.items?.data?.[0] || null;
  const priceId = idOf(item?.price);
  const pricedPlan = planForPriceId(priceId, priceMap);
  const periodEnd = item?.current_period_end ?? subscription?.current_period_end ?? null;
  const active = ACTIVE_SUBSCRIPTION_STATUSES.includes(status) && Boolean(pricedPlan);
  return {
    status,
    priceId,
    active,
    plan: active ? pricedPlan : 'free',
    unknownPrice: ACTIVE_SUBSCRIPTION_STATUSES.includes(status) && !pricedPlan,
    terminal: TERMINAL_SUBSCRIPTION_STATUSES.includes(status),
    currentPeriodEnd: typeof periodEnd === 'number' ? periodEnd * 1000 : null,
    cancelAtPeriodEnd: Boolean(subscription?.cancel_at_period_end),
  };
}

/**
 * Decides the workspace patch for one Stripe event. Pure: no I/O.
 * @returns {{ action: 'apply'|'ignore', reason?: string, patch?: object, audit?: object }}
 */
export function computeBillingUpdate({ event, ws, subscription, priceMap }) {
  if (!ws) return { action: 'ignore', reason: 'workspace_not_found' };
  const type = event?.type;
  const created = Number(event?.created) || 0;

  // Out-of-order protection: never let an older event overwrite newer billing state.
  if (created && Number(ws.stripeEventCreated) > created) {
    return { action: 'ignore', reason: 'stale_event' };
  }
  if (!subscription) return { action: 'ignore', reason: 'no_subscription' };

  const subId = subscription.id;
  const customerId = idOf(subscription.customer);
  // A different, newer subscription already owns this workspace: ignore lifecycle noise from the old one.
  if (ws.stripeSubscriptionId && subId && ws.stripeSubscriptionId !== subId && type !== 'checkout.session.completed') {
    return { action: 'ignore', reason: 'superseded_subscription' };
  }

  const ent = entitlementForSubscription(subscription, priceMap);
  if (ent.unknownPrice) return { action: 'ignore', reason: 'unknown_price' };
  if (ent.status === 'incomplete') return { action: 'ignore', reason: 'payment_incomplete' };

  const deleted = type === 'customer.subscription.deleted' || ent.terminal;
  const nextPlan = deleted ? 'free' : ent.plan;
  const prevPlan = normalizePlan(ws.plan);
  const patch = {
    plan: nextPlan,
    stripeCustomerId: customerId || ws.stripeCustomerId || null,
    stripeSubscriptionId: deleted ? null : subId,
    subscriptionStatus: ent.status || (deleted ? 'canceled' : null),
    stripePriceId: deleted ? null : ent.priceId,
    currentPeriodEnd: deleted ? null : ent.currentPeriodEnd,
    cancelAtPeriodEnd: deleted ? false : ent.cancelAtPeriodEnd,
    paidModelsEnabled: !deleted && ent.active,
    stripeEventCreated: created || null,
  };
  const changed = prevPlan !== nextPlan;
  return {
    action: 'apply',
    patch,
    audit: {
      action: changed ? 'workspace.plan_changed' : 'workspace.billing_updated',
      summary: changed
        ? `Stripe ${type}: plan ${prevPlan} -> ${nextPlan} (subscription ${ent.status || 'canceled'})`
        : `Stripe ${type}: subscription ${ent.status || 'canceled'} on ${nextPlan} plan`,
    },
  };
}

/** Workspace for a Stripe event: customer mapping first (object graph), metadata only as fallback. */
async function resolveWorkspaceId({ firestore, customerId, fallbackWorkspaceId }) {
  if (customerId) {
    const map = await firestore.doc(`stripeCustomers/${customerId}`).get();
    if (map.exists && ID.test(String(map.data()?.workspaceId || ''))) return map.data().workspaceId;
  }
  if (typeof fallbackWorkspaceId === 'string' && ID.test(fallbackWorkspaceId)) {
    const wsSnap = await firestore.doc(`workspaces/${fallbackWorkspaceId}`).get();
    const ws = wsSnap.exists ? wsSnap.data() : null;
    // Metadata is untrusted: accept it only if the workspace is unlinked or already linked to this customer.
    if (ws && (!ws.stripeCustomerId || ws.stripeCustomerId === customerId)) return fallbackWorkspaceId;
  }
  return null;
}

/**
 * Applies one verified Stripe event idempotently (`stripeEvents/{eventId}` marker) inside a transaction.
 * `stripeClient` is only used to load the subscription for `checkout.session.completed`.
 */
export async function applyStripeEvent({ event, stripeClient, firestore = db, priceMap = getPriceMap() }) {
  if (!HANDLED_STRIPE_EVENTS.includes(event?.type)) return { status: 'unhandled', type: event?.type };

  let subscription = null;
  let customerId = null;
  let fallbackWorkspaceId = null;

  if (event.type === 'checkout.session.completed') {
    const session = event.data?.object || {};
    if (session.mode !== 'subscription') return { status: 'ignored', reason: 'not_subscription_checkout' };
    if (!['paid', 'no_payment_required'].includes(session.payment_status)) {
      return { status: 'ignored', reason: 'payment_not_complete' };
    }
    customerId = idOf(session.customer);
    fallbackWorkspaceId = session.client_reference_id || session.metadata?.workspaceId || null;
    const subId = idOf(session.subscription);
    if (!subId) return { status: 'ignored', reason: 'no_subscription' };
    subscription = typeof session.subscription === 'object' && session.subscription?.items
      ? session.subscription
      : await stripeClient.subscriptions.retrieve(subId);
  } else {
    subscription = event.data?.object || null;
    customerId = idOf(subscription?.customer);
    fallbackWorkspaceId = subscription?.metadata?.workspaceId || null;
  }

  const workspaceId = await resolveWorkspaceId({ firestore, customerId, fallbackWorkspaceId });
  if (!workspaceId) {
    logger.warn('Stripe event could not be mapped to a workspace', { type: event.type, eventId: event.id, customerId });
    return { status: 'ignored', reason: 'workspace_not_mapped' };
  }

  const eventRef = firestore.doc(`stripeEvents/${event.id}`);
  const wsRef = firestore.doc(`workspaces/${workspaceId}`);
  return firestore.runTransaction(async (tx) => {
    const seen = await tx.get(eventRef);
    if (seen.exists) return { status: 'duplicate', workspaceId };
    const wsSnap = await tx.get(wsRef);
    const decision = computeBillingUpdate({
      event,
      ws: wsSnap.exists ? wsSnap.data() : null,
      subscription,
      priceMap,
    });
    const nowMs = Date.now();
    tx.set(eventRef, {
      type: event.type,
      workspaceId,
      outcome: decision.action,
      reason: decision.reason || null,
      processedAt: nowMs,
    });
    if (decision.action !== 'apply') return { status: 'ignored', reason: decision.reason, workspaceId };

    tx.set(wsRef, { ...decision.patch, billingUpdatedAt: nowMs }, { merge: true });
    if (decision.patch.stripeCustomerId) {
      tx.set(firestore.doc(`stripeCustomers/${decision.patch.stripeCustomerId}`), { workspaceId }, { merge: true });
    }
    tx.set(firestore.collection(`workspaces/${workspaceId}/auditLogs`).doc(), {
      action: decision.audit.action,
      actorUid: 'system:stripe',
      actorName: 'Stripe Billing',
      actorRole: 'system',
      targetType: 'workspace',
      targetId: workspaceId,
      summary: decision.audit.summary.slice(0, 500),
      stripeEventId: event.id,
      createdAt: FieldValue.serverTimestamp(),
    });
    return { status: 'applied', workspaceId, plan: decision.patch.plan };
  });
}

/** Allows redirects only back to DevBrief origins (APP_URL, devbrief.app, this Firebase project's hosting, localhost). */
export function safeRedirectUrl(candidate, fallback, { appUrl = '', projectId = '' } = {}) {
  if (typeof candidate !== 'string' || !candidate) return fallback;
  try {
    const url = new URL(candidate);
    const appOrigin = appUrl ? new URL(appUrl).origin : null;
    const host = url.hostname;
    const allowed =
      url.origin === appOrigin ||
      host === 'devbrief.app' ||
      host.endsWith('.devbrief.app') ||
      (projectId && (host === `${projectId}.web.app` || host === `${projectId}.firebaseapp.com`)) ||
      ((host === 'localhost' || host === '127.0.0.1') && url.protocol === 'http:');
    if (!allowed) return fallback;
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return fallback;
    return url.toString();
  } catch {
    return fallback;
  }
}

function randomLetters(n = 8) {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const bytes = crypto.randomBytes(n);
  return Array.from(bytes, (b) => letters[b % letters.length]).join('');
}

// ---- Firebase entry points ------------------------------------------------------------------------------------------

let cachedClient = null;
function stripeClient() {
  const key = String(STRIPE_SECRET_KEY.value() || '').trim();
  if (!key) throw new HttpsError('failed-precondition', 'Billing is not configured yet. Please contact support.');
  if (!cachedClient || cachedClient._devbriefKey !== key) {
    cachedClient = new Stripe(key, { appInfo: { name: 'DevBrief' } });
    cachedClient._devbriefKey = key;
  }
  return cachedClient;
}

async function requireBillingAdmin(request, workspaceId) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first');
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) throw new HttpsError('invalid-argument', 'Invalid workspace');
  const userSnap = await db.doc(`users/${request.auth.uid}`).get();
  if (userSnap.exists && normalizeAccountStatus(userSnap.data()?.status) === 'suspended') {
    throw new HttpsError('permission-denied', 'Your account has been suspended');
  }
  const wsRef = db.doc(`workspaces/${workspaceId}`);
  const wsSnap = await wsRef.get();
  const role = wsSnap.data()?.members?.[request.auth.uid];
  if (!BILLING_ROLES.includes(role)) {
    throw new HttpsError('permission-denied', 'Only the workspace Owner or a Lead Developer can manage billing');
  }
  return { wsRef, ws: wsSnap.data() };
}

function appUrlValue() {
  try {
    return (APP_URL.value() || 'https://devbrief.app').replace(/\/$/, '');
  } catch {
    return 'https://devbrief.app';
  }
}

const callableOpts = { maxInstances: 10, enforceAppCheck: false, secrets: [STRIPE_SECRET_KEY] };

export const createStripeCheckoutSession = onCall(callableOpts, async (request) => {
  const { workspaceId, plan, successUrl, cancelUrl } = request.data || {};
  if (plan === 'enterprise') {
    throw new HttpsError('failed-precondition', 'Enterprise plans are arranged with our team. Please contact sales.');
  }
  if (!SELF_SERVE_PLAN_IDS.includes(plan)) {
    throw new HttpsError('invalid-argument', `Choose one of: ${SELF_SERVE_PLAN_IDS.join(', ')}`);
  }
  const priceId = getPriceMap()[plan];
  if (!priceId) {
    throw new HttpsError('failed-precondition', `The ${plan} plan is not available for self-serve checkout yet. Please contact sales.`);
  }

  const { wsRef, ws } = await requireBillingAdmin(request, workspaceId);
  if (ws?.stripeSubscriptionId && ACTIVE_SUBSCRIPTION_STATUSES.includes(ws.subscriptionStatus)) {
    throw new HttpsError('failed-precondition', 'This workspace already has an active subscription. Use Manage Billing to change plans.');
  }

  const stripe = stripeClient();
  let customerId = ws?.stripeCustomerId || null;
  if (!customerId) {
    const customer = await stripe.customers.create(
      {
        email: request.auth.token?.email || undefined,
        name: String(ws?.name || 'DevBrief workspace').slice(0, 120),
        metadata: { workspaceId, createdByUid: request.auth.uid },
      },
      { idempotencyKey: `devbrief-customer-${workspaceId}` },
    );
    customerId = customer.id;
    await Promise.all([
      wsRef.set({ stripeCustomerId: customerId }, { merge: true }),
      db.doc(`stripeCustomers/${customerId}`).set({ workspaceId, createdAt: Date.now() }, { merge: true }),
    ]);
  }

  const appUrl = appUrlValue();
  const projectId = process.env.GCLOUD_PROJECT || '';
  const success = safeRedirectUrl(successUrl, `${appUrl}/settings?billing=success`, { appUrl, projectId });
  const cancel = safeRedirectUrl(cancelUrl, `${appUrl}/settings?billing=cancelled`, { appUrl, projectId });
  const metadata = { workspaceId, uid: request.auth.uid, targetPlan: plan };

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    client_reference_id: workspaceId,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata,
    subscription_data: { metadata },
    allow_promotion_codes: true,
    success_url: `${success}${success.includes('?') ? '&' : '?'}session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: cancel,
    integration_identifier: `devbrief-selfserve-${randomLetters(8)}`,
  });
  return { url: session.url };
});

export const createStripePortalSession = onCall(callableOpts, async (request) => {
  const { workspaceId, returnUrl } = request.data || {};
  const { ws } = await requireBillingAdmin(request, workspaceId);
  if (!ws?.stripeCustomerId) {
    throw new HttpsError('failed-precondition', 'This workspace has no billing account yet. Choose a plan first.');
  }
  const appUrl = appUrlValue();
  const portal = await stripeClient().billingPortal.sessions.create({
    customer: ws.stripeCustomerId,
    return_url: safeRedirectUrl(returnUrl, `${appUrl}/settings`, { appUrl, projectId: process.env.GCLOUD_PROJECT || '' }),
  });
  return { url: portal.url };
});

/** POST /api/stripe/webhook. Verifies the signature against the raw body before touching any state. */
export const stripeWebhook = onRequest(
  { secrets: [STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET], maxInstances: 10 },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.set('Allow', 'POST').status(405).send('Method Not Allowed');
      return;
    }
    const signature = req.get('stripe-signature');
    const secret = String(STRIPE_WEBHOOK_SECRET.value() || '').trim();
    if (!signature || !secret || !req.rawBody) {
      res.status(400).send('Missing signature');
      return;
    }
    let event;
    try {
      event = stripeClient().webhooks.constructEvent(req.rawBody, signature, secret);
    } catch (err) {
      logger.warn('Rejected Stripe webhook with invalid signature', { error: err.message });
      res.status(400).send('Invalid signature');
      return;
    }
    try {
      const result = await applyStripeEvent({ event, stripeClient: stripeClient() });
      logger.info('Stripe webhook processed', { type: event.type, eventId: event.id, ...result });
      res.status(200).json({ received: true });
    } catch (err) {
      // 5xx makes Stripe retry; the stripeEvents marker keeps retries idempotent.
      logger.error('Stripe webhook processing failed', { type: event.type, eventId: event.id, error: err.message });
      res.status(500).send('Processing failed');
    }
  },
);
