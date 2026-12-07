import { logger } from 'firebase-functions';

export const COUNCIL_ROLES = [
  'drafter',
  'factChecker',
  'clarity',
  'antiMonotony',
  'businessImpact',
  'redactor',
  'leadEditor',
  'translator',
];

export const OPENCODE_FREE_MODELS = [
  'deepseek-v4.1-flash-free',
  'nemotron-3-ultra-free',
  'beam-free',
];

export const OPENROUTER_FREE_MODEL = 'openrouter/free';

/**
 * Role-Matched Free Fleet routing chains on OpenRouter and OpenCode Zen.
 * Each role tries its specialist primary -> secondary -> openrouter/free safety net.
 */
export const ROLE_FREE_CHAINS = {
  drafter: [
    { provider: 'opencode', model: 'deepseek-v4.1-flash-free' },
    { provider: 'openrouter', model: 'google/gemma-4-31b-it:free' },
    { provider: 'openrouter', model: OPENROUTER_FREE_MODEL },
  ],
  translator: [
    { provider: 'opencode', model: 'deepseek-v4.1-flash-free' },
    { provider: 'openrouter', model: 'google/gemma-4-31b-it:free' },
    { provider: 'openrouter', model: OPENROUTER_FREE_MODEL },
  ],
  factChecker: [
    { provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b-a55b:free' },
    { provider: 'opencode', model: 'nemotron-3-ultra-free' },
    { provider: 'opencode', model: 'beam-free' },
    { provider: 'openrouter', model: OPENROUTER_FREE_MODEL },
  ],
  leadEditor: [
    { provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b-a55b:free' },
    { provider: 'opencode', model: 'nemotron-3-ultra-free' },
    { provider: 'opencode', model: 'beam-free' },
    { provider: 'openrouter', model: OPENROUTER_FREE_MODEL },
  ],
  clarity: [
    { provider: 'openrouter', model: 'google/gemma-4-26b-a4b-it:free' },
    { provider: 'openrouter', model: 'nvidia/nemotron-3.5-lightning:free' },
    { provider: 'opencode', model: 'deepseek-v4.1-flash-free' },
    { provider: 'openrouter', model: OPENROUTER_FREE_MODEL },
  ],
  businessImpact: [
    { provider: 'openrouter', model: 'google/gemma-4-26b-a4b-it:free' },
    { provider: 'openrouter', model: 'nvidia/nemotron-3.5-lightning:free' },
    { provider: 'opencode', model: 'deepseek-v4.1-flash-free' },
    { provider: 'openrouter', model: OPENROUTER_FREE_MODEL },
  ],
  antiMonotony: [
    { provider: 'openrouter', model: 'nvidia/nemotron-3.5-lightning:free' },
    { provider: 'openrouter', model: 'google/gemma-4-26b-a4b-it:free' },
    { provider: 'opencode', model: 'deepseek-v4.1-flash-free' },
    { provider: 'openrouter', model: OPENROUTER_FREE_MODEL },
  ],
  redactor: [
    { provider: 'openrouter', model: 'nvidia/nemotron-3.5-lightning:free' },
    { provider: 'openrouter', model: 'google/gemma-4-26b-a4b-it:free' },
    { provider: 'opencode', model: 'deepseek-v4.1-flash-free' },
    { provider: 'openrouter', model: OPENROUTER_FREE_MODEL },
  ],
};

const STRONG_ROLES = new Set(['leadEditor', 'factChecker']);

function isValidKey(val) {
  const s = String(val || '').trim();
  return Boolean(s) && s !== 'disabled' && s !== 'unset';
}

/**
 * Robust JSON extractor: strips markdown code fences and preamble/postamble prose
 * around the outermost JSON object. Tags parse failures with `isMalformedJson = true`.
 */
export function extractJson(text) {
  const raw = String(text || '').trim();
  const unfenced = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(unfenced);
  } catch {
    // Fallback: extract first balanced {...} block when models include preamble or trailing commentary
    const firstBrace = unfenced.indexOf('{');
    const lastBrace = unfenced.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const sliced = unfenced.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(sliced);
      } catch {
        // fall through to tagged error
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
    const trimmed = entry.trim();
    if (!trimmed) return null;
    const colon = trimmed.indexOf(':');
    if (colon > 0) {
      return { provider: trimmed.slice(0, colon).toLowerCase(), model: trimmed.slice(colon + 1) };
    }
    return { provider: 'gemini', model: trimmed };
  }
  if (typeof entry === 'object') {
    return {
      provider: String(entry.provider || 'gemini').toLowerCase(),
      model: entry.model ? String(entry.model).trim() : '',
      apiKey: entry.apiKey ? String(entry.apiKey).trim() : '',
      endpointUrl: entry.endpointUrl ? String(entry.endpointUrl).trim() : '',
    };
  }
  return null;
}

function platformApiKey(provider, defaults, env) {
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
  return defaults?.fastModel || 'gemini-2.5-flash';
}

/**
 * Returns the ordered Role-Matched Free Fleet candidates available with the current keys.
 */
export function getRoleFreeFleetCandidates(role, defaults = {}, env = process.env) {
  const chain = ROLE_FREE_CHAINS[role] || ROLE_FREE_CHAINS.drafter;
  const out = [];
  const seen = new Set();
  for (const item of chain) {
    const key = platformApiKey(item.provider, defaults, env);
    if (!isValidKey(key)) continue;
    const id = `${item.provider}:${item.model}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      provider: item.provider,
      model: item.model,
      apiKey: key.trim(),
      endpointUrl: '',
      billingSource: 'free_fallback',
    });
  }
  return out;
}

/**
 * Resolves the primary provider, model, API key, and billing source for a council role.
 * Priority:
 *   1. Role-specific BYOK/workspace override (if key configured)
 *   2. Active BYOK context keys (personal or workspace shared)
 *   3. Legacy workspace custom AI provider
 *   4. Role-Matched Free Fleet (OpenRouter / OpenCode Zen) — default active tier when free keys are available
 *   5. Gemini managed pool fallback (when only GEMINI_API_KEY is configured)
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

  const fallbackGemini = {
    provider: 'gemini',
    model: defaultModelFor('gemini', role, complexity, defaults),
    apiKey: providerApiKey('gemini', null, aiConfig, defaults, env, keyContext),
    endpointUrl: '',
    fallbackUsed: false,
    billingSource: isValidKey(keyContext?.byokKeys?.gemini)
      ? keyContext.billingSource
      : 'managed_pool',
  };

  // 1. Explicit per-role override
  const override = parseRoleOverride(mergedRoleModels?.[role]);
  if (override) {
    const key = providerApiKey(override.provider, override, aiConfig, defaults, env, keyContext);
    if (isValidKey(key)) {
      const usingByok = isValidKey(override.apiKey) || isValidKey(keyContext?.byokKeys?.[override.provider]);
      return {
        provider: override.provider,
        model: override.model || defaultModelFor(override.provider, role, complexity, defaults),
        apiKey: key.trim(),
        endpointUrl: override.endpointUrl || '',
        fallbackUsed: false,
        billingSource: usingByok ? (keyContext?.billingSource || 'byok_workspace') : 'managed_pool',
      };
    }
    logger.warn('Role model override API key missing; falling back to default model', {
      role,
      requestedProvider: override.provider,
      requestedModel: override.model,
    });
    if (freeFleet.length > 0) {
      return { ...freeFleet[0], fallbackUsed: true };
    }
    return { ...fallbackGemini, fallbackUsed: true };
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

  // 3. Legacy workspace custom AI provider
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

  // 4. Role-Matched Free Fleet (default active tier when OpenRouter or OpenCode keys are configured)
  if (freeFleet.length > 0) {
    return {
      ...freeFleet[0],
      fallbackUsed: Boolean(keyContext?.forceFreeFallback),
    };
  }

  // 5. Gemini managed pool when OpenRouter/OpenCode keys are not configured
  return fallbackGemini;
}

function makeProviderError(message, status, provider, isByokError = false) {
  const err = new Error(message);
  err.status = status;
  err.provider = provider;
  err.isByokError = isByokError;
  return err;
}

/** Returns true when a provider error indicates invalid/unauthorized API credentials (401/403). */
export function isAuthError(err) {
  if (!err) return false;
  const status = Number(err.status || err.statusCode || err.code);
  if (status === 401 || status === 403) return true;
  const msg = String(err.message || err);
  return /\b(401|403|UNAUTHENTICATED|INVALID_API_KEY|API_KEY_INVALID)\b/i.test(msg);
}

/** Returns true when a provider error indicates billing exhaustion (402), rate/quota limits (429 / RESOURCE_EXHAUSTED), or transient overload (503). */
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
  const status = Number(err.status || err.statusCode || err.code);
  return status === 400 || status === 404 || status === 408 || status >= 500;
}

async function callGeminiAdapter({ apiKey, model, systemPrompt, userPrompt, temperature, jsonSchema, fetchImpl }) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature,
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
      signal: AbortSignal.timeout(45_000),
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
  endpointUrl,
  provider = 'openai',
  extraHeaders = {},
  systemPrompt,
  userPrompt,
  temperature,
  fetchImpl,
}) {
  const res = await fetchImpl(endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      temperature,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: `${systemPrompt || 'You are DevBrief.'}\nRespond strictly with a single valid JSON object. No markdown fences, no commentary.` },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) {
    throw makeProviderError(
      `AI provider (${endpointUrl}) responded ${res.status}: ${(await res.text()).slice(0, 300)}`,
      res.status,
      provider,
    );
  }
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    const err = new Error(`Empty response from ${provider}`);
    err.isMalformedJson = true;
    throw err;
  }
  return extractJson(text);
}

async function callAnthropicAdapter({ apiKey, model, systemPrompt, userPrompt, temperature, fetchImpl }) {
  const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      temperature,
      ...(systemPrompt ? { system: `${systemPrompt}\nRespond strictly with valid JSON.` } : {}),
      messages: [{ role: 'user', content: userPrompt }],
    }),
    signal: AbortSignal.timeout(45_000),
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
    if (!err?.isMalformedJson) throw err;
    logger.warn('AI model returned malformed JSON; retrying once with stricter JSON instruction', {
      provider: args.provider,
      model: args.model,
    });
    return adapter({
      ...args,
      temperature: 0.05,
      systemPrompt: `${args.systemPrompt}\n\nCRITICAL: Your previous output was not valid JSON. Output ONLY a single raw JSON object starting with { and ending with }. Do NOT include markdown fences, explanations, or extra text.`,
    });
  }
}

function buildRoleFailoverChain({ role, complexity, excludeProvider, excludeModel, defaults, env }) {
  const candidates = [];
  const seen = new Set([`${excludeProvider}:${excludeModel}`]);

  // 1. Remaining Role-Matched Free Fleet models -> openrouter/free safety net
  for (const item of getRoleFreeFleetCandidates(role, defaults, env)) {
    const id = `${item.provider}:${item.model}`;
    if (seen.has(id)) continue;
    seen.add(id);
    candidates.push(item);
  }

  // 2. Secondary managed DeepSeek fallback if configured
  const dsKey = platformApiKey('deepseek', defaults, env);
  if (isValidKey(dsKey) && excludeProvider !== 'deepseek') {
    const dsModel = defaultModelFor('deepseek', role, complexity, defaults);
    const id = `deepseek:${dsModel}`;
    if (!seen.has(id)) {
      seen.add(id);
      candidates.push({
        provider: 'deepseek',
        model: dsModel,
        apiKey: dsKey.trim(),
        endpointUrl: '',
        billingSource: 'managed_pool',
      });
    }
  }

  return candidates;
}

/**
 * Provider-agnostic role model invocation with malformed-JSON retry and Role-Matched Free Fleet failover.
 */
export async function invokeRoleModel({
  role,
  complexity = 'full',
  aiConfig = null,
  systemPrompt = '',
  userPrompt = '',
  temperature = 0.15,
  jsonSchema = null,
  defaults = {},
  env = process.env,
  fetchImpl = globalThis.fetch,
  keyContext = null,
}) {
  const started = Date.now();
  const resolved = resolveRoleModel({ role, complexity, aiConfig, defaults, env, keyContext });

  if (typeof defaults?.mockInvoke === 'function') {
    const data = await defaults.mockInvoke({
      role,
      complexity,
      provider: resolved.provider,
      model: resolved.model,
      billingSource: resolved.billingSource,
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

  const adapter = PROVIDER_ADAPTERS[resolved.provider];
  if (!adapter) {
    throw new Error(`Unsupported AI provider "${resolved.provider}"`);
  }

  const isByok =
    resolved.billingSource === 'byok_personal' || resolved.billingSource === 'byok_workspace';

  try {
    const data = await invokeAdapterWithJsonRetry(adapter, {
      provider: resolved.provider,
      apiKey: resolved.apiKey,
      model: resolved.model,
      endpointUrl: resolved.endpointUrl,
      systemPrompt,
      userPrompt,
      temperature,
      jsonSchema,
      fetchImpl,
    });

    return {
      data,
      provider: resolved.provider,
      model: resolved.model,
      durationMs: Date.now() - started,
      fallbackUsed: resolved.fallbackUsed,
      billingSource: resolved.billingSource,
    };
  } catch (primaryErr) {
    if (isByok && (isAuthError(primaryErr) || isQuotaOrBillingError(primaryErr))) {
      primaryErr.isByokError = true;
      throw primaryErr;
    }

    if (!isRetryableFailoverError(primaryErr)) throw primaryErr;

    const failoverChain = buildRoleFailoverChain({
      role,
      complexity,
      excludeProvider: resolved.provider,
      excludeModel: resolved.model,
      defaults,
      env,
    });

    let lastErr = primaryErr;
    for (const candidate of failoverChain) {
      try {
        logger.warn('Primary AI model failed; failing over to next Role-Matched Free Fleet candidate', {
          role,
          primaryProvider: resolved.provider,
          primaryModel: resolved.model,
          primaryStatus: primaryErr.status || null,
          fallbackProvider: candidate.provider,
          fallbackModel: candidate.model,
          billingSource: candidate.billingSource,
        });
        const data = await invokeAdapterWithJsonRetry(PROVIDER_ADAPTERS[candidate.provider], {
          provider: candidate.provider,
          apiKey: candidate.apiKey,
          model: candidate.model,
          endpointUrl: candidate.endpointUrl,
          systemPrompt,
          userPrompt,
          temperature,
          jsonSchema,
          fetchImpl,
        });
        logger.info('AI provider failover succeeded', {
          role,
          primaryProvider: resolved.provider,
          handledByProvider: candidate.provider,
          handledByModel: candidate.model,
          billingSource: candidate.billingSource,
        });
        return {
          data,
          provider: candidate.provider,
          model: candidate.model,
          durationMs: Date.now() - started,
          fallbackUsed: true,
          billingSource: candidate.billingSource,
        };
      } catch (fbErr) {
        logger.warn('AI fallback candidate failed', {
          role,
          fallbackProvider: candidate.provider,
          fallbackModel: candidate.model,
          status: fbErr.status || null,
          error: fbErr.message,
        });
        lastErr = fbErr;
      }
    }

    throw lastErr;
  }
}
