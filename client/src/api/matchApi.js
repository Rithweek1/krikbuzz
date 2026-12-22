const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

export const fetchMatches = async () => {
  const res = await fetch(`${API_URL}/matches`);
  if (!res.ok) throw new Error(`Failed to load matches (${res.status})`);
  const data = await res.json();
  return data.matches || [];
};

export const fetchMatchBalls = async (matchId, since = 0) => {
  const res = await fetch(`${API_URL}/matches/${encodeURIComponent(matchId)}/balls?since=${since}`);
  if (!res.ok) throw new Error(`Failed to load balls (${res.status})`);
  return res.json();
};
