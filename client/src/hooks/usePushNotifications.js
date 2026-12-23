import { useCallback, useState } from 'react';
import {
  getPushPublicKey,
  subscribeToPush,
  unsubscribeFromPush,
} from '../api/pushApi.js';

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
};

export const usePushNotifications = (matchId, token) => {
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const enableNotifications = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('Push notifications are not supported by this browser.');
      }

      if (!token) {
        throw new Error('Please log in to enable notifications.');
      }

      const permission = await Notification.requestPermission();

      if (permission !== 'granted') {
        throw new Error('Notification permission was not granted.');
      }

      const registration = await navigator.serviceWorker.ready;

      const { publicKey } = await getPushPublicKey();

      if (!publicKey) {
        throw new Error('Push notifications are not configured on the server.');
      }

      let subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      await subscribeToPush(
        token,
        matchId,
        subscription.toJSON()
      );

      setIsSubscribed(true);
    } catch (err) {
      setError(err.message || 'Could not enable notifications.');
    } finally {
      setLoading(false);
    }
  }, [matchId, token]);

  const disableNotifications = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        await unsubscribeFromPush(token, subscription.endpoint);
        await subscription.unsubscribe();
      }

      setIsSubscribed(false);
    } catch (err) {
      setError(err.message || 'Could not disable notifications.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  return {
    isSubscribed,
    loading,
    error,
    enableNotifications,
    disableNotifications,
  };
};