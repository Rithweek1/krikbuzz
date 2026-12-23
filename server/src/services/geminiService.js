import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

let client = null;
let quotaCooldownUntil = 0;

const RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000;
const DAILY_QUOTA_COOLDOWN_MS = 60 * 60 * 1000;

export const isGeminiConfigured = () =>
  Boolean(env.geminiApiKey && !env.geminiApiKey.includes('<'));

export const isQuotaExceededError = (err) => {
  const status = err?.status ?? err?.code ?? err?.response?.status;
  const msg = String(err?.message || '');
  return (
    status === 429 ||
    /\b429\b/.test(msg) ||
    /RESOURCE_EXHAUSTED/i.test(msg) ||
    /quota\s*exceeded/i.test(msg)
  );
};

export const getGeminiQuotaState = () => ({
  inCooldown: Date.now() < quotaCooldownUntil,
  cooldownUntil: quotaCooldownUntil,
});

export const resetGeminiQuotaState = () => {
  quotaCooldownUntil = 0;
};

const redactKey = (text) => {
  if (!env.geminiApiKey) return text;
  return String(text || '').split(env.geminiApiKey).join('[REDACTED]');
};

const handleGeminiError = (err) => {
  const rawMsg = redactKey(err?.message || 'Unknown Gemini error');
  if (isQuotaExceededError(err)) {
    const isDaily = /per\s*day|daily|GenerateRequestsPerDay/i.test(rawMsg);
    const cooldownMs = isDaily ? DAILY_QUOTA_COOLDOWN_MS : RATE_LIMIT_COOLDOWN_MS;
    const wasInCooldown = Date.now() < quotaCooldownUntil;
    quotaCooldownUntil = Date.now() + cooldownMs;
    if (!wasInCooldown) {
      const mins = Math.round(cooldownMs / 60000);
      console.warn(
        `[ai:gemini] Quota exhausted (429 RESOURCE_EXHAUSTED). Pausing Gemini calls for ${mins}m and using fallbacks. Detail: ${rawMsg.slice(0, 200)}`
      );
    }
    return {
      available: false,
      quotaExceeded: true,
      reason: 'Gemini API quota exhausted. Using fallback mode.',
    };
  }
  throw err;
};

const getClient = () => {
  if (!client) client = new GoogleGenAI({ apiKey: env.geminiApiKey });
  return client;
};

const buildThinkingConfig = () =>
  env.geminiModel.includes('2.5-flash') ? { thinkingConfig: { thinkingBudget: 0 } } : {};

const withTimeout = (promise, ms) => {
  let id;
  const timeout = new Promise((_, reject) => {
    id = setTimeout(() => reject(new Error(`Gemini request timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(id));
};

export const generateGeminiText = async ({
  prompt,
  systemInstruction,
  temperature = 0.3,
  maxOutputTokens = 160,
  timeoutMs = 5000,
}) => {
  if (!isGeminiConfigured()) {
    return { available: false, reason: 'GEMINI_API_KEY not configured' };
  }
  if (Date.now() < quotaCooldownUntil) {
    return { available: false, quotaExceeded: true, reason: 'Gemini API quota exhausted (cooldown active)' };
  }
  try {
    const response = await withTimeout(
      getClient().models.generateContent({
        model: env.geminiModel,
        contents: prompt,
        config: {
          systemInstruction,
          temperature,
          maxOutputTokens,
          ...buildThinkingConfig(),
        },
      }),
      timeoutMs
    );
    return { available: true, text: (response.text || '').trim() };
  } catch (err) {
    return handleGeminiError(err);
  }
};

export const generateGeminiJson = async ({
  prompt,
  systemInstruction,
  temperature = 0,
  maxOutputTokens = 220,
  timeoutMs = 4000,
}) => {
  if (!isGeminiConfigured()) {
    return { available: false, reason: 'GEMINI_API_KEY not configured' };
  }
  if (Date.now() < quotaCooldownUntil) {
    return { available: false, quotaExceeded: true, reason: 'Gemini API quota exhausted (cooldown active)' };
  }
  try {
    const response = await withTimeout(
      getClient().models.generateContent({
        model: env.geminiModel,
        contents: prompt,
        config: {
          systemInstruction,
          temperature,
          maxOutputTokens,
          responseMimeType: 'application/json',
          ...buildThinkingConfig(),
        },
      }),
      timeoutMs
    );
    const raw = (response.text || '').trim().replace(/^```json\s*|\s*```$/g, '');
    return { available: true, data: JSON.parse(raw) };
  } catch (err) {
    return handleGeminiError(err);
  }
};
