import { logger } from 'firebase-functions';
import { RECOMMENDED_PAID_STAGE_MODELS, RECOMMENDED_STAGE_MODELS, parseModelSpec } from './platformConfig.js';

export const COUNCIL_ROLES = [
  'drafter',
  'critics',
  'factChecker',
  'clarity',
  'antiMonotony',
  'businessImpact',
  'redactor',
  'leadEditor',
  'translator',
];

export const STAGE_MAX_TOKENS = {
  drafter: 4096,
  critics: 4096,
  leadEditor: 6144,
};

export const CANDIDATE_TIMEOUT_MS = 30_000;
/** Max models per OpenRouter native `models` fallback request (paid chain, then free chain, as separate batches). */
export const MAX_NATIVE_FALLBACK_MODELS = 3;
export const OPENROUTER_FREE_MODEL = 'openrouter/free';
export const OPENCODE_FREE_MODELS = ['deepseek-v4.1-flash-free', 'nemotron-3-ultra-free', 'beam-free'];

const STRONG_ROLES = new Set(['leadEditor', 'critics', 'factChecker']);

function isValidKey(val) {
  const s = String(val || '').trim();
  return Boolean(s) && s !== 'disabled' && s !== 'unset';
}

export function stageForRole(role) {
  if (role === 'drafter') return 'drafter';
  if (role === 'leadEditor' || role === 'translator') return 'leadEditor';
  return 'critics';
}

/**
 * Robust JSON extractor: strips markdown code fences and preamble/postamble prose
 * around the outermost JSON object. Tags parse failures with `isMalformedJson = true`.
 */
export function extractJson(text) {
  const raw = String(text || '').trim();
  // Strip <think>...</think> reasoning blocks if a free reasoning model emits them
  const noThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const unfenced = noThink
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(unfenced);
  } catch {
    const firstBrace = unfenced.indexOf('{');
    const lastBrace = unfenced.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const sliced = unfenced.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(sliced);
      } catch {
        // fall through
      }
    }
    const err = new Error(`Malformed JSON from AI model: ${raw.slice(0, 160)}`);
    err.isMalformedJson = true;
    throw err;
  }
}

function parseRoleOverride(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') {
    const parsed = parseModelSpec(entry, 'openrouter');
    return parsed ? { ...parsed, apiKey: '', endpointUrl: '' } : null;
  }
  if (typeof entry === 'object') {
    return {
      provider: String(entry.provider || 'openrouter').toLowerCase(),
      model: entry.model ? String(entry.model).trim() : '',
      apiKey: entry.apiKey ? String(entry.apiKey).trim() : '',
      endpointUrl: entry.endpointUrl ? String(entry.endpointUrl).trim() : '',
    };
  }
  return null;
}

function platformApiKey(provider, defaults, env) {
  // 1. Admin encrypted platform vault keys (highest priority for platform keys)
  if (isValidKey(defaults?.platformKeys?.[provider])) {
    return defaults.platformKeys[provider].trim();
  }
  // 2. Explicit defaults passed from Secrets / tests
  if (provider === 'gemini') return defaults?.geminiApiKey || env?.GEMINI_API_KEY || '';
  if (provider === 'openrouter') return defaults?.openrouterApiKey || env?.OPENROUTER_API_KEY || '';
  if (provider === 'opencode') return defaults?.opencodeApiKey || env?.OPENCODE_API_KEY || '';
  if (provider === 'deepseek') return defaults?.deepseekApiKey || env?.DEEPSEEK_API_KEY || '';
  if (provider === 'openai') return defaults?.openaiApiKey || env?.OPENAI_API_KEY || '';
  if (provider === 'anthropic') return defaults?.anthropicApiKey || env?.ANTHROPIC_API_KEY || '';
  return '';
}

function providerApiKey(provider, override, aiConfig, defaults, env, keyContext = null) {
  if (isValidKey(override?.apiKey)) return override.apiKey.trim();
  if (isValidKey(keyContext?.byokKeys?.[provider])) return keyContext.byokKeys[provider].trim();
  if (aiConfig?.provider === provider && isValidKey(aiConfig?.apiKey)) return aiConfig.apiKey.trim();
  return platformApiKey(provider, defaults, env);
}

