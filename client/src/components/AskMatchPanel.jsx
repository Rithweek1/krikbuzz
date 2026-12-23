import { useRef, useState } from 'react';
import { askMatchRequest } from '../api/matchApi.js';

const SUGGESTIONS = [
  'What is the current score?',
  'Who is the top scorer?',
  'Who has the most wickets?',
  'What happened in the last over?',
  'What is the humidity in Mumbai?',
];

const getSpeechRecognition = () =>
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition || null
    : null;

export default function AskMatchPanel({ matchId }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [listening, setListening] = useState(false);
  const recogRef = useRef(null);

  const hasVoice = Boolean(getSpeechRecognition());
  const hasTts = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const speakAnswer = (text) => {
    if (!hasTts || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-IN';
    window.speechSynthesis.speak(utterance);
  };

  const submitQuestion = async (rawQ) => {
    const q = (rawQ ?? question).trim();
    if (!q) return;
    setQuestion(q);
    setError('');
    setLoading(true);
    try {
      const data = await askMatchRequest(matchId, q);
      setResult({ question: q, answer: data.answer, available: data.available !== false });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = () => {
    const SR = getSpeechRecognition();
    if (!SR) return;
    if (listening && recogRef.current) {
      recogRef.current.stop();
      setListening(false);
      return;
    }
    const recog = new SR();
    recog.lang = 'en-IN';
    recog.interimResults = false;
    recog.maxAlternatives = 1;
    recogRef.current = recog;
    recog.onstart = () => setListening(true);
    recog.onend = () => setListening(false);
    recog.onerror = () => {
      setListening(false);
      setError('Could not capture voice input. Try typing instead.');
    };
    recog.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) submitQuestion(transcript);
    };
    recog.start();
  };

  return (
    <section className="rounded-xl border border-slate-800/80 bg-[#0b1322] p-5" aria-labelledby="ask-heading">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <h2 id="ask-heading" className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-400">
          Ask the Match (AI)
        </h2>
        <span className="text-[11px] text-slate-500">Grounded strictly in stored ball data</span>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); submitQuestion(); }}
        className="mt-3 flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask: who is the top scorer?"
          aria-label="Ask a question about the match"
          maxLength={240}
          className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
        />
        {hasVoice && (
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
            aria-pressed={listening}
            className={`shrink-0 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
              listening
                ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {listening ? 'Stop' : 'Mic'}
          </button>
        )}
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="shrink-0 rounded-md bg-emerald-500 px-3.5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {loading ? 'Thinking...' : 'Ask'}
        </button>
      </form>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => submitQuestion(s)}
            className="rounded-full border border-slate-700/80 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300"
          >
            {s}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {error}
        </p>
      )}

      {result && (
        <div
          aria-live="polite"
          className={`mt-3 rounded-lg border px-3.5 py-2.5 text-sm ${
            result.available
              ? 'border-emerald-500/30 bg-emerald-500/10 text-slate-100'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-100'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Q: {result.question}</p>
          <p className="mt-1 leading-relaxed">{result.answer}</p>
          {hasTts && (
            <button
              type="button"
              onClick={() => speakAnswer(result.answer)}
              aria-label="Read answer aloud"
              className="mt-2 rounded border border-slate-600 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
            >
              Read Aloud
            </button>
          )}
        </div>
      )}
    </section>
  );
}
