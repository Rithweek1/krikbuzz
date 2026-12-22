import { useEffect, useState } from 'react';
import { fetchLeaderboard } from '../api/predictionApi.js';
import { WS_BASE } from '../api/config.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchLeaderboard('demo')
      .then((data) => { if (active) setRows(data); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });

    const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=999999999`);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'leaderboard' && Array.isArray(msg.data) && active) {
          setRows(msg.data);
        }
      } catch {}
    };

    return () => {
      active = false;
      ws.close();
    };
  }, []);

  return (
    <section className="mx-auto max-w-3xl rounded-xl border border-slate-800/80 bg-[#0b1322] p-6">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">Rankings</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Match Leaderboard</h1>
        </div>
        <span className="text-xs text-slate-400">Match: <code className="text-emerald-400">demo</code></span>
      </div>

      {loading && <p className="py-6 text-center text-sm text-slate-400">Loading leaderboard...</p>}
      {error && <p role="alert" className="mt-4 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="py-6 text-center text-sm text-slate-400">No predictions scored yet.</p>
      )}
      {!loading && !error && rows.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-2 pr-4">#</th>
                <th className="py-2 pr-4">Fan</th>
                <th className="py-2 pr-4 text-right">Exact</th>
                <th className="py-2 pr-4 text-right">Pending</th>
                <th className="py-2 pr-4 text-right">Picks</th>
                <th className="py-2 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {rows.map((row, idx) => {
                const isMe = user?._id && String(row.userId) === String(user._id);
                return (
                  <tr key={row.userId} className={isMe ? 'bg-emerald-500/10' : ''}>
                    <td className="py-2.5 pr-4 font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 pr-4 font-medium text-white">
                      {row.name}
                      {isMe && <span className="ml-2 text-[10px] uppercase text-emerald-400">(you)</span>}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-300">{row.correct}</td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-400">{row.pending ?? 0}</td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-400">{row.predictions}</td>
                    <td className="py-2.5 text-right font-mono font-bold text-emerald-400">{row.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
