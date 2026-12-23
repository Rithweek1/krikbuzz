import { useCallback, useEffect, useState } from 'react';
import { fetchMatches } from '../api/matchApi.js';
import { fetchMyPredictions, submitPrediction } from '../api/predictionApi.js';
import { useAuth } from '../context/AuthContext.jsx';

const BUCKETS = ['0-5', '6-10', '11+'];

const STATUS_BADGE = {
  pending: 'border-slate-600 text-slate-300',
  won: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
  partial: 'border-amber-500/50 bg-amber-500/15 text-amber-200',
  lost: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
};

export default function PredictionsPage() {
  const { token } = useAuth();
  const [matchId] = useState('demo');
  const [match, setMatch] = useState(null);
  const [innings, setInnings] = useState(1);
  const [over, setOver] = useState(1);
  const [bucket, setBucket] = useState('6-10');
  const [myPreds, setMyPreds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadState = useCallback(async (initDefaults = false) => {
    try {
      const [matches, mine] = await Promise.all([
        fetchMatches(),
        token ? fetchMyPredictions(matchId, token) : Promise.resolve([]),
      ]);
      const found = matches.find((m) => m.matchId === matchId) || null;
      setMatch(found);
      setMyPreds(mine);
      if (initDefaults && found) {
        const nextOpen = found.nextOpenOver ?? Math.floor((found.legalBalls || 0) / 6) + 1;
        if (nextOpen < 20) {
          setInnings(found.innings);
          setOver(nextOpen);
        } else {
          setInnings(found.innings === 1 ? 2 : 1);
          setOver(0);
        }
      }
    } catch {}
  }, [matchId, token]);

  useEffect(() => {
    loadState(true);
    const id = setInterval(() => loadState(false), 5000);
    return () => clearInterval(id);
  }, [loadState]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!token) {
      setError('Please log in first to submit a prediction.');
      return;
    }

    setSubmitting(true);
    try {
      const pred = await submitPrediction(
        matchId,
        { innings: Number(innings), over: Number(over), bucket },
        token
      );
      setSuccess(`Locked: Inn ${pred.innings}, Over ${pred.over} (${pred.over}.1–${pred.over}.6) → ${pred.bucket} runs`);
      loadState(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedOverNum = Number(over);
  const selectedInningsNum = Number(innings);
  const nextOpenOver = match
    ? (match.nextOpenOver ?? Math.floor((match.legalBalls || 0) / 6) + 1)
    : null;
  const isLocked = Boolean(
    match &&
    (selectedInningsNum < match.innings ||
      (selectedInningsNum === match.innings && selectedOverNum < nextOpenOver))
  );
  const existingPick = myPreds.find(
    (p) => Number(p.innings) === selectedInningsNum && Number(p.over) === selectedOverNum
  );

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <section className="rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0d172a] to-[#091120] p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">Over Predictions</p>
        <h1 className="mt-1 text-2xl font-bold text-white">Predict Runs in Next Over</h1>
        <p className="mt-1 text-sm text-slate-400">
          Scoring after 6 legal balls: <strong className="text-emerald-400">10</strong> exact,{' '}
          <strong className="text-amber-300">3</strong> adjacent, <strong className="text-slate-300">0</strong> miss.
        </p>

        {match && (
          <div aria-live="polite" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-300">
            <span>
              Live now: <strong className="text-white">Inn {match.innings} · {match.overs} ov</strong> ({match.runs}/{match.wickets})
              {' · '}Next open: <strong className="text-emerald-400">Over {nextOpenOver < 20 ? nextOpenOver : 'Next Innings 0'}</strong>
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                isLocked
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {isLocked ? 'Locked' : 'Open'}
            </span>
          </div>
        )}

        {existingPick && (
          <p aria-live="polite" className="mt-3 rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
            Your pick for Inn {existingPick.innings}, Over {existingPick.over}: <strong className="text-white">{existingPick.bucket} runs</strong> ({existingPick.status}).
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-slate-300">
              Innings
              <select
                value={innings}
                onChange={(e) => setInnings(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value={1}>1st Innings</option>
                <option value={2}>2nd Innings</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-300">
              Over (0–19)
              <input
                type="number"
                min={0}
                max={19}
                value={over}
                onChange={(e) => setOver(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
          </div>
          <p className="text-[11px] text-slate-500">
            Over {over} covers deliveries {over}.1 through {over}.6 (locks when the first ball is bowled).
          </p>

          <div>
            <span className="block text-xs font-medium text-slate-300">Run Bucket</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {BUCKETS.map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={bucket === b}
                  onClick={() => setBucket(b)}
                  className={`rounded-md border px-3 py-2.5 text-sm font-semibold transition-colors ${
                    bucket === b
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                      : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          {error && <p role="alert" className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
          {success && <p role="status" className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">{success}</p>}

          <button
            type="submit"
            disabled={submitting || isLocked || Boolean(existingPick)}
            className="w-full rounded-md bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : isLocked ? 'Over Locked' : existingPick ? 'Prediction Submitted' : 'Submit Prediction'}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-800/80 bg-[#0b1322] p-5">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">My Predictions</h2>
        {myPreds.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-500">No predictions placed yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {myPreds.map((p) => (
              <li key={p._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/70 bg-slate-950/60 px-3 py-2 text-xs">
                <span className="font-mono text-slate-200">
                  Inn {p.innings} · Ov {p.over} → <strong className="text-white">{p.bucket}</strong>
                  {p.actualRuns !== null && p.actualRuns !== undefined && (
                    <span className="text-slate-400"> (actual {p.actualRuns}, {p.actualBucket})</span>
                  )}
                </span>
                <span className={`rounded-full border px-2 py-0.5 font-semibold uppercase ${STATUS_BADGE[p.status] || STATUS_BADGE.pending}`}>
                  {p.status === 'pending' ? 'Pending' : `${p.status} +${p.points}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
