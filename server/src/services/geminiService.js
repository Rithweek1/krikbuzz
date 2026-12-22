import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

let client = null;

export const isGeminiConfigured = () =>
  Boolean(env.geminiApiKey && !env.geminiApiKey.includes('<'));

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
};
