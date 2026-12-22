import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMatchBalls, fetchMatches } from '../api/matchApi.js';
import { WS_BASE } from '../api/config.js';

const MAX_FEED = 100;

export function useLiveMatch(matchId) {
  const storageKey = `krikbuzz:lastSeq:${matchId}`;
  const cacheKey = `krikbuzz:snapshot:${matchId}`;

  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [inningsSummary, setInningsSummary] = useState(null);
  const [lastSeq, setLastSeq] = useState(() => Number(localStorage.getItem(storageKey)) || 0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [usingCache, setUsingCache] = useState(false);
  const [connectionState, setConnectionState] = useState('connecting');
  const [retryKey, setRetryKey] = useState(0);

  const seenRef = useRef(new Set());
  const lastSeqRef = useRef(lastSeq);
  const prevMatchIdRef = useRef(matchId);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const attemptRef = useRef(0);

  const retry = useCallback(() => {
    setError('');
    setRetryKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    attemptRef.current = 0;

    if (prevMatchIdRef.current !== matchId) {
      prevMatchIdRef.current = matchId;
      seenRef.current = new Set();
      lastSeqRef.current = Number(localStorage.getItem(storageKey)) || 0;
      setMatch(null);
      setBalls([]);
      setChatMessages([]);
      setInningsSummary(null);
      setLastSeq(lastSeqRef.current);
    }

    const persistSnapshot = (nextMatch, nextBalls) => {
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ match: nextMatch, balls: nextBalls.slice(0, 30) }));
      } catch {}
    };

    const applyScoreboardIfNewer = (scoreboard) => {
      if (!scoreboard) return;
      setMatch((prev) =>
        !prev || (scoreboard.lastSeq ?? 0) >= (prev.lastSeq ?? 0) ? scoreboard : prev
      );
    };

    const applyBall = (ball, scoreboard = null) => {
      if (!ball || typeof ball.seq !== 'number') return;

      if (!seenRef.current.has(ball.seq)) {
        seenRef.current.add(ball.seq);
        if (ball.seq > lastSeqRef.current) {
          lastSeqRef.current = ball.seq;
          localStorage.setItem(storageKey, String(ball.seq));
          setLastSeq(ball.seq);
        }
        setBalls((prev) => {
          const next = [ball, ...prev.filter((b) => b.seq !== ball.seq)]
            .sort((a, b) => b.seq - a.seq)
            .slice(0, MAX_FEED);
          if (scoreboard) persistSnapshot(scoreboard, next);
          return next;
        });
      }

      applyScoreboardIfNewer(scoreboard);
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
        setUsingCache(false);
      };

      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ball' && msg.data) {
            applyBall(msg.data, msg.scoreboard || null);
          } else if (msg.type === 'snapshot' && msg.scoreboard) {
            applyScoreboardIfNewer(msg.scoreboard);
            if (msg.scoreboard.lastInningsSummary) {
              setInningsSummary(msg.scoreboard.lastInningsSummary);
            }
          } else if (msg.type === 'commentary' && typeof msg.seq === 'number') {
            setBalls((prev) =>
              prev.map((b) =>
                b.seq === msg.seq
                  ? { ...b, commentary: msg.commentary, commentarySource: msg.commentarySource }
                  : b
              )
            );
          } else if (msg.type === 'innings_summary' && msg.data) {
            setInningsSummary(msg.data);
          } else if (msg.type === 'chat' && msg.data) {
            setChatMessages((prev) => {
              if (prev.some((m) => m._id && m._id === msg.data._id)) return prev;
              return [...prev, msg.data].slice(-50);
            });
          } else if (msg.type === 'error') {
            setError(msg.message || 'WebSocket stream error');
          }
        } catch {}
      };

      ws.onerror = () => {
        if (active) setConnectionState('reconnecting');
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
          fetchMatchBalls(matchId, 0, MAX_FEED),
        ]);
        if (!active) return;

        const found = matches.find((m) => m.matchId === matchId) || matches[0] || null;
        setMatch(found);
        if (found?.lastInningsSummary) setInningsSummary(found.lastInningsSummary);

        const initialBalls = ballRes.balls || [];
        seenRef.current = new Set(initialBalls.map((b) => b.seq));
        const maxInitialSeq = initialBalls.length
          ? initialBalls[initialBalls.length - 1].seq
          : found?.lastSeq ?? 0;

        lastSeqRef.current = maxInitialSeq;
        localStorage.setItem(storageKey, String(maxInitialSeq));
        setLastSeq(maxInitialSeq);

        const reversed = [...initialBalls].reverse().slice(0, MAX_FEED);
        setBalls(reversed);
        setUsingCache(false);
        persistSnapshot(found, reversed);
      } catch (err) {
        if (!active) return;
        try {
          const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
          if (cached?.match) {
            setMatch(cached.match);
            setBalls(cached.balls || []);
            setUsingCache(true);
          }
        } catch {}
        setError(err.message || 'Failed to load live match data');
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
  }, [matchId, storageKey, cacheKey, retryKey]);

  return {
    match,
    balls,
    chatMessages,
    setChatMessages,
    inningsSummary,
    loading,
    error,
    usingCache,
    connectionState,
    lastSeq,
    retry,
  };
}
