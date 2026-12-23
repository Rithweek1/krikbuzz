import { API_URL } from './config.js';

const handleResponse = async (response) => {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || 'Push notification request failed');
  }

  return data;
};

export const getPushPublicKey = async () => {
  const response = await fetch(
    `${API_URL}/matches/push/vapid-public-key`
  );

  return handleResponse(response);
};

export const subscribeToPush = async (token, matchId, subscription) => {
  const response = await fetch(
    `${API_URL}/matches/push/subscribe`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        matchId,
        subscription,
      }),
    }
  );

  return handleResponse(response);
};

export const unsubscribeFromPush = async (token, endpoint) => {
  const response = await fetch(
    `${API_URL}/matches/push/unsubscribe`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ endpoint }),
    }
  );

  return handleResponse(response);
};