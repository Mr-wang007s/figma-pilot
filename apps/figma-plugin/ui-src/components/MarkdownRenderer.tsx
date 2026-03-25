import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Components } from 'react-markdown';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

/**
 * Production-grade Markdown renderer for assistant messages.
 * Uses react-markdown + remark-gfm with dark theme component mapping.
 */
export function MarkdownRenderer({ content, className }: MarkdownRendererProps) {
  if (!content) return null;

  return (
    <div className={`markdown-body ${className ?? ''}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
}

const components: Components = {
  h1: ({ children }) => (
    <h1 className="mb-2 mt-3 text-[14px] font-bold text-zinc-100">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-1.5 mt-2.5 text-[13px] font-semibold text-zinc-100">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-1 mt-2 text-[12px] font-semibold text-zinc-100">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="mb-1 mt-1.5 text-[11px] font-semibold text-zinc-200">{children}</h4>
  ),
  h5: ({ children }) => (
    <h5 className="mb-0.5 mt-1 text-[11px] font-medium text-zinc-200">{children}</h5>
  ),
  h6: ({ children }) => (
    <h6 className="mb-0.5 mt-1 text-[10px] font-medium text-zinc-300">{children}</h6>
  ),
  p: ({ children }) => (
    <p className="mb-1.5 leading-relaxed">{children}</p>
  ),
  code: ({ className, children, ...props }) => {
    const isBlock = className?.includes('language-');
    if (isBlock) {
      return (
        <code className={`block text-[10px] ${className ?? ''}`} {...props}>
          {children}
        </code>
      );
    }
    return (
      <code className="rounded bg-zinc-700/60 px-1 py-0.5 font-mono text-[10px] text-blue-300" {...props}>
        {children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="my-1.5 overflow-x-auto rounded-lg bg-zinc-900 p-3 text-[10px] leading-relaxed">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="my-1.5 overflow-x-auto">
      <table className="w-full border-collapse text-[10px]">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-zinc-700 text-zinc-300">
      {children}
    </thead>
  ),
  th: ({ children }) => (
    <th className="px-2 py-1 text-left font-medium">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border-t border-zinc-800 px-2 py-1 text-zinc-400">{children}</td>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-1.5 border-l-2 border-blue-500 pl-3 text-zinc-400">
      {children}
    </blockquote>
  ),
  a: ({ href, children }) => (
    <a href={href} className="text-blue-400 underline" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className="my-1 space-y-0.5 pl-4 list-disc marker:text-zinc-500">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-1 space-y-0.5 pl-4 list-decimal marker:text-zinc-500">{children}</ol>
  ),
  li: ({ children }) => (
    <li className="leading-relaxed">{children}</li>
  ),
  hr: () => <hr className="my-2 border-zinc-700" />,
  strong: ({ children }) => (
    <strong className="font-semibold text-zinc-100">{children}</strong>
  ),
  em: ({ children }) => (
    <em className="italic text-zinc-300">{children}</em>
  ),
};
