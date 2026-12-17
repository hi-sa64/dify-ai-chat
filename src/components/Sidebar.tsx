import { useState, type ReactNode } from 'react';
import { Plus, MessageSquare, Trash2, X } from 'lucide-react';
import type { Conversation } from '../lib/supabase';

type Props = {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  open: boolean;
  onClose: () => void;
  account: ReactNode;
};

function formatRelative(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'たった今';
  if (min < 60) return `${min}分前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}時間前`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}日前`;
  return new Date(iso).toLocaleDateString('ja-JP');
}

export default function Sidebar({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
  open,
  onClose,
  account,
}: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-20 bg-black/40 backdrop-blur-sm md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-gray-800 bg-gray-900 text-gray-100 transition-transform duration-200 md:static md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-4 pt-4">
          <h1 className="flex items-center gap-2 text-base font-semibold tracking-wide">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400">
              <MessageSquare size={16} />
            </span>
            AIチャット
          </h1>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-800 hover:text-gray-100 md:hidden"
            aria-label="閉じる"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-3 pt-4">
          <button
            onClick={onNew}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-teal-900/40 transition hover:bg-teal-500 active:scale-[0.98]"
          >
            <Plus size={16} />
            新しいチャット
          </button>
        </div>

        <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {conversations.length === 0 && (
            <p className="px-3 py-6 text-center text-xs leading-relaxed text-gray-500">
              まだチャットがありません。
              <br />
              「新しいチャット」から始めましょう。
            </p>
          )}
          {conversations.map((c) => (
            <button
              key={c.id}
              onClick={() => onSelect(c.id)}
              onMouseEnter={() => setHoveredId(c.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                c.id === activeId
                  ? 'bg-gray-800 text-white ring-1 ring-gray-700'
                  : 'text-gray-300 hover:bg-gray-800/60'
              }`}
            >
              <MessageSquare
                size={15}
                className={`shrink-0 ${
                  c.id === activeId ? 'text-teal-400' : 'text-gray-500'
                }`}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{c.title}</span>
                <span className="block text-[11px] text-gray-500">
                  {formatRelative(c.updated_at)}
                </span>
              </span>
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(c.id);
                }}
                className={`shrink-0 rounded-md p-1.5 text-gray-500 transition hover:bg-red-500/15 hover:text-red-400 ${
                  hoveredId === c.id ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
                role="button"
                aria-label="削除"
              >
                <Trash2 size={14} />
              </span>
            </button>
          ))}
        </nav>

        <div className="border-t border-gray-800 px-3 py-3">{account}</div>
      </aside>
    </>
  );
}
