import { usePushNotifications } from '../hooks/usePushNotifications.js';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLiveMatch } from '../hooks/useLiveMatch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { simulateBallRequest } from '../api/matchApi.js';
import ChatPanel from '../components/ChatPanel.jsx';
import AskMatchPanel from '../components/AskMatchPanel.jsx';

const CONNECTION_META = {
  connected: { label: 'LIVE', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400', dot: 'bg-emerald-400' },
  connecting: { label: 'Connecting', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300', dot: 'bg-amber-400' },
  reconnecting: { label: 'Reconnecting', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300', dot: 'bg-amber-400' },
  disconnected: { label: 'Offline', cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300', dot: 'bg-rose-400' },
};

const ballBadge = (ball) => {
  if (ball.wickets > 0) return { label: 'W', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' };
  if (ball.extraType === 'wide') return { label: 'WD', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
  if (ball.extraType === 'noball') return { label: 'NB', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
  if (ball.extras > 0) return { label: 'EX', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
  if (ball.batterRuns === 6) return { label: '6', cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-500/50' };
  if (ball.batterRuns === 4) return { label: '4', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' };
  return { label: String(ball.runs), cls: 'bg-slate-800 text-slate-200 border-slate-700' };
};

export default function LiveMatchPage() {
  const { matchId = 'demo' } = useParams();
  const { user, token } = useAuth();
  const {
  isSubscribed,
  loading: pushLoading,
  error: pushError,
  enableNotifications,
  disableNotifications,
} = usePushNotifications(matchId, token);
  const {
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
  } = useLiveMatch(matchId);
  const [simBusy, setSimBusy] = useState(false);

  const conn = CONNECTION_META[connectionState] || CONNECTION_META.disconnected;

  const handleSimulate = async () => {
    if (!token) return;
    setSimBusy(true);
    try {
      await simulateBallRequest(matchId, token);
    } catch {} finally {
      setSimBusy(false);
    }
  };

  if (loading && !match) {
    return (
      <div className="rounded-xl border border-slate-800/80 bg-[#0b1322] p-8 text-center text-sm text-slate-400">
        Loading live match <code className="text-emerald-400">{matchId}</code>...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <span>{usingCache ? 'Offline — showing cached scorecard.' : error}</span>
          <button
            type="button"
            onClick={retry}
            className="rounded-md border border-rose-400/40 px-3 py-1 text-xs font-semibold text-rose-100 hover:bg-rose-500/20"
          >
            Retry
          </button>
        </div>
      )}

      {/* Scoreboard */}
      <section aria-live="polite" className="rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0d172a] to-[#091120] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-2.5">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${conn.cls}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${conn.dot}`} />
              {conn.label}
            </span>
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Match: <code className="text-slate-200">{matchId}</code>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-slate-400">
              Innings {match?.innings ?? '-'} · Last Seq <code className="text-emerald-400">{lastSeq}</code>
            </span>
            <div className="flex flex-wrap items-center gap-2">
  {user?.role === 'admin' && (
    <button
      type="button"
      disabled={simBusy}
      onClick={handleSimulate}
      className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
    >
      {simBusy ? 'Bowling...' : 'Bowl Next Ball'}
    </button>
  )}

  {user && (
    <button
      type="button"
      disabled={pushLoading}
      onClick={isSubscribed ? disableNotifications : enableNotifications}
      className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
    >
      {pushLoading
        ? 'Please wait...'
        : isSubscribed
          ? 'Disable Wicket Alerts'
          : 'Enable Wicket Alerts'}
    </button>
  )}
</div>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Batting</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
              {match?.innings === 2 ? match?.teamB : match?.teamA || 'IND'}
            </h1>
            <p className="mt-1 font-mono text-4xl font-bold tabular-nums text-emerald-400">
              {match ? `${match.runs}/${match.wickets}` : '0/0'}
            </p>
            <p className="mt-1 text-sm text-slate-300">
              Overs: <span className="font-mono tabular-nums text-white">{match?.overs ?? '0.0'}</span>
              <span className="mx-2 text-slate-600">·</span>
              RR: <span className="font-mono tabular-nums text-white">{match?.runRate?.toFixed(2) ?? '0.00'}</span>
            </p>
          </div>

          <div className="hidden sm:flex flex-col items-center px-4">
            <span className="rounded-md border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 text-xs font-semibold uppercase tracking-widest text-slate-400">
              VS
            </span>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Bowling</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-white">
              {match?.innings === 2 ? match?.teamA : match?.teamB || 'AUS'}
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Status: <span className="uppercase text-emerald-400">{match?.status || 'live'}</span>
            </p>
          </div>
        </div>
      </section>
      {pushError && (
  <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
    {pushError}
  </p>
)}

      {/* G2: AI Innings Summary */}
      {inningsSummary && (
        <section className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:p-5" aria-labelledby="summary-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="summary-heading" className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-400">
              Innings {inningsSummary.innings} Summary · {inningsSummary.team} {inningsSummary.runs}/{inningsSummary.wickets} ({inningsSummary.overs})
            </h2>
            <span className="text-[10px] uppercase tracking-wider text-slate-400">
              {inningsSummary.source === 'ai' ? 'AI Highlights' : 'Match Highlights'}
            </span>
          </div>
          <ul className="mt-2.5 list-disc space-y-1 pl-5 text-sm text-slate-200">
            {(inningsSummary.highlights || []).map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Ask the Match (M6b + Bonus Voice) */}
      <AskMatchPanel matchId={matchId} />

      {/* Ball-by-Ball Feed & Live Chat */}
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="flex max-h-[30rem] flex-col rounded-xl border border-slate-800/80 bg-[#0b1322] p-5 lg:col-span-2" aria-labelledby="feed-heading">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <h2 id="feed-heading" className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">
              Ball-by-Ball Commentary
            </h2>
            <span className="text-xs text-slate-500">{balls.length} deliveries</span>
          </div>

          {balls.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Waiting for live deliveries...</p>
          ) : (
            <ul className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {balls.map((b) => {
                const badge = ballBadge(b);
                return (
                  <li
                    key={b.seq}
                    className="flex items-start gap-3 rounded-lg border border-slate-800/70 bg-slate-950/50 px-3.5 py-2.5"
                  >
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                        <span className="font-mono text-slate-200">
                          Inn {b.innings} · {b.over}.{b.ball}
                          {b.bowler && b.batter ? ` · ${b.bowler} to ${b.batter}` : ''}
                        </span>
                        <span className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
                          {b.commentarySource === 'ai' && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-400">
                              AI
                            </span>
                          )}
                          seq #{b.seq}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-slate-200">{b.commentary}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <ChatPanel matchId={matchId} messages={chatMessages} setMessages={setChatMessages} />
      </div>
    </div>
  );
}
