import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Clock, Loader2, LogOut, MessageSquare, Users } from 'lucide-react';
import MembersPanel from '@/components/MembersPanel';
import { supabase, type Profile } from '@/lib/supabase';

function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-900 px-4 py-10 font-sans text-gray-900">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-3 text-white">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
            <MessageSquare size={20} />
          </span>
          <h1 className="text-lg font-semibold tracking-wide">AIチャット</h1>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-2xl sm:p-8">{children}</div>
      </div>
    </div>
  );
}

function authErrorMessage(code: string | undefined) {
  switch (code) {
    case 'invalid_credentials':
      return 'メールアドレスまたはパスワードが違います。';
    case 'user_already_exists':
    case 'email_exists':
      return 'このメールアドレスは登録済みです。ログインしてください。';
    case 'weak_password':
      return 'パスワードが簡単すぎます。もっと長く複雑なものにしてください。';
    case 'email_not_confirmed':
      return '届いた確認メールのリンクを開いてから、ログインしてください。';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'メールアドレスの形式を確認してください。';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return '操作の回数が多すぎます。しばらく待ってからお試しください。';
    default:
      return '処理できませんでした。時間をおいてもう一度お試しください。';
  }
}

function LoginForm() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const signup = mode === 'signup';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const credentials = { email: email.trim(), password };
    if (signup) {
      const { data, error } = await supabase.auth.signUp(credentials);
      if (error) setError(authErrorMessage(error.code));
      else if (!data.session) {
        setNotice('確認メールを送りました。メール内のリンクを開いてから、ログインしてください。');
        setMode('login');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword(credentials);
      if (error) setError(authErrorMessage(error.code));
    }
    setBusy(false);
  };

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-gray-300 px-4 py-3 text-base focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 sm:text-sm';

  return (
    <Screen>
      <h2 className="text-xl font-bold">{signup ? '利用を申し込む' : 'ログイン'}</h2>
      {signup && (
        <p className="mt-2 text-sm leading-relaxed text-gray-500">
          登録後、管理者が承認すると使えるようになります。
        </p>
      )}
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium text-gray-700">
          メールアドレス
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          パスワード{signup && '(8文字以上)'}
          <input
            type="password"
            required
            minLength={signup ? 8 : undefined}
            autoComplete={signup ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-xl bg-teal-50 px-4 py-2.5 text-sm text-teal-800">
            {notice}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-teal-500 disabled:bg-gray-300"
        >
          {busy && <Loader2 size={16} className="animate-spin" />}
          {signup ? '登録する' : 'ログインする'}
        </button>
      </form>
      <button
        type="button"
        onClick={() => {
          setMode(signup ? 'login' : 'signup');
          setError(null);
          setNotice(null);
        }}
        className="mt-5 w-full text-center text-sm text-teal-700 hover:underline"
      >
        {signup ? 'アカウントをお持ちの方はログイン' : 'はじめての方は新規登録'}
      </button>
    </Screen>
  );
}

type Props = {
  /** ログインし、承認された人にだけ表示する画面。account はサイドバー下部に置く。 */
  children: (account: ReactNode) => ReactNode;
};

export default function AuthGate({ children }: Props) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState(false);
  const [checking, setChecking] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const loadProfile = useCallback(async () => {
    if (!userId) return;
    setChecking(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    setProfile(data as Profile | null);
    setProfileError(Boolean(error) || !data);
    setChecking(false);
  }, [userId]);

  useEffect(() => {
    setProfile(null);
    setProfileError(false);
    setMembersOpen(false);
    loadProfile();
  }, [loadProfile]);

  const signOut = () => supabase.auth.signOut({ scope: 'local' });

  if (session === null) return <LoginForm />;

  const current = profile && profile.id === userId ? profile : null;

  if (current?.approved) {
    const account = (
      <div className="space-y-1">
        <p className="truncate px-2 pb-1 text-xs text-gray-400">{current.email}</p>
        {current.is_admin && (
          <button
            onClick={() => setMembersOpen(true)}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-gray-300 transition hover:bg-gray-800 hover:text-white"
          >
            <Users size={15} />
            メンバー管理
          </button>
        )}
        <button
          onClick={signOut}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-gray-300 transition hover:bg-gray-800 hover:text-white"
        >
          <LogOut size={15} />
          ログアウト
        </button>
      </div>
    );
    return (
      <>
        {children(account)}
        {membersOpen && <MembersPanel onClose={() => setMembersOpen(false)} />}
      </>
    );
  }

  if (!current && !profileError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-900 text-teal-400">
        <Loader2 size={28} className="animate-spin" aria-label="読み込み中" />
      </div>
    );
  }

  return (
    <Screen>
      <div className="text-center">
        <Clock size={32} className="mx-auto text-teal-600" />
        <h2 className="mt-4 text-xl font-bold">
          {current ? '承認待ちです' : '読み込めませんでした'}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-500">
          {current
            ? '管理者が承認すると使えるようになります。承認の連絡を受けたら、下のボタンを押してください。'
            : '通信状況を確認して、もう一度お試しください。'}
        </p>
        <p className="mt-3 break-all text-xs text-gray-400">{session?.user.email}</p>
        <button
          onClick={loadProfile}
          disabled={checking}
          className="mt-6 w-full rounded-xl bg-teal-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-teal-500 disabled:bg-gray-300"
        >
          もう一度確認する
        </button>
        <button onClick={signOut} className="mt-4 text-sm text-gray-500 hover:underline">
          ログアウト
        </button>
      </div>
    </Screen>
  );
}
