import { API_URL } from './config.js';

export const fetchMatches = async () => {
  const res = await fetch(`${API_URL}/matches`);
  if (!res.ok) throw new Error(`Failed to load matches (${res.status})`);
  const data = await res.json();
  return data.matches || [];
};

export const fetchMatchBalls = async (matchId, since = 0, limit = null) => {
  const qs = new URLSearchParams({ since: String(since) });
  if (limit) qs.set('limit', String(limit));
  const res = await fetch(`${API_URL}/matches/${encodeURIComponent(matchId)}/balls?${qs}`);
  if (!res.ok) throw new Error(`Failed to load balls (${res.status})`);
  return res.json();
};

export const askMatchRequest = async (matchId, question) => {
  const res = await fetch(`${API_URL}/matches/${encodeURIComponent(matchId)}/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Failed to ask (${res.status})`);
  return data;
};

export const simulateBallRequest = async (matchId, token) => {
  const res = await fetch(`${API_URL}/matches/${encodeURIComponent(matchId)}/simulate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Simulate failed (${res.status})`);
  return data;
};
