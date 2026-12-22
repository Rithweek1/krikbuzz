import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

export const isGeminiConfigured = () =>
  Boolean(env.geminiApiKey && !env.geminiApiKey.includes('<'));

export const generateOptionalGeminiInsight = async (prompt) => {
  if (!isGeminiConfigured()) {
    return { available: false, reason: 'GEMINI_API_KEY not configured' };
  }
  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
  const response = await ai.models.generateContent({
    model: env.geminiModel,
    contents: prompt,
  });
  return { available: true, text: response.text || '' };
};
