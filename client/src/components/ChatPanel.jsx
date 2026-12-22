import { useEffect, useState } from 'react';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

export default function ChatPanel({ matchId, messages, setMessages }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/matches/${encodeURIComponent(matchId)}/chat`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.messages) setMessages(data.messages);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [matchId, setMessages]);

  const handleSend = async (e) => {
    e.preventDefault();
    setError('');
    const trimmed = text.trim();
    if (!trimmed) return;

    const token = localStorage.getItem('krikbuzz:token') || localStorage.getItem('token');
    if (!token) {
      setError('Log in to send chat messages.');
      return;
    }

    setSending(true);
    try {
      const res = await fetch(`${API_URL}/matches/${encodeURIComponent(matchId)}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Failed (${res.status})`);
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="flex flex-col rounded-xl border border-slate-800/80 bg-[#0b1322] p-5">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">
          Live Match Chat
        </h2>
        <span className="text-xs text-slate-500">{messages.length} msgs</span>
      </div>

      <ul className="mt-3 flex-1 space-y-2 overflow-y-auto max-h-[22rem] min-h-[12rem] pr-1">
        {messages.length === 0 ? (
          <li className="py-6 text-center text-sm text-slate-500">No messages yet.</li>
        ) : (
          messages.map((m, idx) => (
            <li key={m._id || idx} className="rounded-lg border border-slate-800/60 bg-slate-950/50 px-3 py-2">
              <span className="text-xs font-semibold text-emerald-400">{m.username}</span>
              <p className="mt-0.5 break-words text-sm text-slate-200">{m.text}</p>
            </li>
          ))
        )}
      </ul>

      {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}

      <form onSubmit={handleSend} className="mt-3 flex gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          placeholder="Say something..."
          className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="shrink-0 rounded-md bg-emerald-500 px-3.5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}
