import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';
import { apiFetch } from '@/api/client';
import {
  consumeGoogleRedirectToken,
  isFirebaseConfigured,
  signInWithGoogle,
} from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';

interface LoginResponse {
  access_token: string;
  token_type: string;
  has_pin: boolean;
  username: string;
  email: string | null;
  display_name: string | null;
  photo_url: string | null;
}

export function LoginPage() {
  const token = useAuthStore((s) => s.token);
  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const exchangeFirebaseToken = async (idToken: string) => {
    const data = await apiFetch<LoginResponse>('/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ id_token: idToken }),
    });
    setAuth(data.access_token, data.username, data.has_pin, {
      email: data.email,
      displayName: data.display_name,
      photoUrl: data.photo_url,
      isGoogleUser: true,
    });
    navigate('/', { replace: true });
  };

  useEffect(() => {
    if (token || !isFirebaseConfigured()) return;
    let active = true;
    consumeGoogleRedirectToken()
      .then(async (idToken) => {
        if (!active || !idToken) return;
        setLoading(true);
        await exchangeFirebaseToken(idToken);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Login Google gagal');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (token) {
    return <Navigate to="/" replace />;
  }

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      const idToken = await signInWithGoogle();
      if (idToken) {
        await exchangeFirebaseToken(idToken);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login Google gagal');
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuth(data.access_token, data.username || username, data.has_pin, {
        email: data.email,
        displayName: data.display_name,
        photoUrl: data.photo_url,
        isGoogleUser: false,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-slate-50 dark:bg-zinc-950 p-4 overflow-hidden">
      <div className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 h-72 w-72 rounded-full bg-indigo-500/15 blur-3xl" />
      <div className="relative w-full max-w-sm rounded-3xl border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl p-7 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-indigo-500 ring-1 ring-indigo-500/20">
            <LockKeyhole className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">AssistHantu</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Masuk ke asisten pribadi Anda
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              placeholder="owner"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-indigo-600 dark:bg-indigo-500 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading ? 'Memverifikasi...' : 'Masuk'}
          </button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200 dark:border-zinc-800" />
          <span className="mx-3 shrink text-xs text-slate-400 dark:text-zinc-500">atau</span>
          <div className="flex-grow border-t border-slate-200 dark:border-zinc-800" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGoogleLogin()}
          className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 py-2.5 px-4 text-sm font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {loading ? 'Memproses...' : 'Masuk dengan Google'}
        </button>

        {error && (
          <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
