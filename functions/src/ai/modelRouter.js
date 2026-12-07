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

const STRONG_ROLES = new Set(['leadEditor']);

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

function providerApiKey(provider, override, aiConfig, defaults, env) {
  if (override?.apiKey) return override.apiKey;
  if (aiConfig?.provider === provider && aiConfig?.apiKey?.trim()) return aiConfig.apiKey.trim();
  if (provider === 'gemini') return defaults?.geminiApiKey || env?.GEMINI_API_KEY || '';
  if (provider === 'openrouter') return defaults?.openrouterApiKey || env?.OPENROUTER_API_KEY || '';
  if (provider === 'deepseek') return defaults?.deepseekApiKey || env?.DEEPSEEK_API_KEY || '';
  if (provider === 'openai') return env?.OPENAI_API_KEY || '';
  if (provider === 'anthropic') return env?.ANTHROPIC_API_KEY || '';
  return '';
}

function defaultModelFor(provider, role, complexity, defaults) {
  const useStrong = STRONG_ROLES.has(role) || (role === 'drafter' && complexity === 'complex');
  if (provider === 'gemini') {
    const fast = defaults?.fastModel || 'gemini-2.5-flash';
    const strong = defaults?.strongModel || fast;
    return useStrong ? strong : fast;
  }
  if (provider === 'openrouter') return useStrong ? 'anthropic/claude-3.5-sonnet' : 'google/gemini-2.5-flash';
  if (provider === 'deepseek') return useStrong ? 'deepseek-reasoner' : 'deepseek-chat';
  if (provider === 'openai') return useStrong ? 'gpt-4o' : 'gpt-4o-mini';
  if (provider === 'anthropic') return useStrong ? 'claude-3-5-sonnet-latest' : 'claude-3-5-haiku-latest';
  return defaults?.fastModel || 'gemini-2.5-flash';
}

/**
 * Resolves the active provider, model, and API key for a council role.
 * Gracefully falls back to the default Gemini model if an override provider's key is missing.
 */
export function resolveRoleModel({ role, complexity = 'standard', aiConfig = null, defaults = {}, env = process.env }) {
  const fallbackGemini = {
    provider: 'gemini',
    model: defaultModelFor('gemini', role, complexity, defaults),
    apiKey: providerApiKey('gemini', null, aiConfig, defaults, env),
    endpointUrl: '',
    fallbackUsed: false,
  };

  const override = parseRoleOverride(aiConfig?.roleModels?.[role]);
  if (override) {
    const key = providerApiKey(override.provider, override, aiConfig, defaults, env);
    if (key && key !== 'disabled') {
      return {
        provider: override.provider,
        model: override.model || defaultModelFor(override.provider, role, complexity, defaults),
        apiKey: key,
        endpointUrl: override.endpointUrl || '',
        fallbackUsed: false,
      };
    }
    logger.warn('Role model override API key missing; falling back to default Gemini model', {
      role,
      requestedProvider: override.provider,
      requestedModel: override.model,
    });
    return { ...fallbackGemini, fallbackUsed: true };
  }

  // Respect legacy workspace custom AI provider when configured
  if (aiConfig?.provider && aiConfig.provider !== 'default' && aiConfig?.apiKey?.trim()) {
    const provider = String(aiConfig.provider).toLowerCase();
    return {
      provider,
      model: aiConfig.model?.trim() || defaultModelFor(provider, role, complexity, defaults),
      apiKey: aiConfig.apiKey.trim(),
      endpointUrl: aiConfig.endpointUrl?.trim() || '',
      fallbackUsed: false,
    };
  }

  return fallbackGemini;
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
  if (!res.ok) throw new Error(`Gemini responded ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('');
  if (!text) throw new Error(`Empty Gemini response (finishReason=${data.candidates?.[0]?.finishReason})`);
  return extractJson(text);
}

async function callOpenAICompatibleAdapter({ apiKey, model, endpointUrl, extraHeaders = {}, systemPrompt, userPrompt, temperature, fetchImpl }) {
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
  if (!res.ok) throw new Error(`AI provider (${endpointUrl}) responded ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('Empty response from OpenAI-compatible provider');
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
  if (!res.ok) throw new Error(`Anthropic responded ${res.status}: ${(await res.text()).slice(0, 300)}`);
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
      endpointUrl: args.endpointUrl || 'https://openrouter.ai/api/v1/chat/completions',
      extraHeaders: { 'HTTP-Referer': 'https://devbrief.app', 'X-Title': 'DevBrief' },
    }),
  deepseek: (args) =>
    callOpenAICompatibleAdapter({
      ...args,
      endpointUrl: args.endpointUrl || 'https://api.deepseek.com/chat/completions',
    }),
  openai: (args) =>
    callOpenAICompatibleAdapter({
      ...args,
      endpointUrl: args.endpointUrl || 'https://api.openai.com/v1/chat/completions',
    }),
  custom: (args) =>
    callOpenAICompatibleAdapter({
      ...args,
      endpointUrl: args.endpointUrl || 'https://api.openai.com/v1/chat/completions',
    }),
  anthropic: (args) => callAnthropicAdapter(args),
};

/**
 * Provider-agnostic role model invocation.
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
}) {
  const started = Date.now();
  const resolved = resolveRoleModel({ role, complexity, aiConfig, defaults, env });

  if (typeof defaults?.mockInvoke === 'function') {
    const data = await defaults.mockInvoke({
      role,
      complexity,
      provider: resolved.provider,
      model: resolved.model,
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
    };
  }

  if (!resolved.apiKey || resolved.apiKey === 'disabled') {
    throw new Error(`AI API key not configured for provider "${resolved.provider}" (role=${role})`);
  }

  const adapter = PROVIDER_ADAPTERS[resolved.provider];
  if (!adapter) {
    throw new Error(`Unsupported AI provider "${resolved.provider}"`);
  }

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
  };
}
