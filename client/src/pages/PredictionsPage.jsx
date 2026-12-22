import { useState } from 'react';
import { submitPrediction } from '../api/predictionApi.js';

const BUCKETS = ['0-5', '6-10', '11+'];

export default function PredictionsPage() {
  const [matchId] = useState('demo');
  const [innings, setInnings] = useState(1);
  const [over, setOver] = useState(1);
  const [bucket, setBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const token = localStorage.getItem('krikbuzz:token') || localStorage.getItem('token');
    if (!token) {
      setError('Please log in first to submit a prediction (JWT required).');
      return;
    }

    setSubmitting(true);
    try {
      const pred = await submitPrediction(matchId, { innings: Number(innings), over: Number(over), bucket }, token);
      setSuccess(`Locked prediction: Inn ${pred.innings}, Over ${pred.over} → ${pred.bucket} runs`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-xl rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0d172a] to-[#091120] p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">Over Predictions</p>
      <h1 className="mt-1 text-2xl font-bold text-white">Predict Runs in Next Over</h1>
      <p className="mt-1 text-sm text-slate-400">
        Scoring after 6 legal balls: <strong className="text-emerald-400">10</strong> exact,{' '}
        <strong className="text-amber-300">3</strong> adjacent, <strong className="text-slate-300">0</strong> miss.
      </p>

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

        <div>
          <span className="block text-xs font-medium text-slate-300">Run Bucket</span>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => (
              <button
                key={b}
                type="button"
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

        {error && <p className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
        {success && <p className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">{success}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {submitting ? 'Submitting...' : 'Submit Prediction'}
        </button>
      </form>
    </section>
  );
}
