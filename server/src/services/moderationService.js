const BLOCKED_PATTERNS = [
  /\b(idiot|moron|stupid|bastard|bitch|fuck|shit|asshole|dick|slut|whore|nigger|faggot|retard)\b/i,
  /\b(kill yourself|kys|die)\b/i,
];

export const moderateMessage = (text) => {
  const cleaned = (text || '').trim();
  if (!cleaned) {
    return { allowed: false, reason: 'Message cannot be empty' };
  }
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
