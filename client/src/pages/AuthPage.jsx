import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthPage({ mode = 'login' }) {
  const isSignup = mode === 'signup';
  const { login, signup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isSignup) {
        await signup(name.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-md rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0d172a] to-[#091120] p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
        {isSignup ? 'Create Account' : 'Welcome Back'}
      </p>
      <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white">
        {isSignup ? 'Join Krikbuzz Live' : 'Sign in to Krikbuzz Live'}
      </h1>
      <p className="mt-1 text-sm text-slate-400">
        {isSignup
          ? 'Predict overs, chat live, and climb the leaderboard.'
          : 'Access live predictions, match chat, and your stats.'}
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {isSignup && (
          <label className="block text-xs font-medium text-slate-300">
            Name
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cricket Fan"
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </label>
        )}

        <label className="block text-xs font-medium text-slate-300">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="fan@example.com"
            className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </label>

        <label className="block text-xs font-medium text-slate-300">
          Password
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </label>

        {error && (
          <p role="alert" className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {submitting
            ? isSignup ? 'Creating account...' : 'Signing in...'
            : isSignup ? 'Create Account' : 'Login'}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-400">
        {isSignup ? 'Already have an account? ' : "Don't have an account? "}
        <Link
          to={isSignup ? '/login' : '/signup'}
          className="font-medium text-emerald-400 hover:text-emerald-300"
        >
          {isSignup ? 'Login' : 'Signup'}
        </Link>
      </p>
    </section>
  );
}