function defaultModelFor(provider, role, complexity, defaults) {
  const useStrong = STRONG_ROLES.has(role) || (role === 'drafter' && complexity === 'full');
  if (provider === 'gemini') {
    const fast = defaults?.fastModel || 'gemini-2.5-flash';
    const strong = defaults?.strongModel || fast;
    return useStrong ? strong : fast;
  }
  if (provider === 'openrouter') return useStrong ? 'anthropic/claude-3.5-sonnet' : 'google/gemini-2.5-flash';
  if (provider === 'opencode') return OPENCODE_FREE_MODELS[0];
  if (provider === 'deepseek') return useStrong ? 'deepseek-reasoner' : 'deepseek-chat';
  if (provider === 'openai') return useStrong ? 'gpt-4o' : 'gpt-4o-mini';
  if (provider === 'anthropic') return useStrong ? 'claude-3-5-sonnet-latest' : 'claude-3-5-haiku-latest';
  return OPENROUTER_FREE_MODEL;
}

/**
 * Returns the ordered Optimized Free Council candidates for a stage/role,
 * reading live global stage models (`defaults.stageModels`) and falling back to
 * `RECOMMENDED_STAGE_MODELS`. Never includes Gemini or OpenCode in default free chains.
 */
export function getRoleFreeFleetCandidates(role, defaults = {}, env = process.env) {
  return fleetCandidates(role, defaults?.stageModels, RECOMMENDED_STAGE_MODELS, 'free_fallback', defaults, env);
}

/**
 * Paid-tier fleet (solo / studio / team / enterprise under quota): editable via `platformConfig/aiDefaults.paidStageModels`,
 * defaulting to Llama 4 Scout / DeepSeek V3.1 / Mistral Small 3.2. Billed as `managed_pool` (counts against quota).
 */
export function getRolePaidFleetCandidates(role, defaults = {}, env = process.env) {
  return fleetCandidates(role, defaults?.paidStageModels, RECOMMENDED_PAID_STAGE_MODELS, 'managed_pool', defaults, env);
}

