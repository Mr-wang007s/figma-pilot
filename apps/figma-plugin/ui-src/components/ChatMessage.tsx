import { MarkdownRenderer } from './MarkdownRenderer';
import { ThinkingBlock } from './ThinkingBlock';

interface ChatMessageProps {
  message: {
    role: 'user' | 'assistant';
    content: string;
    thinking?: string;
    thinkingDuration?: number;
  };
  isThinking?: boolean;
}

/**
 * Chat message bubble component.
 * Renders differently for user vs assistant messages.
 * Assistant messages support Markdown rendering and Thinking block.
 */
export function ChatMessageBubble({ message, isThinking }: ChatMessageProps) {
  const isUser = message.role === 'user';

  if (!message.content && !message.thinking && !isThinking) return null;

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-xl px-3 py-2 text-[11px] leading-relaxed ${
          isUser
            ? 'bg-blue-600/90 text-white'
            : 'bg-zinc-800/80 text-zinc-200'
        }`}
      >
        {/* Thinking block — only for assistant messages */}
        {!isUser && (message.thinking || isThinking) && (
          <ThinkingBlock
            content={message.thinking ?? ''}
            isThinking={isThinking ?? false}
            duration={message.thinkingDuration}
          />
        )}

        {/* Message content */}
        {isUser ? (
          <span className="whitespace-pre-wrap">{message.content}</span>
        ) : (
          message.content ? <MarkdownRenderer content={message.content} /> : null
        )}
      </div>
    </div>
  );
}
