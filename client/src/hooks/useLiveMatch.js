import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMatchBalls, fetchMatches } from '../api/matchApi.js';

const WS_BASE = (import.meta.env.VITE_WS_URL || 'ws://localhost:5000').replace(/\/$/, '');
const MAX_FEED = 100;
const formatOvers = (legalBalls) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
const calcRunRate = (runs, legalBalls) =>
  legalBalls > 0 ? Number(((runs * 6) / legalBalls).toFixed(2)) : 0;

export function useLiveMatch(matchId) {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connectionState, setConnectionState] = useState('connecting');
  const [retryKey, setRetryKey] = useState(0);

  const storageKey = `krikbuzz:lastSeq:${matchId}`;
  const seenRef = useRef(new Set());
  const lastSeqRef = useRef(0);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const attemptRef = useRef(0);

  const retry = useCallback(() => {
    setError('');
    setRetryKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    seenRef.current = new Set();
    lastSeqRef.current = Number(localStorage.getItem(storageKey)) || 0;
    attemptRef.current = 0;

    const applyBall = (ball) => {
      if (!ball || typeof ball.seq !== 'number' || seenRef.current.has(ball.seq)) return;
      seenRef.current.add(ball.seq);

      if (ball.seq > lastSeqRef.current) {
        lastSeqRef.current = ball.seq;
        localStorage.setItem(storageKey, String(ball.seq));
      }

      setBalls((prev) => [ball, ...prev].slice(0, MAX_FEED));
      setMatch((prev) => {
        if (!prev) return prev;
        if (ball.innings !== prev.innings) {
          return {
            ...prev,
            innings: ball.innings,
            currentInnings: ball.innings,
            runs: ball.runs,
            wickets: ball.wickets,
            legalBalls: ball.extras === 0 ? 1 : 0,
            overs: formatOvers(ball.extras === 0 ? 1 : 0),
            runRate: calcRunRate(ball.runs, ball.extras === 0 ? 1 : 0),
          };
        }
        const legalBalls = (prev.legalBalls || 0) + (ball.extras === 0 ? 1 : 0);
        const runs = (prev.runs || 0) + (ball.runs || 0);
        const wickets = Math.min(10, (prev.wickets || 0) + (ball.wickets || 0));
        return {
          ...prev,
          runs,
          wickets,
          legalBalls,
          overs: formatOvers(legalBalls),
          runRate: calcRunRate(runs, legalBalls),
        };
      });
    };

    const connectWs = () => {
      if (!active) return;
      setConnectionState(attemptRef.current === 0 ? 'connecting' : 'reconnecting');

      const ws = new WebSocket(
        `${WS_BASE}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`
      );
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        attemptRef.current = 0;
        setConnectionState('connected');
      };

      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ball' && msg.data) {
            applyBall(msg.data);
          } else if (msg.type === 'chat' && msg.data) {
            setChatMessages((prev) => {
              if (prev.some((m) => m._id && m._id === msg.data._id)) return prev;
              return [...prev, msg.data].slice(-50);
            });
          } else if (msg.type === 'error') {
            setError(msg.message || 'WebSocket stream error');
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        if (!active) return;
        setConnectionState('reconnecting');
      };

      ws.onclose = () => {
        if (!active) return;
        attemptRef.current += 1;
        setConnectionState('reconnecting');
        const delay = Math.min(8000, 1000 * 2 ** (attemptRef.current - 1));
        reconnectTimerRef.current = setTimeout(connectWs, delay);
      };
    };

    const init = async () => {
      setLoading(true);
      setError('');
      try {
        const [matches, ballRes] = await Promise.all([
          fetchMatches(),
          fetchMatchBalls(matchId, 0),
        ]);
        if (!active) return;

        const found = matches.find((m) => m.matchId === matchId) || matches[0] || null;
        setMatch(found);

        const initialBalls = ballRes.balls || [];
        seenRef.current = new Set(initialBalls.map((b) => b.seq));
        if (ballRes.latestSeq > lastSeqRef.current) {
          lastSeqRef.current = ballRes.latestSeq;
          localStorage.setItem(storageKey, String(ballRes.latestSeq));
        }
        setBalls([...initialBalls].reverse().slice(0, MAX_FEED));
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Failed to load match data');
        setConnectionState('disconnected');
      } finally {
        if (active) setLoading(false);
        connectWs();
      }
    };

    init();

    return () => {
      active = false;
      clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [matchId, storageKey, retryKey]);

  return { match, balls, chatMessages, setChatMessages, loading, error, connectionState, lastSeq: lastSeqRef.current, retry };
}
