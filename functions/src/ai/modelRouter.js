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
  'deepseek-v4-flash-free',
  'qwen3.6-plus-free',
  'nemotron-3-ultra-free',
];

export const OPENROUTER_FREE_MODEL = 'openrouter/free';

const STRONG_ROLES = new Set(['leadEditor']);

function isValidKey(val) {
  const s = String(val || '').trim();
  return Boolean(s) && s !== 'disabled' && s !== 'unset';
}

export function extractJson(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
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
  const useStrong = STRONG_ROLES.has(role) || (role === 'drafter' && complexity === 'complex');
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
 * Resolves the active provider, model, API key, and billing source for a council role.
 * Gracefully falls back to the default Gemini model if an override provider's key is missing.
 */
export function resolveRoleModel({
  role,
  complexity = 'standard',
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

  // If workspace managed quota is exhausted and no BYOK is active, go straight to free fallback
  if (keyContext?.forceFreeFallback && !isByokContext) {
    const orKey = platformApiKey('openrouter', defaults, env);
    if (isValidKey(orKey)) {
      return {
        provider: 'openrouter',
        model: OPENROUTER_FREE_MODEL,
        apiKey: orKey.trim(),
        endpointUrl: '',
        fallbackUsed: true,
        billingSource: 'free_fallback',
      };
    }
    const ocKey = platformApiKey('opencode', defaults, env);
    if (isValidKey(ocKey)) {
      return {
        provider: 'opencode',
        model: OPENCODE_FREE_MODELS[0],
        apiKey: ocKey.trim(),
        endpointUrl: '',
        fallbackUsed: true,
        billingSource: 'free_fallback',
      };
    }
  }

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
    logger.warn('Role model override API key missing; falling back to default Gemini model', {
      role,
      requestedProvider: override.provider,
      requestedModel: override.model,
    });
    return { ...fallbackGemini, fallbackUsed: true };
  }

  // If caller has BYOK keys configured without an explicit role override, use their first configured BYOK key
  if (isByokContext && keyContext?.byokKeys) {
    const byokOrder = ['gemini', 'openrouter', 'deepseek', 'openai', 'anthropic', 'opencode'];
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

  // Respect legacy workspace custom AI provider when configured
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

  // If Gemini platform key is missing, try other configured managed/free providers automatically
  if (!isValidKey(fallbackGemini.apiKey)) {
    const orKey = platformApiKey('openrouter', defaults, env);
    if (isValidKey(orKey)) {
      return {
        provider: 'openrouter',
        model: OPENROUTER_FREE_MODEL,
        apiKey: orKey.trim(),
        endpointUrl: '',
        fallbackUsed: true,
        billingSource: 'free_fallback',
      };
    }
    const ocKey = platformApiKey('opencode', defaults, env);
    if (isValidKey(ocKey)) {
      return {
        provider: 'opencode',
        model: OPENCODE_FREE_MODELS[0],
        apiKey: ocKey.trim(),
        endpointUrl: '',
        fallbackUsed: true,
        billingSource: 'free_fallback',
      };
    }
  }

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
        { role: 'system', content: `${systemPrompt || 'You are DevBrief.'}\nRespond strictly with valid JSON.` },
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
  if (!text) throw new Error(`Empty response from ${provider}`);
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
  if (!text) throw new Error('Empty response from Anthropic');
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

function buildFreeFailoverChain({ excludeProvider, excludeModel, defaults, env, role, complexity }) {
  const candidates = [];

  // 1. OpenRouter free router (`openrouter/free`)
  const orKey = platformApiKey('openrouter', defaults, env);
  if (isValidKey(orKey) && !(excludeProvider === 'openrouter' && excludeModel === OPENROUTER_FREE_MODEL)) {
    candidates.push({
      provider: 'openrouter',
      model: OPENROUTER_FREE_MODEL,
      apiKey: orKey.trim(),
      billingSource: 'free_fallback',
    });
  }

  // 2. OpenCode Zen free models
  const ocKey = platformApiKey('opencode', defaults, env);
  if (isValidKey(ocKey)) {
    for (const model of OPENCODE_FREE_MODELS) {
      if (excludeProvider === 'opencode' && excludeModel === model) continue;
      candidates.push({
        provider: 'opencode',
        model,
        apiKey: ocKey.trim(),
        billingSource: 'free_fallback',
      });
    }
  }

  // 3. Secondary managed DeepSeek fallback if configured
  const dsKey = platformApiKey('deepseek', defaults, env);
  if (isValidKey(dsKey) && excludeProvider !== 'deepseek') {
    candidates.push({
      provider: 'deepseek',
      model: defaultModelFor('deepseek', role, complexity, defaults),
      apiKey: dsKey.trim(),
      billingSource: 'managed_pool',
    });
  }

  return candidates;
}

/**
 * Provider-agnostic role model invocation with automatic free-model failover on 402/429/503.
 */
export async function invokeRoleModel({
  role,
  complexity = 'standard',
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
    const data = await adapter({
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
    // If a user's own BYOK key fails with 401/402/429, tag it as a BYOK error so the caller gets an actionable message
    if (isByok && (isAuthError(primaryErr) || isQuotaOrBillingError(primaryErr))) {
      primaryErr.isByokError = true;
      throw primaryErr;
    }

    if (!isQuotaOrBillingError(primaryErr)) throw primaryErr;

    // Automatic free-model failover chain: OpenRouter free -> OpenCode Zen free -> DeepSeek
    const failoverChain = buildFreeFailoverChain({
      excludeProvider: resolved.provider,
      excludeModel: resolved.model,
      defaults,
      env,
      role,
      complexity,
    });

    let lastErr = primaryErr;
    for (const candidate of failoverChain) {
      try {
        logger.warn('Primary AI provider hit 402/429/503; attempting automatic failover', {
          role,
          primaryProvider: resolved.provider,
          primaryStatus: primaryErr.status || null,
          fallbackProvider: candidate.provider,
          fallbackModel: candidate.model,
          billingSource: candidate.billingSource,
        });
        const data = await PROVIDER_ADAPTERS[candidate.provider]({
          apiKey: candidate.apiKey,
          model: candidate.model,
          endpointUrl: '',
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
        logger.warn('AI fallback provider failed', {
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