function fleetCandidates(role, configured, recommended, billingSource, defaults, env) {
  const stage = stageForRole(role);
  const stageCfg = configured?.[stage] || recommended[stage];
  const rawSpecs = [stageCfg.primary, ...(stageCfg.fallbacks || [])].filter(Boolean);

  const out = [];
  const seen = new Set();

  for (const spec of rawSpecs) {
    const parsed = parseModelSpec(spec, 'openrouter');
    if (!parsed || !parsed.model) continue;
    const key = platformApiKey(parsed.provider, defaults, env);
    if (!isValidKey(key)) continue;
    const id = `${parsed.provider}:${parsed.model}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      provider: parsed.provider,
      model: parsed.model,
      apiKey: key.trim(),
      endpointUrl: '',
      billingSource,
    });
  }

  return out;
}

/**
 * Resolves the primary provider, model, API key, and billing source for a council role/stage.
 * Priority:
 *   1. Role-specific BYOK/workspace override (if key configured)
 *   2. Active BYOK context keys (personal or workspace shared)
 *   3. Legacy workspace custom AI provider (BYOK)
 *   4. Admin-approved Paid Managed Pool (ONLY if `keyContext.paidModelsEnabled === true` and quota remains)
 *   5. Optimized Free Council (OpenRouter free stage models + optional OpenCode fallback) — ZERO Gemini default
 */
export function resolveRoleModel({
  role,
  complexity = 'full',
  aiConfig = null,
  defaults = {},
  env = process.env,
  keyContext = null,
}) {
  const mergedRoleModels = {
    ...(aiConfig?.roleModels || {}),
    ...(keyContext?.roleModels || {}),
  };

  const isByokContext =
    keyContext?.billingSource === 'byok_personal' || keyContext?.billingSource === 'byok_workspace';

  const freeFleet = getRoleFreeFleetCandidates(role, defaults, env);

  // 1. Explicit per-role override (BYOK or admin-approved paid provider)
  const override = parseRoleOverride(mergedRoleModels?.[role]);
  if (override) {
    const hasByokForProvider = isValidKey(override.apiKey) || isValidKey(keyContext?.byokKeys?.[override.provider]);
    const allowPlatformPaid = Boolean(keyContext?.paidModelsEnabled) && !keyContext?.forceFreeFallback;
    const isFreeProvider = override.provider === 'openrouter' || override.provider === 'opencode';
    const key = hasByokForProvider
      ? providerApiKey(override.provider, override, aiConfig, defaults, env, keyContext)
      : (isFreeProvider || allowPlatformPaid)
        ? platformApiKey(override.provider, defaults, env)
        : '';

    if (isValidKey(key)) {
      return {
        provider: override.provider,
        model: override.model || defaultModelFor(override.provider, role, complexity, defaults),
        apiKey: key.trim(),
        endpointUrl: override.endpointUrl || '',
        fallbackUsed: false,
        billingSource: hasByokForProvider
          ? (keyContext?.billingSource || 'byok_workspace')
          : isFreeProvider && String(override.model || '').includes(':free')
            ? 'free_fallback'
            : 'managed_pool',
      };
    }
    logger.warn('Role model override API key missing or paid access not enabled; falling back to free fleet', {
      role,
      requestedProvider: override.provider,
      requestedModel: override.model,
    });
    if (freeFleet.length > 0) {
      return { ...freeFleet[0], fallbackUsed: true };
    }
  }

  // 2. Active BYOK context without explicit per-role override
  if (isByokContext && keyContext?.byokKeys) {
    const byokOrder = ['openrouter', 'gemini', 'deepseek', 'openai', 'anthropic', 'opencode'];
    for (const p of byokOrder) {
      if (isValidKey(keyContext.byokKeys[p])) {
        return {
          provider: p,
          model: defaultModelFor(p, role, complexity, defaults),
          apiKey: keyContext.byokKeys[p].trim(),
          endpointUrl: '',
          fallbackUsed: false,
          billingSource: keyContext.billingSource,
        };
      }
    }
  }

  // 3. Legacy workspace custom AI provider (BYOK)
  if (aiConfig?.provider && aiConfig.provider !== 'default' && isValidKey(aiConfig?.apiKey)) {
    const provider = String(aiConfig.provider).toLowerCase();
    return {
      provider,
      model: aiConfig.model?.trim() || defaultModelFor(provider, role, complexity, defaults),
      apiKey: aiConfig.apiKey.trim(),
      endpointUrl: aiConfig.endpointUrl?.trim() || '',
      fallbackUsed: false,
      billingSource: 'byok_workspace',
    };
  }

  // 4a. Paid-tier fleet (solo / studio / team / enterprise, or paid models enabled) while monthly quota remains
  if (keyContext?.paidFleet === true && !keyContext?.forceFreeFallback) {
    const paidFleet = getRolePaidFleetCandidates(role, defaults, env);
    if (paidFleet.length > 0) return { ...paidFleet[0], fallbackUsed: false };
  }

  // 4b. Legacy direct-provider managed pool — ONLY when Admin explicitly enabled `paidModelsEnabled: true`
  if (keyContext?.paidModelsEnabled === true && !keyContext?.forceFreeFallback) {
    const paidOrder = ['openai', 'anthropic', 'deepseek', 'gemini'];
    for (const p of paidOrder) {
      const k = platformApiKey(p, defaults, env);
      if (isValidKey(k)) {
        return {
          provider: p,
          model: defaultModelFor(p, role, complexity, defaults),
          apiKey: k.trim(),
          endpointUrl: '',
          fallbackUsed: false,
          billingSource: 'managed_pool',
        };
      }
    }
  }

  // 5. Default: Optimized Free Council (OpenRouter free stage models -> OpenCode fallback). Zero Gemini.
  if (freeFleet.length > 0) {
    return {
      ...freeFleet[0],
      fallbackUsed: Boolean(keyContext?.forceFreeFallback),
    };
  }

  return {
    provider: 'openrouter',
    model: OPENROUTER_FREE_MODEL,
    apiKey: '',
    endpointUrl: '',
    fallbackUsed: true,
    billingSource: 'free_fallback',
  };
}

function makeProviderError(message, status, provider, isByokError = false) {
  const err = new Error(message);
  err.status = status;
  err.provider = provider;
  err.isByokError = isByokError;
  return err;
}

export function isAuthError(err) {
  if (!err) return false;
  const status = Number(err.status || err.statusCode || err.code);
  if (status === 401 || status === 403) return true;
  const msg = String(err.message || err);
  return /\b(401|403|UNAUTHENTICATED|INVALID_API_KEY|API_KEY_INVALID)\b/i.test(msg);
}

export function isQuotaOrBillingError(err) {
  if (!err) return false;
  const status = Number(err.status || err.statusCode || err.code);
  if (status === 402 || status === 429 || status === 503) return true;
  const msg = String(err.message || err);
  return /\b(402|429|503|RESOURCE_EXHAUSTED)\b/i.test(msg);
}

function isRetryableFailoverError(err) {
  if (!err) return false;
  if (isQuotaOrBillingError(err) || err.isMalformedJson) return true;
  if (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout|aborted/i.test(String(err.message || ''))) {
    return true;
  }
  const status = Number(err.status || err.statusCode || err.code);
  return status === 400 || status === 404 || status === 408 || status >= 500;
}

async function callGeminiAdapter({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  temperature,
  maxTokens,
  jsonSchema,
  timeoutMs = CANDIDATE_TIMEOUT_MS,
  fetchImpl,
}) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature,
      ...(maxTokens ? { maxOutputTokens: maxTokens } : {}),
      responseMimeType: 'application/json',
      ...(jsonSchema ? { responseSchema: jsonSchema } : {}),
    },
  };
  if (systemPrompt) {
    body.systemInstruction = { parts: [{ text: systemPrompt }] };
  }
  const res = await fetchImpl(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!res.ok) {
    throw makeProviderError(
      `Gemini responded ${res.status}: ${(await res.text()).slice(0, 300)}`,
      res.status,
      'gemini',
    );
  }
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('');
  if (!text) throw new Error(`Empty Gemini response (finishReason=${data.candidates?.[0]?.finishReason})`);
  return extractJson(text);
}

async function callOpenAICompatibleAdapter({
  apiKey,
  model,
  models = null,
  endpointUrl,
  provider = 'openai',
  extraHeaders = {},
  systemPrompt,
  userPrompt,
  temperature,
  maxTokens,
  reasoningParam = null,
  timeoutMs = CANDIDATE_TIMEOUT_MS,
  fetchImpl,
  returnRawMeta = false,
  retriedReasoning = false,
}) {
  const isOpenRouter = provider === 'openrouter';
  const useNativeRouting = isOpenRouter && Array.isArray(models) && models.length > 1;
  const modelLabel = useNativeRouting ? models.join(',') : model;
  const payload = {
    ...(useNativeRouting ? { models, route: 'fallback' } : { model }),
    temperature,
    ...(maxTokens ? { max_tokens: maxTokens } : {}),
    ...(isOpenRouter && reasoningParam ? { reasoning: reasoningParam } : {}),
    ...(!isOpenRouter ? { response_format: { type: 'json_object' } } : {}),
    messages: [
      {
        role: 'system',
        content: `${systemPrompt || 'You are DevBrief.'}\nRespond strictly with a single valid JSON object. No markdown fences, no commentary.`,
      },
      { role: 'user', content: userPrompt },
    ],
  };

  const res = await fetchImpl(endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const errText = (await res.text()).slice(0, 300);
    if (
      isOpenRouter &&
      res.status === 400 &&
      !retriedReasoning &&
      /(reasoning|cannot be disabled)/i.test(errText)
    ) {
      logger.warn('OpenRouter rejected reasoning config (400); retrying once with effort: minimal', {
        model: modelLabel,
        previousReasoning: reasoningParam,
      });
      return callOpenAICompatibleAdapter({
        apiKey,
        model,
        models,
        endpointUrl,
        provider,
        extraHeaders,
        systemPrompt,
        userPrompt,
        temperature,
        maxTokens: Math.max(maxTokens || 512, 512),
        reasoningParam: reasoningParam?.effort === 'minimal' ? null : { effort: 'minimal' },
        timeoutMs,
        fetchImpl,
        returnRawMeta,
        retriedReasoning: true,
      });
    }
    throw makeProviderError(
      `AI provider (${provider}/${modelLabel}) responded ${res.status}: ${errText}`,
      res.status,
      provider,
    );
  }
  const data = await res.json();
  const choice = data.choices?.[0];
  const text = choice?.message?.content;

  let parsed = null;
  if (text && String(text).trim()) {
    parsed = extractJson(text);
  } else if (choice?.finish_reason === 'stop' && choice?.message?.reasoning && String(choice.message.reasoning).trim()) {
    // Smart recovery: some OpenRouter models emit final JSON inside `reasoning` with finish_reason: 'stop'
    try {
      const recovered = extractJson(choice.message.reasoning);
      if (recovered && typeof recovered === 'object' && !Array.isArray(recovered)) {
        parsed = recovered;
      }
    } catch {
      // fall through to empty content error
    }
  }

  if (!parsed) {
    const spentOnReasoning = Boolean(choice?.message?.reasoning) || choice?.finish_reason === 'length';
    const err = new Error(
      spentOnReasoning
        ? `Model spent max_tokens on reasoning with empty content (${provider}/${modelLabel})`
        : `Empty response from ${provider}/${modelLabel}`,
    );
    err.isMalformedJson = true;
    err.isReasoningExhausted = spentOnReasoning;
    throw err;
  }

  if (returnRawMeta) {
    return { parsed, actualModel: data.model || model || models?.[0] };
  }
  return parsed;
}

async function callAnthropicAdapter({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  temperature,
  maxTokens = 2000,
  timeoutMs = CANDIDATE_TIMEOUT_MS,
  fetchImpl,
}) {
  const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens || 2000,
      temperature,
      ...(systemPrompt ? { system: `${systemPrompt}\nRespond strictly with valid JSON.` } : {}),
      messages: [{ role: 'user', content: userPrompt }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw makeProviderError(
      `Anthropic responded ${res.status}: ${(await res.text()).slice(0, 300)}`,
      res.status,
      'anthropic',
    );
  }
  const data = await res.json();
  const text = (data.content || []).map((c) => c.text || '').join('');
  if (!text) {
    const err = new Error('Empty response from Anthropic');
    err.isMalformedJson = true;
    throw err;
  }
  return extractJson(text);
}

export const PROVIDER_ADAPTERS = {
  gemini: (args) => callGeminiAdapter(args),
  openrouter: (args) =>
    callOpenAICompatibleAdapter({
      ...args,
      provider: 'openrouter',
      endpointUrl: args.endpointUrl || 'https://openrouter.ai/api/v1/chat/completions',
      extraHeaders: { 'HTTP-Referer': 'https://devbrief.app', 'X-Title': 'DevBrief' },
    }),
  opencode: (args) =>
    callOpenAICompatibleAdapter({
      ...args,
      provider: 'opencode',
      endpointUrl: args.endpointUrl || 'https://opencode.ai/zen/v1/chat/completions',
    }),
  deepseek: (args) =>
    callOpenAICompatibleAdapter({
      ...args,
      provider: 'deepseek',
      endpointUrl: args.endpointUrl || 'https://api.deepseek.com/v1/chat/completions',
    }),
  openai: (args) =>
    callOpenAICompatibleAdapter({
      ...args,
      provider: 'openai',
      endpointUrl: args.endpointUrl || 'https://api.openai.com/v1/chat/completions',
    }),
  custom: (args) =>
    callOpenAICompatibleAdapter({
      ...args,
      provider: 'custom',
      endpointUrl: args.endpointUrl || 'https://api.openai.com/v1/chat/completions',
    }),
  anthropic: (args) => callAnthropicAdapter(args),
};

async function invokeAdapterWithJsonRetry(adapter, args) {
  try {
    return await adapter(args);
  } catch (err) {
    if (!err?.isMalformedJson || err?.isReasoningExhausted) throw err;
    logger.warn('AI model returned malformed JSON; retrying once with stricter JSON instruction', {
      provider: args.provider,
      model: args.model,
    });
    return adapter({
      ...args,
      temperature: 0.05,
      systemPrompt: `${args.systemPrompt}\n\nCRITICAL: Your previous output was not valid JSON. Output ONLY a single raw JSON object starting with { and ending with }. No markdown fences, no commentary.`,
    });
  }
}

function buildStageFailoverChain({ role, excludeProvider, excludeModel, defaults, env, includePaidFleet = false }) {
  const seen = new Set([`${excludeProvider}:${excludeModel}`]);
  const candidates = [];
  // Paid tiers: rest of the paid chain first, then drop to the `:free` fleet so updates never stop.
  const chain = includePaidFleet
    ? [...getRolePaidFleetCandidates(role, defaults, env), ...getRoleFreeFleetCandidates(role, defaults, env)]
    : getRoleFreeFleetCandidates(role, defaults, env);
  for (const item of chain) {
    const id = `${item.provider}:${item.model}`;
    if (seen.has(id)) continue;
    seen.add(id);
    candidates.push(item);
  }
  return candidates;
}

function shortAttemptError(err) {
  if (!err) return 'error';
  if (err.status) return String(err.status);
  if (err.isReasoningExhausted) return 'empty content';
  if (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout|aborted/i.test(String(err.message || ''))) {
    return 'timeout';
  }
  if (err.isMalformedJson) return 'bad JSON';
  return String(err.message || 'error').slice(0, 40);
}

function shortModelName(model = '') {
  const parts = String(model || '').split('/');
  return parts[parts.length - 1] || model;
}

/**
 * Provider-agnostic role/stage model invocation with 30s per-candidate timeout,
 * max_tokens headroom, reasoning disabled by default on OpenRouter (auto-retrying
 * effort: 'minimal' on 400 mandatory reasoning), and stage-level failure diagnostics.
 */
export async function invokeRoleModel({
  role,
  complexity = 'full',
  aiConfig = null,
  systemPrompt = '',
  userPrompt = '',
  temperature = 0.15,
  maxTokens = null,
  timeoutMs = CANDIDATE_TIMEOUT_MS,
  jsonSchema = null,
  defaults = {},
  env = process.env,
  fetchImpl = globalThis.fetch,
  keyContext = null,
}) {
  const started = Date.now();
  const stage = stageForRole(role);
  const resolvedMaxTokens = maxTokens || STAGE_MAX_TOKENS[stage] || 4096;
  const defaultReasoningParam = { enabled: false };
  const resolved = resolveRoleModel({ role, complexity, aiConfig, defaults, env, keyContext });

  if (typeof defaults?.mockInvoke === 'function') {
    const data = await defaults.mockInvoke({
      role,
      stage,
      complexity,
      provider: resolved.provider,
      model: resolved.model,
      billingSource: resolved.billingSource,
      maxTokens: resolvedMaxTokens,
      systemPrompt,
      userPrompt,
      temperature,
      jsonSchema,
    });
    return {
      data,
      provider: resolved.provider,
      model: resolved.model,
      durationMs: Date.now() - started,
      fallbackUsed: resolved.fallbackUsed,
      billingSource: resolved.billingSource,
    };
  }

  if (!isValidKey(resolved.apiKey)) {
    throw makeProviderError(
      `AI API key not configured for provider "${resolved.provider}" (role=${role})`,
      402,
      resolved.provider,
    );
  }

  const isByok =
    resolved.billingSource === 'byok_personal' || resolved.billingSource === 'byok_workspace';

  const failoverChain = buildStageFailoverChain({
    role,
    excludeProvider: resolved.provider,
    excludeModel: resolved.model,
    defaults,
    env,
    includePaidFleet: resolved.billingSource === 'managed_pool' && keyContext?.paidFleet === true,
  });
  const allCandidates = [resolved, ...failoverChain];
  const attempts = [];
  let lastErr = null;
  let idx = 0;

  while (idx < allCandidates.length) {
    const head = allCandidates[idx];
    const isFirstAttempt = idx === 0;
    const canCollapseOpenRouter =
      head.provider === 'openrouter' && !head.endpointUrl;

    const batch = [head];
    let nextIdx = idx + 1;
    if (canCollapseOpenRouter) {
      while (
        nextIdx < allCandidates.length &&
        batch.length < MAX_NATIVE_FALLBACK_MODELS &&
        allCandidates[nextIdx].provider === 'openrouter' &&
        !allCandidates[nextIdx].endpointUrl &&
        allCandidates[nextIdx].apiKey === head.apiKey &&
        allCandidates[nextIdx].billingSource === head.billingSource
      ) {
        batch.push(allCandidates[nextIdx]);
        nextIdx += 1;
      }
    }

    const models = batch.length > 1 ? batch.map((c) => c.model) : null;
    const candidateAdapter = PROVIDER_ADAPTERS[head.provider];
    if (!candidateAdapter) {
      throw new Error(`Unsupported AI provider "${head.provider}"`);
    }

    try {
      if (!isFirstAttempt) {
        logger.warn('AI stage candidate failed; failing over to next candidate', {
          role,
          stage,
          primaryProvider: resolved.provider,
          primaryModel: resolved.model,
          primaryStatus: lastErr?.status || null,
          fallbackProvider: head.provider,
          fallbackModel: models ? models.join(',') : head.model,
        });
      }

      const rawResult = await invokeAdapterWithJsonRetry(candidateAdapter, {
        provider: head.provider,
        apiKey: head.apiKey,
        model: head.model,
        models,
        endpointUrl: head.endpointUrl,
        systemPrompt,
        userPrompt,
        temperature,
        maxTokens: resolvedMaxTokens,
        reasoningParam: defaultReasoningParam,
        timeoutMs,
        jsonSchema,
        fetchImpl,
        returnRawMeta: head.provider === 'openrouter',
      });

      const data = head.provider === 'openrouter' ? rawResult.parsed : rawResult;
      const actualModel = head.provider === 'openrouter' ? (rawResult.actualModel || head.model) : head.model;
      const matchedCandidate = batch.find((c) => c.model === actualModel) || head;
      const fallbackUsed =
        !isFirstAttempt ||
        Boolean(resolved.fallbackUsed) ||
        actualModel !== resolved.model;

      if (!isFirstAttempt || actualModel !== resolved.model) {
        logger.info('AI stage failover succeeded', {
          role,
          stage,
          handledByProvider: head.provider,
          handledByModel: actualModel,
          billingSource: matchedCandidate.billingSource,
          nativeRouting: Boolean(models),
        });
      }

      return {
        data,
        provider: head.provider,
        model: actualModel,
        durationMs: Date.now() - started,
        fallbackUsed,
        billingSource: matchedCandidate.billingSource,
      };
    } catch (err) {
      if (isFirstAttempt && isByok && (isAuthError(err) || isQuotaOrBillingError(err))) {
        err.isByokError = true;
        throw err;
      }
      if (isFirstAttempt && !isRetryableFailoverError(err)) {
        throw err;
      }

      const errCode = shortAttemptError(err);
      for (const c of batch) {
        attempts.push(`${shortModelName(c.model)} (${errCode})`);
      }
      logger.warn('AI stage candidate failed', {
        role,
        stage,
        provider: head.provider,
        model: models ? models.join(',') : head.model,
        status: err.status || null,
        error: err.message,
      });
      lastErr = err;
      idx = nextIdx;
    }
  }

  const summaryErr = makeProviderError(
    `Stage [${stage}] failed: ${attempts.join(', ')}`,
    lastErr?.status || null,
    lastErr?.provider || resolved.provider,
  );
  summaryErr.stage = stage;
  summaryErr.attempts = attempts;
  throw summaryErr;
}

/**
 * Live diagnostic ping for Super Admin (`adminTestPlatformProvider`):
 * Executes a lightweight completion (`max_tokens: 512`, `reasoning: { effort: 'minimal' }` on OpenRouter, 15s timeout)
 * and returns structured status, latency, and the actual model ID that answered.
 */
export async function pingProviderModel({
  provider,
  model,
  apiKey,
  timeoutMs = 15_000,
  fetchImpl = globalThis.fetch,
}) {
  const cleanProvider = String(provider || '').toLowerCase().trim();
  const cleanModel =
    String(model || '').trim() ||
    (cleanProvider === 'openrouter'
      ? 'nvidia/nemotron-3.5-lightning:free'
      : defaultModelFor(cleanProvider, 'drafter', 'light', {}));
  const started = Date.now();

  if (!isValidKey(apiKey)) {
    return {
      ok: false,
      status: 401,
      latencyMs: Date.now() - started,
      provider: cleanProvider,
      model: cleanModel,
      error: `No API key configured for provider "${cleanProvider}".`,
    };
  }

  const adapter = PROVIDER_ADAPTERS[cleanProvider];
  if (!adapter) {
    return {
      ok: false,
      status: 400,
      latencyMs: Date.now() - started,
      provider: cleanProvider,
      model: cleanModel,
      error: `Unsupported provider "${cleanProvider}".`,
    };
  }

  try {
    const res = await adapter({
      provider: cleanProvider,
      apiKey: apiKey.trim(),
      model: cleanModel,
      endpointUrl: '',
      systemPrompt: 'Respond with JSON {"pong":true}.',
      userPrompt: 'Ping',
      temperature: 0,
      maxTokens: 512,
      reasoningParam: { enabled: false },
      timeoutMs,
      fetchImpl,
      returnRawMeta: cleanProvider === 'openrouter' || cleanProvider === 'opencode' || cleanProvider === 'openai' || cleanProvider === 'deepseek',
    });
    const actualModel = res?.actualModel || cleanModel;
    return {
      ok: true,
      status: 200,
      latencyMs: Date.now() - started,
      provider: cleanProvider,
      model: actualModel,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      status: Number(err?.status) || (err?.name === 'TimeoutError' ? 408 : 500),
      latencyMs: Date.now() - started,
      provider: cleanProvider,
      model: cleanModel,
      error: String(err?.message || err).slice(0, 300),
    };
  }
}
