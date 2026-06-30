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

  const hasThinking = !isUser && (message.thinking || isThinking);

  return (
    <div>
      {/* Thinking block — rendered OUTSIDE the message bubble for better visibility */}
      {hasThinking && (
        <div className="mb-1">
          <ThinkingBlock
            content={message.thinking ?? ''}
            isThinking={isThinking ?? false}
            duration={message.thinkingDuration}
          />
        </div>
      )}

      {/* Message bubble */}
      {(message.content || isUser) && (
        <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
          <div
            className={`max-w-[85%] rounded-xl px-3 py-2 text-[11px] leading-relaxed ${
              isUser
                ? 'bg-blue-600/90 text-white'
                : 'bg-zinc-800/80 text-zinc-200'
            }`}
          >
            {isUser ? (
              <span className="whitespace-pre-wrap">{message.content}</span>
            ) : (
              message.content ? <MarkdownRenderer content={message.content} /> : null
            )}
          </div>
        </div>
      )}
    </div>
  );
}
