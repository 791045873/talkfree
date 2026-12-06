import { useState, type ReactNode } from 'react';
import { KeyRound, LogIn } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { PageHeader } from './PageHeader';
import { Spinner } from './Spinner';

export function AuthGate({ children }: { children: ReactNode }) {
  const { state, error, login } = useAuth();
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (state === 'checking') {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-muted">
        <Spinner className="size-6" />
        <p className="text-sm">正在检查访问口令…</p>
      </div>
    );
  }

  if (state === 'locked') {
    const submit = async () => {
      if (!password.trim() || submitting) return;
      setSubmitting(true);
      try {
        await login(password.trim());
        setPassword('');
      } catch {
        // error is rendered from auth context
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="app-pattern mx-auto min-h-dvh w-full max-w-[520px] px-4 pb-10 pt-safe">
        <PageHeader title="口语搭子" subtitle="先输入访问口令，模型调用由服务端代理" />
        <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <KeyRound className="size-4 text-brand" />
            访问口令
          </div>
          <p className="mt-1 text-[11.5px] leading-5 text-muted">
            这个应用只给自己使用。口令只用于打开服务端代理，不会保存在浏览器。
          </p>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submit();
            }}
            placeholder="输入访问口令"
            autoComplete="current-password"
            className="mt-3 min-h-[46px] w-full rounded-2xl border border-line bg-surface2 px-3.5 text-[14px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
          />
          <button
            type="button"
            onClick={() => void submit()}
            disabled={!password.trim() || submitting}
            className="mt-2.5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[14px] font-semibold text-white disabled:opacity-50 dark:text-[#1a1830]"
          >
            {submitting ? <Spinner className="size-4" /> : <LogIn className="size-4" />}
            进入
          </button>
          {error && <p className="mt-2 text-[12px] text-rose-500">{error}</p>}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
