import { supabase } from './supabase';

const functionUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

export type DifyReply = {
  reply: string;
  difyConversationId: string;
};

/**
 * Supabase Edge Function 経由で Dify のチャットボットに問い合わせる。
 * Dify 側が会話履歴を保持するため、送るのは最新の質問と Dify の会話IDのみ。
 */
export async function fetchAiReply(
  query: string,
  difyConversationId: string | null
): Promise<DifyReply> {
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) {
    throw new Error('ログインの有効期限が切れました。もう一度ログインしてください。');
  }

  const response = await fetch(functionUrl, {
    method: 'POST',
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${auth.session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, difyConversationId }),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const detail = typeof data?.error === 'string' ? `: ${data.error}` : '';
    throw new Error(`AIリクエストに失敗しました (${response.status})${detail}`);
  }

  if (typeof data?.reply !== 'string' || data.reply === '') {
    throw new Error('AIからの応答が空でした');
  }
  return {
    reply: data.reply,
    difyConversationId: typeof data.difyConversationId === 'string' ? data.difyConversationId : '',
  };
}
