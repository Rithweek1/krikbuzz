import { generateGeminiJson } from './geminiService.js';

const BLOCKED_PATTERNS = [
  /\b(idiot|moron|stupid|bastard|bitch|fuck\w*|shit\w*|asshole|dick|slut|whore|nigger|faggot|retard|chutiya|madarchod|bhenchod)\b/i,
  /\b(kill yourself|kys|go die|hope you die|should die)\b/i,
];

export const regexModerationCheck = (text) => {
  const cleaned = (text || '').trim();
  if (!cleaned) return { allowed: false, reason: 'Message cannot be empty' };
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(cleaned)) {
      return { allowed: false, reason: 'Message rejected by abuse moderation' };
    }
  }
  if (/(.)\1{9,}/.test(cleaned)) {
    return { allowed: false, reason: 'Message rejected for spam repetition' };
  }
  return { allowed: true };
};

export const moderateMessage = async (text) => {
  const cleaned = (text || '').trim();
  const fast = regexModerationCheck(cleaned);
  if (!fast.allowed) return fast;

  try {
    const res = await generateGeminiJson({
      systemInstruction:
        'You moderate live cricket fan chat. Block hate speech, slurs, harassment, direct personal insults, threats, self-harm encouragement, explicit abuse, obfuscated profanity (any language including English/Hinglish), or spam. Allow normal passionate sports banter (e.g. "what a collapse", "do or die match", "die-hard fan", "poor bowling"). Respond strictly with JSON: {"allowed": boolean, "reason": string}.',
      prompt: `Fan chat message: ${JSON.stringify(cleaned)}`,
      temperature: 0,
      maxOutputTokens: 80,
      timeoutMs: 3500,
    });

    if (res.available && typeof res.data?.allowed === 'boolean') {
      return {
        allowed: res.data.allowed,
        reason: res.data.allowed ? undefined : String(res.data.reason || 'Message rejected by AI moderation').slice(0, 140),
      };
    }
  } catch (err) {
    console.warn('[ai:moderation] Fallback to regex filter:', err.message);
  }

  return fast;
};
