import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Send, PanelLeft, Bot } from 'lucide-react';
import Sidebar from './components/Sidebar';
import MessageList, { type ChatMessage } from './components/MessageList';
import { supabase, type Conversation } from './lib/supabase';
import { fetchAiReply } from './lib/chatApi';

const SUGGESTIONS = [
  '日本の祝日について教えて',
  '旅行の計画を手伝って',
  'メールの返信文を作って',
  'おいしい晩ごはんのアイデアをください',
];

export default function App({ account }: { account: ReactNode }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    loadConversations();
  }, []);

  const loadConversations = async () => {
    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .order('updated_at', { ascending: false });
    if (!error && data) setConversations(data as Conversation[]);
  };

  const openConversation = async (id: string) => {
    setActiveId(id);
    setSidebarOpen(false);
    setError(null);
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('created_at', { ascending: true });
    if (!error && data) {
      setMessages(
        data.map((m) => ({ id: m.id, role: m.role, content: m.content }))
      );
    } else {
      setMessages([]);
    }
  };

  const handleNew = () => {
    setActiveId(null);
    setMessages([]);
    setError(null);
    setSidebarOpen(false);
    textareaRef.current?.focus();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('conversations').delete().eq('id', id);
    if (error) {
      setError('チャットを削除できませんでした。');
      return;
    }
    if (id === activeId) {
      setActiveId(null);
      setMessages([]);
    }
    loadConversations();
  };

  const updateTitle = async (conversationId: string, firstMessage: string) => {
    const title = firstMessage.trim().slice(0, 30) || '新しいチャット';
    await supabase
      .from('conversations')
      .update({ title, updated_at: new Date().toISOString() })
      .eq('id', conversationId);
    loadConversations();
  };

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    setInput('');
    setError(null);
    setLoading(true);

    let conversationId = activeId;
    const userMsg: ChatMessage = {
      id: `local-${Date.now()}`,
      role: 'user',
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      if (!conversationId) {
        const { data, error } = await supabase
          .from('conversations')
          .insert({ title: text.trim().slice(0, 30) || '新しいチャット' })
          .select()
          .maybeSingle();
        if (error || !data) throw new Error('チャットを作成できませんでした');
        conversationId = data.id;
        setActiveId(conversationId);
      } else {
        await supabase
          .from('conversations')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', conversationId);
      }

      const { error: insertError } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        role: 'user',
        content: text,
      });
      if (insertError) throw new Error('メッセージを保存できませんでした');
      if (!conversationId) throw new Error('チャットを作成できませんでした');

      const currentDifyId =
        conversations.find((c) => c.id === conversationId)?.dify_conversation_id ?? null;
      const { reply, difyConversationId } = await fetchAiReply(text, currentDifyId);

      if (difyConversationId && difyConversationId !== currentDifyId) {
        const targetId = conversationId;
        await supabase
          .from('conversations')
          .update({ dify_conversation_id: difyConversationId })
          .eq('id', targetId);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetId ? { ...c, dify_conversation_id: difyConversationId } : c
          )
        );
      }

      const { data: saved, error: replyError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          role: 'assistant',
          content: reply,
        })
        .select()
        .maybeSingle();
      if (replyError) throw new Error('応答を保存できませんでした');

      setMessages((prev) => [
        ...prev,
        {
          id: saved?.id ?? `local-reply-${Date.now()}`,
          role: 'assistant',
          content: reply,
        },
      ]);

      if (messages.length === 0) {
        updateTitle(conversationId, text);
      } else {
        loadConversations();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '予期しないエラーが発生しました。もう一度お試しください。'
      );
    } finally {
      setLoading(false);
    }
  }, [input, loading, activeId, messages, conversations]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-100 font-sans text-gray-900">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={openConversation}
        onNew={handleNew}
        onDelete={handleDelete}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        account={account}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="z-10 flex items-center gap-3 border-b border-gray-200 bg-white/80 px-4 py-3 backdrop-blur sm:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 md:hidden"
            aria-label="履歴を開く"
          >
            <PanelLeft size={18} />
          </button>
          <h2 className="min-w-0 flex-1 truncate text-sm font-medium text-gray-700">
            {conversations.find((c) => c.id === activeId)?.title ?? '新しいチャット'}
          </h2>
        </header>

        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 && !loading ? (
            <div className="flex h-full flex-col items-center justify-center px-6 py-12">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-lg shadow-teal-200">
                <Bot size={28} />
              </div>
              <h2 className="mt-5 text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">
                何でも聞いてください
              </h2>
              <p className="mt-2 max-w-sm text-center text-sm leading-relaxed text-gray-500">
                AIアシスタントが質問にお答えします。下の候補をクリックして始めることもできます。
              </p>
              <div className="mt-8 grid w-full max-w-lg grid-cols-1 gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      setInput(s);
                      textareaRef.current?.focus();
                    }}
                    className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-left text-sm text-gray-700 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:text-teal-800 hover:shadow-md"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <MessageList messages={messages} loading={loading} />
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 sm:mx-8">
            {error}
          </div>
        )}

        <div className="border-t border-gray-200 bg-white px-4 py-3 sm:px-8 sm:py-4">
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder="メッセージを入力..."
              className="max-h-40 min-h-[46px] flex-1 resize-none rounded-2xl border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              style={{ height: 'auto' }}
              onInput={(e) => {
                const el = e.currentTarget;
                el.style.height = 'auto';
                el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
              }}
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || loading}
              className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-md shadow-teal-200 transition hover:bg-teal-500 active:scale-95 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:shadow-none"
              aria-label="送信"
            >
              <Send size={18} />
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-gray-400">
            Enterで送信・Shift+Enterで改行
          </p>
        </div>
      </main>
    </div>
  );
}
