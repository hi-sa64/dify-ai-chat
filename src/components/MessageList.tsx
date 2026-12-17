import { useEffect, useRef } from 'react';
import { type LucideIcon, Bot, User } from 'lucide-react';

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
};

type Props = {
  messages: ChatMessage[];
  loading: boolean;
};

const roleIcons: Record<ChatMessage['role'], LucideIcon> = {
  user: User,
  assistant: Bot,
};

function renderContent(content: string) {
  return content.split('\n').map((line, i) => {
    if (line.trim() === '') return <div key={i} className="h-2" />;
    const trimmed = line.trim();
    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const sizeCls =
        level === 1
          ? 'text-lg font-bold'
          : level === 2
            ? 'text-base font-bold'
            : 'text-sm font-bold';
      return (
        <p key={i} className={`${sizeCls} mt-2 mb-1`}>
          {renderInline(headingMatch[2])}
        </p>
      );
    }
    const bulletMatch = /^[-*•]\s+(.*)$/.exec(trimmed);
    if (bulletMatch) {
      return (
        <p key={i} className="flex gap-2 pl-1">
          <span className="shrink-0 opacity-60">•</span>
          <span>{renderInline(bulletMatch[1])}</span>
        </p>
      );
    }
    const numMatch = /^(\d+[.)])\s+(.*)$/.exec(trimmed);
    if (numMatch) {
      return (
        <p key={i} className="flex gap-2 pl-1">
          <span className="shrink-0 font-medium opacity-80">{numMatch[1]}</span>
          <span>{renderInline(numMatch[2])}</span>
        </p>
      );
    }
    return (
      <p key={i}>
        {renderInline(line)}
      </p>
    );
  });
}

function renderInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-gray-200/80 px-1.5 py-0.5 font-mono text-[0.85em] text-gray-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export default function MessageList({ messages, loading }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  return (
    <div className="flex flex-col gap-4 px-4 py-6 sm:px-8">
      {messages.map((m) => {
        const RoleIcon = roleIcons[m.role] ?? Bot;
        return (
        <div
          key={m.id}
          className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
        >
          <div
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
              m.role === 'user'
                ? 'bg-teal-600 text-white'
                : 'bg-white text-teal-700 shadow-sm ring-1 ring-gray-200'
            }`}
          >
            <RoleIcon size={16} />
          </div>
          <div
            className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm sm:text-[0.9375rem] ${
              m.role === 'user'
                ? 'rounded-tr-md bg-teal-600 text-white'
                : 'rounded-tl-md bg-white text-gray-800 ring-1 ring-gray-200'
            }`}
          >
            <div className="flex flex-col gap-0.5">{renderContent(m.content)}</div>
          </div>
        </div>
        );
      })}

      {loading && (
        <div className="flex gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-teal-700 shadow-sm ring-1 ring-gray-200">
            <Bot size={16} />
          </div>
          <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md bg-white px-4 py-4 shadow-sm ring-1 ring-gray-200">
            <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500 [animation-delay:-0.3s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500 [animation-delay:-0.15s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500" />
          </div>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
