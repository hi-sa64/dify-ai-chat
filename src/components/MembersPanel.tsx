import { useCallback, useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';

export default function MembersPanel({ onClose }: { onClose: () => void }) {
  const [members, setMembers] = useState<Profile[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) setError('メンバーを読み込めませんでした。');
    setMembers((data as Profile[] | null) ?? []);
  }, []);

  useEffect(() => {
    load();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [load, onClose]);

  const setApproval = async (member: Profile, approve: boolean) => {
    setBusyId(member.id);
    setError(null);
    const { error } = await supabase.rpc('set_member_approval', {
      member_id: member.id,
      approve,
    });
    if (error) setError('変更できませんでした。もう一度お試しください。');
    else await load();
    setBusyId(null);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="members-title"
        className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl bg-white text-gray-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <h2 id="members-title" className="font-semibold">
            メンバー管理
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
            aria-label="閉じる"
          >
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-3">
          <p className="py-2 text-sm text-gray-500">
            知っている人だけを承認してください。承認した人はAIを使えます。
          </p>
          {error && (
            <p role="alert" className="my-2 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}
          {members === null ? (
            <Loader2 className="mx-auto my-6 animate-spin text-teal-600" aria-label="読み込み中" />
          ) : (
            <ul className="divide-y divide-gray-100">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-all text-sm font-medium">{m.email ?? '(メールなし)'}</p>
                    <p className="text-xs text-gray-500">
                      {m.is_admin ? '管理者' : m.approved ? '承認済み' : '承認待ち'}
                    </p>
                  </div>
                  {!m.is_admin && (
                    <button
                      onClick={() => setApproval(m, !m.approved)}
                      disabled={busyId !== null}
                      className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition disabled:opacity-50 ${
                        m.approved
                          ? 'border border-gray-300 text-gray-700 hover:bg-gray-50'
                          : 'bg-teal-600 text-white hover:bg-teal-500'
                      }`}
                    >
                      {m.approved ? '承認を取り消す' : '承認する'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
