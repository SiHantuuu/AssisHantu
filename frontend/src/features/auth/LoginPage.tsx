import { useEffect, useState, type FormEvent } from 'react';
import { Smartphone } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { apiFetch } from '@/api/client';
import { PwaInstallModal, usePwaInstallState } from '@/components/PwaInstallGuide';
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
  const [pwaGuideOpen, setPwaGuideOpen] = useState(false);
  const { isStandalone } = usePwaInstallState();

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
    <main className="min-h-screen flex items-center justify-center bg-[#FFFFFF] dark:bg-[#191919] px-4 py-8">
      <div className="w-full max-w-sm rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-7 space-y-6">
        <div className="text-center space-y-2">
          <img
            src="/pwa-192x192.png?v=3"
            alt="Logo AssistHantu"
            width={44}
            height={44}
            fetchPriority="high"
            className="mx-auto h-11 w-11 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] object-cover"
          />
          <h1 className="text-xl font-semibold tracking-tight">AssistHantu</h1>
          <p className="text-sm text-[#5C5C57] dark:text-[#9B9B97]">
            Masuk ke ruang kerja pribadi Anda
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1.5"
            >
              Username
            </label>
            <input
              id="login-username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              placeholder="Masukkan username"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1.5"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              placeholder="Masukkan password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] py-2.5 text-sm font-semibold text-white disabled:opacity-50 transition-colors"
          >
            {loading ? 'Memverifikasi...' : 'Masuk'}
          </button>
        </form>

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-[#E9E9E7] dark:border-[#2F2F2F]" />
          <span className="mx-3 shrink text-xs text-[#5C5C57] dark:text-[#9B9B97]">atau</span>
          <div className="flex-grow border-t border-[#E9E9E7] dark:border-[#2F2F2F]" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGoogleLogin()}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] py-2.5 px-4 text-sm font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] disabled:opacity-50 transition-colors"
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
          <p
            role="alert"
            className="rounded-lg border border-rose-600/30 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-950/20 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        {!isStandalone && (
          <button
            type="button"
            onClick={() => setPwaGuideOpen(true)}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:border-[#2563EB]/40 transition-colors"
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            Cara Pasang Jadi Aplikasi (Android &amp; iPhone)
          </button>
        )}
      </div>

      <PwaInstallModal open={pwaGuideOpen} onClose={() => setPwaGuideOpen(false)} />
    </main>
  );
}
