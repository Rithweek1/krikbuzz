const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

export const submitPrediction = async (matchId, payload, token) => {
  const res = await fetch(`${API_URL}/matches/${encodeURIComponent(matchId)}/predictions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data.prediction;
};

export const fetchLeaderboard = async (matchId) => {
  const res = await fetch(`${API_URL}/matches/${encodeURIComponent(matchId)}/leaderboard`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Failed to load leaderboard (${res.status})`);
  return data.leaderboard || [];
};
